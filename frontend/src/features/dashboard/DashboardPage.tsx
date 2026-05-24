import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { api } from '@/api/client';
import type { DashboardResponse, Task, ComplianceEvent } from '@/types';
import { useAuth } from '@/lib/auth';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  CheckCircle, AlertTriangle, Clock, Sparkles, CheckSquare, Calendar,
  Users, IndianRupee, FileText, TrendingUp, LayoutDashboard, Shield,
} from 'lucide-react';

// ── Shared Status Badge ───────────────────────────────────────────────────────
function StatusBadge({ status }: { status: string }) {
  const colors: Record<string, string> = {
    upcoming: 'bg-[#ebe6d8] text-[#114b3f]',
    due: 'bg-[#e0c781] text-[#3a2c08]',
    overdue: 'bg-[#b5532a] text-white',
    filed: 'bg-[#3d7a5f] text-white',
  };
  return <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${colors[status] || 'bg-gray-100 text-gray-800'}`}>{status}</span>;
}

const PRIORITY_COLORS: Record<string, string> = {
  urgent: 'bg-red-100 text-red-700', high: 'bg-orange-100 text-orange-700',
  med: 'bg-blue-100 text-blue-700', low: 'bg-gray-100 text-gray-600',
};

// ── Owner/Admin Dashboard ─────────────────────────────────────────────────────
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

  if (isLoading) return <div className="page-shell"><div className="h-40 rounded-2xl bg-muted animate-pulse mb-6" /><div className="grid grid-cols-2 lg:grid-cols-4 gap-4">{[1,2,3,4].map(i=><div key={i} className="h-24 rounded-xl bg-muted animate-pulse" />)}</div></div>;
  if (!data) return <div className="p-8 text-muted-foreground">No data</div>;

  return (
    <div className="page-shell">
      <div className="brand-panel rounded-2xl p-7">
        <span className="page-eyebrow text-[#e0c781] before:bg-[#e0c781]">For your practice today</span>
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h1 className="text-4xl font-bold text-white">My Day</h1>
            <p className="mt-2 max-w-2xl text-[#c5d3cd]">Welcome back. Track deadlines, review backlog, and focus the firm on the highest-risk work first.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <span className="gold-chip">{data.overdue_deadlines.length} overdue filings</span>
            <span className="rounded-full border border-white/15 px-2.5 py-1 text-xs font-bold text-[#c5d3cd]">{data.overdue_tasks_count} overdue tasks</span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Active Clients', value: data.stats.active_clients, icon: Users, color: 'text-blue-500' },
          { label: 'Tasks Done (week)', value: data.stats.tasks_done_this_week, icon: CheckSquare, color: 'text-green-500' },
          { label: 'Revenue (month)', value: `₹${data.stats.revenue_billed_this_month.toLocaleString()}`, icon: IndianRupee, color: 'text-amber-500' },
          { label: 'Docs Pending', value: data.stats.documents_pending_review, icon: FileText, color: 'text-purple-500' },
        ].map(({ label, value, icon: Icon, color }) => (
          <Card key={label} className="hover:shadow-md transition-shadow">
            <CardContent className="pt-5">
              <div className="flex items-center gap-2 mb-1.5">
                <Icon className={`h-4 w-4 ${color}`} />
                <p className="text-sm text-muted-foreground">{label}</p>
              </div>
              <p className="text-2xl font-bold">{value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {(brief || briefLoading) && (
        <Card className="border border-[#c8a449]/35 bg-[#0c372e] text-[#fdfbf4]">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-[#fdfbf4]">
              <Sparkles className="h-5 w-5 text-[#e0c781]" /> AI Daily Brief
            </CardTitle>
          </CardHeader>
          <CardContent>
            {briefLoading ? <p className="text-sm text-[#c5d3cd]">Generating...</p> : brief ? (
              <div className="space-y-3">
                <p className="font-semibold text-[#fdfbf4]">{brief.headline}</p>
                {brief.focus_items.length > 0 && (
                  <div>
                    <p className="text-sm font-semibold text-[#e0c781] mb-1">Focus</p>
                    <ul className="text-sm space-y-1 text-[#eef3ef]">{brief.focus_items.map((f, i) => <li key={i} className="flex gap-2"><span className="text-[#e0c781]">•</span>{f}</li>)}</ul>
                  </div>
                )}
                {brief.risks.length > 0 && (
                  <div>
                    <p className="text-sm font-semibold text-[#e0c781] mb-1">Risks</p>
                    <ul className="text-sm space-y-1 text-[#eef3ef]">{brief.risks.map((r, i) => <li key={i} className="flex gap-2"><AlertTriangle className="h-3 w-3 text-[#e0c781] mt-0.5 shrink-0" />{r}</li>)}</ul>
                  </div>
                )}
                <p className="text-xs text-[#d7e2dc] italic">AI-generated. Verify against official portals.</p>
              </div>
            ) : null}
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><Clock className="h-4 w-4" /> Today's Deadlines ({data.deadlines_today.length})</CardTitle></CardHeader>
          <CardContent>
            {data.deadlines_today.length === 0 ? <p className="text-sm text-muted-foreground">No deadlines today.</p> : (
              <div className="space-y-2">{data.deadlines_today.map(d => (
                <div key={d.id} className="flex items-center justify-between py-2 border-b border-border last:border-0">
                  <div><p className="text-sm font-medium">{d.title}</p><p className="text-xs text-muted-foreground">{d.client_name}</p></div>
                  <StatusBadge status={d.status} />
                </div>
              ))}</div>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2 text-destructive"><AlertTriangle className="h-4 w-4" /> Overdue ({data.overdue_deadlines.length})</CardTitle></CardHeader>
          <CardContent>
            {data.overdue_deadlines.length === 0 ? <p className="text-sm text-muted-foreground">No overdue!</p> : (
              <div className="space-y-2">{data.overdue_deadlines.slice(0, 8).map(d => (
                <div key={d.id} className="flex items-center justify-between py-2 border-b border-border last:border-0">
                  <div><p className="text-sm font-medium">{d.title}</p><p className="text-xs text-muted-foreground">{d.client_name} — {d.due_date}</p></div>
                  <StatusBadge status="overdue" />
                </div>
              ))}</div>
            )}
          </CardContent>
        </Card>
      </div>

      {data.at_risk_clients.length > 0 && (
        <Card>
          <CardHeader><CardTitle>At-Risk Clients (deadlines within 3 days)</CardTitle></CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-2">
              {data.at_risk_clients.map(c => (
                <Badge key={c.client_id} variant="outline" className="border-warning text-warning">{c.client_name} ({c.pending_count} pending)</Badge>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
      <p className="text-xs text-muted-foreground text-center">Due dates are indicative. Always verify against official GST/MCA/Income-Tax portals.</p>
    </div>
  );
}

// ── Maintainer Dashboard ──────────────────────────────────────────────────────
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
    <div className="page-shell">
      <div className="brand-panel rounded-2xl p-6">
        <span className="page-eyebrow text-[#e0c781] before:bg-[#e0c781]">Your workspace</span>
        <h1 className="text-3xl font-bold text-white">Good morning, {name?.split(' ')[0]}</h1>
        <p className="text-sm text-[#c5d3cd] mt-1">You have {pendingTasks.length} open tasks · {deadlines.length} overdue filings in the firm</p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: 'My Open Tasks', value: pendingTasks.length, color: 'text-warning' },
          { label: 'Completed', value: doneTasks.length, color: 'text-success' },
          { label: 'Firm Overdue', value: deadlines.length, color: 'text-destructive' },
          { label: 'Urgent Tasks', value: pendingTasks.filter(t => t.priority === 'urgent').length, color: 'text-destructive' },
        ].map(({ label, value, color }) => (
          <Card key={label}><CardContent className="pt-5"><p className="text-xs text-muted-foreground">{label}</p><p className={`text-2xl font-bold mt-1 ${color}`}>{value}</p></CardContent></Card>
        ))}
      </div>

      {brief && (
        <Card className="border border-[#c8a449]/35 bg-[#0c372e] text-[#fdfbf4]">
          <CardContent className="pt-4">
            <div className="flex items-center gap-2 mb-2"><Sparkles className="h-4 w-4 text-[#e0c781]" /><p className="text-sm font-semibold text-[#e0c781]">Today's Focus</p></div>
            <p className="text-sm text-[#fdfbf4]">{brief.headline}</p>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><CheckSquare className="h-4 w-4" /> My Tasks ({pendingTasks.length})</CardTitle></CardHeader>
        <CardContent>
          {pendingTasks.length === 0 ? <p className="text-sm text-muted-foreground">All caught up!</p> : (
            <div className="space-y-2">
              {pendingTasks.slice(0, 10).map(t => (
                <div key={t.id} className="flex items-center justify-between py-2 border-b border-border last:border-0">
                  <div>
                    <p className="text-sm font-medium">{t.title}</p>
                    {t.client_name && <p className="text-xs text-muted-foreground">{t.client_name}</p>}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`text-xs px-1.5 py-0.5 rounded ${PRIORITY_COLORS[t.priority]}`}>{t.priority}</span>
                    {t.due_date && <span className="text-xs text-muted-foreground">{t.due_date}</span>}
                  </div>
                </div>
              ))}
              <Link to="/tasks" className="text-xs text-primary hover:underline block pt-1">View all tasks →</Link>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2 text-destructive"><AlertTriangle className="h-4 w-4" /> Firm Overdue Filings ({deadlines.length})</CardTitle></CardHeader>
        <CardContent>
          {deadlines.length === 0 ? <p className="text-sm text-muted-foreground">No overdue filings!</p> : (
            <div className="space-y-2">
              {deadlines.slice(0, 6).map(d => (
                <div key={d.id} className="flex items-center justify-between py-2 border-b border-border last:border-0">
                  <div><p className="text-sm font-medium">{d.title}</p><p className="text-xs text-muted-foreground">{d.client_name} — {d.due_date}</p></div>
                  <StatusBadge status="overdue" />
                </div>
              ))}
              {deadlines.length > 6 && <Link to="/compliance" className="text-xs text-primary hover:underline block pt-1">View all {deadlines.length} →</Link>}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

// ── Staff/Employee Dashboard ──────────────────────────────────────────────────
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
    <div className="page-shell">
      <div className="brand-panel rounded-2xl p-6">
        <span className="page-eyebrow text-[#e0c781] before:bg-[#e0c781]">Your day</span>
        <h1 className="text-3xl font-bold text-white">Hi, {name?.split(' ')[0]} 👋</h1>
        <p className="text-sm text-[#c5d3cd] mt-1">
          {todayTasks.length === 0 ? 'You\'re all caught up! Great work.' : `You have ${todayTasks.length} task${todayTasks.length !== 1 ? 's' : ''} to work on.`}
        </p>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <Card className="border-l-4 border-l-warning">
          <CardContent className="pt-5"><p className="text-xs text-muted-foreground">Open</p><p className="text-3xl font-bold text-warning">{todayTasks.length}</p></CardContent>
        </Card>
        <Card className="border-l-4 border-l-success">
          <CardContent className="pt-5"><p className="text-xs text-muted-foreground">Done</p><p className="text-3xl font-bold text-success">{doneTasks.length}</p></CardContent>
        </Card>
        <Card className="border-l-4 border-l-destructive">
          <CardContent className="pt-5"><p className="text-xs text-muted-foreground">Overdue</p><p className="text-3xl font-bold text-destructive">{overdueTasks.length}</p></CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><CheckSquare className="h-4 w-4" /> My Tasks</CardTitle></CardHeader>
        <CardContent>
          {todayTasks.length === 0 ? (
            <div className="text-center py-8">
              <CheckCircle className="h-10 w-10 text-success mx-auto mb-2 opacity-60" />
              <p className="text-muted-foreground font-medium">All tasks complete!</p>
            </div>
          ) : (
            <div className="space-y-2">
              {todayTasks.map(t => (
                <div key={t.id} className={`flex items-center gap-3 py-2.5 border-b border-border last:border-0 ${overdueTasks.find(o => o.id === t.id) ? 'text-destructive' : ''}`}>
                  <span className={`text-xs px-1.5 py-0.5 rounded shrink-0 ${PRIORITY_COLORS[t.priority]}`}>{t.priority}</span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{t.title}</p>
                    {t.client_name && <p className="text-xs text-muted-foreground">{t.client_name}</p>}
                  </div>
                  {t.due_date && <span className="text-xs text-muted-foreground shrink-0">{t.due_date}</span>}
                </div>
              ))}
              <Link to="/tasks" className="text-xs text-primary hover:underline block pt-1">Open full board →</Link>
            </div>
          )}
        </CardContent>
      </Card>

      {upcoming.length > 0 && (
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><Calendar className="h-4 w-4" /> Filing Deadlines Due Today ({upcoming.length})</CardTitle></CardHeader>
          <CardContent>
            <div className="space-y-2">
              {upcoming.slice(0, 5).map(d => (
                <div key={d.id} className="flex items-center justify-between py-2 border-b border-border last:border-0">
                  <div><p className="text-sm font-medium">{d.title}</p><p className="text-xs text-muted-foreground">{d.client_name}</p></div>
                  <StatusBadge status="due" />
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

// ── Dashboard Router ──────────────────────────────────────────────────────────
export function DashboardPage() {
  const { role } = useAuth();
  if (role === 'owner') return <OwnerDashboard />;
  if (role === 'maintainer') return <MaintainerDashboard />;
  return <StaffDashboard />;
}
