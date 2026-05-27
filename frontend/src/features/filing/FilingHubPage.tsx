/**
 * GST Filing Hub — fully migrated to @ledgr/ui. No Tailwind, no shadcn.
 * One row per client per period. Status flow:
 *   pending_data → data_requested → data_received → data_verified → filing_in_progress → filed
 */
import { useState, useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import styled, { keyframes, css } from 'styled-components';
import {
  Button, Input, Label, Textarea,
  Select, Dialog, Tooltip, Checkbox,
  SegmentedControl, EmptyState, Skeleton, Stack, Badge,
  PageHeader,
} from '@ledgr/ui';
import {
  FileText, Phone, MessageSquare, ExternalLink, Search,
  CheckCircle2, RefreshCw, AlertCircle,
  Zap, BarChart3, Plus, Send, Clock,
} from 'lucide-react';
import { api } from '@/api/client';
import type { GSTFilingCycle, FilingSummary } from '@/types';

const GST_PORTAL_URL = 'https://www.gst.gov.in/';

/* ── Constants ──────────────────────────────────────────────────────── */

type FilingStatusTone = 'neutral' | 'warning' | 'info' | 'primary' | 'accent' | 'success';
type DocStatusTone    = 'destructive' | 'warning' | 'success';

const STATUS_CONFIG: Record<string, { label: string; tone: FilingStatusTone }> = {
  pending_data:       { label: 'Pending Data',  tone: 'neutral' },
  data_requested:     { label: 'Requested',     tone: 'warning' },
  data_received:      { label: 'Data Received', tone: 'info' },
  data_verified:      { label: 'Verified',      tone: 'primary' },
  filing_in_progress: { label: 'Filing…',      tone: 'accent' },
  filed:              { label: 'Filed ✓',       tone: 'success' },
};

const DOC_STATUS_CONFIG: Record<string, { label: string; tone: DocStatusTone }> = {
  not_received:       { label: 'Not Received',  tone: 'destructive' },
  partially_received: { label: 'Partial',       tone: 'warning' },
  received:           { label: 'Received ✓',   tone: 'success' },
};

const PRIORITY_TONE: Record<string, 'destructive' | 'warning' | 'success'> = {
  high: 'destructive', medium: 'warning', low: 'success',
};

const PRIORITY_LABEL: Record<string, string> = {
  high: 'High', medium: 'Medium', low: 'Low',
};

function currentMonthPeriod() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
function currentQuarterPeriod() {
  const m = new Date().getMonth();
  const q = Math.floor(m / 3) + 1;
  return `${new Date().getFullYear()}-Q${q}`;
}
function currentFYPeriod() {
  const y = new Date().getFullYear();
  const m = new Date().getMonth();
  return m >= 3 ? `${y}-${y + 1 - 2000}` : `${y - 1}-${y - 2000}`;
}

/* ── Styled atoms ───────────────────────────────────────────────────── */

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

const StatGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: ${({ theme }) => theme.spacing[3]};

  @media (min-width: ${({ theme }) => theme.breakpoint.sm}) { grid-template-columns: repeat(4, 1fr); }
  @media (min-width: ${({ theme }) => theme.breakpoint.lg}) { grid-template-columns: repeat(7, 1fr); }
`;

const StatBox = styled.div`
  background: ${({ theme }) => theme.color.card};
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radii.lg};
  padding: ${({ theme }) => `${theme.spacing[2]} ${theme.spacing[4]}`};
  display: flex;
  flex-direction: column;
  gap: 4px;
`;

const StatLabel = styled.p`
  margin: 0;
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  font-weight: ${({ theme }) => theme.typography.fontWeight.medium};
  color: ${({ theme }) => theme.color.mutedForeground};
`;

const StatValue = styled.p<{ $tone: 'neutral' | 'muted' | 'warning' | 'info' | 'primary' | 'accent' | 'success' }>`
  margin: 0;
  font-family: ${({ theme }) => theme.typography.fontFamily.serif};
  font-size: ${({ theme }) => theme.typography.fontSize['2xl']};
  font-weight: ${({ theme }) => theme.typography.fontWeight.bold};
  font-variant-numeric: tabular-nums;
  color: ${({ theme, $tone }) => ({
    neutral: theme.color.foreground,
    muted:   theme.color.mutedForeground,
    warning: theme.color.warning,
    info:    theme.color.info,
    primary: theme.color.primary,
    accent:  theme.color.accent,
    success: theme.color.success,
  }[$tone])};
`;

const Toolbar = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[3]};
  flex-wrap: wrap;
`;

const SearchWrap = styled.div`
  position: relative;
  flex: 1;
  min-width: 12rem;
`;

const SearchIcon = styled(Search)`
  position: absolute;
  left: 12px;
  top: 50%;
  transform: translateY(-50%);
  width: 14px;
  height: 14px;
  color: ${({ theme }) => theme.color.mutedForeground};
  pointer-events: none;
`;

const SelectedBar = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[2]};
  margin-left: auto;
`;

const TableShell = styled.div`
  background: ${({ theme }) => theme.color.card};
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radii.lg};
  overflow: hidden;
`;

const TableScroll = styled.div`
  overflow-x: auto;
`;

const COLS = '32px 2fr 80px 140px 160px 110px 180px';

const TableHeader = styled.div`
  display: grid;
  grid-template-columns: ${COLS};
  gap: ${({ theme }) => theme.spacing[2]};
  padding: ${({ theme }) => `${theme.spacing[2]} ${theme.spacing[4]}`};
  background: ${({ theme }) => theme.color.muted + '80'};
  border-bottom: 1px solid ${({ theme }) => theme.color.border};
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
  text-transform: uppercase;
  letter-spacing: ${({ theme }) => theme.typography.letterSpacing.wide};
  color: ${({ theme }) => theme.color.mutedForeground};
  min-width: 860px;
`;

const TableRow = styled.div<{ $selected: boolean }>`
  display: grid;
  grid-template-columns: ${COLS};
  gap: ${({ theme }) => theme.spacing[2]};
  padding: ${({ theme }) => `${theme.spacing[3]} ${theme.spacing[4]}`};
  align-items: center;
  border-top: 1px solid ${({ theme }) => theme.color.border};
  background: ${({ theme, $selected }) => $selected ? theme.color.primary + '0A' : 'transparent'};
  min-width: 860px;
  transition: background-color ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};

  &:hover { background: ${({ theme, $selected }) => $selected ? theme.color.primary + '15' : theme.color.muted + '40'}; }
`;

const ClientName = styled.p`
  margin: 0;
  font-size: ${({ theme }) => theme.typography.fontSize.base};
  font-weight: ${({ theme }) => theme.typography.fontWeight.medium};
  line-height: 1.2;
`;

const Mobile = styled.p`
  margin: 2px 0 0;
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  color: ${({ theme }) => theme.color.mutedForeground};
  display: inline-flex;
  align-items: center;
  gap: 4px;
  & svg { width: 12px; height: 12px; }
`;

const ReturnType = styled.span`
  font-size: 10px;
  font-family: ${({ theme }) => theme.typography.fontFamily.mono};
  color: ${({ theme }) => theme.color.mutedForeground};
  background: ${({ theme }) => theme.color.muted};
  padding: 1px 4px;
  border-radius: ${({ theme }) => theme.radii.sm};
`;

const Reminders = styled.div<{ $heavy: boolean }>`
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  color: ${({ theme, $heavy }) => $heavy ? theme.color.destructive : theme.color.mutedForeground};
  display: inline-flex;
  align-items: center;
  gap: 4px;
  & svg { width: 12px; height: 12px; }
`;

const ActionsCell = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
`;

const ActionBtn = styled.button<{ $tone: 'primary' | 'success' | 'warning' }>`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 6px;
  border-radius: ${({ theme }) => theme.radii.sm};
  color: ${({ theme }) => theme.color.mutedForeground};
  background: transparent;
  border: none;
  cursor: pointer;
  transition: all ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};

  ${({ theme, $tone }) => ({
    primary: css`&:hover { color: ${theme.color.primary}; background: ${theme.color.primary + '15'}; }`,
    success: css`&:hover { color: ${theme.color.success}; background: ${theme.color.success + '15'}; }`,
    warning: css`&:hover { color: ${theme.color.warning}; background: ${theme.color.warning + '15'}; }`,
  }[$tone])}

  &:focus-visible { outline: 2px solid ${({ theme }) => theme.color.ring}; outline-offset: 2px; }
  & svg { width: 16px; height: 16px; }
`;

const DoneIndicator = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 11px;
  font-weight: ${({ theme }) => theme.typography.fontWeight.medium};
  color: ${({ theme }) => theme.color.success};
  & svg { width: 14px; height: 14px; }
`;

const FooterRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: ${({ theme }) => `${theme.spacing[2]} ${theme.spacing[4]}`};
  border-top: 1px solid ${({ theme }) => theme.color.border};
  background: ${({ theme }) => theme.color.muted + '60'};
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  color: ${({ theme }) => theme.color.mutedForeground};

  & .pct { color: ${({ theme }) => theme.color.success}; font-weight: ${({ theme }) => theme.typography.fontWeight.medium}; }
`;

const SuccessBanner = styled.div`
  border-radius: ${({ theme }) => theme.radii.lg};
  background: ${({ theme }) => theme.color.success + '15'};
  border: 1px solid ${({ theme }) => theme.color.success + '40'};
  padding: ${({ theme }) => theme.spacing[4]};
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  & svg { width: 32px; height: 32px; color: ${({ theme }) => theme.color.success}; }
  & strong { color: ${({ theme }) => theme.color.success}; }
  & p { margin: 0; font-size: ${({ theme }) => theme.typography.fontSize.xs}; color: ${({ theme }) => theme.color.success}; }
`;

const InfoNote = styled.div`
  background: ${({ theme }) => theme.color.info + '0F'};
  border: 1px solid ${({ theme }) => theme.color.info + '33'};
  border-radius: ${({ theme }) => theme.radii.lg};
  padding: ${({ theme }) => theme.spacing[3]};
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  color: ${({ theme }) => theme.color.info};
`;

const SelectedClientsBox = styled.div`
  background: ${({ theme }) => theme.color.success + '08'};
  border: 1px solid ${({ theme }) => theme.color.success + '40'};
  border-radius: ${({ theme }) => theme.radii.lg};
  padding: ${({ theme }) => theme.spacing[3]};
  display: flex;
  flex-direction: column;
  gap: 6px;
`;

const ChipList = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  max-height: 5rem;
  overflow-y: auto;
`;

const ContactCard = styled.div`
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radii.lg};
  padding: ${({ theme }) => theme.spacing[3]};
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing[2]};
`;

const MsgPreview = styled.pre`
  margin: 0;
  font-family: ${({ theme }) => theme.typography.fontFamily.sans};
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  color: ${({ theme }) => theme.color.mutedForeground};
  white-space: pre-wrap;
  background: ${({ theme }) => theme.color.muted + '60'};
  border-radius: ${({ theme }) => theme.radii.md};
  padding: ${({ theme }) => theme.spacing[2]};
  max-height: 7rem;
  overflow-y: auto;
`;

const WhatsAppBtn = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  background: ${({ theme }) => theme.color.success};
  color: ${({ theme }) => theme.color.successForeground};
  padding: ${({ theme }) => `${theme.spacing[1]} ${theme.spacing[3]}`};
  border-radius: ${({ theme }) => theme.radii.md};
  border: none;
  cursor: pointer;
  & svg { width: 14px; height: 14px; }
  &:hover { filter: brightness(0.95); }
`;

const spin = keyframes`from { transform: rotate(0deg); } to { transform: rotate(360deg); }`;

const Spinner = styled.span`
  display: inline-block;
  width: 14px;
  height: 14px;
  border: 2px solid currentColor;
  border-right-color: transparent;
  border-radius: 50%;
  animation: ${spin} 0.6s linear infinite;
`;

/* ── Main Page ──────────────────────────────────────────────────────── */

export function FilingHubPage() {
  const queryClient = useQueryClient();

  const [activeFreq, setActiveFreq] = useState<'monthly' | 'quarterly' | 'annually'>('monthly');
  const [period, setPeriod] = useState(currentMonthPeriod());
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [showGenerate, setShowGenerate] = useState(false);
  const [showBulkReminder, setShowBulkReminder] = useState(false);

  const switchFreq = (f: 'monthly' | 'quarterly' | 'annually') => {
    setActiveFreq(f);
    setSelected(new Set());
    if (f === 'monthly') setPeriod(currentMonthPeriod());
    else if (f === 'quarterly') setPeriod(currentQuarterPeriod());
    else setPeriod(currentFYPeriod());
  };

  const { data: cycles = [], isLoading } = useQuery<GSTFilingCycle[]>({
    queryKey: ['gst-filing', period, activeFreq],
    queryFn: () => api.get(`/gst-filing?period=${period}&frequency=${activeFreq}`),
  });

  const { data: summary } = useQuery<FilingSummary>({
    queryKey: ['gst-filing-summary', period],
    queryFn: () => api.get(`/gst-filing/summary?period=${period}`),
  });

  const filtered = useMemo(() => {
    return cycles.filter(c => {
      if (search && !c.client_name?.toLowerCase().includes(search.toLowerCase())) return false;
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      if (priorityFilter !== 'all' && c.client_priority !== priorityFilter) return false;
      return true;
    });
  }, [cycles, search, statusFilter, priorityFilter]);

  const updateCycle = useMutation({
    mutationFn: ({ id, status, doc_status }: { id: string; status?: string; doc_status?: string }) =>
      api.patch(`/gst-filing/${id}`, { status, doc_status }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['gst-filing'] });
      queryClient.invalidateQueries({ queryKey: ['gst-filing-summary'] });
    },
  });

  const openPortal = useMutation({
    mutationFn: (cycleId: string) => api.post(`/gst-filing/${cycleId}/open-portal`, {}),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['gst-filing'] });
      queryClient.invalidateQueries({ queryKey: ['gst-filing-summary'] });
      window.open(GST_PORTAL_URL, '_blank');
    },
  });

  const allSelected = filtered.length > 0 && filtered.every(c => selected.has(c.id));
  const toggleAll = () => {
    if (allSelected) setSelected(new Set());
    else setSelected(new Set(filtered.map(c => c.id)));
  };
  const toggleOne = (id: string) => {
    const s = new Set(selected);
    if (s.has(id)) s.delete(id);
    else s.add(id);
    setSelected(s);
  };

  const selectedCycles = filtered.filter(c => selected.has(c.id));

  return (
    <Shell>
      <PageHeader
        icon={<BarChart3 />}
        eyebrow="GST Compliance"
        title="Filing Hub"
        subtitle="Track data collection, filing status, and bulk communications for all GST clients."
        actions={<Button startIcon={<Plus />} onClick={() => setShowGenerate(true)}>Generate Cycles</Button>}
      />

      {summary && (
        <StatGrid>
          <StatBox><StatLabel>Total</StatLabel><StatValue $tone="neutral">{summary.total}</StatValue></StatBox>
          <StatBox><StatLabel>Pending Data</StatLabel><StatValue $tone="muted">{summary.pending_data}</StatValue></StatBox>
          <StatBox><StatLabel>Requested</StatLabel><StatValue $tone="warning">{summary.data_requested}</StatValue></StatBox>
          <StatBox><StatLabel>Received</StatLabel><StatValue $tone="info">{summary.data_received}</StatValue></StatBox>
          <StatBox><StatLabel>Verified</StatLabel><StatValue $tone="primary">{summary.data_verified}</StatValue></StatBox>
          <StatBox><StatLabel>In Progress</StatLabel><StatValue $tone="accent">{summary.filing_in_progress}</StatValue></StatBox>
          <StatBox><StatLabel>Filed ✓</StatLabel><StatValue $tone="success">{summary.filed}</StatValue></StatBox>
        </StatGrid>
      )}

      <Toolbar>
        <SegmentedControl
          value={activeFreq}
          onChange={(v) => switchFreq(v as typeof activeFreq)}
          aria-label="Filing frequency"
          options={[
            { value: 'monthly',   label: 'Monthly' },
            { value: 'quarterly', label: 'Quarterly' },
            { value: 'annually',  label: 'Annually' },
          ]}
        />
        <Stack direction="row" align="center" gap={2}>
          <Label style={{ fontSize: 11, color: 'var(--ledgr-muted)' }}>Period</Label>
          <div style={{ width: 128 }}>
            <Input value={period} onChange={e => setPeriod(e.target.value)} placeholder="2026-01" />
          </div>
        </Stack>
      </Toolbar>

      <Toolbar>
        <SearchWrap>
          <SearchIcon aria-hidden="true" />
          <Input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search client…"
            style={{ paddingLeft: 36 }}
            aria-label="Search clients"
          />
        </SearchWrap>
        <div style={{ width: 160 }}>
          <Select
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { value: 'all', label: 'All statuses' },
              ...Object.entries(STATUS_CONFIG).map(([k, v]) => ({ value: k, label: v.label })),
            ]}
            aria-label="Filing status filter"
          />
        </div>
        <div style={{ width: 144 }}>
          <Select
            value={priorityFilter}
            onChange={setPriorityFilter}
            options={[
              { value: 'all',    label: 'All priority' },
              { value: 'high',   label: 'High' },
              { value: 'medium', label: 'Medium' },
              { value: 'low',    label: 'Low' },
            ]}
            aria-label="Priority filter"
          />
        </div>

        {selected.size > 0 && (
          <SelectedBar>
            <span style={{ fontSize: 12, color: 'var(--ledgr-muted)' }}>{selected.size} selected</span>
            <Button size="sm" variant="outline" startIcon={<Send />} onClick={() => setShowBulkReminder(true)}>
              Bulk Reminder
            </Button>
          </SelectedBar>
        )}
      </Toolbar>

      <TableShell>
        <TableScroll>
          <TableHeader>
            <Checkbox checked={allSelected} onChange={toggleAll} aria-label="Select all visible cycles" size="sm" />
            <div>Client</div>
            <div>Priority</div>
            <div>Doc Status</div>
            <div>Filing Status</div>
            <div>Reminders</div>
            <div>Actions</div>
          </TableHeader>

          {isLoading ? (
            <Stack gap={2} style={{ padding: 16 }}>{[1, 2, 3, 4, 5, 6].map(i => <Skeleton key={i} height={48} />)}</Stack>
          ) : filtered.length === 0 ? (
            <EmptyState
              icon={<FileText />}
              title={cycles.length === 0 ? `No filing cycles for ${period}` : 'No matches'}
              description={cycles.length === 0
                ? 'Click "Generate Cycles" to create one filing cycle per client whose GST frequency matches the selected period.'
                : 'Try adjusting your search or filters.'}
              action={cycles.length === 0
                ? <Button startIcon={<Plus />} onClick={() => setShowGenerate(true)}>Generate Cycles</Button>
                : undefined}
            />
          ) : (
            <div>
              {filtered.map(cycle => (
                <CycleRow
                  key={cycle.id}
                  cycle={cycle}
                  selected={selected.has(cycle.id)}
                  onToggle={() => toggleOne(cycle.id)}
                  onStatusChange={(status) => updateCycle.mutate({ id: cycle.id, status })}
                  onDocStatusChange={(doc_status) => updateCycle.mutate({ id: cycle.id, doc_status })}
                  onOpenPortal={() => openPortal.mutate(cycle.id)}
                />
              ))}
            </div>
          )}
        </TableScroll>

        {filtered.length > 0 && (
          <FooterRow>
            <span>{filtered.length} clients · {filtered.filter(c => c.status === 'filed').length} filed</span>
            <span className="pct">
              {Math.round((filtered.filter(c => c.status === 'filed').length / Math.max(filtered.length, 1)) * 100)}% complete
            </span>
          </FooterRow>
        )}
      </TableShell>

      <GenerateCyclesDialog
        open={showGenerate}
        defaultFreq={activeFreq}
        defaultPeriod={period}
        onClose={() => setShowGenerate(false)}
        onGenerated={() => {
          queryClient.invalidateQueries({ queryKey: ['gst-filing'] });
          queryClient.invalidateQueries({ queryKey: ['gst-filing-summary'] });
          setShowGenerate(false);
        }}
      />

      <BulkReminderDialog
        open={showBulkReminder}
        cycles={selectedCycles}
        onClose={() => setShowBulkReminder(false)}
        onSent={() => {
          queryClient.invalidateQueries({ queryKey: ['gst-filing'] });
          queryClient.invalidateQueries({ queryKey: ['gst-filing-summary'] });
          setShowBulkReminder(false);
          setSelected(new Set());
        }}
      />
    </Shell>
  );
}

/* ── Cycle Row ──────────────────────────────────────────────────────── */

function CycleRow({
  cycle, selected, onToggle, onStatusChange, onDocStatusChange, onOpenPortal,
}: {
  cycle: GSTFilingCycle;
  selected: boolean;
  onToggle: () => void;
  onStatusChange: (s: string) => void;
  onDocStatusChange: (s: string) => void;
  onOpenPortal: () => void;
}) {
  const nextStatus: Record<string, string> = {
    pending_data: 'data_requested',
    data_requested: 'data_received',
    data_received: 'data_verified',
    data_verified: 'filing_in_progress',
    filing_in_progress: 'filed',
    filed: 'filed',
  };

  return (
    <TableRow $selected={selected}>
      <Checkbox checked={selected} onChange={onToggle} aria-label={`Select ${cycle.client_name}`} size="sm" />

      <div style={{ minWidth: 0 }}>
        <ClientName>{cycle.client_name}</ClientName>
        {cycle.client_mobile && <Mobile><Phone />{cycle.client_mobile}</Mobile>}
        {cycle.return_type && <ReturnType>{cycle.return_type}</ReturnType>}
      </div>

      <div>
        <Badge tone={PRIORITY_TONE[cycle.client_priority] ?? 'neutral'} size="sm" dot>
          {PRIORITY_LABEL[cycle.client_priority] ?? cycle.client_priority}
        </Badge>
      </div>

      <div>
        <Select
          value={cycle.doc_status}
          onChange={onDocStatusChange}
          options={Object.entries(DOC_STATUS_CONFIG).map(([k, v]) => ({ value: k, label: v.label }))}
          aria-label="Document status"
          size="sm"
          fullWidth={false}
        />
      </div>

      <div>
        <Select
          value={cycle.status}
          onChange={onStatusChange}
          options={Object.entries(STATUS_CONFIG).map(([k, v]) => ({ value: k, label: v.label }))}
          aria-label="Filing status"
          size="sm"
          fullWidth={false}
        />
      </div>

      <Reminders $heavy={cycle.reminder_count >= 2}>
        {cycle.reminder_count > 0 ? (
          <>
            <MessageSquare /> {cycle.reminder_count}×
            {cycle.reminder_count >= 2 && <AlertCircle />}
          </>
        ) : (
          <span style={{ color: 'var(--ledgr-muted)', opacity: 0.5 }}>—</span>
        )}
      </Reminders>

      <ActionsCell>
        {cycle.status !== 'filed' && (
          <Tooltip content={`Advance to: ${STATUS_CONFIG[nextStatus[cycle.status]]?.label}`}>
            <ActionBtn $tone="primary" onClick={() => onStatusChange(nextStatus[cycle.status])} aria-label="Advance status">
              <CheckCircle2 />
            </ActionBtn>
          </Tooltip>
        )}
        {cycle.client_mobile && (
          <Tooltip content="Send WhatsApp reminder">
            <ActionBtn
              as="a"
              $tone="success"
              href={`https://wa.me/${cycle.client_mobile.replace(/[^0-9]/g, '')}?text=Dear+${encodeURIComponent(cycle.client_name || 'Client')}%2C+please+share+your+GST+documents+for+${encodeURIComponent(cycle.period)}.+Thank+you.`}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Send WhatsApp reminder"
            >
              <MessageSquare />
            </ActionBtn>
          </Tooltip>
        )}
        {['data_verified', 'filing_in_progress'].includes(cycle.status) && (
          <Tooltip content="Open GST Portal & mark In Progress">
            <ActionBtn $tone="warning" onClick={onOpenPortal} aria-label="Open GST portal">
              <ExternalLink />
            </ActionBtn>
          </Tooltip>
        )}
        {cycle.status === 'filed' && (
          <DoneIndicator><CheckCircle2 />Done</DoneIndicator>
        )}
      </ActionsCell>
    </TableRow>
  );
}

/* ── Generate Cycles Dialog ─────────────────────────────────────────── */

function GenerateCyclesDialog({
  open, defaultFreq, defaultPeriod, onClose, onGenerated,
}: {
  open: boolean;
  defaultFreq: string;
  defaultPeriod: string;
  onClose: () => void;
  onGenerated: () => void;
}) {
  const [form, setForm] = useState({
    period: defaultPeriod,
    frequency: defaultFreq,
    return_type: '',
  });
  const [result, setResult] = useState<{ count: number } | null>(null);

  const generate = useMutation({
    mutationFn: () => api.post<GSTFilingCycle[]>('/gst-filing/generate', {
      period: form.period,
      frequency: form.frequency,
      return_type: form.return_type || null,
    }),
    onSuccess: (data) => setResult({ count: data.length }),
  });

  return (
    <Dialog
      open={open}
      onOpenChange={onClose}
      title={<Stack direction="row" align="center" gap={2}><Zap style={{ width: 18, height: 18, color: 'var(--ledgr-primary)' }} />Generate Filing Cycles</Stack>}
      size="sm"
    >
      {result ? (
        <Stack gap={4}>
          <SuccessBanner>
            <CheckCircle2 />
            <strong>{result.count} cycles created / verified</strong>
            <p>Cycles already existing were skipped. New clients got fresh cycles.</p>
          </SuccessBanner>
          <Stack direction="row" justify="end" gap={2}>
            <Button variant="outline" onClick={onClose}>Close</Button>
            <Button onClick={onGenerated}>View Cycles</Button>
          </Stack>
        </Stack>
      ) : (
        <form onSubmit={e => { e.preventDefault(); generate.mutate(); }}>
          <Stack gap={4}>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--ledgr-muted)' }}>
              Creates one filing cycle per client whose <strong>GST Frequency</strong> matches the selected frequency.
              Existing cycles for the same period are skipped (idempotent).
            </p>
            <Stack gap={1}>
              <Label>Frequency</Label>
              <Select
                value={form.frequency}
                onChange={(v) => setForm({ ...form, frequency: v })}
                options={[
                  { value: 'monthly',   label: 'Monthly (e.g. GSTR-3B)' },
                  { value: 'quarterly', label: 'Quarterly (e.g. GSTR-1)' },
                  { value: 'annually',  label: 'Annually (e.g. GSTR-9)' },
                ]}
              />
            </Stack>
            <Stack gap={1}>
              <Label>Period</Label>
              <Input value={form.period} onChange={e => setForm({ ...form, period: e.target.value })} placeholder="2026-01 / 2026-Q1 / 2025-26" />
              <p style={{ margin: 0, fontSize: 11, color: 'var(--ledgr-muted)' }}>Monthly: 2026-01 · Quarterly: 2026-Q2 · Annual: 2025-26</p>
            </Stack>
            <Stack gap={1}>
              <Label>Return Type (optional)</Label>
              <Input value={form.return_type} onChange={e => setForm({ ...form, return_type: e.target.value })} placeholder="GSTR-3B, GSTR-1, GSTR-9…" />
            </Stack>
            <Stack direction="row" justify="end" gap={2}>
              <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
              <Button type="submit" loading={generate.isPending} startIcon={generate.isPending ? <Spinner /> : undefined}>
                Generate
              </Button>
            </Stack>
          </Stack>
        </form>
      )}
    </Dialog>
  );
}

/* ── Bulk Reminder Dialog ───────────────────────────────────────────── */

const DEFAULT_TEMPLATE = `Dear {client_name},

This is a reminder to please share your GST documents for the period {period} at your earliest convenience so we can file your {return_type} on time.

Kindly send the following:
• Sales invoices / purchase bills
• Bank statements
• Any other relevant documents

Please share on WhatsApp or email at your earliest.

Thank you,
Your CA Team`;

function BulkReminderDialog({
  open, cycles, onClose, onSent,
}: {
  open: boolean;
  cycles: GSTFilingCycle[];
  onClose: () => void;
  onSent: () => void;
}) {
  const [template, setTemplate] = useState(DEFAULT_TEMPLATE);
  const [sentContacts, setSentContacts] = useState<{ client_name: string; mobile: string; message: string }[] | null>(null);
  const [openedCount, setOpenedCount] = useState(0);

  const sendMutation = useMutation({
    mutationFn: () => api.post<{ updated: number; contacts: { client_name: string; mobile: string; message: string }[] }>(
      '/gst-filing/bulk-reminder', {
        cycle_ids: cycles.map(c => c.id),
        channel: 'whatsapp',
        message_template: template,
      },
    ),
    onSuccess: (data) => setSentContacts(data.contacts),
  });

  const openWhatsApp = (mobile: string, msg: string) => {
    const clean = mobile.replace(/[^0-9]/g, '');
    const url = `https://wa.me/${clean}?text=${encodeURIComponent(msg)}`;
    window.open(url, '_blank');
    setOpenedCount(c => c + 1);
  };

  if (!open) return null;

  return (
    <Dialog
      open={open}
      onOpenChange={onClose}
      title={<Stack direction="row" align="center" gap={2}><MessageSquare style={{ width: 18, height: 18, color: 'var(--ledgr-success)' }} />Bulk WhatsApp Reminder — {cycles.length} clients</Stack>}
      size="lg"
    >
      {sentContacts ? (
        <Stack gap={4}>
          <Stack direction="row" justify="between" align="center">
            <p style={{ margin: 0, fontSize: 13, color: 'var(--ledgr-muted)' }}>
              Messages generated. Open WhatsApp for each client to send. ({openedCount}/{sentContacts.length} opened)
            </p>
            <Button size="sm" variant="outline" onClick={onSent}>Done</Button>
          </Stack>
          <Stack gap={2} style={{ maxHeight: 400, overflowY: 'auto', paddingRight: 4 }}>
            {sentContacts.map((c, i) => (
              <ContactCard key={i}>
                <Stack direction="row" justify="between" align="center">
                  <div>
                    <strong style={{ fontSize: 14 }}>{c.client_name}</strong>
                    <p style={{ margin: 0, fontSize: 12, color: 'var(--ledgr-muted)' }}>{c.mobile || 'No mobile'}</p>
                  </div>
                  {c.mobile ? (
                    <WhatsAppBtn onClick={() => openWhatsApp(c.mobile, c.message)}>
                      <MessageSquare />Open WhatsApp
                    </WhatsAppBtn>
                  ) : (
                    <span style={{ fontSize: 12, color: 'var(--ledgr-destructive)' }}>No mobile</span>
                  )}
                </Stack>
                <MsgPreview>{c.message}</MsgPreview>
              </ContactCard>
            ))}
          </Stack>
        </Stack>
      ) : (
        <Stack gap={4}>
          <InfoNote>
            <strong>Variables:</strong> {'{client_name}'} · {'{period}'} · {'{return_type}'} · {'{frequency}'}
          </InfoNote>
          <SelectedClientsBox>
            <p style={{ margin: 0, fontSize: 12, fontWeight: 600, color: 'var(--ledgr-success)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <Clock style={{ width: 12, height: 12 }} />Selected clients ({cycles.length})
            </p>
            <ChipList>
              {cycles.map(c => (
                <Badge key={c.id} tone="success" size="sm">
                  {c.client_name} {c.client_mobile ? '✓' : '⚠'}
                </Badge>
              ))}
            </ChipList>
            {cycles.some(c => !c.client_mobile) && (
              <p style={{ margin: 0, fontSize: 11, color: 'var(--ledgr-warning)' }}>
                Some clients have no mobile — they'll be skipped on WhatsApp.
              </p>
            )}
          </SelectedClientsBox>
          <Stack gap={1}>
            <Label>Message Template</Label>
            <Textarea
              value={template}
              onChange={e => setTemplate(e.target.value)}
              rows={10}
              style={{ fontFamily: 'monospace', resize: 'none' }}
            />
          </Stack>
          <Stack direction="row" justify="end" gap={2}>
            <Button variant="outline" onClick={onClose}>Cancel</Button>
            <Button
              loading={sendMutation.isPending}
              startIcon={sendMutation.isPending ? undefined : <Send />}
              onClick={() => sendMutation.mutate()}
            >
              Generate Messages
            </Button>
          </Stack>
        </Stack>
      )}
    </Dialog>
  );
}
