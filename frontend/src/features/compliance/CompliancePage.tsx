import { useState } from 'react';
import { TableSkeleton } from '@/components/LoadingScreen';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api/client';
import type { ComplianceEvent } from '@/types';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Calendar, CheckCircle, RefreshCw } from 'lucide-react';
import { format, startOfMonth, endOfMonth, eachDayOfInterval, isSameDay, parseISO } from 'date-fns';

function StatusBadge({ status }: { status: string }) {
  const variants: Record<string, 'default' | 'destructive' | 'secondary' | 'outline'> = {
    upcoming: 'secondary', due: 'outline', overdue: 'destructive', filed: 'default', na: 'secondary',
  };
  return <Badge variant={variants[status] || 'secondary'}>{status}</Badge>;
}

export function CompliancePage() {
  const [statusFilter, setStatusFilter] = useState('all');
  const [view, setView] = useState<'list' | 'calendar'>('list');
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const queryClient = useQueryClient();

  const { data: events = [], isLoading } = useQuery<ComplianceEvent[]>({
    queryKey: ['compliance-events', statusFilter],
    queryFn: () => api.get(`/compliance/events${statusFilter !== 'all' ? `?status_filter=${statusFilter}` : ''}`),
  });

  const generateAll = useMutation({
    mutationFn: () => api.post('/compliance/generate-all'),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['compliance-events'] }),
  });

  const markFiled = useMutation({
    mutationFn: (eventId: string) => api.patch(`/compliance/events/${eventId}`, { status: 'filed', filed_on: format(new Date(), 'yyyy-MM-dd') }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['compliance-events'] }),
  });

  const monthStart = startOfMonth(currentMonth);
  const monthEnd = endOfMonth(currentMonth);
  const daysInMonth = eachDayOfInterval({ start: monthStart, end: monthEnd });

  return (
    <div className="p-8 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center">
              <Calendar className="h-5 w-5 text-primary" />
            </div>
            <div>
              <h1 className="text-2xl font-bold">Compliance Calendar</h1>
              <p className="text-muted-foreground text-sm">{events.length} compliance events</p>
            </div>
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => setView(view === 'list' ? 'calendar' : 'list')}>
            <Calendar className="h-4 w-4 mr-2" /> {view === 'list' ? 'Calendar' : 'List'} View
          </Button>
          <Button variant="outline" size="sm" onClick={() => generateAll.mutate()} disabled={generateAll.isPending}>
            <RefreshCw className={`h-4 w-4 mr-2 ${generateAll.isPending ? 'animate-spin' : ''}`} />
            Generate Deadlines
          </Button>
        </div>
      </div>

      <div className="flex gap-2">
        <Select value={statusFilter} onValueChange={(v) => v && setStatusFilter(v)}>
          <SelectTrigger className="w-40"><SelectValue placeholder="Status" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All</SelectItem>
            <SelectItem value="upcoming">Upcoming</SelectItem>
            <SelectItem value="due">Due Today</SelectItem>
            <SelectItem value="overdue">Overdue</SelectItem>
            <SelectItem value="filed">Filed</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {view === 'calendar' ? (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <Button variant="ghost" size="sm" onClick={() => setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1))}>
                ←
              </Button>
              <CardTitle>{format(currentMonth, 'MMMM yyyy')}</CardTitle>
              <Button variant="ghost" size="sm" onClick={() => setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1))}>
                →
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-7 gap-1 text-center text-xs text-muted-foreground mb-2">
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => <div key={d} className="py-1">{d}</div>)}
            </div>
            <div className="grid grid-cols-7 gap-1">
              {Array.from({ length: monthStart.getDay() }).map((_, i) => <div key={`empty-${i}`} />)}
              {daysInMonth.map((day) => {
                const dayEvents = events.filter(e => isSameDay(parseISO(e.due_date), day));
                const hasOverdue = dayEvents.some(e => e.status === 'overdue');
                const hasDue = dayEvents.some(e => e.status === 'due');
                return (
                  <div key={day.toISOString()} className={`p-1 min-h-16 border rounded text-xs ${hasOverdue ? 'bg-red-50 border-red-200' : hasDue ? 'bg-yellow-50 border-yellow-200' : 'border-border'}`}>
                    <div className="font-medium">{format(day, 'd')}</div>
                    {dayEvents.slice(0, 2).map(e => (
                      <div key={e.id} className="truncate text-[10px] text-muted-foreground" title={e.title}>{e.title.slice(0, 15)}</div>
                    ))}
                    {dayEvents.length > 2 && <div className="text-[10px] text-primary">+{dayEvents.length - 2} more</div>}
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="pt-6">
            {isLoading ? <TableSkeleton rows={6} /> : events.length === 0 ? (
              <p className="text-muted-foreground">No compliance events. Click "Generate Deadlines" to create them from client profiles.</p>
            ) : (
              <div className="space-y-2">
                {events.map((e) => (
                  <div key={e.id} className="flex items-center justify-between py-3 border-b border-border last:border-0">
                    <div className="flex-1">
                      <p className="text-sm font-medium">{e.title}</p>
                      <p className="text-xs text-muted-foreground">{e.client_name} — Due: {e.due_date}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={e.status} />
                      {e.status !== 'filed' && (
                        <Button size="sm" variant="ghost" onClick={() => markFiled.mutate(e.id)} title="Mark as filed">
                          <CheckCircle className="h-4 w-4 text-success" />
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <p className="text-xs text-muted-foreground text-center">
        Due dates are indicative. Always verify against official GST/MCA/Income-Tax portals; the government revises and extends dates.
      </p>
    </div>
  );
}
