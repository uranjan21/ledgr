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
  Users, IndianRupee, FileText, BarChart3, TrendingUp,
} from 'lucide-react';
import { api } from '@/api/client';
import type { DashboardResponse, Task, ComplianceEvent } from '@/types';
import { useAuth } from '@/lib/auth';

/* ── Layout chrome ──────────────────────────────────────────────────── */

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

const Hero = styled.div<{ $size?: 'sm' | 'md' | 'lg' }>`
  position: relative;
  overflow: hidden;
  background: linear-gradient(135deg, ${({ theme }) => theme.palette.teal[800]} 0%, ${({ theme }) => theme.palette.teal[700]} 100%);
  color: ${({ theme }) => theme.color.primaryForeground};
  border-radius: ${({ theme }) => theme.radii.xl};
  padding: ${({ theme, $size }) => $size === 'lg'
    ? theme.spacing[7]
    : theme.spacing[6]};

  &::before {
    content: '';
    position: absolute;
    inset: 0;
    background: radial-gradient(ellipse 60% 40% at 90% 10%, rgba(200, 164, 73, 0.18), transparent);
    pointer-events: none;
  }
`;

const HeroContent = styled.div`
  position: relative;
  z-index: 1;
`;

const HeroEyebrow = styled.p`
  margin: 0 0 ${({ theme }) => theme.spacing[2]};
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
  text-transform: uppercase;
  letter-spacing: ${({ theme }) => theme.typography.letterSpacing.wider};
  color: ${({ theme }) => theme.color.accent};

  &::before {
    content: '';
    display: inline-block;
    width: 14px;
    height: 2px;
    background: ${({ theme }) => theme.color.accent};
    border-radius: 1px;
    margin-right: ${({ theme }) => theme.spacing[2]};
    vertical-align: middle;
  }
`;

const HeroTitle = styled.h1<{ $large?: boolean }>`
  font-family: ${({ theme }) => theme.typography.fontFamily.serif};
  font-size: ${({ theme, $large }) =>
    $large ? theme.typography.fontSize['4xl'] : theme.typography.fontSize['3xl']};
  font-weight: ${({ theme }) => theme.typography.fontWeight.bold};
  margin: 0;
  color: ${({ theme }) => theme.color.primaryForeground};
`;

const HeroLead = styled.p`
  margin: ${({ theme }) => theme.spacing[2]} 0 0;
  font-size: ${({ theme }) => theme.typography.fontSize.base};
  color: ${({ theme }) => theme.palette.teal[100]};
  max-width: 38rem;
`;

const HeroBar = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing[5]};

  @media (min-width: ${({ theme }) => theme.breakpoint.lg}) {
    flex-direction: row;
    align-items: flex-end;
    justify-content: space-between;
  }
`;

const ChipRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.spacing[2]};
`;

const GoldChip = styled.span`
  display: inline-flex;
  align-items: center;
  padding: 4px 10px;
  border-radius: ${({ theme }) => theme.radii.full};
  background: ${({ theme }) => theme.color.accent};
  color: ${({ theme }) => theme.palette.gold[900]};
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  font-weight: ${({ theme }) => theme.typography.fontWeight.bold};
`;

const GhostChip = styled.span`
  display: inline-flex;
  align-items: center;
  padding: 4px 10px;
  border-radius: ${({ theme }) => theme.radii.full};
  border: 1px solid rgba(255, 255, 255, 0.15);
  color: ${({ theme }) => theme.palette.teal[100]};
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  font-weight: ${({ theme }) => theme.typography.fontWeight.bold};
`;

const StatGrid = styled.div<{ $cols: 2 | 3 | 4 | 6 }>`
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: ${({ theme }) => theme.spacing[3]};

  @media (min-width: ${({ theme }) => theme.breakpoint.md}) {
    grid-template-columns: repeat(${({ $cols }) => Math.min($cols, 4)}, 1fr);
  }
  @media (min-width: ${({ theme }) => theme.breakpoint.lg}) {
    grid-template-columns: repeat(${({ $cols }) => $cols}, 1fr);
  }
`;

const FilingProgressBar = styled.div<{ $pct: number }>`
  position: relative;
  height: 4px;
  background: ${({ theme }) => theme.color.muted};
  border-radius: 2px;
  margin-top: ${({ theme }) => theme.spacing[2]};
  overflow: hidden;

  &::after {
    content: '';
    position: absolute;
    left: 0; top: 0; bottom: 0;
    width: ${({ $pct }) => `${$pct}%`};
    background: ${({ theme }) => theme.color.success};
    border-radius: 2px;
    transition: width 0.6s ease;
  }
`;

const FilingStatLabel = styled.p`
  margin: 2px 0 0;
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  color: ${({ theme }) => theme.color.mutedForeground};
`;

const TwoCol = styled.div`
  display: grid;
  grid-template-columns: 1fr;
  gap: ${({ theme }) => theme.spacing[5]};

  @media (min-width: ${({ theme }) => theme.breakpoint.lg}) {
    grid-template-columns: 1fr 1fr;
  }
`;

const ListItem = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: ${({ theme }) => `${theme.spacing[2]} 0`};
  border-bottom: 1px solid ${({ theme }) => theme.color.border};

  &:last-child { border-bottom: none; }
`;

const ListMeta = styled.div`
  min-width: 0;
`;

const ListTitle = styled.p`
  margin: 0;
  font-size: ${({ theme }) => theme.typography.fontSize.base};
  font-weight: ${({ theme }) => theme.typography.fontWeight.medium};
`;

const ListSub = styled.p`
  margin: 0;
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  color: ${({ theme }) => theme.color.mutedForeground};
`;

const InlineLink = styled(Link)`
  display: inline-block;
  margin-top: ${({ theme }) => theme.spacing[2]};
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  color: ${({ theme }) => theme.color.primary};
  text-decoration: none;
  &:hover { text-decoration: underline; }
`;

const Disclaimer = styled.p`
  margin: 0;
  text-align: center;
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  color: ${({ theme }) => theme.color.mutedForeground};
`;

const BriefCard = styled.div`
  background: ${({ theme }) => theme.palette.teal[800]};
  color: ${({ theme }) => theme.palette.cream[50]};
  border: 1px solid ${({ theme }) => theme.color.accent + '59'};
  border-radius: ${({ theme }) => theme.radii.lg};
  padding: ${({ theme }) => theme.spacing[5]};
`;

const BriefHeader = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[2]};
  color: ${({ theme }) => theme.color.accent};
  font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
  margin-bottom: ${({ theme }) => theme.spacing[3]};
  & svg { width: 18px; height: 18px; }
`;

const BriefHeadline = styled.p`
  margin: 0 0 ${({ theme }) => theme.spacing[3]};
  font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
`;

const BriefSection = styled.div`
  margin-top: ${({ theme }) => theme.spacing[3]};
`;

const BriefSectionLabel = styled.p`
  margin: 0 0 ${({ theme }) => theme.spacing[1]};
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
  color: ${({ theme }) => theme.color.accent};
`;

const BriefList = styled.ul`
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: ${({ theme }) => theme.typography.fontSize.base};
  color: ${({ theme }) => theme.palette.cream[50]};

  & li { display: flex; gap: ${({ theme }) => theme.spacing[2]}; align-items: flex-start; }
  & li > svg { width: 12px; height: 12px; color: ${({ theme }) => theme.color.accent}; margin-top: 4px; flex-shrink: 0; }
  & .bullet { color: ${({ theme }) => theme.color.accent}; flex-shrink: 0; }
`;

const BriefDisclaimer = styled.p`
  margin: ${({ theme }) => theme.spacing[2]} 0 0;
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  font-style: italic;
  color: ${({ theme }) => theme.palette.cream[100] + 'BF'};
`;

const PriorityBorder = styled.div<{ $tone: 'warning' | 'success' | 'destructive' }>`
  ${({ $tone, theme }) => css`
    border-left: 4px solid ${
      $tone === 'warning'     ? theme.color.warning :
      $tone === 'success'     ? theme.color.success :
                                theme.color.destructive
    };
  `}
`;

/* ── Sub-components ─────────────────────────────────────────────────── */

const PRIORITY_TONE_MAP: Record<string, 'destructive' | 'warning' | 'info' | 'neutral'> = {
  urgent: 'destructive',
  high:   'warning',
  med:    'info',
  low:    'neutral',
};

function PriorityPill({ priority }: { priority: string }) {
  return <Badge tone={PRIORITY_TONE_MAP[priority] ?? 'neutral'} size="sm" dot>{priority}</Badge>;
}

function OwnerDashboardSkeleton() {
  return (
    <Shell>
      <Skeleton height={160} shape="rect" style={{ borderRadius: 16 }} />
      <StatGrid $cols={4}>
        {[1, 2, 3, 4].map(i => <Skeleton key={i} height={96} shape="rect" />)}
      </StatGrid>
    </Shell>
  );
}

/* ── Owner ──────────────────────────────────────────────────────────── */

function OwnerDashboard() {
  const { data, isLoading } = useQuery<DashboardResponse>({
    queryKey: ['dashboard'],
    queryFn: () => api.get('/dashboard'),
  });
  const { data: brief, isLoading: briefLoading } = useQuery({
    queryKey: ['daily-brief'],
    queryFn: () => api.get<{ headline: string; focus_items: string[]; risks: string[]; suggestions: string[] }>('/ai/daily-brief'),
    retry: false,
  });

  if (isLoading) return <OwnerDashboardSkeleton />;
  if (!data) return (
    <Shell>
      <EmptyState
        icon={<AlertTriangle />}
        title="Dashboard unavailable"
        description="We couldn't load the dashboard. Try refreshing the page."
      />
    </Shell>
  );

  return (
    <Shell>
      <Hero $size="lg">
        <HeroContent>
          <HeroEyebrow>For your practice today</HeroEyebrow>
          <HeroBar>
            <div>
              <HeroTitle $large>My Day</HeroTitle>
              <HeroLead>Welcome back. Track deadlines, review backlog, and focus the firm on the highest-risk work first.</HeroLead>
            </div>
            <ChipRow>
              <GoldChip>{data.overdue_deadlines.length} overdue filings</GoldChip>
              <GhostChip>{data.overdue_tasks_count} overdue tasks</GhostChip>
            </ChipRow>
          </HeroBar>
        </HeroContent>
      </Hero>

      <StatGrid $cols={4}>
        <StatCard label="Active Clients"        value={data.stats.active_clients}                                icon={<Users />}        tone="info" />
        <StatCard label="Tasks Done (week)"     value={data.stats.tasks_done_this_week}                          icon={<CheckSquare />}  tone="success" />
        <StatCard label="Revenue (month)"       value={`₹${data.stats.revenue_billed_this_month.toLocaleString()}`} icon={<IndianRupee />}  tone="warning" />
        <StatCard label="Docs Pending"          value={data.stats.documents_pending_review}                      icon={<FileText />}     tone="primary" />
      </StatGrid>

      {/* Filing completion + receivables row */}
      <StatGrid $cols={6} style={{ gridTemplateColumns: undefined }}>
        {/* Filing completion — custom card with progress bar */}
        <div style={{
          gridColumn: 'span 2',
          background: 'var(--ledgr-card)',
          border: '1px solid var(--ledgr-border)',
          borderRadius: 12,
          padding: '12px 16px',
        }}>
          <Stack direction="row" align="center" gap={2} style={{ marginBottom: 6 }}>
            <BarChart3 style={{ width: 14, height: 14, color: 'var(--ledgr-primary)' }} />
            <span style={{ fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--ledgr-muted)' }}>
              GST Filings (this month)
            </span>
          </Stack>
          <p style={{ margin: 0, fontFamily: 'var(--ledgr-font-serif)', fontSize: 28, fontWeight: 700, fontVariantNumeric: 'tabular-nums', color: 'var(--ledgr-success)' }}>
            {data.stats.filings_done_this_month}
            <span style={{ fontSize: 14, fontFamily: 'var(--ledgr-font-sans)', fontWeight: 400, color: 'var(--ledgr-muted)', marginLeft: 4 }}>
              / {data.stats.filings_total_this_month || '—'}
            </span>
          </p>
          {data.stats.filings_total_this_month > 0 && (
            <>
              <FilingProgressBar
                $pct={Math.round((data.stats.filings_done_this_month / data.stats.filings_total_this_month) * 100)}
              />
              <FilingStatLabel>
                {Math.round((data.stats.filings_done_this_month / data.stats.filings_total_this_month) * 100)}% complete
              </FilingStatLabel>
            </>
          )}
          {data.stats.filings_total_this_month === 0 && (
            <FilingStatLabel>No cycles generated yet · <a href="/filing" style={{ color: 'var(--ledgr-primary)', textDecoration: 'none' }}>Go to Filing Hub →</a></FilingStatLabel>
          )}
        </div>

        {/* Unpaid invoices */}
        <div style={{
          gridColumn: 'span 2',
          background: data.stats.unpaid_invoices_count > 0 ? 'var(--ledgr-warning)10' : 'var(--ledgr-card)',
          border: `1px solid ${data.stats.unpaid_invoices_count > 0 ? 'var(--ledgr-warning)40' : 'var(--ledgr-border)'}`,
          borderRadius: 12,
          padding: '12px 16px',
        }}>
          <Stack direction="row" align="center" gap={2} style={{ marginBottom: 6 }}>
            <TrendingUp style={{ width: 14, height: 14, color: data.stats.unpaid_invoices_count > 0 ? 'var(--ledgr-warning)' : 'var(--ledgr-muted)' }} />
            <span style={{ fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--ledgr-muted)' }}>
              Outstanding Invoices
            </span>
          </Stack>
          <p style={{ margin: 0, fontFamily: 'var(--ledgr-font-serif)', fontSize: 28, fontWeight: 700, fontVariantNumeric: 'tabular-nums', color: data.stats.unpaid_invoices_count > 0 ? 'var(--ledgr-warning)' : 'var(--ledgr-success)' }}>
            {data.stats.unpaid_invoices_count > 0 ? `₹${data.stats.unpaid_invoices_amount.toLocaleString('en-IN')}` : '₹0'}
          </p>
          <FilingStatLabel>
            {data.stats.unpaid_invoices_count > 0
              ? <>{data.stats.unpaid_invoices_count} invoice{data.stats.unpaid_invoices_count !== 1 ? 's' : ''} unpaid · <a href="/billing" style={{ color: 'var(--ledgr-warning)', textDecoration: 'none' }}>Collect →</a></>
              : 'All invoices settled ✓'}
          </FilingStatLabel>
        </div>
      </StatGrid>

      {(brief || briefLoading) && (
        <BriefCard>
          <BriefHeader><Sparkles />AI Daily Brief</BriefHeader>
          {briefLoading ? (
            <p style={{ margin: 0, color: 'inherit' }}>Generating…</p>
          ) : brief ? (
            <>
              <BriefHeadline>{brief.headline}</BriefHeadline>
              {brief.focus_items.length > 0 && (
                <BriefSection>
                  <BriefSectionLabel>Focus</BriefSectionLabel>
                  <BriefList>{brief.focus_items.map((f, i) => <li key={i}><span className="bullet">•</span>{f}</li>)}</BriefList>
                </BriefSection>
              )}
              {brief.risks.length > 0 && (
                <BriefSection>
                  <BriefSectionLabel>Risks</BriefSectionLabel>
                  <BriefList>{brief.risks.map((r, i) => <li key={i}><AlertTriangle />{r}</li>)}</BriefList>
                </BriefSection>
              )}
              <BriefDisclaimer>AI-generated. Verify against official portals.</BriefDisclaimer>
            </>
          ) : null}
        </BriefCard>
      )}

      <TwoCol>
        <Card>
          <CardHeader>
            <CardTitle><Stack direction="row" align="center" gap={2}><Clock style={{ width: 16, height: 16 }} />Today's Deadlines ({data.deadlines_today.length})</Stack></CardTitle>
          </CardHeader>
          {data.deadlines_today.length === 0 ? (
            <EmptyState
              icon={<Calendar />}
              title="No deadlines today"
              description="A quiet day! Use it to clear backlog tasks."
            />
          ) : (
            <Stack gap={0}>
              {data.deadlines_today.map(d => (
                <ListItem key={d.id}>
                  <ListMeta>
                    <ListTitle>{d.title}</ListTitle>
                    <ListSub>{d.client_name}</ListSub>
                  </ListMeta>
                  <StatusBadge status={d.status} size="sm" />
                </ListItem>
              ))}
            </Stack>
          )}
        </Card>

        <Card>
          <CardHeader>
            <CardTitle><Stack direction="row" align="center" gap={2} style={{ color: 'var(--ledgr-destructive)' }}><AlertTriangle style={{ width: 16, height: 16 }} />Overdue ({data.overdue_deadlines.length})</Stack></CardTitle>
          </CardHeader>
          {data.overdue_deadlines.length === 0 ? (
            <EmptyState
              icon={<CheckCircle />}
              title="No overdue items"
              description="Excellent — your firm is on top of every filing."
            />
          ) : (
            <Stack gap={0}>
              {data.overdue_deadlines.slice(0, 8).map(d => (
                <ListItem key={d.id}>
                  <ListMeta>
                    <ListTitle>{d.title}</ListTitle>
                    <ListSub>{d.client_name} — {d.due_date}</ListSub>
                  </ListMeta>
                  <StatusBadge status="overdue" size="sm" />
                </ListItem>
              ))}
            </Stack>
          )}
        </Card>
      </TwoCol>

      {data.at_risk_clients.length > 0 && (
        <Card>
          <CardHeader><CardTitle>At-Risk Clients (deadlines within 3 days)</CardTitle></CardHeader>
          <Stack direction="row" gap={2} wrap>
            {data.at_risk_clients.map(c => (
              <Badge key={c.client_id} tone="warning" outline>{c.client_name} ({c.pending_count} pending)</Badge>
            ))}
          </Stack>
        </Card>
      )}

      <Disclaimer>Due dates are indicative. Always verify against official GST/MCA/Income-Tax portals.</Disclaimer>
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
  const doneTasks = tasks.filter(t => t.status === 'done');

  return (
    <Shell>
      <Hero>
        <HeroContent>
          <HeroEyebrow>Your workspace</HeroEyebrow>
          <HeroTitle>Good morning, {name?.split(' ')[0]}</HeroTitle>
          <HeroLead>You have {pendingTasks.length} open tasks · {deadlines.length} overdue filings in the firm.</HeroLead>
        </HeroContent>
      </Hero>

      <StatGrid $cols={4}>
        <StatCard label="My Open Tasks" value={pendingTasks.length} tone="warning" />
        <StatCard label="Completed"     value={doneTasks.length}    tone="success" />
        <StatCard label="Firm Overdue"  value={deadlines.length}    tone="destructive" />
        <StatCard label="Urgent Tasks"  value={pendingTasks.filter(t => t.priority === 'urgent').length} tone="destructive" />
      </StatGrid>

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
            <InlineLink to="/tasks">View all tasks →</InlineLink>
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
            {deadlines.length > 6 && <InlineLink to="/compliance">View all {deadlines.length} →</InlineLink>}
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

  const todayTasks = myTasks.filter(t => t.status !== 'done');
  const overdueTasks = myTasks.filter(t => {
    if (!t.due_date || t.status === 'done') return false;
    return new Date(t.due_date) < new Date();
  });
  const doneTasks = myTasks.filter(t => t.status === 'done');

  return (
    <Shell>
      <Hero>
        <HeroContent>
          <HeroEyebrow>Your day</HeroEyebrow>
          <HeroTitle>Hi, {name?.split(' ')[0] || 'there'}</HeroTitle>
          <HeroLead>
            {todayTasks.length === 0
              ? "You're all caught up! Great work."
              : `You have ${todayTasks.length} task${todayTasks.length !== 1 ? 's' : ''} to work on.`}
          </HeroLead>
        </HeroContent>
      </Hero>

      <StatGrid $cols={3}>
        <PriorityBorder $tone="warning">
          <StatCard label="Open" value={todayTasks.length} tone="warning" />
        </PriorityBorder>
        <PriorityBorder $tone="success">
          <StatCard label="Done" value={doneTasks.length} tone="success" />
        </PriorityBorder>
        <PriorityBorder $tone="destructive">
          <StatCard label="Overdue" value={overdueTasks.length} tone="destructive" />
        </PriorityBorder>
      </StatGrid>

      <Card>
        <CardHeader>
          <CardTitle><Stack direction="row" align="center" gap={2}><CheckSquare style={{ width: 16, height: 16 }} />My Tasks</Stack></CardTitle>
        </CardHeader>
        {todayTasks.length === 0 ? (
          <EmptyState
            icon={<CheckCircle />}
            title="All tasks complete!"
            description="Take a moment to review your completed work or plan the next sprint."
          />
        ) : (
          <Stack gap={0}>
            {todayTasks.map(t => {
              const isOverdue = !!overdueTasks.find(o => o.id === t.id);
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
            <InlineLink to="/tasks">Open full board →</InlineLink>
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
  if (role === 'owner') return <OwnerDashboard />;
  if (role === 'maintainer') return <MaintainerDashboard />;
  return <StaffDashboard />;
}
