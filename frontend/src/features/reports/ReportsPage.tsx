/**
 * ReportsPage — fully migrated to @ledgr/ui. No Tailwind, no shadcn.
 */
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import styled from 'styled-components';
import {
  Card,
  Select, Tabs, TabsList, TabsTrigger, TabsContent,
  Badge, StatCard, EmptyState, PageHeader, Stack,
} from '@ledgr/ui';
import {
  BarChart2, Users, FileText, CheckSquare, IndianRupee,
  TrendingUp, TrendingDown, Minus, Activity, AlertCircle,
  CheckCircle2, Clock, Calendar, PauseCircle, CircleDollarSign, Flame,
} from 'lucide-react';
import { api } from '@/api/client';
import { QueryError } from '@/components/QueryError';
import { getFinancialYear } from '@/lib/format';
import type { Client, ComplianceEvent, Task, Invoice } from '@/types';

/* ── Helpers ────────────────────────────────────────────────────────── */
/* FY logic lives in @/lib/format (getFinancialYear). */

const currentFY = () => getFinancialYear();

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

const StatGrid = styled.div<{ $cols: 3 | 4 | 5 }>`
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: ${({ theme }) => theme.spacing[3]};

  @media (min-width: ${({ theme }) => theme.breakpoint.lg}) {
    grid-template-columns: repeat(${({ $cols }) => $cols}, 1fr);
  }
`;

const TwoCol = styled.div`
  display: grid;
  grid-template-columns: 1fr;
  gap: ${({ theme }) => theme.spacing[3]};

  @media (min-width: ${({ theme }) => theme.breakpoint.md}) {
    grid-template-columns: 1fr 1fr;
  }
`;

const Row = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: ${({ theme }) => theme.typography.fontSize.sm};
`;

const Muted = styled.span`
  color: ${({ theme }) => theme.color.mutedForeground};
`;

const Bar = styled.div`
  flex: 1;
  height: 6px;
  background: ${({ theme }) => theme.color.muted};
  border-radius: ${({ theme }) => theme.radii.full};
  overflow: hidden;
`;

const BarFill = styled.div<{ $pct: number; $tone?: 'primary' | 'success' | 'warning' | 'destructive' | 'info' | 'muted' }>`
  height: 100%;
  width: ${({ $pct }) => $pct}%;
  border-radius: ${({ theme }) => theme.radii.full};
  background: ${({ theme, $tone }) => ({
    primary:     theme.color.primary,
    success:     theme.color.success,
    warning:     theme.color.warning,
    destructive: theme.color.destructive,
    info:        theme.color.info,
    muted:       theme.color.mutedForeground,
  }[$tone ?? 'primary'])};
  transition: width ${({ theme }) => theme.motion.duration.slow} ${({ theme }) => theme.motion.easing.standard};
`;

const InlineBar = styled.div`
  width: 72px;
  height: 5px;
  background: ${({ theme }) => theme.color.muted};
  border-radius: ${({ theme }) => theme.radii.full};
  overflow: hidden;
`;

const PctNum = styled.span`
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  color: ${({ theme }) => theme.color.mutedForeground};
  width: 28px;
  text-align: right;
`;

const ScoreRow = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[3]};
  padding: ${({ theme }) => `${theme.spacing[2]} 0`};
  border-bottom: 1px solid ${({ theme }) => theme.color.border};

  &:last-child { border-bottom: none; }
`;

const ScoreNum = styled.div<{ $tone: 'success' | 'primary' | 'warning' | 'destructive' }>`
  width: 36px;
  text-align: right;
  font-size: ${({ theme }) => theme.typography.fontSize.base};
  font-weight: ${({ theme }) => theme.typography.fontWeight.bold};
  flex-shrink: 0;
  color: ${({ theme, $tone }) => ({
    success:     theme.color.success,
    primary:     theme.color.primary,
    warning:     theme.color.warning,
    destructive: theme.color.destructive,
  }[$tone])};
`;

const ScoreBar = styled.div`
  width: 80px;
  height: 6px;
  background: ${({ theme }) => theme.color.muted};
  border-radius: ${({ theme }) => theme.radii.full};
  overflow: hidden;
  flex-shrink: 0;
`;

/* ── Sub-component: progress bar ────────────────────────────────────── */

function ProgressBar({
  value, max, tone = 'primary',
}: { value: number; max: number; tone?: 'primary' | 'success' | 'warning' | 'destructive' | 'info' | 'muted' }) {
  const pct = max > 0 ? Math.round((value / max) * 100) : 0;
  return (
    <Stack direction="row" align="center" gap={2}>
      <Bar><BarFill $pct={pct} $tone={tone} /></Bar>
      <PctNum>{pct}%</PctNum>
    </Stack>
  );
}

/* ── Page ───────────────────────────────────────────────────────────── */

export function ReportsPage() {
  return (
    <Shell>
      <PageHeader
        icon={<BarChart2 />}
        eyebrow="Practice Analytics"
        title="Reports"
        subtitle="Practice performance at a glance"
      />

      <Tabs defaultValue="compliance" variant="underline">
        <TabsList>
          <TabsTrigger value="compliance"><FileText style={{ width: 14, height: 14 }} />Compliance</TabsTrigger>
          <TabsTrigger value="clients"><Users style={{ width: 14, height: 14 }} />Clients</TabsTrigger>
          <TabsTrigger value="tasks"><CheckSquare style={{ width: 14, height: 14 }} />Tasks</TabsTrigger>
          <TabsTrigger value="billing"><IndianRupee style={{ width: 14, height: 14 }} />Billing</TabsTrigger>
          <TabsTrigger value="at_risk"><Activity style={{ width: 14, height: 14 }} />At-Risk</TabsTrigger>
        </TabsList>

        <TabsContent value="compliance"><ComplianceReport /></TabsContent>
        <TabsContent value="clients"><ClientsReport /></TabsContent>
        <TabsContent value="tasks"><TasksReport /></TabsContent>
        <TabsContent value="billing"><BillingReport /></TabsContent>
        <TabsContent value="at_risk"><AtRiskReport /></TabsContent>
      </Tabs>
    </Shell>
  );
}

/* ── Compliance Report ──────────────────────────────────────────────── */

function ComplianceReport() {
  const [fyFilter, setFyFilter] = useState(currentFY());

  const { data: events = [], isError, error, refetch } = useQuery<ComplianceEvent[]>({
    queryKey: ['compliance-events', 'all'],
    queryFn: () => api.get('/compliance/events'),
  });

  const availableFYs = Array.from(new Set(events.map(e => getFinancialYear(e.due_date)))).sort().reverse();
  const fyEvents = fyFilter === 'all' ? events : events.filter(e => getFinancialYear(e.due_date) === fyFilter);

  const total    = fyEvents.length;
  const filed    = fyEvents.filter(e => e.status === 'filed').length;
  const overdue  = fyEvents.filter(e => e.status === 'overdue').length;
  const due      = fyEvents.filter(e => e.status === 'due').length;
  const upcoming = fyEvents.filter(e => e.status === 'upcoming').length;

  const typeGroups: Record<string, { total: number; filed: number; overdue: number }> = {};
  for (const e of fyEvents) {
    let type = 'Other';
    const k = (e.kind || '').toLowerCase();
    const t = (e.title || '').toLowerCase();
    if (k.includes('gst') || t.includes('gst')) type = 'GST';
    else if (k.includes('tds') || t.includes('tds')) type = 'TDS';
    else if (k.includes('itr') || t.includes('itr') || t.includes('income tax')) type = 'ITR';
    else if (k.includes('roc') || t.includes('roc') || t.includes('mca')) type = 'ROC / MCA';
    else if (k.includes('audit') || t.includes('audit')) type = 'Audit';
    else if (k.includes('pf') || k.includes('esi') || t.includes('pf') || t.includes('esi')) type = 'PF / ESI';
    if (!typeGroups[type]) typeGroups[type] = { total: 0, filed: 0, overdue: 0 };
    typeGroups[type].total++;
    if (e.status === 'filed') typeGroups[type].filed++;
    if (e.status === 'overdue') typeGroups[type].overdue++;
  }

  // Reports derive every number from these rows. On a failed fetch the
  // fallback [] would render a confident-looking report full of zeros —
  // worse than no report at all for a compliance product.
  if (isError) return <QueryError error={error} onRetry={refetch} what="compliance data" />;
  return (
    <Stack gap={4}>
      <Stack direction="row" align="center" gap={3}>
        <div style={{ width: 160 }}>
          <Select
            value={fyFilter}
            onChange={setFyFilter}
            options={[
              { value: 'all', label: 'All Years' },
              ...availableFYs.map(fy => ({ value: fy, label: `FY ${fy}` })),
            ]}
            aria-label="Financial year"
          />
        </div>
        <Muted style={{ fontSize: 12 }}>{total} total events</Muted>
      </Stack>

      <StatGrid $cols={4}>
        <StatCard label="Filed"     value={filed}    tone="success"                                icon={<CheckCircle2 />}  hint={`of ${total}`} />
        <StatCard label="Overdue"   value={overdue}  tone={overdue > 0 ? 'destructive' : 'default'} icon={<AlertCircle />} />
        <StatCard label="Due Today" value={due}      tone={due > 0 ? 'warning' : 'default'}       icon={<Clock />} />
        <StatCard label="Upcoming"  value={upcoming}                                               icon={<Calendar />} />
      </StatGrid>

      {Object.keys(typeGroups).length > 0 && (
        <Card
          title={`Compliance by Type — FY ${fyFilter}`}
          action={<Muted style={{ fontSize: 12 }}>{total > 0 ? Math.round((filed / total) * 100) : 0}% filed overall</Muted>}
        >
          <Stack gap={3}>
            {Object.entries(typeGroups)
              .sort((a, b) => b[1].total - a[1].total)
              .map(([type, stats]) => (
                <Stack gap={1} key={type}>
                  <Row>
                    <Stack direction="row" align="center" gap={2}>
                      <span style={{ fontSize: 13, fontWeight: 500 }}>{type}</span>
                      {stats.overdue > 0 && <Badge tone="destructive" size="sm">{stats.overdue} overdue</Badge>}
                    </Stack>
                    <Muted style={{ fontSize: 12 }}>{stats.filed}/{stats.total}</Muted>
                  </Row>
                  <ProgressBar value={stats.filed} max={stats.total} />
                </Stack>
              ))}
          </Stack>
        </Card>
      )}

      {total === 0 && (
        <EmptyState
          icon={<AlertCircle />}
          title="No compliance events"
          description="Generate deadlines from the Compliance page."
        />
      )}
    </Stack>
  );
}

/* ── Clients Report ─────────────────────────────────────────────────── */

function ClientsReport() {
  const { data: clients = [], isError, error, refetch } = useQuery<Client[]>({
    queryKey: ['clients', ''],
    queryFn: () => api.get('/clients?search='),
  });

  const active     = clients.filter(c => c.status === 'active').length;
  const dormant    = clients.filter(c => c.status === 'dormant').length;
  const offboarded = clients.filter(c => c.status === 'offboarded').length;
  const high       = clients.filter(c => c.priority === 'high').length;
  const medium     = clients.filter(c => c.priority === 'medium').length;
  const low        = clients.filter(c => c.priority === 'low').length;

  const typeMap: Record<string, number> = {};
  for (const c of clients) typeMap[c.client_type] = (typeMap[c.client_type] || 0) + 1;
  const CLIENT_TYPE_LABELS: Record<string, string> = {
    individual: 'Individual', proprietorship: 'Proprietorship', partnership: 'Partnership',
    llp: 'LLP', pvt_ltd: 'Pvt Ltd', trust: 'Trust',
  };

  const gstMonthly   = clients.filter(c => c.gst_frequency === 'monthly').length;
  const gstQuarterly = clients.filter(c => c.gst_frequency === 'quarterly').length;
  const gstAnnually  = clients.filter(c => c.gst_frequency === 'annually').length;
  const noGst        = clients.filter(c => !c.gst_frequency).length;

  // Reports derive every number from these rows. On a failed fetch the
  // fallback [] would render a confident-looking report full of zeros —
  // worse than no report at all for a compliance product.
  if (isError) return <QueryError error={error} onRetry={refetch} what="client data" />;
  return (
    <Stack gap={4}>
      <StatGrid $cols={4}>
        <StatCard label="Total Clients" value={clients.length}                                          icon={<Users />} />
        <StatCard label="Active"        value={active}          tone="success"                          icon={<CheckCircle2 />} />
        <StatCard label="Dormant"       value={dormant}         tone={dormant > 0 ? 'warning' : 'default'} icon={<PauseCircle />} />
        <StatCard label="High Priority" value={high}            tone={high > 0 ? 'destructive' : 'default'} icon={<Flame />} />
      </StatGrid>

      <TwoCol>
        <Card title="Client Status">
          <Stack gap={2}>
            {[
              { label: 'Active',     value: active,     tone: 'success' as const },
              { label: 'Dormant',    value: dormant,    tone: 'warning' as const },
              { label: 'Offboarded', value: offboarded, tone: 'muted'   as const },
            ].map(row => (
              <Stack gap={1} key={row.label}>
                <Row><Muted>{row.label}</Muted><strong>{row.value}</strong></Row>
                <ProgressBar value={row.value} max={clients.length} tone={row.tone} />
              </Stack>
            ))}
          </Stack>
        </Card>

        <Card title="Client Priority">
          <Stack gap={2}>
            {[
              { label: 'High',   value: high,   tone: 'destructive' as const },
              { label: 'Medium', value: medium, tone: 'warning'     as const },
              { label: 'Low',    value: low,    tone: 'success'     as const },
            ].map(row => (
              <Stack gap={1} key={row.label}>
                <Row>
                  <Badge tone={row.tone} dot size="sm">{row.label}</Badge>
                  <strong>{row.value}</strong>
                </Row>
                <ProgressBar value={row.value} max={clients.length} tone={row.tone} />
              </Stack>
            ))}
          </Stack>
        </Card>

        <Card title="Client Types">
          <Stack gap={2}>
            {Object.entries(typeMap)
              .sort((a, b) => b[1] - a[1])
              .map(([type, count]) => (
                <Row key={type}>
                  <Muted>{CLIENT_TYPE_LABELS[type] || type}</Muted>
                  <Stack direction="row" align="center" gap={2}>
                    <InlineBar><BarFill $pct={clients.length ? (count / clients.length) * 100 : 0} /></InlineBar>
                    <strong style={{ width: 16 }}>{count}</strong>
                  </Stack>
                </Row>
              ))}
          </Stack>
        </Card>

        <Card title="GST Filing Frequency">
          <Stack gap={2}>
            {[
              { label: 'Monthly',   value: gstMonthly },
              { label: 'Quarterly', value: gstQuarterly },
              { label: 'Annually',  value: gstAnnually },
              { label: 'No GST',    value: noGst },
            ].map(row => (
              <Row key={row.label}>
                <Muted>{row.label}</Muted>
                <Stack direction="row" align="center" gap={2}>
                  <InlineBar><BarFill $pct={clients.length ? (row.value / clients.length) * 100 : 0} /></InlineBar>
                  <strong style={{ width: 16 }}>{row.value}</strong>
                </Stack>
              </Row>
            ))}
          </Stack>
        </Card>
      </TwoCol>
    </Stack>
  );
}

/* ── Tasks Report ───────────────────────────────────────────────────── */

function TasksReport() {
  const { data: tasks = [], isError, error, refetch } = useQuery<Task[]>({
    queryKey: ['tasks', 'all'],
    queryFn: () => api.get('/tasks'),
  });

  const todo          = tasks.filter(t => t.status === 'todo').length;
  const inProgress    = tasks.filter(t => t.status === 'in_progress').length;
  const inReview      = tasks.filter(t => t.status === 'in_review').length;
  const waitingClient = tasks.filter(t => t.status === 'waiting_client').length;
  const done          = tasks.filter(t => t.status === 'done').length;

  const overdueTasks  = tasks.filter(t => t.due_date && new Date(t.due_date) < new Date() && t.status !== 'done').length;
  const highPriority  = tasks.filter(t => t.priority === 'high').length;
  const billable      = tasks.filter(t => t.is_billable).length;
  const billed        = tasks.filter(t => t.billed_invoice_id).length;
  const completionRate = tasks.length > 0 ? Math.round((done / tasks.length) * 100) : 0;

  const statuses = [
    { label: 'To Do',          value: todo,          tone: 'muted'   as const },
    { label: 'In Progress',    value: inProgress,    tone: 'info'    as const },
    { label: 'In Review',      value: inReview,      tone: 'primary' as const },
    { label: 'Waiting Client', value: waitingClient, tone: 'warning' as const },
    { label: 'Done',           value: done,          tone: 'success' as const },
  ];

  // Reports derive every number from these rows. On a failed fetch the
  // fallback [] would render a confident-looking report full of zeros —
  // worse than no report at all for a compliance product.
  if (isError) return <QueryError error={error} onRetry={refetch} what="task data" />;
  return (
    <Stack gap={4}>
      <StatGrid $cols={4}>
        <StatCard label="Total Tasks"    value={tasks.length}                                                   icon={<CheckSquare />} />
        <StatCard label="Completed"      value={`${completionRate}%`}  hint={`${done} tasks`} tone="success"   icon={<CheckCircle2 />} />
        <StatCard label="Overdue"        value={overdueTasks}           tone={overdueTasks > 0 ? 'destructive' : 'default'} icon={<AlertCircle />} />
        <StatCard label="Waiting Client" value={waitingClient}          tone={waitingClient > 0 ? 'warning' : 'default'}    icon={<Clock />} />
      </StatGrid>

      <TwoCol>
        <Card title="Tasks by Status">
          <Stack gap={2}>
            {statuses.map(row => (
              <Stack gap={1} key={row.label}>
                <Row><Muted>{row.label}</Muted><strong>{row.value}</strong></Row>
                <ProgressBar value={row.value} max={tasks.length} tone={row.tone} />
              </Stack>
            ))}
          </Stack>
        </Card>

        <Card title="Billing">
          <Stack gap={3}>
            <Stack gap={1}>
              <Row><Muted>Billable Tasks</Muted><strong>{billable}</strong></Row>
              <ProgressBar value={billable} max={tasks.length} />
            </Stack>
            <Stack gap={1}>
              <Row><Muted>Billed</Muted><strong>{billed}</strong></Row>
              <ProgressBar value={billed} max={billable || 1} tone="success" />
            </Stack>
            <div style={{ paddingTop: 6, borderTop: '1px solid var(--ledgr-border)' }}>
              <Row><Muted>High Priority</Muted><Badge tone="destructive" size="sm">{highPriority}</Badge></Row>
            </div>
          </Stack>
        </Card>
      </TwoCol>
    </Stack>
  );
}

/* ── Billing Report ─────────────────────────────────────────────────── */

function BillingReport() {
  const { data: invoices = [], isError, error, refetch } = useQuery<Invoice[]>({
    queryKey: ['invoices', 'all'],
    queryFn: () => api.get('/invoices'),
  });

  const totalBilled  = invoices.reduce((s, inv) => s + inv.total, 0);
  const totalPaid    = invoices.filter(inv => inv.status === 'paid').reduce((s, inv) => s + inv.total, 0);
  const totalPending = invoices.filter(inv => inv.status === 'sent' || inv.status === 'viewed').reduce((s, inv) => s + inv.total, 0);
  const totalOverdue = invoices.filter(inv => inv.status === 'overdue').reduce((s, inv) => s + inv.total, 0);

  const paid         = invoices.filter(inv => inv.status === 'paid').length;
  const sent         = invoices.filter(inv => inv.status === 'sent').length;
  const overdueCount = invoices.filter(inv => inv.status === 'overdue').length;
  const draft        = invoices.filter(inv => inv.status === 'draft').length;
  const collectionRate = totalBilled > 0 ? Math.round((totalPaid / totalBilled) * 100) : 0;

  function fmt(n: number) {
    if (n >= 100000) return `₹${(n / 100000).toFixed(1)}L`;
    if (n >= 1000) return `₹${(n / 1000).toFixed(1)}K`;
    return `₹${n.toLocaleString()}`;
  }

  // Reports derive every number from these rows. On a failed fetch the
  // fallback [] would render a confident-looking report full of zeros —
  // worse than no report at all for a compliance product.
  if (isError) return <QueryError error={error} onRetry={refetch} what="billing data" />;
  return (
    <Stack gap={4}>
      <StatGrid $cols={4}>
        <StatCard label="Total Billed" value={fmt(totalBilled)}                                                icon={<CircleDollarSign />} />
        <StatCard label="Collected"    value={fmt(totalPaid)}    tone="success"                               icon={<CheckCircle2 />} />
        <StatCard label="Outstanding"  value={fmt(totalPending)} tone={totalPending > 0 ? 'warning' : 'default'}    icon={<Clock />} />
        <StatCard label="Overdue"      value={fmt(totalOverdue)} tone={totalOverdue > 0 ? 'destructive' : 'default'} icon={<AlertCircle />} />
      </StatGrid>

      <Card
        icon={<TrendingUp style={{ width: 14, height: 14 }} />}
        title="Invoice Status Breakdown"
        action={
          <Stack direction="row" align="center" gap={2}>
            <Muted style={{ fontSize: 12 }}>Collection rate</Muted>
            <strong style={{ fontSize: 13 }}>{collectionRate}%</strong>
          </Stack>
        }
      >
        <Stack gap={2}>
          {[
            { label: 'Paid',           value: paid,         tone: 'success'     as const },
            { label: 'Sent / Pending', value: sent,         tone: 'info'        as const },
            { label: 'Overdue',        value: overdueCount, tone: 'destructive' as const },
            { label: 'Draft',          value: draft,        tone: 'muted'       as const },
          ].map(row => (
            <Stack gap={1} key={row.label}>
              <Row><Muted>{row.label}</Muted><strong>{row.value}</strong></Row>
              <ProgressBar value={row.value} max={invoices.length || 1} tone={row.tone} />
            </Stack>
          ))}
        </Stack>
      </Card>

      {invoices.length === 0 && (
        <EmptyState
          icon={<IndianRupee />}
          title="No invoices yet"
          description="Create invoices from the Billing page."
        />
      )}
    </Stack>
  );
}

/* ── At-Risk Report ─────────────────────────────────────────────────── */

function AtRiskReport() {
  const clientsQ  = useQuery<Client[]>({
    queryKey: ['clients', ''],
    queryFn: () => api.get('/clients?search='),
  });
  const eventsQ   = useQuery<ComplianceEvent[]>({
    queryKey: ['compliance-events', 'all'],
    queryFn: () => api.get('/compliance/events'),
  });
  const tasksQ    = useQuery<Task[]>({
    queryKey: ['tasks', 'all'],
    queryFn: () => api.get('/tasks'),
  });
  const invoicesQ = useQuery<Invoice[]>({
    queryKey: ['invoices', 'all'],
    queryFn: () => api.get('/invoices'),
  });

  const clients  = clientsQ.data  ?? [];
  const events   = eventsQ.data   ?? [];
  const tasks    = tasksQ.data    ?? [];
  const invoices = invoicesQ.data ?? [];

  // Risk scores combine all four sources, so ANY failure understates risk —
  // a client would silently look safe because their overdue events didn't load.
  // Refuse to render a partial risk assessment.
  const failed = [clientsQ, eventsQ, tasksQ, invoicesQ].find(q => q.isError);
  if (failed) {
    return (
      <QueryError
        error={failed.error}
        onRetry={() => { void clientsQ.refetch(); void eventsQ.refetch(); void tasksQ.refetch(); void invoicesQ.refetch(); }}
        what="the at-risk report"
      />
    );
  }

  type Tone = 'success' | 'primary' | 'warning' | 'destructive';
  type ClientRisk = {
    client: Client;
    score: number;
    label: string;
    tone: Tone;
    Icon: React.ElementType;
    reasons: string[];
  };

  const clientRisks: ClientRisk[] = clients
    .filter(c => c.status === 'active')
    .map(c => {
      const cEvents   = events.filter(e => e.client_id === c.id);
      const cTasks    = tasks.filter(t => t.client_id === c.id);
      const cInvoices = invoices.filter(i => i.client_id === c.id);

      const overdueE = cEvents.filter(e => e.status === 'overdue').length;
      const overdueT = cTasks.filter(t => t.due_date && new Date(t.due_date) < new Date() && t.status !== 'done').length;
      const unpaidI  = cInvoices.filter(i => i.status !== 'paid' && i.due_on && new Date(i.due_on) < new Date()).length;

      let score = 100;
      score -= Math.min(overdueE * 8, 40);
      score -= Math.min(overdueT * 5, 25);
      score -= Math.min(unpaidI * 10, 20);
      score = Math.max(0, score);

      const reasons: string[] = [];
      if (overdueE > 0) reasons.push(`${overdueE} overdue filing${overdueE > 1 ? 's' : ''}`);
      if (overdueT > 0) reasons.push(`${overdueT} overdue task${overdueT > 1 ? 's' : ''}`);
      if (unpaidI > 0) reasons.push(`${unpaidI} unpaid invoice${unpaidI > 1 ? 's' : ''}`);

      const cfg: { label: string; tone: Tone; Icon: React.ElementType } =
        score >= 80 ? { label: 'Excellent',       tone: 'success',     Icon: TrendingUp }   :
        score >= 60 ? { label: 'Good',            tone: 'primary',     Icon: Minus }        :
        score >= 40 ? { label: 'Needs Attention', tone: 'warning',     Icon: TrendingDown } :
                      { label: 'At Risk',         tone: 'destructive', Icon: TrendingDown };

      return { client: c, score, ...cfg, reasons };
    })
    .sort((a, b) => a.score - b.score);

  const atRisk         = clientRisks.filter(r => r.score < 60);
  const needsAttention = clientRisks.filter(r => r.score >= 60 && r.score < 80);
  const healthy        = clientRisks.filter(r => r.score >= 80);

  const priorityTone: Record<string, 'destructive' | 'warning' | 'success'> = {
    high: 'destructive', medium: 'warning', low: 'success',
  };

  return (
    <Stack gap={4}>
      <StatGrid $cols={3}>
        <StatCard label="At Risk"        value={atRisk.length}         tone={atRisk.length > 0 ? 'destructive' : 'default'}     icon={<AlertCircle />}  hint="score < 60" />
        <StatCard label="Needs Attention" value={needsAttention.length} tone={needsAttention.length > 0 ? 'warning' : 'default'} icon={<TrendingDown />} hint="score 60–79" />
        <StatCard label="Healthy"         value={healthy.length}        tone="success"                                           icon={<TrendingUp />}   hint="score ≥ 80" />
      </StatGrid>

      {clientRisks.length === 0 ? (
        <EmptyState icon={<Activity />} title="No active clients to analyse" description="Add active clients to see health scores." />
      ) : (
        <Card title="All Active Clients — Health Scores">
          <Stack gap={0}>
            {clientRisks.map(({ client, score, label, tone, Icon, reasons }) => (
              <ScoreRow key={client.id}>
                <ScoreNum $tone={tone}>{score}</ScoreNum>
                <ScoreBar><BarFill $pct={score} $tone={tone} /></ScoreBar>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <Stack direction="row" align="center" gap={2}>
                    <strong style={{ fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{client.name}</strong>
                    <Badge tone={tone} size="sm">
                      <Icon style={{ width: 11, height: 11 }} />
                      {label}
                    </Badge>
                  </Stack>
                  {reasons.length > 0 && <Muted style={{ fontSize: 11 }}>{reasons.join(' · ')}</Muted>}
                </div>
                <Badge tone={priorityTone[client.priority] ?? 'neutral'} size="sm">{client.priority}</Badge>
              </ScoreRow>
            ))}
          </Stack>
        </Card>
      )}
    </Stack>
  );
}
