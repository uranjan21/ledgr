/**
 * CompliancePage — fully migrated to @ledgr/ui. No Tailwind, no shadcn.
 */
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import styled, { css } from 'styled-components';
import { format, startOfMonth, endOfMonth, eachDayOfInterval, isSameDay, parseISO, differenceInCalendarDays } from 'date-fns';
import {
  Card, Button, Input, Label, Textarea,
  Select, Tabs, TabsList, TabsTrigger, TabsContent,
  Dialog,
  PageHeader, EmptyState, Skeleton, Stack,
  Badge, DatePicker, toast,
} from '@ledgr/ui';
import { Calendar, RefreshCw, AlertTriangle, Plus, FileWarning, ChevronLeft, ChevronRight, CheckCircle2, AlertCircle, Clock, X, ListChecks, Sparkles, ExternalLink, Search } from 'lucide-react';
import { api } from '@/api/client';
import { QueryError } from '@/components/QueryError';
import { DeadlineTriageDialog } from '@/features/agents/DeadlineTriageDialog';
import { getFinancialYear } from '@/lib/format';
import type { ComplianceEvent } from '@/types';
import { CmdBar, ToolbarSpacer, FilterMenu } from '@/components/Toolbar';
import { StatStrip } from '@/components/StatStrip';
import {
  MDShell, MDLeft, MDLeftTop, MDLeftTitle, MDSearchWrap, MDList, MDRow, MDAvatar,
  MDRowInfo, MDRowName, MDRowMeta, MDRowBadge, MDRight, MDRightHeader, MDRightTitle,
  MDStatRow, MDStatPill, MDEmptyRight,
} from '@/components/MasterDetail';
import {
  COMPLIANCE_STATUS_FILTER_OPTIONS,
  COMPLIANCE_TYPE_OPTIONS,
  NOTICE_STATUS_OPTIONS,
} from '@/lib/selectIcons';

/* ── Constants ──────────────────────────────────────────────────────── */

// COMPLIANCE_TYPES → imported as COMPLIANCE_TYPE_OPTIONS from @/lib/selectIcons

const NOTICE_TYPES = ['GST', 'Income Tax', 'TDS', 'ROC / MCA', 'PF / ESI', 'Other'];

/**
 * Every filing's status is *owned* by the Filing Hub (GST via its own cycles; TDS /
 * ITR / ROC via their tabs). This calendar is a read-only mirror — the CA changes
 * status in Filing Hub, and it reflects here. `filingTabFor` deep-links each row to
 * the right Filing Hub tab.
 */
function filingTabFor(event: ComplianceEvent): string {
  if (matchesTypeFilter(event, 'roc')) return 'roc';
  if (matchesTypeFilter(event, 'tds')) return 'tds';
  if (matchesTypeFilter(event, 'gst')) return 'gst';
  return 'itr'; // itr, tax_audit, advance_tax
}


/** Leading urgency tile icon + tone for a deadline row. */
function rowIconFor(status: string): { tone: 'destructive' | 'warning' | 'info' | 'success' | 'muted'; Icon: typeof Clock } {
  switch (status) {
    case 'filed':    return { tone: 'success', Icon: CheckCircle2 };
    case 'na':       return { tone: 'muted', Icon: Calendar };
    case 'overdue':  return { tone: 'destructive', Icon: AlertCircle };
    case 'due':      return { tone: 'warning', Icon: Clock };
    default:         return { tone: 'info', Icon: Calendar };
  }
}

/** Compact human due-date label + a relative hint (e.g. "5d ago", "in 3d"). */
function dueParts(dueStr: string, status: string): { main: string; rel: string; relTone: 'destructive' | 'warning' | 'muted' } {
  const due = parseISO(dueStr);
  const main = format(due, 'd MMM');
  if (status === 'filed' || status === 'na') return { main, rel: status === 'filed' ? 'Filed' : '—', relTone: 'muted' };
  const days = differenceInCalendarDays(due, new Date());
  if (days < 0)  return { main, rel: `${Math.abs(days)}d ago`, relTone: 'destructive' };
  if (days === 0) return { main, rel: 'Today', relTone: 'warning' };
  if (days <= 7)  return { main, rel: `in ${days}d`, relTone: 'warning' };
  return { main, rel: `in ${days}d`, relTone: 'muted' };
}

function matchesTypeFilter(event: ComplianceEvent, typeFilter: string): boolean {
  if (typeFilter === 'all') return true;
  const k = (event.kind || '').toLowerCase();
  const t = (event.title || '').toLowerCase();
  switch (typeFilter) {
    case 'gst':    return k.includes('gst') || t.includes('gst');
    case 'tds':    return k.includes('tds') || t.includes('tds');
    case 'itr':    return k.includes('itr') || t.includes('itr') || t.includes('income tax');
    case 'roc':    return k.includes('roc') || t.includes('roc') || t.includes('mca') || t.includes('annual return');
    case 'audit':  return k.includes('audit') || t.includes('audit') || t.includes('3cd');
    case 'pf_esi': return k.includes('pf') || k.includes('esi') || t.includes('pf') || t.includes('esi') || t.includes('provident') || t.includes('esic');
    default:       return true;
  }
}

/* ── Filing-type categorisation (for the Type column chip + Type filter) ─ */

const TYPE_LABELS: Record<string, string> = {
  gst:    'GST',
  tds:    'TDS',
  itr:    'ITR',
  roc:    'ROC',
  audit:  'Audit',
  pf_esi: 'PF/ESI',
  other:  'Other',
};
const TYPE_KEYS = ['gst', 'tds', 'itr', 'roc', 'audit', 'pf_esi'];

/** Short tag (GST / TDS / ITR / ROC / Audit / PF·ESI / Other) for a deadline. */
function typeTag(e: ComplianceEvent): string {
  for (const k of TYPE_KEYS) if (matchesTypeFilter(e, k)) return TYPE_LABELS[k];
  return TYPE_LABELS.other;
}

/** Sort rows so the most urgent (earliest due) sits on top. */
function sortByDue(items: ComplianceEvent[]): ComplianceEvent[] {
  return [...items].sort((a, b) => (a.due_date < b.due_date ? -1 : a.due_date > b.due_date ? 1 : 0));
}

/* ── Layout ─────────────────────────────────────────────────────────── */

const Shell = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing[5]};
  padding: ${({ theme }) => theme.spacing[5]};

  @media (min-width: ${({ theme }) => theme.breakpoint.sm}) {
    padding: ${({ theme }) => theme.spacing[6]};
    gap: ${({ theme }) => theme.spacing[6]};
  }
`;


/* ── Toolbar (2-row layout) ──────────────────────────────────────────── */

const ResultCount = styled.span`
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  color: ${({ theme }) => theme.color.mutedForeground};
  white-space: nowrap;
`;

const ViewToggle = styled.div`
  display: inline-flex;
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radii.md};
  overflow: hidden;
  flex-shrink: 0;
`;

const ViewBtn = styled.button<{ $active: boolean }>`
  height: 36px;
  padding: 0 ${({ theme }) => theme.spacing[3]};
  font-size: ${({ theme }) => theme.typography.fontSize.sm};
  font-weight: ${({ theme }) => theme.typography.fontWeight.medium};
  background: ${({ theme, $active }) => ($active ? theme.color.muted : 'transparent')};
  color: ${({ theme }) => theme.color.foreground};
  border: none;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[2]};
  transition: background-color ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};

  & + & { border-left: 1px solid ${({ theme }) => theme.color.border}; }
  &:hover { background: ${({ theme }) => theme.color.muted}; }
  &:focus-visible { outline: 2px solid ${({ theme }) => theme.color.ring}; outline-offset: -2px; }
  & svg { width: 15px; height: 15px; }
`;

/* Leading urgency tile — coloured anchor at the start of each deadline row. */
const RowIcon = styled.div<{ $tone: 'destructive' | 'warning' | 'info' | 'success' | 'muted' }>`
  width: 28px;
  height: 28px;
  border-radius: ${({ theme }) => theme.radii.md};
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  background: ${({ theme, $tone }) => ($tone === 'muted' ? theme.color.muted : theme.color[$tone] + '15')};
  color: ${({ theme, $tone }) => ($tone === 'muted' ? theme.color.mutedForeground : theme.color[$tone])};
  & svg { width: 15px; height: 15px; }
`;

const FilingTitle = styled.span`
  font-size: ${({ theme }) => theme.typography.fontSize.sm};
  font-weight: ${({ theme }) => theme.typography.fontWeight.medium};
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

const FyChip = styled.span`
  flex-shrink: 0;
  font-size: 10px;
  padding: 1px 6px;
  border-radius: ${({ theme }) => theme.radii.sm};
  background: ${({ theme }) => theme.color.muted};
  color: ${({ theme }) => theme.color.mutedForeground};
  font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
  text-transform: uppercase;
  letter-spacing: ${({ theme }) => theme.typography.letterSpacing.wide};
`;

/* Filing-type tag chip in the Type column. */
const TypeTag = styled.span`
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: ${({ theme }) => theme.radii.full};
  background: ${({ theme }) => theme.color.muted};
  color: ${({ theme }) => theme.color.foreground};
  font-size: 11px;
  font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
`;



const DueMain = styled.span`
  font-size: ${({ theme }) => theme.typography.fontSize.sm};
  font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
  font-variant-numeric: tabular-nums;
  color: ${({ theme }) => theme.color.foreground};
  white-space: nowrap;
`;

const DueRel = styled.span<{ $tone: 'destructive' | 'warning' | 'muted' }>`
  font-size: 11px;
  font-weight: ${({ theme }) => theme.typography.fontWeight.medium};
  white-space: nowrap;
  color: ${({ theme, $tone }) => ($tone === 'muted' ? theme.color.mutedForeground : theme.color[$tone])};
`;



const Disclaimer = styled.p`
  margin: 0;
  text-align: center;
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  color: ${({ theme }) => theme.color.mutedForeground};
`;

/* Generic header/title/sub — used by the Notices tab rows. */
const ListHeader = styled.div`
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.spacing[2]};
`;

const ListTitle = styled.p`
  margin: 0;
  font-size: ${({ theme }) => theme.typography.fontSize.base};
  font-weight: ${({ theme }) => theme.typography.fontWeight.medium};
`;

const ListSub = styled.p`
  margin: 2px 0 0;
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  color: ${({ theme }) => theme.color.mutedForeground};
`;

/* "Showing <date> ✕" chip when a calendar day is selected */
const DayChip = styled.button`
  display: inline-flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[2]};
  padding: ${({ theme }) => `6px ${theme.spacing[3]}`};
  border-radius: ${({ theme }) => theme.radii.full};
  border: 1px solid ${({ theme }) => theme.color.primary + '40'};
  background: ${({ theme }) => theme.color.primary + '0D'};
  color: ${({ theme }) => theme.color.primary};
  font-size: ${({ theme }) => theme.typography.fontSize.sm};
  font-weight: ${({ theme }) => theme.typography.fontWeight.medium};
  cursor: pointer;
  white-space: nowrap;
  &:hover { background: ${({ theme }) => theme.color.primary + '15'}; }
  &:focus-visible { outline: 2px solid ${({ theme }) => theme.color.ring}; outline-offset: 2px; }
  & svg { width: 14px; height: 14px; }
`;

/* ── Calendar ───────────────────────────────────────────────────────── */

const CalendarHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: ${({ theme }) => `${theme.spacing[3]} ${theme.spacing[4]}`};
  border-bottom: 1px solid ${({ theme }) => theme.color.border};
`;

const CalNav = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: ${({ theme }) => theme.radii.md};
  background: transparent;
  color: ${({ theme }) => theme.color.mutedForeground};
  border: none;
  cursor: pointer;
  &:hover { background: ${({ theme }) => theme.color.muted}; color: ${({ theme }) => theme.color.foreground}; }
  & svg { width: 16px; height: 16px; }
`;

const CalTitle = styled.h3`
  margin: 0;
  font-family: ${({ theme }) => theme.typography.fontFamily.serif};
  font-size: ${({ theme }) => theme.typography.fontSize.lg};
  font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
`;

const CalGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 4px;
  padding: ${({ theme }) => theme.spacing[3]};
`;

const CalDayLabel = styled.div`
  text-align: center;
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  color: ${({ theme }) => theme.color.mutedForeground};
  font-weight: ${({ theme }) => theme.typography.fontWeight.medium};
  padding: ${({ theme }) => theme.spacing[1]};
`;

const CalCell = styled.div<{ $hasOverdue: boolean; $hasDue: boolean; $isToday: boolean; $clickable?: boolean }>`
  padding: ${({ theme }) => theme.spacing[1]};
  min-height: 64px;
  border-radius: ${({ theme }) => theme.radii.sm};
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  border: 1px solid;
  cursor: ${({ $clickable }) => ($clickable ? 'pointer' : 'default')};
  transition: filter ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard},
              box-shadow ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};
  ${({ $clickable }) => $clickable && css`
    &:hover { filter: brightness(0.97); }
    &:focus-visible { outline: none; box-shadow: 0 0 0 2px ${({ theme }) => theme.color.ring}; }
  `}
  ${({ theme, $hasOverdue, $hasDue, $isToday }) => $hasOverdue ? css`
    background: ${theme.color.destructive + '10'};
    border-color: ${theme.color.destructive + '33'};
  ` : $hasDue ? css`
    background: ${theme.color.warning + '15'};
    border-color: ${theme.color.warning + '40'};
  ` : $isToday ? css`
    background: ${theme.color.primary + '08'};
    border-color: ${theme.color.primary + '55'};
  ` : css`
    border-color: ${theme.color.border};
    background: transparent;
  `}
`;

const CalCellTitle = styled.div`
  font-weight: ${({ theme }) => theme.typography.fontWeight.medium};
  margin-bottom: 2px;
`;

const CalEvent = styled.div`
  font-size: 10px;
  color: ${({ theme }) => theme.color.mutedForeground};
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const CalMore = styled.div`
  font-size: 10px;
  color: ${({ theme }) => theme.color.primary};
`;

const FormGrid = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: ${({ theme }) => theme.spacing[4]};
`;

const FormFull = styled.div`
  grid-column: 1 / -1;
`;


/* ── Deadline table (right panel of master-detail) ─────────────────── */

/* Shared column template — icon | title | type | due | rel | action */
const DL_COLS = '28px 1fr 52px 80px 56px 36px';

const DeadlineBody = styled.div`
  display: flex;
  flex-direction: column;
`;

const DLEmpty = styled.p`
  margin: 0;
  padding: ${({ theme }) => `${theme.spacing[6]} ${theme.spacing[4]}`};
  text-align: center;
  font-size: ${({ theme }) => theme.typography.fontSize.sm};
  color: ${({ theme }) => theme.color.mutedForeground};
`;

const DeadlineTableHead = styled.div`
  display: grid;
  grid-template-columns: ${DL_COLS};
  gap: ${({ theme }) => theme.spacing[3]};
  padding: ${({ theme }) => `7px ${theme.spacing[4]}`};
  border-bottom: 1px solid ${({ theme }) => theme.color.border};
  background: ${({ theme }) => theme.color.muted + '40'};
`;

const DeadlineTH = styled.span`
  font-size: 10px;
  font-weight: ${({ theme }) => theme.typography.fontWeight.bold};
  text-transform: uppercase;
  letter-spacing: ${({ theme }) => theme.typography.letterSpacing.wider};
  color: ${({ theme }) => theme.color.mutedForeground};
  display: flex;
  align-items: center;
  white-space: nowrap;
`;

const DLSectionLabel = styled.div<{ $tone: 'destructive' | 'warning' | 'success' | 'muted' }>`
  padding: ${({ theme }) => `4px ${theme.spacing[4]}`};
  font-size: 10px;
  font-weight: ${({ theme }) => theme.typography.fontWeight.bold};
  text-transform: uppercase;
  letter-spacing: ${({ theme }) => theme.typography.letterSpacing.wider};
  display: flex;
  align-items: center;
  gap: 5px;
  border-bottom: 1px solid ${({ theme }) => theme.color.border + '50'};
  background: ${({ theme, $tone }) => {
    const c = { destructive: theme.color.destructive, warning: theme.color.warning, success: theme.color.success, muted: theme.color.mutedForeground }[$tone];
    return c + '0d';
  }};
  color: ${({ theme, $tone }) => ({
    destructive: theme.color.destructive,
    warning: theme.color.warning,
    success: theme.color.success,
    muted: theme.color.mutedForeground,
  })[$tone]};
  & svg { width: 11px; height: 11px; flex-shrink: 0; }
`;

const DLRow = styled.div`
  display: grid;
  grid-template-columns: ${DL_COLS};
  gap: ${({ theme }) => theme.spacing[3]};
  padding: ${({ theme }) => `9px ${theme.spacing[4]}`};
  align-items: center;
  border-bottom: 1px solid ${({ theme }) => theme.color.border + '50'};
  transition: background 120ms ease;
  &:hover { background: ${({ theme }) => theme.color.muted + '30'}; }
  &:last-child { border-bottom: none; }
`;

const DLLink = styled(Link)`
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: ${({ theme }) => theme.radii.md};
  color: ${({ theme }) => theme.color.mutedForeground};
  text-decoration: none;
  flex-shrink: 0;
  transition: all 120ms ease;
  &:hover { background: ${({ theme }) => theme.color.muted}; color: ${({ theme }) => theme.color.foreground}; }
  &:focus-visible { outline: 2px solid ${({ theme }) => theme.color.ring}; outline-offset: 2px; }
`;

function DeadlineRowEl({ e }: { e: ComplianceEvent }) {
  const { tone: iconTone, Icon: RowI } = rowIconFor(e.status);
  const due = dueParts(e.due_date, e.status);
  return (
    <DLRow>
      <RowIcon $tone={iconTone}><RowI /></RowIcon>
      <FilingTitle>{e.title}</FilingTitle>
      <TypeTag>{typeTag(e)}</TypeTag>
      <DueMain>{due.main}</DueMain>
      <DueRel $tone={due.relTone}>{due.rel}</DueRel>
      <DLLink to={`/filing?tab=${filingTabFor(e)}`} title="Open in Filing Hub">
        <ExternalLink size={14} />
      </DLLink>
    </DLRow>
  );
}

/* ── Firm-wide "All" view — flat list across every client, with a Client column ── */
const ALL_COLS = '28px minmax(0, 1fr) minmax(0, 1.4fr) 52px 80px 56px 36px';

const AllShell = styled.div`
  background: ${({ theme }) => theme.color.card};
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radii.lg};
  box-shadow: ${({ theme }) => theme.shadow.xs};
  overflow: clip;
`;
const AllHead = styled(DeadlineTableHead)`
  grid-template-columns: ${ALL_COLS};
  position: sticky;
  top: 0;
  z-index: 1;
`;
const AllRow = styled(DLRow)`
  grid-template-columns: ${ALL_COLS};
`;
const AllClientLink = styled(Link)`
  min-width: 0;
  font-size: ${({ theme }) => theme.typography.fontSize.sm};
  font-weight: ${({ theme }) => theme.typography.fontWeight.medium};
  color: ${({ theme }) => theme.color.foreground};
  text-decoration: none;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  &:hover { color: ${({ theme }) => theme.color.primary}; text-decoration: underline; }
`;

function AllDeadlineRow({ e }: { e: ComplianceEvent }) {
  const { tone: iconTone, Icon: RowI } = rowIconFor(e.status);
  const due = dueParts(e.due_date, e.status);
  return (
    <AllRow>
      <RowIcon $tone={iconTone}><RowI /></RowIcon>
      {e.client_id
        ? <AllClientLink to={`/clients/${e.client_id}`} title={e.client_name ?? undefined}>{e.client_name ?? 'Unknown'}</AllClientLink>
        : <FilingTitle>{e.client_name ?? 'Unknown'}</FilingTitle>}
      <FilingTitle>{e.title}</FilingTitle>
      <TypeTag>{typeTag(e)}</TypeTag>
      <DueMain>{due.main}</DueMain>
      <DueRel $tone={due.relTone}>{due.rel}</DueRel>
      <DLLink to={`/filing?tab=${filingTabFor(e)}`} title="Open in Filing Hub">
        <ExternalLink size={14} />
      </DLLink>
    </AllRow>
  );
}

/** Group a flat event list into urgency buckets for the section labels. */
function bucketByUrgency(events: ComplianceEvent[]) {
  return {
    overdue:  events.filter(e => e.status === 'overdue'),
    dueToday: events.filter(e => e.status === 'due'),
    upcoming: events.filter(e => e.status !== 'overdue' && e.status !== 'due' && e.status !== 'filed' && e.status !== 'na'),
    closed:   events.filter(e => e.status === 'filed' || e.status === 'na'),
  };
}

/* ── Page ───────────────────────────────────────────────────────────── */

export function CompliancePage() {
  const [statusFilter, setStatusFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [fyFilter, setFyFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [view, setView] = useState<'all' | 'list' | 'calendar'>('all');
  const [dlView, setDlView] = useState('all');
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [selectedDay, setSelectedDay] = useState<Date | null>(null);
  const [triageOpen, setTriageOpen] = useState(false);
  const queryClient = useQueryClient();

  const { data: triageData } = useQuery<{ counts: { total: number } }>({
    queryKey: ['agent-triage-count'],
    queryFn: () => api.get('/agents/deadline-triage'),
  });
  const triageCount = triageData?.counts?.total ?? 0;

  // Fetch ALL events once; filter status client-side so the stat strip stays stable.
  const { data: events = [], isLoading, isError, error, refetch } = useQuery<ComplianceEvent[]>({
    queryKey: ['compliance-events'],
    queryFn: () => api.get('/compliance/events'),
  });

  // Click a stat cell or Status pill to filter; click the active one again to clear.
  const toggleStatus = (s: string) => setStatusFilter(cur => (cur === s ? 'all' : s));

  const generateAll = useMutation({
    mutationFn: () => api.post('/compliance/generate-all'),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['compliance-events'] }),
  });

  const availableFYs = ['all', ...Array.from(new Set(events.map(e => getFinancialYear(e.due_date)))).sort().reverse()];
  const filteredEvents = events.filter(e => {
    if (statusFilter !== 'all' && e.status !== statusFilter) return false;
    if (selectedDay && !isSameDay(parseISO(e.due_date), selectedDay)) return false;
    if (!matchesTypeFilter(e, typeFilter)) return false;
    if (fyFilter !== 'all' && getFinancialYear(e.due_date) !== fyFilter) return false;
    if (search) {
      const q = search.toLowerCase();
      if (!e.client_name?.toLowerCase().includes(q) && !e.title.toLowerCase().includes(q)) return false;
    }
    return true;
  });

  // Earliest-due first; rows are then grouped per client below.
  const sortedEvents = sortByDue(filteredEvents);

  /* Group by client, expandable. Groups sort by earliest open (non-filed)
     due date so the client needing attention first sits on top. */
  const groups = useMemo(() => {
    const map = new Map<string, { key: string; clientId: string | null; clientName: string; events: ComplianceEvent[] }>();
    for (const e of sortedEvents) {
      const key = e.client_id || e.client_name || 'unknown';
      let g = map.get(key);
      if (!g) {
        g = { key, clientId: e.client_id || null, clientName: e.client_name || 'Unknown client', events: [] };
        map.set(key, g);
      }
      g.events.push(e);
    }
    return Array.from(map.values()).map(g => {
      const overdueN = g.events.filter(ev => ev.status === 'overdue').length;
      const dueN     = g.events.filter(ev => ev.status === 'due').length;
      const filedN   = g.events.filter(ev => ev.status === 'filed').length;
      const next     = g.events.find(ev => ev.status !== 'filed' && ev.status !== 'na');
      return { ...g, overdueN, dueN, filedN, nextDue: next?.due_date ?? null };
    }).sort((a, b) => {
      if (a.nextDue && b.nextDue) return a.nextDue < b.nextDue ? -1 : a.nextDue > b.nextDue ? 1 : 0;
      if (a.nextDue) return -1;
      if (b.nextDue) return 1;
      return a.clientName.localeCompare(b.clientName);
    });
  }, [sortedEvents]);

  /* Master-detail selection: default to the most urgent client (groups are
     sorted by earliest open due date, so groups[0] is the one to act on). */
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const sel = groups.find(g => g.key === selectedKey) ?? groups[0] ?? null;

  const overdue  = events.filter(e => e.status === 'overdue').length;
  const dueToday = events.filter(e => e.status === 'due').length;
  const upcoming = events.filter(e => e.status === 'upcoming').length;
  const filed    = events.filter(e => e.status === 'filed').length;

  const monthStart = startOfMonth(currentMonth);
  const monthEnd   = endOfMonth(currentMonth);
  const daysInMonth = eachDayOfInterval({ start: monthStart, end: monthEnd });

  return (
    <Shell>
      <PageHeader
        icon={<Calendar />}
        eyebrow="Compliance"
        title="Deadlines"
        subtitle="Statutory due dates, the tax calendar & government notices"
        actions={
          <Stack direction="row" gap={2} wrap>
            <Button variant="outline" size="sm" startIcon={<ListChecks />} onClick={() => setTriageOpen(true)}>
              Triage{triageCount > 0 ? ` (${triageCount})` : ''}
            </Button>
            <Button variant="outline" size="sm" onClick={() => generateAll.mutate()} loading={generateAll.isPending} startIcon={<RefreshCw />}>
              Generate Deadlines
            </Button>
          </Stack>
        }
      />

      <DeadlineTriageDialog open={triageOpen} onClose={() => setTriageOpen(false)} />

      <Tabs defaultValue="deadlines" variant="underline">
        <TabsList>
          <TabsTrigger value="deadlines">
            <Calendar style={{ width: 16, height: 16 }} />
            Deadlines
            {overdue > 0 && <Badge tone="destructive" size="sm">{overdue}</Badge>}
          </TabsTrigger>
          <TabsTrigger value="notices">
            <FileWarning style={{ width: 16, height: 16 }} />
            Notices
          </TabsTrigger>
        </TabsList>

        <TabsContent value="deadlines">
          <Stack gap={4}>
            {events.length > 0 && (
              <StatStrip items={[
                { icon: <AlertCircle />, value: overdue, label: 'Overdue', tone: overdue > 0 ? 'destructive' : 'muted', onClick: () => toggleStatus('overdue'), active: statusFilter === 'overdue', title: 'Filter to overdue' },
                { icon: <Clock />, value: dueToday, label: 'Due Today', tone: dueToday > 0 ? 'warning' : 'muted', onClick: () => toggleStatus('due'), active: statusFilter === 'due', title: 'Filter to due today' },
                { icon: <Calendar />, value: upcoming, label: 'Upcoming', tone: 'muted', onClick: () => toggleStatus('upcoming'), active: statusFilter === 'upcoming', title: 'Filter to upcoming' },
                { icon: <CheckCircle2 />, value: filed, label: 'Filed', tone: 'success', onClick: () => toggleStatus('filed'), active: statusFilter === 'filed', title: 'Filter to filed' },
              ]} />
            )}
            <CmdBar>
              <FilterMenu label="Status" value={statusFilter} onChange={setStatusFilter} options={COMPLIANCE_STATUS_FILTER_OPTIONS} />
              <FilterMenu label="Type" value={typeFilter} onChange={setTypeFilter} options={COMPLIANCE_TYPE_OPTIONS} />
              <FilterMenu
                label="Year"
                value={fyFilter}
                onChange={setFyFilter}
                options={availableFYs.map(fy => ({ value: fy, label: fy === 'all' ? 'All Years' : `FY ${fy}` }))}
              />
              <ToolbarSpacer />
              {selectedDay && (
                <DayChip type="button" onClick={() => setSelectedDay(null)} title="Clear day filter">
                  {format(selectedDay, 'd MMM yyyy')}
                  <X />
                </DayChip>
              )}
              <ResultCount>{filteredEvents.length} of {events.length}</ResultCount>
              <ViewToggle role="tablist" aria-label="View mode">
                <ViewBtn type="button" $active={view === 'all'} onClick={() => setView('all')} aria-selected={view === 'all'}>All</ViewBtn>
                <ViewBtn type="button" $active={view === 'list'} onClick={() => setView('list')} aria-selected={view === 'list'}>By client</ViewBtn>
                <ViewBtn type="button" $active={view === 'calendar'} onClick={() => setView('calendar')} aria-selected={view === 'calendar'}>
                  <Calendar />Calendar
                </ViewBtn>
              </ViewToggle>
            </CmdBar>

            {view === 'calendar' ? (
              <Card noPadding>
                <CalendarHeader>
                  <CalNav type="button" onClick={() => setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1))} aria-label="Previous month">
                    <ChevronLeft />
                  </CalNav>
                  <CalTitle>{format(currentMonth, 'MMMM yyyy')}</CalTitle>
                  <CalNav type="button" onClick={() => setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1))} aria-label="Next month">
                    <ChevronRight />
                  </CalNav>
                </CalendarHeader>
                <CalGrid>
                  {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => <CalDayLabel key={d}>{d}</CalDayLabel>)}
                </CalGrid>
                <CalGrid style={{ paddingTop: 0 }}>
                  {Array.from({ length: monthStart.getDay() }).map((_, i) => <div key={`empty-${i}`} />)}
                  {daysInMonth.map((day) => {
                    const dayEvents = filteredEvents.filter(e => isSameDay(parseISO(e.due_date), day));
                    const hasOverdue = dayEvents.some(e => e.status === 'overdue');
                    const hasDue = dayEvents.some(e => e.status === 'due');
                    const isToday = isSameDay(day, new Date());
                    const hasEvents = dayEvents.length > 0;
                    return (
                      <CalCell
                        key={day.toISOString()}
                        $hasOverdue={hasOverdue}
                        $hasDue={hasDue}
                        $isToday={isToday}
                        $clickable={hasEvents}
                        onClick={hasEvents ? () => { setSelectedDay(day); setView('list'); } : undefined}
                        role={hasEvents ? 'button' : undefined}
                        tabIndex={hasEvents ? 0 : undefined}
                        onKeyDown={hasEvents ? (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); setSelectedDay(day); setView('list'); } } : undefined}
                        title={hasEvents ? `${dayEvents.length} filing${dayEvents.length > 1 ? 's' : ''} on ${format(day, 'd MMM')}` : undefined}
                      >
                        <CalCellTitle style={isToday ? { color: 'var(--ledgr-primary)', fontWeight: 700 } : undefined}>
                          {format(day, 'd')}
                        </CalCellTitle>
                        {dayEvents.slice(0, 2).map(e => (
                          <CalEvent key={e.id} title={e.title}>{e.title.slice(0, 15)}</CalEvent>
                        ))}
                        {dayEvents.length > 2 && <CalMore>+{dayEvents.length - 2} more</CalMore>}
                      </CalCell>
                    );
                  })}
                </CalGrid>
              </Card>
            ) : isLoading ? (
              <Card>
                <Stack gap={2}>
                  {[1, 2, 3, 4, 5, 6].map(i => <Skeleton key={i} height={48} />)}
                </Stack>
              </Card>
            ) : isError ? (
              <Card>
                <QueryError error={error} onRetry={refetch} what="compliance deadlines" />
              </Card>
            ) : filteredEvents.length === 0 ? (
              <Card>
                <EmptyState
                  icon={<Calendar />}
                  title={events.length === 0 ? 'No compliance events' : 'No matches'}
                  description={events.length === 0
                    ? "Click 'Generate Deadlines' above to auto-create due dates from each client's compliance profile."
                    : 'No events match the selected filters.'}
                  action={(typeFilter !== 'all' || fyFilter !== 'all' || statusFilter !== 'all' || selectedDay) ? (
                    <Button variant="outline" size="sm" onClick={() => { setTypeFilter('all'); setFyFilter('all'); setStatusFilter('all'); setSelectedDay(null); }}>
                      Clear filters
                    </Button>
                  ) : undefined}
                />
              </Card>
            ) : view === 'all' ? (
              /* Firm-wide flat list across every client, grouped by urgency. */
              <AllShell>
                <AllHead>
                  <span />
                  <DeadlineTH>Client</DeadlineTH>
                  <DeadlineTH>Filing</DeadlineTH>
                  <DeadlineTH>Type</DeadlineTH>
                  <DeadlineTH>Due</DeadlineTH>
                  <span />
                  <span />
                </AllHead>
                {(() => {
                  const b = bucketByUrgency(sortedEvents);
                  return (
                    <>
                      {b.overdue.length > 0 && <><DLSectionLabel $tone="destructive"><AlertCircle />Overdue · {b.overdue.length}</DLSectionLabel>{b.overdue.map(e => <AllDeadlineRow key={e.id} e={e} />)}</>}
                      {b.dueToday.length > 0 && <><DLSectionLabel $tone="warning"><Clock />Due Today · {b.dueToday.length}</DLSectionLabel>{b.dueToday.map(e => <AllDeadlineRow key={e.id} e={e} />)}</>}
                      {b.upcoming.length > 0 && <><DLSectionLabel $tone="muted"><Calendar />Upcoming · {b.upcoming.length}</DLSectionLabel>{b.upcoming.map(e => <AllDeadlineRow key={e.id} e={e} />)}</>}
                      {b.closed.length > 0 && <><DLSectionLabel $tone="success"><CheckCircle2 />Filed · {b.closed.length}</DLSectionLabel>{b.closed.map(e => <AllDeadlineRow key={e.id} e={e} />)}</>}
                    </>
                  );
                })()}
              </AllShell>
            ) : (
              /* Master-detail: clients (sorted most-urgent first) on the left,
                 the selected client's deadlines on the right — the same layout
                 language as Documents, Billing → By Client and WhatsApp Hub. */
              <MDShell>
                <MDLeft>
                  <MDLeftTop>
                    <MDLeftTitle>Clients · {groups.length}</MDLeftTitle>
                    <MDSearchWrap>
                      <Search className="s" />
                      <Input
                        placeholder="Search client or filing…"
                        value={search}
                        onChange={e => setSearch(e.target.value)}
                        style={{ paddingLeft: 30, fontSize: 13 }}
                      />
                    </MDSearchWrap>
                  </MDLeftTop>
                  <MDList>
                    {groups.map(g => (
                      <MDRow key={g.key} $selected={g.key === sel?.key} onClick={() => setSelectedKey(g.key)}>
                        <MDAvatar>{g.clientName.charAt(0).toUpperCase()}</MDAvatar>
                        <MDRowInfo>
                          <MDRowName>{g.clientName}</MDRowName>
                          <MDRowMeta>
                            {g.events.length} deadline{g.events.length === 1 ? '' : 's'}
                            {g.nextDue ? ` · next ${format(parseISO(g.nextDue), 'd MMM')}` : ' · all filed'}
                          </MDRowMeta>
                        </MDRowInfo>
                        {g.overdueN > 0
                          ? <MDRowBadge $tone="destructive">{g.overdueN} overdue</MDRowBadge>
                          : g.dueN > 0
                            ? <MDRowBadge $tone="warning">{g.dueN} due</MDRowBadge>
                            : g.nextDue
                              ? <MDRowBadge $tone="muted">{g.events.length - g.filedN} open</MDRowBadge>
                              : <MDRowBadge $tone="success">✓ filed</MDRowBadge>}
                      </MDRow>
                    ))}
                  </MDList>
                </MDLeft>

                <MDRight>
                  {!sel ? (
                    <MDEmptyRight>
                      <EmptyState icon={<Calendar />} title="Select a client" description="Choose a client to see their filings and deadlines." />
                    </MDEmptyRight>
                  ) : (() => {
                    const overdue  = sel.events.filter(e => e.status === 'overdue');
                    const dueToday = sel.events.filter(e => e.status === 'due');
                    const upcoming = sel.events.filter(e => e.status !== 'overdue' && e.status !== 'due' && e.status !== 'filed' && e.status !== 'na');
                    const closed   = sel.events.filter(e => e.status === 'filed' || e.status === 'na');
                    const tableHead = (
                      <DeadlineTableHead>
                        <span />
                        <DeadlineTH>Filing</DeadlineTH>
                        <DeadlineTH>Type</DeadlineTH>
                        <DeadlineTH>Due</DeadlineTH>
                        <span />
                        <span />
                      </DeadlineTableHead>
                    );
                    return (
                      <Tabs value={dlView} onValueChange={setDlView} variant="underline">
                        <MDRightHeader>
                          <Stack direction="row" align="center" justify="between" gap={3}>
                            <div style={{ minWidth: 0 }}>
                              <MDRightTitle>{sel.clientName}</MDRightTitle>
                              <MDStatRow style={{ marginTop: 6 }}>
                                {sel.overdueN > 0 && <MDStatPill $tone="destructive"><AlertCircle /> {sel.overdueN} overdue</MDStatPill>}
                                {sel.dueN > 0 && <MDStatPill $tone="warning"><Clock /> {sel.dueN} due today</MDStatPill>}
                                <MDStatPill $tone="muted"><Calendar /> {upcoming.length} upcoming</MDStatPill>
                                <MDStatPill $tone="success"><CheckCircle2 /> {sel.filedN} filed</MDStatPill>
                              </MDStatRow>
                            </div>
                            {sel.clientId && (
                              <Button as={Link} to={`/clients/${sel.clientId}`} size="sm" variant="outline" startIcon={<ExternalLink />}>
                                Open Client
                              </Button>
                            )}
                          </Stack>
                          <div style={{ marginTop: 12 }}>
                            <TabsList>
                              <TabsTrigger value="all">All <Badge tone="neutral" size="sm">{sel.events.length}</Badge></TabsTrigger>
                              <TabsTrigger value="overdue">Overdue {overdue.length > 0 && <Badge tone="destructive" size="sm">{overdue.length}</Badge>}</TabsTrigger>
                              <TabsTrigger value="due">Due today {dueToday.length > 0 && <Badge tone="warning" size="sm">{dueToday.length}</Badge>}</TabsTrigger>
                              <TabsTrigger value="upcoming">Upcoming {upcoming.length > 0 && <Badge tone="neutral" size="sm">{upcoming.length}</Badge>}</TabsTrigger>
                              <TabsTrigger value="filed">Filed {closed.length > 0 && <Badge tone="success" size="sm">{closed.length}</Badge>}</TabsTrigger>
                            </TabsList>
                          </div>
                        </MDRightHeader>

                        <DeadlineBody>
                          <TabsContent value="all">
                            {tableHead}
                            {overdue.length > 0 && <><DLSectionLabel $tone="destructive"><AlertCircle />Overdue · {overdue.length}</DLSectionLabel>{overdue.map(e => <DeadlineRowEl key={e.id} e={e} />)}</>}
                            {dueToday.length > 0 && <><DLSectionLabel $tone="warning"><Clock />Due Today · {dueToday.length}</DLSectionLabel>{dueToday.map(e => <DeadlineRowEl key={e.id} e={e} />)}</>}
                            {upcoming.length > 0 && <><DLSectionLabel $tone="muted"><Calendar />Upcoming · {upcoming.length}</DLSectionLabel>{upcoming.map(e => <DeadlineRowEl key={e.id} e={e} />)}</>}
                            {closed.length > 0 && <><DLSectionLabel $tone="success"><CheckCircle2 />Filed · {closed.length}</DLSectionLabel>{closed.map(e => <DeadlineRowEl key={e.id} e={e} />)}</>}
                          </TabsContent>
                          <TabsContent value="overdue">
                            {tableHead}
                            {overdue.length > 0 ? overdue.map(e => <DeadlineRowEl key={e.id} e={e} />) : <DLEmpty>Nothing overdue for this client.</DLEmpty>}
                          </TabsContent>
                          <TabsContent value="due">
                            {tableHead}
                            {dueToday.length > 0 ? dueToday.map(e => <DeadlineRowEl key={e.id} e={e} />) : <DLEmpty>Nothing due today.</DLEmpty>}
                          </TabsContent>
                          <TabsContent value="upcoming">
                            {tableHead}
                            {upcoming.length > 0 ? upcoming.map(e => <DeadlineRowEl key={e.id} e={e} />) : <DLEmpty>No upcoming deadlines.</DLEmpty>}
                          </TabsContent>
                          <TabsContent value="filed">
                            {tableHead}
                            {closed.length > 0 ? closed.map(e => <DeadlineRowEl key={e.id} e={e} />) : <DLEmpty>Nothing filed yet.</DLEmpty>}
                          </TabsContent>
                        </DeadlineBody>
                      </Tabs>
                    );
                  })()}
                </MDRight>
              </MDShell>
            )}

            <Disclaimer>
              Filing status (GST, TDS, ITR, ROC) is managed in the <Link to="/filing" style={{ color: 'var(--ledgr-primary)', fontWeight: 600 }}>Filing Hub</Link> — this calendar is a read-only view; use “Manage in Filing” on any row to update it.
            </Disclaimer>
            <Disclaimer>
              Due dates are indicative. Always verify against official GST/MCA/Income-Tax portals; the government revises and extends dates.
            </Disclaimer>
          </Stack>
        </TabsContent>

        <TabsContent value="notices">
          <NoticesTab />
        </TabsContent>
      </Tabs>
    </Shell>
  );
}

/* ── Notices tab ────────────────────────────────────────────────────── */

interface Notice {
  id: string;
  client_id: string;
  client_name: string;
  notice_type: string;
  authority: string;
  notice_date: string;
  response_due: string | null;
  status: string;
  reference_no: string | null;
  subject: string;
  notes: string | null;
  created_at: string;
}

const NOTICE_TONE_MAP: Record<string, 'destructive' | 'warning' | 'info' | 'success'> = {
  open:         'destructive',
  in_progress:  'warning',
  responded:    'info',
  closed:       'success',
};

function NoticesTab() {
  const queryClient = useQueryClient();
  const [showAdd, setShowAdd] = useState(false);
  const [statusFilter, setStatusFilter] = useState('all');

  const { data: notices = [], isLoading } = useQuery<Notice[]>({
    queryKey: ['notices', statusFilter],
    queryFn: () => api.get(`/compliance/notices${statusFilter !== 'all' ? `?status=${statusFilter}` : ''}`),
  });

  const filtered = statusFilter === 'all' ? notices : notices.filter(n => n.status === statusFilter);

  return (
    <Stack gap={4}>
      <CmdBar>
        <FilterMenu label="Status" value={statusFilter} onChange={setStatusFilter} options={NOTICE_STATUS_OPTIONS} />
        <ToolbarSpacer />
        <ResultCount>{filtered.length} notices</ResultCount>
        <Button size="sm" startIcon={<Plus />} onClick={() => setShowAdd(true)}>Log Notice</Button>
      </CmdBar>

      <Card>
        {isLoading ? (
          <Stack gap={2}>{[1, 2, 3, 4].map(i => <Skeleton key={i} height={64} />)}</Stack>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={<AlertTriangle />}
            title="No notices logged"
            description="Track government notices, scrutiny cases, and demand orders here."
            action={<Button size="sm" variant="outline" startIcon={<Plus />} onClick={() => setShowAdd(true)}>Log First Notice</Button>}
          />
        ) : (
          <Stack gap={0}>
            {filtered.map(n => (
              <NoticeRow key={n.id} notice={n} onUpdate={() => queryClient.invalidateQueries({ queryKey: ['notices'] })} />
            ))}
          </Stack>
        )}
      </Card>

      <AddNoticeDialog open={showAdd} onClose={() => setShowAdd(false)} onSaved={() => { queryClient.invalidateQueries({ queryKey: ['notices'] }); setShowAdd(false); }} />
    </Stack>
  );
}

const NoticeRowRoot = styled.div<{ $overdue: boolean }>`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  padding: ${({ theme }) => `${theme.spacing[3]} ${theme.spacing[1]}`};
  border-bottom: 1px solid ${({ theme }) => theme.color.border};
  background: ${({ theme, $overdue }) => $overdue ? theme.color.destructive + '08' : 'transparent'};

  &:last-child { border-bottom: none; }
`;

function NoticeRow({ notice, onUpdate }: { notice: Notice; onUpdate: () => void }) {
  const isOverdue = !!(notice.response_due && new Date(notice.response_due) < new Date() && notice.status !== 'closed');
  const updateStatus = useMutation({
    mutationFn: (status: string) => api.patch(`/compliance/notices/${notice.id}`, { status }),
    onSuccess: onUpdate,
  });

  return (
    <NoticeRowRoot $overdue={isOverdue}>
      <Stack gap={1} style={{ flex: 1 }}>
        <ListHeader>
          <ListTitle>{notice.subject || `${notice.notice_type} Notice`}</ListTitle>
          <Badge tone={NOTICE_TONE_MAP[notice.status] ?? 'neutral'} size="sm" dot>
            {notice.status.replace('_', ' ')}
          </Badge>
          <FyChip>{notice.notice_type}</FyChip>
          {isOverdue && <Badge tone="destructive" size="sm">OVERDUE</Badge>}
        </ListHeader>
        <ListSub>
          {notice.client_name} · {notice.authority}
          {notice.reference_no && ` · Ref: ${notice.reference_no}`}
        </ListSub>
        <ListSub>
          Received: {notice.notice_date}
          {notice.response_due && ` · Due: ${notice.response_due}`}
        </ListSub>
      </Stack>
      {notice.status !== 'closed' && (
        <Stack direction="row" gap={1} style={{ marginLeft: 16 }}>
          {notice.status === 'open' && (
            <Button size="sm" variant="ghost" onClick={() => updateStatus.mutate('in_progress')}>Start</Button>
          )}
          {notice.status === 'in_progress' && (
            <Button size="sm" variant="ghost" onClick={() => updateStatus.mutate('responded')}>Mark Responded</Button>
          )}
          {notice.status === 'responded' && (
            <Button size="sm" variant="ghost" onClick={() => updateStatus.mutate('closed')}>Close</Button>
          )}
        </Stack>
      )}
    </NoticeRowRoot>
  );
}

function AddNoticeDialog({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: () => void }) {
  const { data: clients = [] } = useQuery<Array<{ id: string; name: string }>>({
    queryKey: ['clients-simple'],
    queryFn: () => api.get('/clients?search='),
  });

  const [form, setForm] = useState({
    client_id: '', notice_type: 'GST', authority: '',
    notice_date: format(new Date(), 'yyyy-MM-dd'),
    response_due: '', reference_no: '', subject: '', notes: '',
  });

  const mutation = useMutation({
    mutationFn: (data: typeof form) => api.post('/compliance/notices', {
      ...data,
      response_due: data.response_due || null,
      reference_no: data.reference_no || null,
      notes: data.notes || null,
    }),
    onSuccess: onSaved,
  });

  // Optional AI shortcut: paste the notice text and let AI prefill the form.
  const [rawText, setRawText] = useState('');
  const parseMutation = useMutation({
    mutationFn: () => api.post<{
      notice_type: string; authority: string; reference_no: string | null;
      response_due: string | null; subject: string; summary: string;
    }>('/compliance/notices/parse', { raw_text: rawText, client_id: form.client_id || undefined }),
    onSuccess: (d) => {
      setForm(f => ({
        ...f,
        notice_type: NOTICE_TYPES.includes(d.notice_type) ? d.notice_type : f.notice_type,
        authority: d.authority || f.authority,
        reference_no: d.reference_no || f.reference_no,
        response_due: d.response_due || f.response_due,
        subject: d.subject || f.subject,
        notes: d.summary || f.notes,
      }));
      toast.success('Notice parsed — review the details below');
    },
    onError: (e: unknown) => toast.error((e as Error)?.message || 'Could not parse notice'),
  });

  const set = (k: keyof typeof form, v: string) => setForm(f => ({ ...f, [k]: v }));

  return (
    <Dialog open={open} onOpenChange={onClose} title="Log Government Notice" size="md">
      <form onSubmit={e => { e.preventDefault(); mutation.mutate(form); }}>
        <Stack gap={4}>
          <div style={{
            border: '1px dashed var(--ledgr-border)', background: 'var(--ledgr-muted)',
            borderRadius: 10, padding: 12, display: 'flex', flexDirection: 'column', gap: 8,
          }}>
            <span style={{ fontSize: 12, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6 }}>
              <Sparkles size={13} /> Paste the notice &amp; let AI fill the form (optional)
            </span>
            <Textarea
              value={rawText}
              onChange={e => setRawText(e.target.value)}
              placeholder="Paste the notice contents here…"
              rows={4}
            />
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <span style={{ fontSize: 11, color: 'var(--ledgr-muted-foreground)' }}>
                Uses AI · review everything before saving.
              </span>
              <Button
                type="button" variant="outline" size="sm" startIcon={<Sparkles size={14} />}
                disabled={!rawText.trim()} loading={parseMutation.isPending}
                onClick={() => parseMutation.mutate()}
              >
                Parse with AI
              </Button>
            </div>
          </div>

          <FormGrid>
            <FormFull>
              <Stack gap={1}>
                <Label required>Client</Label>
                <Select
                  value={form.client_id}
                  onChange={(v) => set('client_id', v)}
                  options={clients.map(c => ({ value: c.id, label: c.name }))}
                  placeholder="Select client"
                />
              </Stack>
            </FormFull>

            <Stack gap={1}>
              <Label>Notice Type</Label>
              <Select
                value={form.notice_type}
                onChange={(v) => set('notice_type', v)}
                options={NOTICE_TYPES.map(t => ({ value: t, label: t }))}
              />
            </Stack>

            <Stack gap={1}>
              <Label>Authority / Dept</Label>
              <Input value={form.authority} onChange={e => set('authority', e.target.value)} placeholder="e.g. CGST Mumbai" />
            </Stack>

            <Stack gap={1}>
              <Label>Notice Date</Label>
              <DatePicker value={form.notice_date} onChange={(v) => set('notice_date', v)} aria-label="Notice date" />
            </Stack>

            <Stack gap={1}>
              <Label>Response Due</Label>
              <DatePicker value={form.response_due} onChange={(v) => set('response_due', v)} aria-label="Response due date" />
            </Stack>
          </FormGrid>

          <Stack gap={1}>
            <Label>Subject / Description</Label>
            <Input value={form.subject} onChange={e => set('subject', e.target.value)} placeholder="Brief description of the notice" />
          </Stack>

          <Stack gap={1}>
            <Label>Reference / DIN No.</Label>
            <Input value={form.reference_no} onChange={e => set('reference_no', e.target.value)} placeholder="Notice reference number" style={{ fontFamily: 'monospace' }} />
          </Stack>

          <Stack gap={1}>
            <Label>Internal Notes</Label>
            <Textarea value={form.notes} onChange={e => set('notes', e.target.value)} placeholder="Action taken, status, team notes…" rows={3} />
          </Stack>

          <Stack direction="row" justify="end" gap={2}>
            <Button type="button" variant="outline" size="sm" onClick={onClose}>Cancel</Button>
            <Button type="submit" size="sm" loading={mutation.isPending} disabled={!form.client_id}>Log Notice</Button>
          </Stack>
        </Stack>
      </form>
    </Dialog>
  );
}
