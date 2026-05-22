import { useParams, Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/api/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { CheckSquare, Clock, ChevronLeft } from 'lucide-react';

interface EmployeeStats {
  user: { id: string; name: string; email: string; role: string };
  tasks_done: number;
  tasks_pending: number;
  recent_activity: Array<{ summary: string; type: string; created_at: string }>;
}

const ROLE_COLORS: Record<string, string> = {
  owner: 'bg-[#e0c781] text-[#3a2c08]',
  maintainer: 'bg-blue-100 text-blue-800',
  staff: 'bg-gray-100 text-gray-700',
};

export function EmployeePage() {
  const { id } = useParams<{ id: string }>();
  const { data, isLoading } = useQuery<EmployeeStats>({
    queryKey: ['employee-stats', id],
    queryFn: () => api.get(`/admin/staff/${id}/stats`),
    enabled: !!id,
  });

  if (isLoading) return <div className="page-shell"><div className="h-20 rounded-xl bg-muted animate-pulse mb-4" /><div className="grid grid-cols-2 gap-4">{[1,2].map(i=><div key={i} className="h-24 rounded-xl bg-muted animate-pulse" />)}</div></div>;
  if (!data) return <div className="page-shell text-muted-foreground">Not found</div>;

  const { user } = data;
  const initials = user.name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase();

  return (
    <div className="page-shell">
      <Link to="/admin" className="text-sm text-muted-foreground hover:text-foreground flex items-center gap-1 mb-2">
        <ChevronLeft className="h-4 w-4" /> Back to Admin
      </Link>

      <div className="flex items-center gap-4">
        <div className="h-14 w-14 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold text-lg">
          {initials}
        </div>
        <div>
          <h1 className="text-2xl font-bold">{user.name}</h1>
          <div className="flex items-center gap-2">
            <p className="text-muted-foreground text-sm">{user.email}</p>
            <span className={`text-xs px-2 py-0.5 rounded-full font-semibold ${ROLE_COLORS[user.role] || ROLE_COLORS.staff}`}>{user.role}</span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <Card>
          <CardContent className="pt-5 flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-success/10 flex items-center justify-center">
              <CheckSquare className="h-5 w-5 text-success" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Tasks Completed</p>
              <p className="text-2xl font-bold">{data.tasks_done}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5 flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-warning/10 flex items-center justify-center">
              <Clock className="h-5 w-5 text-warning" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Tasks Pending</p>
              <p className="text-2xl font-bold">{data.tasks_pending}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-sm flex items-center gap-2"><Clock className="h-4 w-4" /> Recent Firm Activity</CardTitle></CardHeader>
        <CardContent>
          {data.recent_activity.length === 0 ? (
            <p className="text-sm text-muted-foreground">No activity yet.</p>
          ) : (
            <div className="space-y-2">
              {data.recent_activity.map((a, i) => (
                <div key={i} className="flex items-start gap-2 py-2 border-b border-border last:border-0">
                  <Badge variant="outline" className="text-[10px] shrink-0 mt-0.5">{a.type}</Badge>
                  <div>
                    <p className="text-sm">{a.summary}</p>
                    <p className="text-xs text-muted-foreground">{new Date(a.created_at).toLocaleString()}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
