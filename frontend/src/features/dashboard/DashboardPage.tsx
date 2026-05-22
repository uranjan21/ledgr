import { useQuery } from '@tanstack/react-query';
import { api } from '@/api/client';
import type { DashboardResponse } from '@/types';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Users, CheckCircle, IndianRupee, FileText, AlertTriangle, Clock, Sparkles } from 'lucide-react';

function StatusBadge({ status }: { status: string }) {
  const colors: Record<string, string> = {
    upcoming: 'bg-[#ebe6d8] text-[#114b3f]',
    due: 'bg-[#e0c781] text-[#3a2c08]',
    overdue: 'bg-[#b5532a] text-white',
    filed: 'bg-[#3d7a5f] text-white',
  };
  return <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${colors[status] || 'bg-gray-100 text-gray-800'}`}>{status}</span>;
}

export function DashboardPage() {
  const { data, isLoading } = useQuery<DashboardResponse>({
    queryKey: ['dashboard'],
    queryFn: () => api.get('/dashboard'),
  });

  const { data: brief, isLoading: briefLoading } = useQuery({
    queryKey: ['daily-brief'],
    queryFn: () => api.get<{ headline: string; focus_items: string[]; risks: string[]; suggestions: string[] }>('/ai/daily-brief'),
    retry: false,
  });

  if (isLoading) return <div className="p-8 text-muted-foreground">Loading dashboard...</div>;
  if (!data) return <div className="p-8 text-muted-foreground">No data available</div>;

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

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Active Clients</p>
                <p className="text-3xl font-bold">{data.stats.active_clients}</p>
              </div>
              <Users className="h-8 w-8 text-primary/30" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Tasks Done This Week</p>
                <p className="text-3xl font-bold">{data.stats.tasks_done_this_week}</p>
              </div>
              <CheckCircle className="h-8 w-8 text-success/30" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Revenue This Month</p>
                <p className="text-3xl font-bold">₹{data.stats.revenue_billed_this_month.toLocaleString()}</p>
              </div>
              <IndianRupee className="h-8 w-8 text-warning/30" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Docs Pending Review</p>
                <p className="text-3xl font-bold">{data.stats.documents_pending_review}</p>
              </div>
              <FileText className="h-8 w-8 text-info/30" />
            </div>
          </CardContent>
        </Card>
      </div>

      {(brief || briefLoading) && (
        <Card className="border border-[#c8a449]/35 bg-[#0c372e] font-sans text-[#fdfbf4] shadow-[0_24px_60px_-28px_rgba(12,55,46,.75)]">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 font-heading text-lg font-semibold text-[#fdfbf4]">
              <Sparkles className="h-5 w-5 text-[#e0c781]" />
              AI Daily Brief
            </CardTitle>
          </CardHeader>
          <CardContent>
            {briefLoading ? (
              <p className="text-sm text-[#c5d3cd]">Generating your daily brief...</p>
            ) : brief ? (
              <div className="space-y-3">
                <p className="font-sans text-[0.95rem] font-semibold leading-6 text-[#fdfbf4]">{brief.headline}</p>
                {brief.focus_items.length > 0 && (
                  <div>
                    <p className="mb-1 font-sans text-sm font-semibold text-[#e0c781]">Focus Items</p>
                    <ul className="space-y-1 font-sans text-sm leading-6 text-[#eef3ef]">
                      {brief.focus_items.map((item, i) => <li key={i} className="flex items-start gap-2"><span className="text-[#e0c781]">•</span>{item}</li>)}
                    </ul>
                  </div>
                )}
                {brief.risks.length > 0 && (
                  <div>
                    <p className="mb-1 font-sans text-sm font-semibold text-[#e0c781]">Risks</p>
                    <ul className="space-y-1 font-sans text-sm leading-6 text-[#eef3ef]">
                      {brief.risks.map((r, i) => <li key={i} className="flex items-start gap-2"><AlertTriangle className="h-3 w-3 text-[#e0c781] mt-1 shrink-0" />{r}</li>)}
                    </ul>
                  </div>
                )}
                <p className="font-sans text-xs font-medium leading-5 text-[#d7e2dc] italic">AI-generated brief. Always verify against official portals.</p>
              </div>
            ) : null}
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Clock className="h-5 w-5" />
              Today's Deadlines ({data.deadlines_today.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            {data.deadlines_today.length === 0 ? (
              <p className="text-sm text-muted-foreground">No deadlines due today.</p>
            ) : (
              <div className="space-y-2">
                {data.deadlines_today.map((d) => (
                  <div key={d.id} className="flex items-center justify-between py-2 border-b border-border last:border-0">
                    <div>
                      <p className="text-sm font-medium">{d.title}</p>
                      <p className="text-xs text-muted-foreground">{d.client_name}</p>
                    </div>
                    <StatusBadge status={d.status} />
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="h-5 w-5" />
              Overdue ({data.overdue_deadlines.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            {data.overdue_deadlines.length === 0 ? (
              <p className="text-sm text-muted-foreground">No overdue filings!</p>
            ) : (
              <div className="space-y-2">
                {data.overdue_deadlines.slice(0, 10).map((d) => (
                  <div key={d.id} className="flex items-center justify-between py-2 border-b border-border last:border-0">
                    <div>
                      <p className="text-sm font-medium">{d.title}</p>
                      <p className="text-xs text-muted-foreground">{d.client_name} — due {d.due_date}</p>
                    </div>
                    <StatusBadge status="overdue" />
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {data.at_risk_clients.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>At-Risk Clients (deadlines within 3 days)</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-2">
              {data.at_risk_clients.map((c) => (
                <Badge key={c.client_id} variant="outline" className="border-warning text-warning">
                  {c.client_name} ({c.pending_count} pending)
                </Badge>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      <p className="text-xs text-muted-foreground text-center">
        Due dates are indicative. Always verify against official GST/MCA/Income-Tax portals; the government revises and extends dates.
      </p>
    </div>
  );
}
