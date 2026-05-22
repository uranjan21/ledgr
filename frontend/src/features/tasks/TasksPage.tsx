import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api/client';
import type { Task } from '@/types';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Plus, AlertTriangle, Sparkles } from 'lucide-react';

const STATUS_COLUMNS = [
  { key: 'todo', label: 'To Do', color: 'bg-gray-100' },
  { key: 'in_progress', label: 'In Progress', color: 'bg-blue-50' },
  { key: 'waiting_client', label: 'Waiting on Client', color: 'bg-yellow-50' },
  { key: 'done', label: 'Done', color: 'bg-green-50' },
];

const PRIORITY_COLORS: Record<string, string> = {
  low: 'bg-gray-100 text-gray-700', med: 'bg-blue-100 text-blue-700',
  high: 'bg-orange-100 text-orange-700', urgent: 'bg-red-100 text-red-700',
};

export function TasksPage() {
  const [view, setView] = useState<'kanban' | 'backlog'>('kanban');
  const [showCreate, setShowCreate] = useState(false);
  const queryClient = useQueryClient();

  const { data: tasks = [] } = useQuery<Task[]>({
    queryKey: ['tasks'],
    queryFn: () => api.get('/tasks'),
  });

  const { data: backlogTasks = [] } = useQuery<Task[]>({
    queryKey: ['tasks-backlog'],
    queryFn: () => api.get('/tasks?backlog=true'),
  });

  const { data: backlogPlan, refetch: fetchPlan, isFetching: planLoading } = useQuery({
    queryKey: ['backlog-plan'],
    queryFn: () => api.get<{ summary: string; plan: Array<{ rank: number; title: string; client: string; reason: string; estimated_effort: string }>; total_penalty_risk: string }>('/ai/backlog-plan'),
    enabled: false,
    retry: false,
  });

  const updateTask = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) => api.patch(`/tasks/${id}`, { status }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      queryClient.invalidateQueries({ queryKey: ['tasks-backlog'] });
    },
  });

  return (
    <div className="p-8 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Tasks</h1>
          <p className="text-muted-foreground">{tasks.length} total tasks</p>
        </div>
        <div className="flex gap-2">
          <Button variant={view === 'kanban' ? 'default' : 'outline'} size="sm" onClick={() => setView('kanban')}>Kanban</Button>
          <Button variant={view === 'backlog' ? 'default' : 'outline'} size="sm" onClick={() => setView('backlog')}>
            <AlertTriangle className="h-4 w-4 mr-1" /> Backlog ({backlogTasks.length})
          </Button>
          <Button onClick={() => setShowCreate(true)}><Plus className="h-4 w-4 mr-2" /> Add Task</Button>
        </div>
      </div>

      {view === 'kanban' ? (
        <div className="grid grid-cols-4 gap-4">
          {STATUS_COLUMNS.map(({ key, label, color }) => {
            const columnTasks = tasks.filter(t => t.status === key);
            return (
              <div key={key} className={`rounded-lg p-3 ${color} min-h-96`}>
                <h3 className="text-sm font-medium mb-3">{label} ({columnTasks.length})</h3>
                <div className="space-y-2">
                  {columnTasks.map((task) => (
                    <Card key={task.id} className="cursor-pointer hover:shadow-md transition-shadow">
                      <CardContent className="p-3">
                        <p className="text-sm font-medium">{task.title}</p>
                        {task.client_name && <p className="text-xs text-muted-foreground mt-1">{task.client_name}</p>}
                        <div className="flex items-center justify-between mt-2">
                          <span className={`text-xs px-1.5 py-0.5 rounded ${PRIORITY_COLORS[task.priority]}`}>{task.priority}</span>
                          {task.due_date && <span className="text-xs text-muted-foreground">{task.due_date}</span>}
                        </div>
                        <div className="flex gap-1 mt-2">
                          {STATUS_COLUMNS.filter(s => s.key !== key).map(s => (
                            <button
                              key={s.key}
                              onClick={() => updateTask.mutate({ id: task.id, status: s.key })}
                              className="text-[10px] px-1.5 py-0.5 rounded bg-background border border-border hover:bg-accent"
                            >
                              → {s.label}
                            </button>
                          ))}
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <h2 className="text-lg font-semibold text-destructive">Overdue Tasks</h2>
            <Button variant="outline" size="sm" onClick={() => fetchPlan()} disabled={planLoading}>
              <Sparkles className={`h-4 w-4 mr-2 ${planLoading ? 'animate-spin' : ''}`} />
              AI Catch-up Plan
            </Button>
          </div>
          {backlogPlan && (
            <Card className="border-primary/20 bg-primary/5">
              <CardHeader><CardTitle className="text-sm flex items-center gap-2"><Sparkles className="h-4 w-4" /> AI Backlog Plan</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                <p className="text-sm">{backlogPlan.summary}</p>
                <p className="text-xs text-destructive font-medium">Estimated daily penalty risk: {backlogPlan.total_penalty_risk}</p>
                <div className="space-y-2">
                  {backlogPlan.plan.map((item, i) => (
                    <div key={i} className="flex items-start gap-3 py-2 border-b border-border last:border-0">
                      <span className="text-sm font-bold text-primary">#{item.rank}</span>
                      <div>
                        <p className="text-sm font-medium">{item.title}</p>
                        <p className="text-xs text-muted-foreground">{item.client} — {item.reason}</p>
                        <p className="text-xs text-muted-foreground">Effort: {item.estimated_effort}</p>
                      </div>
                    </div>
                  ))}
                </div>
                <p className="text-xs text-muted-foreground italic">AI-generated plan. Review priorities based on your judgment.</p>
              </CardContent>
            </Card>
          )}
          <Card>
            <CardContent className="pt-6">
              {backlogTasks.length === 0 ? <p className="text-sm text-muted-foreground">No overdue tasks!</p> : (
                <div className="space-y-2">
                  {backlogTasks.map((t) => (
                    <div key={t.id} className="flex items-center justify-between py-2 border-b border-border last:border-0">
                      <div>
                        <p className="text-sm font-medium">{t.title}</p>
                        <p className="text-xs text-muted-foreground">{t.client_name} — Due: {t.due_date}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className={`text-xs px-1.5 py-0.5 rounded ${PRIORITY_COLORS[t.priority]}`}>{t.priority}</span>
                        <Badge variant="destructive">overdue</Badge>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}
      <CreateTaskDialog open={showCreate} onClose={() => setShowCreate(false)} />
    </div>
  );
}

function CreateTaskDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({ title: '', description: '', priority: 'med', due_date: '' });

  const mutation = useMutation({
    mutationFn: (data: typeof form) => api.post('/tasks', { ...data, due_date: data.due_date || null }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      onClose();
      setForm({ title: '', description: '', priority: 'med', due_date: '' });
    },
  });

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader><DialogTitle>Create Task</DialogTitle></DialogHeader>
        <form onSubmit={(e) => { e.preventDefault(); mutation.mutate(form); }} className="space-y-4">
          <div className="space-y-2">
            <Label>Title</Label>
            <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
          </div>
          <div className="space-y-2">
            <Label>Description</Label>
            <Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Priority</Label>
              <Select value={form.priority} onValueChange={(v) => v && setForm({ ...form, priority: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="low">Low</SelectItem>
                  <SelectItem value="med">Medium</SelectItem>
                  <SelectItem value="high">High</SelectItem>
                  <SelectItem value="urgent">Urgent</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Due Date</Label>
              <Input type="date" value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })} />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={mutation.isPending}>{mutation.isPending ? 'Creating...' : 'Create'}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
