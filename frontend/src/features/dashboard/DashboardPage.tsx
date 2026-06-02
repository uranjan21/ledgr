/**
 * DashboardPage — fully migrated to @ledgr/ui.
 * Three role-aware dashboards. No Tailwind, no shadcn.
 */
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import styled, { css } from 'styled-components';
import {
  Card, CardHeader, CardTitle,
  Badge, StatusBadge, StatCard,
  EmptyState, Skeleton, Stack,
} from '@ledgr/ui';
import {
  CheckCircle, AlertTriangle, Clock, Sparkles, CheckSquare, Calendar,
  FileText, BarChart3, AlertCircle, ChevronRight,
  Flame, IndianRupee,
} from 'lucide-react';
import { api } from '@/api/client';
import type { DashboardResponse, Task, ComplianceEvent } from '@/types';
import { useAuth } from '@/lib/auth';
import { firstNameOf } from '@/lib/name';

/* ── Helpers ────────────────────────────────────────────────────────── */

function daysOverdue(dueDateStr: string): number {
  const due = new Date(dueDateStr);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.floor((today.getTime() - due.getTime()) / (1000 * 60 * 60 * 24));
}

function daysUntil(dueDateStr: string): number {
  const due = new Date(dueDateStr);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.ceil((due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

function fmtDate(dateStr: string): string {
  const d = new Date(dateStr);
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

function fmtDay(dateStr: string): string {
  const d = new Date(dateStr);
  return d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
}

function fmtMoney(n: number): string {
  if (n >= 100000) return `₹${(n / 100000).toFixed(1)}L`;
  if (n >= 1000)   return `₹${(n / 1000).toFixed(0)}K`;
  return `₹${n.toLocaleString('en-IN')}`;
}

function groupByDate(events: ComplianceEvent[]): Record<string, ComplianceEvent[]> {
  const groups: Record<string, ComplianceEvent[]> = {};
  for (const e of events) {
    if (!groups[e.due_date]) groups[e.due_date] = [];
    groups[e.due_date].push(e);
  }
  return groups;
}

/* ── Layout shell ───────────────────────────────────────────────────── */

const Shell = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing[4]};
  padding: ${({ theme }) => theme.spacing[5]};

  @media (min-width: ${({ theme }) => theme.breakpoint.sm}) {
    padding: ${({ theme }) => theme.spacing[6]};
  }
`;

/* ── Command hero ───────────────────────────────────────────────────── */

const Hero = styled.div`
  position: relative;
  overflow: hidden;
  background: linear-gradient(135deg, ${({ theme }) => theme.palette.teal[800]} 0%, ${({ theme }) => theme.palette.teal[700]} 100%);
  color: ${({ theme }) => theme.color.primaryForeground};
  border-radius: ${({ theme }) => theme.radii.xl};
  padding: ${({ theme }) => theme.spacing[5]} ${({ theme }) => theme.spacing[6]};

  &::before {
    content: '';
    position: absolute;
    inset: 0;
    background: radial-gradient(ellipse 60% 40% at 90% 10%, rgba(200, 164, 73, 0.18), transparent);
    pointer-events: none;
  }
`;

const HeroInner = styled.div`
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing[4]};

  @media (min-width: ${({ theme }) => theme.breakpoint.lg}) {
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
  }
`;

const HeroLeft = styled.div``;

const HeroEyebrow = styled.p`
  margin: 0 0 ${({ theme }) => theme.spacing[1]};
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
  text-transform: uppercase;
  letter-spacing: ${({ theme }) => theme.typography.letterSpacing.wider};
  color: ${({ theme }) => theme.color.accent};
`;

const HeroTitle = styled.h1`
  margin: 0;
  font-family: ${({ theme }) => theme.typography.fontFamily.serif};
  font-size: ${({ theme }) => theme.typography.fontSize['2xl']};
  font-weight: ${({ theme }) => theme.typography.fontWeight.bold};
  color: ${({ theme }) => theme.color.primaryForeground};
`;

const HeroSub = styled.p`
  margin: 4px 0 0;
  font-size: ${({ theme }) => theme.typography.fontSize.sm};
  color: ${({ theme }) => theme.palette.teal[100]};
`;

/* Stat chips in hero */
const StatChips = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.spacing[2]};
`;

const StatChip = styled.div<{ $tone: 'destructive' | 'warning' | 'info' | 'success' | 'muted' }>`
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 14px;
  border-radius: ${({ theme }) => theme.radii.full};
  font-size: ${({ theme }) => theme.typography.fontSize.sm};
  font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
  border: 1px solid;

  ${({ theme, $tone }) => ({
    destructive: css`background: ${theme.color.destructive + '22'}; border-color: ${theme.color.destructive + '55'}; color: #fff;`,
    warning:     css`background: ${theme.color.warning     + '22'}; border-color: ${theme.color.warning     + '55'}; color: #fff;`,
    info:        css`background: ${theme.color.info        + '22'}; border-color: ${theme.color.info        + '55'}; color: #fff;`,
    success:     css`background: ${theme.color.success     + '22'}; border-color: ${theme.color.success     + '55'}; color: #fff;`,
    muted:       css`background: rgba(255,255,255,0.1); border-color: rgba(255,255,255,0.2); color: ${theme.palette.teal[100]};`,
  }[$tone])}

  & svg { width: 14px; height: 14px; }
`;

/* ── Priority action queue ──────────────────────────────────────────── */

const ActionRow = styled(Link)<{ $urgent: boolean }>`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[3]};
  padding: ${({ theme }) => `${theme.spacing[3]} ${theme.spacing[4]}`};
  border-bottom: 1px solid ${({ theme }) => theme.color.border};
  text-decoration: none;
  transition: background ${({ theme }) => theme.motion.duration.fast} ease;
  border-left: 3px solid ${({ theme, $urgent }) => $urgent ? theme.color.destructive : theme.color.warning};

  &:last-child { border-bottom: none; }
  &:hover { background: ${({ theme }) => theme.color.muted}; }
`;

const ActionMeta = styled.div`
  flex: 1;
  min-width: 0;
`;

const ActionTitle = styled.p`
  margin: 0;
  font-size: ${({ theme }) => theme.typography.fontSize.sm};
  font-weight: ${({ theme }) => theme.typography.fontWeight.medium};
  color: ${({ theme }) => theme.color.foreground};
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const ActionClient = styled.p`
  margin: 0;
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  color: ${({ theme }) => theme.color.mutedForeground};
`;

const DaysTag = styled.span<{ $overdue: boolean }>`
  flex-shrink: 0;
  font-size: 11px;
  font-weight: ${({ theme }) => theme.typography.fontWeight.bold};
  padding: 2px 8px;
  border-radius: ${({ theme }) => theme.radii.full};
  white-space: nowrap;
  background: ${({ theme, $overdue }) => $overdue ? theme.color.destructive + '18' : theme.color.warning + '18'};
  color: ${({ theme, $overdue }) => $overdue ? theme.color.destructive : theme.color.warning};
`;

/* ── Two-column section ─────────────────────────────────────────────── */

const TwoCol = styled.div`
  display: grid;
  grid-template-columns: 1fr;
  gap: ${({ theme }) => theme.spacing[4]};

  @media (min-width: ${({ theme }) => theme.breakpoint.lg}) {
    grid-template-columns: 1fr 1fr;
  }
`;

/* ── Three-column section ───────────────────────────────────────────── */

const ThreeCol = styled.div`
  display: grid;
  grid-template-columns: 1fr;
  gap: ${({ theme }) => theme.spacing[4]};

  @media (min-width: ${({ theme }) => theme.breakpoint.md}) {
    grid-template-columns: 1fr 1fr;
  }

  @media (min-width: ${({ theme }) => theme.breakpoint.lg}) {
    grid-template-columns: 1fr 1fr 1fr;
  }
`;

/* ── Week view ──────────────────────────────────────────────────────── */

const DayGroup = styled.div`
  & + & { margin-top: ${({ theme }) => theme.spacing[3]}; }
`;

const DayLabel = styled.p`
  margin: 0 0 ${({ theme }) => theme.spacing[1]};
  font-size: 11px;
  font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: ${({ theme }) => theme.color.mutedForeground};
`;

const WeekRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: ${({ theme }) => theme.spacing[2]};
  padding: ${({ theme }) => `${theme.spacing[2]} 0`};
  border-bottom: 1px solid ${({ theme }) => theme.color.border};
  &:last-child { border-bottom: none; }
`;

const WeekClient = styled.p`
  margin: 0;
  font-size: ${({ theme }) => theme.typography.fontSize.sm};
  font-weight: ${({ theme }) => theme.typography.fontWeight.medium};
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const WeekSub = styled.p`
  margin: 0;
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  color: ${({ theme }) => theme.color.mutedForeground};
`;

/* ── Filing progress bars ───────────────────────────────────────────── */

const ProgressRow = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[3]};
  padding: ${({ theme }) => `${theme.spacing[2]} 0`};
  border-bottom: 1px solid ${({ theme }) => theme.color.border};
  &:last-child { border-bottom: none; }
`;

const ProgressLabel = styled.span`
  font-size: ${({ theme }) => theme.typography.fontSize.sm};
  font-weight: ${({ theme }) => theme.typography.fontWeight.medium};
  width: 80px;
  flex-shrink: 0;
`;

const ProgressTrack = styled.div`
  flex: 1;
  height: 6px;
  background: ${({ theme }) => theme.color.muted};
  border-radius: ${({ theme }) => theme.radii.full};
  overflow: hidden;
`;

const ProgressFill = styled.div<{ $pct: number; $done: boolean }>`
  height: 100%;
  width: ${({ $pct }) => $pct}%;
  border-radius: ${({ theme }) => theme.radii.full};
  background: ${({ theme, $done }) => $done ? theme.color.success : theme.color.primary};
  transition: width 0.6s ease;
`;

const ProgressCount = styled.span`
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  color: ${({ theme }) => theme.color.mutedForeground};
  width: 40px;
  text-align: right;
  flex-shrink: 0;
`;

/* (KPI billing strip removed — dashboard is work-first, not revenue-first) */

/* ── Monthly snapshot ───────────────────────────────────────────────── */

const MonthPill = styled.span`
  display: inline-block;
  padding: 1px 8px;
  border-radius: ${({ theme }) => theme.radii.full};
  font-size: 11px;
  font-weight: ${({ theme }) => theme.typography.fontWeight.medium};
  background: ${({ theme }) => theme.color.muted};
  color: ${({ theme }) => theme.color.mutedForeground};
`;

const SnapshotGrid = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  grid-template-rows: auto auto;
  gap: ${({ theme }) => theme.spacing[3]};
  padding: ${({ theme }) => theme.spacing[1]} 0;

  @media (min-width: ${({ theme }) => theme.breakpoint.sm}) {
    grid-template-columns: 1fr 1fr 1fr;
  }
`;

const SnapshotCell = styled.div<{ $full?: boolean }>`
  ${({ $full }) => $full && 'grid-column: 1 / -1;'}
  padding: ${({ theme }) => `${theme.spacing[2]} ${theme.spacing[1]}`};
`;

const SnapshotStat = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[3]};
  padding: ${({ theme }) => theme.spacing[2]};
  background: ${({ theme }) => theme.color.muted + '55'};
  border-radius: ${({ theme }) => theme.radii.md};
`;

const SnapshotLabel = styled.p`
  margin: 0 0 8px;
  font-size: ${({ theme }) => theme.typography.fontSize.sm};
  font-weight: ${({ theme }) => theme.typography.fontWeight.medium};
  color: ${({ theme }) => theme.color.mutedForeground};
`;

const SnapshotBar = styled.div`
  height: 8px;
  background: ${({ theme }) => theme.color.muted};
  border-radius: ${({ theme }) => theme.radii.full};
  overflow: hidden;
  margin-bottom: 6px;
`;

const SnapshotBarFill = styled.div<{ $pct: number }>`
  height: 100%;
  width: ${({ $pct }) => $pct}%;
  background: ${({ theme, $pct }) => $pct === 100 ? theme.color.success : theme.color.primary};
  border-radius: ${({ theme }) => theme.radii.full};
  transition: width 0.6s ease;
`;

const SnapshotBarMeta = styled.div`
  display: flex;
  align-items: center;
  font-size: ${({ theme }) => theme.typography.fontSize.sm};
  color: ${({ theme }) => theme.color.foreground};
`;

/* ── AI Brief ───────────────────────────────────────────────────────── */

const BriefCard = styled.div`
  background: ${({ theme }) => theme.palette.teal[800]};
  color: ${({ theme }) => theme.palette.cream[50]};
  border: 1px solid ${({ theme }) => theme.color.accent + '40'};
  border-radius: ${({ theme }) => theme.radii.lg};
  padding: ${({ theme }) => theme.spacing[4]} ${({ theme }) => theme.spacing[5]};
`;

const BriefHeader = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[2]};
  color: ${({ theme }) => theme.color.accent};
  font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
  font-size: ${({ theme }) => theme.typography.fontSize.sm};
  margin-bottom: ${({ theme }) => theme.spacing[2]};
  & svg { width: 16px; height: 16px; }
`;

const BriefHeadline = styled.p`
  margin: 0 0 ${({ theme }) => theme.spacing[2]};
  font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
  font-size: ${({ theme }) => theme.typography.fontSize.sm};
`;

const BriefList = styled.ul`
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: ${({ theme }) => theme.typography.fontSize.sm};
  color: ${({ theme }) => theme.palette.cream[100]};

  & li { display: flex; gap: 8px; align-items: flex-start; }
  & li > svg { width: 11px; height: 11px; color: ${({ theme }) => theme.color.accent}; margin-top: 3px; flex-shrink: 0; }
`;

const BriefSection = styled.div`
  margin-top: ${({ theme }) => theme.spacing[3]};
`;

const BriefSectionLabel = styled.p`
  margin: 0 0 ${({ theme }) => theme.spacing[1]};
  font-size: 10px;
  font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: ${({ theme }) => theme.color.accent};
`;

const BriefDisclaimer = styled.p`
  margin: ${({ theme }) => theme.spacing[2]} 0 0;
  font-size: 11px;
  font-style: italic;
  color: ${({ theme }) => theme.palette.cream[100] + '99'};
`;


const ViewAll = styled(Link)`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-top: ${({ theme }) => theme.spacing[2]};
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  color: ${({ theme }) => theme.color.primary};
  text-decoration: none;
  &:hover { text-decoration: underline; }
  & svg { width: 12px; height: 12px; }
`;

const Disclaimer = styled.p`
  margin: 0;
  text-align: center;
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  color: ${({ theme }) => theme.color.mutedForeground};
`;

/* ── Misc shared ────────────────────────────────────────────────────── */

const ListItem = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: ${({ theme }) => `${theme.spacing[2]} 0`};
  border-bottom: 1px solid ${({ theme }) => theme.color.border};
  &:last-child { border-bottom: none; }
`;

const ListMeta = styled.div`min-width: 0;`;
const ListTitle = styled.p`margin: 0; font-size: ${({ theme }) => theme.typography.fontSize.sm}; font-weight: ${({ theme }) => theme.typography.fontWeight.medium};`;
const ListSub = styled.p`margin: 0; font-size: ${({ theme }) => theme.typography.fontSize.xs}; color: ${({ theme }) => theme.color.mutedForeground};`;

const PriorityBorder = styled.div<{ $tone: 'warning' | 'success' | 'destructive' }>`
  ${({ $tone, theme }) => css`
    border-left: 4px solid ${
      $tone === 'warning'     ? theme.color.warning :
      $tone === 'success'     ? theme.color.success :
                                theme.color.destructive
    };
  `}
`;

const PRIORITY_TONE_MAP: Record<string, 'destructive' | 'warning' | 'info' | 'neutral'> = {
  urgent: 'destructive', high: 'warning', med: 'info', low: 'neutral',
};
function PriorityPill({ priority }: { priority: string }) {
  return <Badge tone={PRIORITY_TONE_MAP[priority] ?? 'neutral'} size="sm" dot>{priority}</Badge>;
}

function OwnerSkeleton() {
  return (
    <Shell>
      <Skeleton height={120} shape="rect" style={{ borderRadius: 16 }} />
      <Skeleton height={200} shape="rect" />
      <TwoCol>
        <Skeleton height={180} shape="rect" />
        <Skeleton height={180} shape="rect" />
      </TwoCol>
    </Shell>
  );
}

/* ── Work snapshot strip ────────────────────────────────────────────── */

const WorkStrip = styled.div`
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  background: ${({ theme }) => theme.color.card};
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radii.lg};
  box-shadow: ${({ theme }) => theme.shadow.xs};
  overflow: hidden;

  @media (max-width: ${({ theme }) => theme.breakpoint.sm}) {
    grid-template-columns: repeat(2, 1fr);
  }
`;

const WorkCell = styled.div<{ $tone?: 'destructive' | 'warning' | 'success' }>`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[3]};
  padding: ${({ theme }) => `${theme.spacing[3]} ${theme.spacing[4]}`};
  border-right: 1px solid ${({ theme }) => theme.color.border};
  &:last-child { border-right: none; }
`;

const WorkIcon = styled.div<{ $tone?: 'destructive' | 'warning' | 'success' | 'info' | 'muted' }>`
  width: 36px;
  height: 36px;
  border-radius: ${({ theme }) => theme.radii.md};
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  & svg { width: 16px; height: 16px; }

  ${({ theme, $tone }) => {
    if ($tone === 'destructive') return `background: ${theme.color.destructive}18; color: ${theme.color.destructive};`;
    if ($tone === 'warning')     return `background: ${theme.color.warning}18; color: ${theme.color.warning};`;
    if ($tone === 'success')     return `background: ${theme.color.success}18; color: ${theme.color.success};`;
    if ($tone === 'info')        return `background: ${theme.color.info}18; color: ${theme.color.info};`;
    return `background: ${theme.color.muted}; color: ${theme.color.mutedForeground};`;
  }}
`;

const WorkCellText = styled.div``;
const WorkCellValue = styled.p`
  margin: 0;
  font-family: ${({ theme }) => theme.typography.fontFamily.serif};
  font-size: ${({ theme }) => theme.typography.fontSize.xl};
  font-weight: ${({ theme }) => theme.typography.fontWeight.bold};
  line-height: 1;
  font-variant-numeric: tabular-nums;
`;
const WorkCellLabel = styled.p`
  margin: 2px 0 0;
  font-size: 11px;
  color: ${({ theme }) => theme.color.mutedForeground};
`;

/* ── At-risk client row ─────────────────────────────────────────────── */

const RiskRow = styled(Link)`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: ${({ theme }) => theme.spacing[3]};
  padding: ${({ theme }) => `${theme.spacing[2]} ${theme.spacing[1]}`};
  border-bottom: 1px solid ${({ theme }) => theme.color.border};
  text-decoration: none;
  color: inherit;
  &:last-child { border-bottom: none; }
  &:hover { background: ${({ theme }) => theme.color.muted}; border-radius: ${({ theme }) => theme.radii.sm}; }
`;

const RiskName = styled.p`
  margin: 0;
  font-size: ${({ theme }) => theme.typography.fontSize.sm};
  font-weight: ${({ theme }) => theme.typography.fontWeight.medium};
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

/* ── Owner Dashboard ────────────────────────────────────────────────── */

function OwnerDashboard() {
  const { name } = useAuth();

  const { data, isLoading } = useQuery<DashboardResponse>({
    queryKey: ['dashboard'],
    queryFn: () => api.get('/dashboard'),
  });
  const { data: brief, isLoading: briefLoading } = useQuery({
    queryKey: ['daily-brief'],
    queryFn: () => api.get<{ headline: string; focus_items: string[]; risks: string[] }>('/ai/daily-brief'),
    retry: false,
  });

  if (isLoading) return <OwnerSkeleton />;
  if (!data) return (
    <Shell>
      <EmptyState icon={<AlertTriangle />} title="Dashboard unavailable" description="Try refreshing the page." />
    </Shell>
  );

  const { stats, overdue_deadlines, deadlines_today, upcoming_deadlines, at_risk_clients, overdue_tasks_count, oldest_pending_task } = data;
  const filings_by_type = stats.filings_by_type;

  const priorityItems = [
    ...overdue_deadlines.map(d => ({ ...d, _overdue: true })),
    ...deadlines_today.map(d => ({ ...d, _overdue: false })),
  ];

  const weekGroups    = groupByDate(upcoming_deadlines);
  const filingEntries = Object.entries(filings_by_type).sort((a, b) => b[1].total - a[1].total);

  const hour      = new Date().getHours();
  const greeting  = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const firstName = firstNameOf(name) || null;

  return (
    <Shell>
      {/* ── 1. Hero ── */}
      <Hero>
        <HeroInner>
          <HeroLeft>
            <HeroEyebrow>Practice command centre</HeroEyebrow>
            <HeroTitle>
              {firstName ? `${greeting}, ${firstName} 👋` : `${greeting}! 👋`}
            </HeroTitle>
            <HeroSub>
              {new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
            </HeroSub>
          </HeroLeft>
          <StatChips>
            {overdue_deadlines.length > 0
              ? <StatChip $tone="destructive"><Flame />{overdue_deadlines.length} overdue</StatChip>
              : <StatChip $tone="success"><CheckCircle style={{ width: 14, height: 14 }} />No overdue</StatChip>}
            <StatChip $tone={deadlines_today.length > 0 ? 'warning' : 'muted'}>
              <Clock />{deadlines_today.length} due today
            </StatChip>
            <StatChip $tone="info">
              <Calendar />{upcoming_deadlines.length} this week
            </StatChip>
            <StatChip $tone="muted">
              <FileText />{stats.documents_pending_review} docs pending
            </StatChip>
          </StatChips>
        </HeroInner>
      </Hero>

      {/* ── 2. AI Daily Brief ── */}
      {(brief || briefLoading) && (
        <BriefCard>
          <BriefHeader><Sparkles />AI Daily Brief</BriefHeader>
          {briefLoading
            ? <p style={{ margin: 0, fontSize: 13, color: 'inherit' }}>Generating your brief…</p>
            : brief && (
              <>
                <BriefHeadline>{brief.headline}</BriefHeadline>
                {brief.focus_items?.length > 0 && (
                  <BriefSection>
                    <BriefSectionLabel>Focus today</BriefSectionLabel>
                    <BriefList>
                      {brief.focus_items.map((f, i) => <li key={i}><ChevronRight />{f}</li>)}
                    </BriefList>
                  </BriefSection>
                )}
                {brief.risks?.length > 0 && (
                  <BriefSection>
                    <BriefSectionLabel>Watch out</BriefSectionLabel>
                    <BriefList>
                      {brief.risks.map((r, i) => (
                        <li key={i}><AlertTriangle style={{ color: 'var(--ledgr-warning)' }} />{r}</li>
                      ))}
                    </BriefList>
                  </BriefSection>
                )}
                <BriefDisclaimer>AI-generated · Always verify against official portals.</BriefDisclaimer>
              </>
            )}
        </BriefCard>
      )}

      {/* ── 3. Work snapshot strip ── */}
      <WorkStrip>
        <WorkCell>
          <WorkIcon $tone="info"><CheckSquare /></WorkIcon>
          <WorkCellText>
            <WorkCellValue>{stats.active_clients}</WorkCellValue>
            <WorkCellLabel>Active clients</WorkCellLabel>
          </WorkCellText>
        </WorkCell>
        <WorkCell as="a" href="/documents" style={{ textDecoration: 'none', cursor: 'pointer' }}>
          <WorkIcon $tone={stats.documents_pending_review > 0 ? 'warning' : 'success'}><FileText /></WorkIcon>
          <WorkCellText>
            <WorkCellValue>{stats.documents_pending_review}</WorkCellValue>
            <WorkCellLabel>Docs pending review</WorkCellLabel>
          </WorkCellText>
        </WorkCell>
        <WorkCell>
          <WorkIcon $tone={overdue_tasks_count > 0 ? 'destructive' : 'success'}><AlertCircle /></WorkIcon>
          <WorkCellText>
            <WorkCellValue>{overdue_tasks_count}</WorkCellValue>
            <WorkCellLabel>Overdue tasks</WorkCellLabel>
          </WorkCellText>
        </WorkCell>
        <WorkCell as="a" href="/billing" style={{ textDecoration: 'none', cursor: 'pointer' }}>
          <WorkIcon $tone={stats.unpaid_invoices_count > 0 ? 'warning' : 'success'}><IndianRupee /></WorkIcon>
          <WorkCellText>
            <WorkCellValue style={{ fontSize: stats.unpaid_invoices_amount >= 100000 ? '1.1rem' : undefined }}>
              {fmtMoney(stats.unpaid_invoices_amount)}
            </WorkCellValue>
            <WorkCellLabel>
              {stats.unpaid_invoices_count > 0
                ? `${stats.unpaid_invoices_count} unpaid invoice${stats.unpaid_invoices_count !== 1 ? 's' : ''}`
                : 'All invoices paid'}
            </WorkCellLabel>
          </WorkCellText>
        </WorkCell>
      </WorkStrip>

      {/* ── 4. Action Required | Coming Up 7 Days | Filing Progress ── */}
      <ThreeCol>
        <Card>
          <CardHeader>
            <Stack direction="row" align="center" justify="between" style={{ width: '100%' }}>
              <CardTitle>
                <Stack direction="row" align="center" gap={2}>
                  <AlertCircle style={{ width: 16, height: 16, color: 'var(--ledgr-destructive)' }} />
                  Action Required
                  {priorityItems.length > 0 && <Badge tone="destructive" size="sm">{priorityItems.length}</Badge>}
                </Stack>
              </CardTitle>
              <ViewAll to="/compliance">All <ChevronRight /></ViewAll>
            </Stack>
          </CardHeader>
          {priorityItems.length === 0 ? (
            <EmptyState icon={<CheckCircle />} title="All clear!" description="No overdue or due-today filings." />
          ) : (
            <Stack gap={0}>
              {priorityItems.slice(0, 5).map(item => {
                const days = item._overdue ? daysOverdue(item.due_date) : 0;
                return (
                  <ActionRow key={item.id} to="/compliance" $urgent={item._overdue}>
                    <ActionMeta>
                      <ActionTitle>{item.title}</ActionTitle>
                      <ActionClient>{item.client_name} · {fmtDate(item.due_date)}</ActionClient>
                    </ActionMeta>
                    {item._overdue
                      ? <DaysTag $overdue>{days}d overdue</DaysTag>
                      : <DaysTag $overdue={false}>Today</DaysTag>}
                  </ActionRow>
                );
              })}
              {priorityItems.length > 5 && (
                <div style={{ padding: '8px 16px' }}>
                  <ViewAll to="/compliance">+{priorityItems.length - 5} more <ChevronRight /></ViewAll>
                </div>
              )}
            </Stack>
          )}
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>
              <Stack direction="row" align="center" gap={2}>
                <Calendar style={{ width: 16, height: 16 }} />
                Coming Up — 7 Days
                <Badge tone="info" size="sm">{upcoming_deadlines.length}</Badge>
              </Stack>
            </CardTitle>
          </CardHeader>
          {upcoming_deadlines.length === 0 ? (
            <EmptyState icon={<Calendar />} title="Clear week ahead" description="No filings due in the next 7 days." />
          ) : (
            <Stack gap={0}>
              {Object.entries(weekGroups).map(([date, items]) => (
                <DayGroup key={date}>
                  <DayLabel>{fmtDay(date)} · {daysUntil(date)}d</DayLabel>
                  {items.map(item => (
                    <WeekRow key={item.id}>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <WeekClient>{item.client_name}</WeekClient>
                        <WeekSub>{item.title}</WeekSub>
                      </div>
                      <StatusBadge status={item.status} size="sm" />
                    </WeekRow>
                  ))}
                </DayGroup>
              ))}
              <ViewAll to="/compliance">Full calendar <ChevronRight /></ViewAll>
            </Stack>
          )}
        </Card>

        <Card>
          <CardHeader>
            <Stack direction="row" align="center" justify="between" style={{ width: '100%' }}>
              <CardTitle>
                <Stack direction="row" align="center" gap={2}>
                  <BarChart3 style={{ width: 16, height: 16 }} />
                  Filing Progress
                </Stack>
              </CardTitle>
              <ViewAll to="/filing">Hub <ChevronRight /></ViewAll>
            </Stack>
          </CardHeader>
          {filingEntries.length === 0 ? (
            <EmptyState icon={<BarChart3 />} title="No compliance events" description="Generate deadlines from the Compliance page." />
          ) : (
            <Stack gap={0}>
              {filingEntries.map(([type, s]) => {
                const pct = s.total > 0 ? Math.round((s.filed / s.total) * 100) : 0;
                return (
                  <ProgressRow key={type}>
                    <ProgressLabel>{type}</ProgressLabel>
                    <ProgressTrack><ProgressFill $pct={pct} $done={s.pending === 0} /></ProgressTrack>
                    <ProgressCount>{s.filed}/{s.total}</ProgressCount>
                    {s.pending === 0
                      ? <Badge tone="success" size="sm">✓</Badge>
                      : <Badge tone={s.pending >= 3 ? 'destructive' : 'warning'} size="sm">{s.pending}</Badge>}
                  </ProgressRow>
                );
              })}
              <div style={{ paddingTop: 10, marginTop: 10, borderTop: '1px solid var(--ledgr-border)', fontSize: 12, color: 'var(--ledgr-muted-foreground)' }}>
                GST this month: {stats.filings_done_this_month}/{stats.filings_total_this_month || '—'}
              </div>
            </Stack>
          )}
        </Card>
      </ThreeCol>

      {/* ── 5. At-Risk Clients  |  Monthly Snapshot ── */}
      <TwoCol>
        <Card>
          <CardHeader>
            <Stack direction="row" align="center" justify="between" style={{ width: '100%' }}>
              <CardTitle>
                <Stack direction="row" align="center" gap={2}>
                  <Flame style={{ width: 16, height: 16, color: 'var(--ledgr-warning)' }} />
                  At-Risk Clients
                  {at_risk_clients.length > 0 && <Badge tone="warning" size="sm">{at_risk_clients.length}</Badge>}
                </Stack>
              </CardTitle>
              <ViewAll to="/clients">All <ChevronRight /></ViewAll>
            </Stack>
          </CardHeader>
          {at_risk_clients.length === 0 ? (
            <EmptyState icon={<CheckCircle />} title="No at-risk clients" description="All clients have filings under control." />
          ) : (
            <Stack gap={0}>
              {at_risk_clients.slice(0, 6).map(c => (
                <RiskRow key={c.client_id} to={`/clients/${c.client_id}`}>
                  <RiskName>{c.client_name}</RiskName>
                  <Badge tone={c.pending_count >= 3 ? 'destructive' : 'warning'} size="sm">
                    {c.pending_count} pending
                  </Badge>
                </RiskRow>
              ))}
              {oldest_pending_task && (
                <div style={{ paddingTop: 10, marginTop: 10, borderTop: '1px solid var(--ledgr-border)' }}>
                  <p style={{ margin: '0 0 2px', fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--ledgr-muted-foreground)' }}>
                    Oldest open task
                  </p>
                  <p style={{ margin: 0, fontSize: 13, fontWeight: 500 }}>{oldest_pending_task.title}</p>
                  {oldest_pending_task.client_name && (
                    <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--ledgr-muted-foreground)' }}>
                      {oldest_pending_task.client_name} · Due {oldest_pending_task.due_date ? fmtDate(oldest_pending_task.due_date) : '—'}
                    </p>
                  )}
                </div>
              )}
            </Stack>
          )}
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>
              <Stack direction="row" align="center" gap={2}>
                <CheckSquare style={{ width: 16, height: 16, color: 'var(--ledgr-success)' }} />
                Monthly Snapshot
                <MonthPill>{new Date().toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })}</MonthPill>
              </Stack>
            </CardTitle>
          </CardHeader>
          <SnapshotGrid>
            <SnapshotCell $full>
              <SnapshotLabel>GST Filings This Month</SnapshotLabel>
              <SnapshotBar>
                <SnapshotBarFill
                  $pct={stats.filings_total_this_month > 0
                    ? Math.round((stats.filings_done_this_month / stats.filings_total_this_month) * 100)
                    : 0}
                />
              </SnapshotBar>
              <SnapshotBarMeta>
                <span style={{ fontWeight: 600 }}>{stats.filings_done_this_month}</span>&nbsp;of {stats.filings_total_this_month || 0} filed
                {stats.filings_total_this_month > 0 && (
                  <Badge
                    tone={stats.filings_done_this_month === stats.filings_total_this_month ? 'success' : 'warning'}
                    size="sm"
                    style={{ marginLeft: 8 }}
                  >
                    {stats.filings_total_this_month - stats.filings_done_this_month} left
                  </Badge>
                )}
              </SnapshotBarMeta>
            </SnapshotCell>

            <SnapshotStat>
              <WorkIcon $tone="success"><CheckSquare /></WorkIcon>
              <WorkCellText>
                <WorkCellValue>{stats.tasks_done_this_week}</WorkCellValue>
                <WorkCellLabel>Tasks done this week</WorkCellLabel>
              </WorkCellText>
            </SnapshotStat>

            <SnapshotStat>
              <WorkIcon $tone={overdue_deadlines.length > 0 ? 'destructive' : 'success'}><AlertCircle /></WorkIcon>
              <WorkCellText>
                <WorkCellValue>{overdue_deadlines.length}</WorkCellValue>
                <WorkCellLabel>Overdue filings</WorkCellLabel>
              </WorkCellText>
            </SnapshotStat>

            <SnapshotStat>
              <WorkIcon $tone={deadlines_today.length > 0 ? 'warning' : 'success'}><Clock /></WorkIcon>
              <WorkCellText>
                <WorkCellValue>{deadlines_today.length}</WorkCellValue>
                <WorkCellLabel>Due today</WorkCellLabel>
              </WorkCellText>
            </SnapshotStat>
          </SnapshotGrid>
        </Card>
      </TwoCol>

      <Disclaimer>Due dates are indicative. Always verify against official GST / Income-Tax / MCA portals.</Disclaimer>
    </Shell>
  );
}

/* ── Maintainer ─────────────────────────────────────────────────────── */

function MaintainerDashboard() {
  const { name } = useAuth();
  const { data: tasks = [] } = useQuery<Task[]>({
    queryKey: ['tasks', 'my'],
    queryFn: () => api.get('/tasks?my_tasks=true'),
  });
  const { data: deadlines = [] } = useQuery<ComplianceEvent[]>({
    queryKey: ['compliance-events', 'overdue'],
    queryFn: () => api.get('/compliance/events?status_filter=overdue'),
  });
  const { data: brief } = useQuery({
    queryKey: ['daily-brief'],
    queryFn: () => api.get<{ headline: string; focus_items: string[]; risks: string[] }>('/ai/daily-brief'),
    retry: false,
  });

  const pendingTasks = tasks.filter(t => t.status !== 'done');

  return (
    <Shell>
      <Hero>
        <HeroInner>
          <HeroLeft>
            <HeroEyebrow>Your workspace</HeroEyebrow>
            <HeroTitle>Good morning, {firstNameOf(name)}</HeroTitle>
            <HeroSub>{pendingTasks.length} open tasks · {deadlines.length} overdue filings in the firm</HeroSub>
          </HeroLeft>
          <StatChips>
            <StatChip $tone={pendingTasks.length > 0 ? 'warning' : 'success'}>
              <CheckSquare />{pendingTasks.length} open
            </StatChip>
            <StatChip $tone={deadlines.length > 0 ? 'destructive' : 'success'}>
              <Flame />{deadlines.length} overdue
            </StatChip>
          </StatChips>
        </HeroInner>
      </Hero>

      {brief && (
        <BriefCard>
          <BriefHeader><Sparkles />Today's Focus</BriefHeader>
          <BriefHeadline>{brief.headline}</BriefHeadline>
        </BriefCard>
      )}

      <Card>
        <CardHeader>
          <CardTitle><Stack direction="row" align="center" gap={2}><CheckSquare style={{ width: 16, height: 16 }} />My Tasks ({pendingTasks.length})</Stack></CardTitle>
        </CardHeader>
        {pendingTasks.length === 0 ? (
          <EmptyState icon={<CheckCircle />} title="All caught up!" description="You have no open tasks." />
        ) : (
          <Stack gap={0}>
            {pendingTasks.slice(0, 10).map(t => (
              <ListItem key={t.id}>
                <ListMeta>
                  <ListTitle>{t.title}</ListTitle>
                  {t.client_name && <ListSub>{t.client_name}</ListSub>}
                </ListMeta>
                <Stack direction="row" align="center" gap={2}>
                  <PriorityPill priority={t.priority} />
                  {t.due_date && <ListSub>{t.due_date}</ListSub>}
                </Stack>
              </ListItem>
            ))}
          </Stack>
        )}
      </Card>

      <Card>
        <CardHeader>
          <CardTitle><Stack direction="row" align="center" gap={2} style={{ color: 'var(--ledgr-destructive)' }}><AlertTriangle style={{ width: 16, height: 16 }} />Firm Overdue Filings ({deadlines.length})</Stack></CardTitle>
        </CardHeader>
        {deadlines.length === 0 ? (
          <EmptyState icon={<CheckCircle />} title="No overdue filings" description="Your firm is on track." />
        ) : (
          <Stack gap={0}>
            {deadlines.slice(0, 6).map(d => (
              <ListItem key={d.id}>
                <ListMeta>
                  <ListTitle>{d.title}</ListTitle>
                  <ListSub>{d.client_name} — {d.due_date}</ListSub>
                </ListMeta>
                <StatusBadge status="overdue" size="sm" />
              </ListItem>
            ))}
            {deadlines.length > 6 && <ViewAll to="/compliance">View all {deadlines.length} <ChevronRight /></ViewAll>}
          </Stack>
        )}
      </Card>
    </Shell>
  );
}

/* ── Staff ──────────────────────────────────────────────────────────── */

function StaffDashboard() {
  const { name } = useAuth();
  const { data: myTasks = [] } = useQuery<Task[]>({
    queryKey: ['tasks', 'my'],
    queryFn: () => api.get('/tasks?my_tasks=true'),
  });
  const { data: upcoming = [] } = useQuery<ComplianceEvent[]>({
    queryKey: ['compliance-events', 'upcoming'],
    queryFn: () => api.get('/compliance/events?status_filter=due'),
  });

  const todayTasks  = myTasks.filter(t => t.status !== 'done');
  const overdueTasks = myTasks.filter(t => !!(t.due_date && t.status !== 'done' && new Date(t.due_date) < new Date()));
  const doneTasks   = myTasks.filter(t => t.status === 'done');

  return (
    <Shell>
      <Hero>
        <HeroInner>
          <HeroLeft>
            <HeroEyebrow>Your day</HeroEyebrow>
            <HeroTitle>Hi, {firstNameOf(name, 'there')}</HeroTitle>
            <HeroSub>
              {todayTasks.length === 0 ? "You're all caught up! Great work." : `${todayTasks.length} task${todayTasks.length !== 1 ? 's' : ''} to work on.`}
            </HeroSub>
          </HeroLeft>
          <StatChips>
            <StatChip $tone="warning"><CheckSquare />{todayTasks.length} open</StatChip>
            <StatChip $tone="success"><CheckCircle style={{ width: 14, height: 14 }} />{doneTasks.length} done</StatChip>
            {overdueTasks.length > 0 && <StatChip $tone="destructive"><Flame />{overdueTasks.length} overdue</StatChip>}
          </StatChips>
        </HeroInner>
      </Hero>

      <TwoCol>
        <PriorityBorder $tone="warning">
          <StatCard label="Open Tasks"   value={todayTasks.length}   tone="warning" />
        </PriorityBorder>
        <PriorityBorder $tone="success">
          <StatCard label="Completed"    value={doneTasks.length}    tone="success" />
        </PriorityBorder>
      </TwoCol>

      <Card>
        <CardHeader>
          <CardTitle><Stack direction="row" align="center" gap={2}><CheckSquare style={{ width: 16, height: 16 }} />My Tasks</Stack></CardTitle>
        </CardHeader>
        {todayTasks.length === 0 ? (
          <EmptyState icon={<CheckCircle />} title="All tasks complete!" description="Take a moment to review completed work or plan ahead." />
        ) : (
          <Stack gap={0}>
            {todayTasks.map(t => {
              const isOverdue = overdueTasks.some(o => o.id === t.id);
              return (
                <ListItem key={t.id}>
                  <Stack direction="row" align="center" gap={3} style={{ flex: 1, minWidth: 0 }}>
                    <PriorityPill priority={t.priority} />
                    <ListMeta style={{ flex: 1, color: isOverdue ? 'var(--ledgr-destructive)' : undefined }}>
                      <ListTitle>{t.title}</ListTitle>
                      {t.client_name && <ListSub>{t.client_name}</ListSub>}
                    </ListMeta>
                  </Stack>
                  {t.due_date && <ListSub style={{ flexShrink: 0 }}>{t.due_date}</ListSub>}
                </ListItem>
              );
            })}
          </Stack>
        )}
      </Card>

      {upcoming.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle><Stack direction="row" align="center" gap={2}><Calendar style={{ width: 16, height: 16 }} />Filing Deadlines Due Today ({upcoming.length})</Stack></CardTitle>
          </CardHeader>
          <Stack gap={0}>
            {upcoming.slice(0, 5).map(d => (
              <ListItem key={d.id}>
                <ListMeta>
                  <ListTitle>{d.title}</ListTitle>
                  <ListSub>{d.client_name}</ListSub>
                </ListMeta>
                <StatusBadge status="due" size="sm" />
              </ListItem>
            ))}
          </Stack>
        </Card>
      )}
    </Shell>
  );
}

/* ── Router ─────────────────────────────────────────────────────────── */

export function DashboardPage() {
  const { role } = useAuth();
  if (role === 'owner')      return <OwnerDashboard />;
  if (role === 'maintainer') return <MaintainerDashboard />;
  return <StaffDashboard />;
}
