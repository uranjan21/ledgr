import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  DndContext, closestCenter, KeyboardSensor, PointerSensor,
  useSensor, useSensors, type DragEndEvent,
} from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { api } from '@/api/client';
import type { Task, Client } from '@/types';
import { useAuth } from '@/lib/auth';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Separator } from '@/components/ui/separator';
import {
  Plus, AlertTriangle, Sparkles, GripVertical, LayoutGrid, List,
  Calendar, User2, Tag, Folder, Check, X, CheckSquare,
} from 'lucide-react';

const STATUS_COLS = [
  { key: 'todo', label: 'To Do', color: 'bg-muted/60' },
  { key: 'in_progress', label: 'In Progress', color: 'bg-blue-50/80' },
  { key: 'waiting_client', label: 'Waiting on Client', color: 'bg-yellow-50/80' },
  { key: 'done', label: 'Done', color: 'bg-green-50/80' },
];
const PRIORITIES = [
  { value: 'urgent', label: 'Urgent', color: 'bg-red-100 text-red-700' },
  { value: 'high', label: 'High', color: 'bg-orange-100 text-orange-700' },
  { value: 'med', label: 'Medium', color: 'bg-blue-100 text-blue-700' },
  { value: 'low', label: 'Low', color: 'bg-gray-100 text-gray-600' },
];
const STATUS_OPTS = STATUS_COLS.map(c => ({ value: c.key, label: c.label }));

function PriorityChip({ priority }: { priority: string }) {
  const p = PRIORITIES.find(x => x.value === priority);
  return <span className={`text-[11px] px-2 py-0.5 rounded-full font-semibold ${p?.color || 'bg-gray-100 text-gray-600'}`}>{p?.label ?? priority}</span>;
}

// ── Sortable Task Card ────────────────────────────────────────────────────────
function TaskCard({ task, onClick }: { task: Task; onClick: () => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: task.id });
  const style = { transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.5 : 1 };

  return (
    <div ref={setNodeRef} style={style} className="bg-card border border-border rounded-xl p-3 shadow-sm hover:shadow-md transition-all cursor-pointer group" onClick={onClick}>
      <div className="flex items-start gap-2">
        <div {...attributes} {...listeners} className="mt-0.5 text-muted-foreground/40 hover:text-muted-foreground cursor-grab shrink-0 touch-none" onClick={(e) => e.stopPropagation()}>
          <GripVertical className="h-4 w-4" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold leading-tight">{task.title}</p>
          {task.client_name && <p className="text-xs text-muted-foreground mt-0.5">{task.client_name}</p>}
          {task.project_name && <p className="text-xs text-primary/70 mt-0.5">📁 {task.project_name}</p>}
          <div className="flex items-center gap-1.5 mt-2 flex-wrap">
            <PriorityChip priority={task.priority} />
            {task.due_date && (
              <span className="text-[11px] text-muted-foreground flex items-center gap-0.5">
                <Calendar className="h-3 w-3" />{task.due_date}
              </span>
            )}
            {task.tags?.map((tag: string) => (
              <span key={tag} className="text-[10px] bg-primary/10 text-primary px-1.5 py-0.5 rounded">{tag}</span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Task Detail Panel (Notion-like) ───────────────────────────────────────────
function TaskDetailPanel({ task, clients, staff, onClose }: {
  task: Task;
  clients: Client[];
  staff: Array<{ id: string; name: string; role: string }>;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({ ...task });

  const update = useMutation({
    mutationFn: (data: Partial<Task>) => api.patch<Task>(`/tasks/${task.id}`, data),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['tasks'] }); },
  });

  const set = (key: keyof Task, value: unknown) => {
    setForm(prev => ({ ...prev, [key]: value }));
    update.mutate({ [key]: value });
  };

  const toggleAssignee = (userId: string) => {
    const current = form.assignee_ids || [];
    const next = current.includes(userId) ? current.filter(id => id !== userId) : [...current, userId];
    set('assignee_ids', next);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-end" onClick={onClose}>
      <div className="h-full w-full max-w-md bg-card border-l border-border shadow-2xl overflow-y-auto flex flex-col" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between p-4 border-b border-border">
          <h3 className="font-semibold text-sm">Task Details</h3>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground"><X className="h-4 w-4" /></button>
        </div>
        <div className="flex-1 p-4 space-y-4">
          {/* Title */}
          <div>
            <Input
              value={form.title}
              onChange={(e) => setForm(p => ({ ...p, title: e.target.value }))}
              onBlur={() => update.mutate({ title: form.title })}
              className="text-base font-semibold border-0 border-b rounded-none px-0 focus-visible:ring-0 bg-transparent"
            />
          </div>

          {/* Properties grid */}
          <div className="grid grid-cols-2 gap-3 text-sm">
            {/* Status */}
            <div className="space-y-1">
              <Label className="text-xs text-muted-foreground">Status</Label>
              <Select value={form.status} onValueChange={(v) => v && set('status', v)}>
                <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>{STATUS_OPTS.map(s => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            {/* Priority */}
            <div className="space-y-1">
              <Label className="text-xs text-muted-foreground">Priority</Label>
              <Select value={form.priority} onValueChange={(v) => v && set('priority', v)}>
                <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>{PRIORITIES.map(p => <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            {/* Due date */}
            <div className="space-y-1">
              <Label className="text-xs text-muted-foreground">Due Date</Label>
              <Input type="date" value={form.due_date || ''} onChange={(e) => set('due_date', e.target.value || null)} className="h-8 text-xs" />
            </div>
            {/* Client */}
            <div className="space-y-1">
              <Label className="text-xs text-muted-foreground">Client</Label>
              <Select value={form.client_id || '__none__'} onValueChange={(v) => v && set('client_id', v === '__none__' ? null : v)}>
                <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="None" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">None</SelectItem>
                  {clients.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>

          <Separator />

          {/* Multi-assignees */}
          <div className="space-y-2">
            <Label className="text-xs text-muted-foreground flex items-center gap-1"><User2 className="h-3 w-3" /> Assignees</Label>
            <div className="flex flex-wrap gap-1">
              {staff.map(u => {
                const assigned = (form.assignee_ids || []).includes(u.id);
                return (
                  <button
                    key={u.id}
                    onClick={() => toggleAssignee(u.id)}
                    className={`flex items-center gap-1 text-xs px-2 py-0.5 rounded-full border transition-colors ${assigned ? 'bg-primary text-primary-foreground border-primary' : 'bg-background border-border text-muted-foreground hover:border-primary/50'}`}
                  >
                    {assigned && <Check className="h-2.5 w-2.5" />}
                    {u.name}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Tags */}
          <div className="space-y-1">
            <Label className="text-xs text-muted-foreground flex items-center gap-1"><Tag className="h-3 w-3" /> Tags</Label>
            <Input
              placeholder="comma,separated,tags"
              value={(form.tags || []).join(', ')}
              onChange={(e) => setForm(p => ({ ...p, tags: e.target.value.split(',').map(t => t.trim()).filter(Boolean) }))}
              onBlur={() => update.mutate({ tags: form.tags })}
              className="h-8 text-xs"
            />
          </div>

          <Separator />

          {/* Description */}
          <div className="space-y-1">
            <Label className="text-xs text-muted-foreground">Description</Label>
            <Textarea
              placeholder="Add description..."
              value={form.description || ''}
              onChange={(e) => setForm(p => ({ ...p, description: e.target.value }))}
              onBlur={() => update.mutate({ description: form.description })}
              className="text-sm min-h-20"
            />
          </div>

          {/* Checklist */}
          <div className="space-y-1">
            <Label className="text-xs text-muted-foreground">Checklist</Label>
            {(form.checklist || []).map((item, i) => (
              <div key={i} className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={item.done}
                  onChange={(e) => {
                    const updated = form.checklist.map((c, ci) => ci === i ? { ...c, done: e.target.checked } : c);
                    set('checklist', updated);
                  }}
                  className="rounded"
                />
                <span className={`text-xs ${item.done ? 'line-through text-muted-foreground' : ''}`}>{item.text}</span>
              </div>
            ))}
            <button
              className="text-xs text-primary hover:underline"
              onClick={() => set('checklist', [...(form.checklist || []), { text: 'New item', done: false }])}
            >
              + Add checklist item
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Table View ────────────────────────────────────────────────────────────────
function TaskTable({ tasks, onRowClick }: { tasks: Task[]; onRowClick: (t: Task) => void }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-border">
      <table className="w-full text-sm">
        <thead>
          <tr className="bg-muted/50 text-left">
            <th className="px-4 py-2.5 font-semibold text-muted-foreground text-xs">Task</th>
            <th className="px-3 py-2.5 font-semibold text-muted-foreground text-xs">Status</th>
            <th className="px-3 py-2.5 font-semibold text-muted-foreground text-xs">Priority</th>
            <th className="px-3 py-2.5 font-semibold text-muted-foreground text-xs">Client</th>
            <th className="px-3 py-2.5 font-semibold text-muted-foreground text-xs">Project</th>
            <th className="px-3 py-2.5 font-semibold text-muted-foreground text-xs">Due Date</th>
          </tr>
        </thead>
        <tbody>
          {tasks.map(task => (
            <tr key={task.id} onClick={() => onRowClick(task)} className="border-t border-border hover:bg-accent/40 cursor-pointer transition-colors">
              <td className="px-4 py-2.5">
                <p className="font-medium">{task.title}</p>
                {task.tags?.length > 0 && (
                  <div className="flex gap-1 mt-1">
                    {task.tags.map((t: string) => <span key={t} className="text-[10px] bg-primary/10 text-primary px-1.5 py-0.5 rounded">{t}</span>)}
                  </div>
                )}
              </td>
              <td className="px-3 py-2.5"><Badge variant="outline" className="text-xs capitalize">{task.status.replace('_', ' ')}</Badge></td>
              <td className="px-3 py-2.5"><PriorityChip priority={task.priority} /></td>
              <td className="px-3 py-2.5 text-xs text-muted-foreground">{task.client_name || '—'}</td>
              <td className="px-3 py-2.5 text-xs text-muted-foreground">{task.project_name || '—'}</td>
              <td className="px-3 py-2.5 text-xs text-muted-foreground">{task.due_date || '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────────────
export function TasksPage() {
  const [view, setView] = useState<'kanban' | 'table' | 'backlog'>('kanban');
  const [showCreate, setShowCreate] = useState(false);
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [filterProject, setFilterProject] = useState<string>('all');
  const queryClient = useQueryClient();
  const { } = useAuth();

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 8 } }), useSensor(KeyboardSensor));

  const { data: tasks = [] } = useQuery<Task[]>({ queryKey: ['tasks'], queryFn: () => api.get('/tasks') });
  const { data: backlogTasks = [] } = useQuery<Task[]>({ queryKey: ['tasks-backlog'], queryFn: () => api.get('/tasks?backlog=true') });
  const { data: clients = [] } = useQuery<Client[]>({ queryKey: ['clients'], queryFn: () => api.get('/clients') });
  const { data: projects = [] } = useQuery<Array<{ id: string; name: string; color: string }>>({ queryKey: ['projects'], queryFn: () => api.get('/tasks/projects') });
  const { data: staff = [] } = useQuery<Array<{ id: string; name: string; role: string }>>({ queryKey: ['staff'], queryFn: () => api.get('/settings/staff') });
  const { data: backlogPlan, refetch: fetchPlan, isFetching: planLoading } = useQuery({
    queryKey: ['backlog-plan'],
    queryFn: () => api.get<{ summary: string; plan: Array<{ rank: number; title: string; client: string; reason: string; estimated_effort: string }>; total_penalty_risk: string }>('/ai/backlog-plan'),
    enabled: false, retry: false,
  });

  const updateTask = useMutation({
    mutationFn: ({ id, ...data }: Partial<Task> & { id: string }) => api.patch<Task>(`/tasks/${id}`, data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['tasks'] }),
  });

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    // Find which column the dragged card was dropped into
    const colKey = STATUS_COLS.find(c => c.key === String(over.id))?.key;
    if (colKey) {
      updateTask.mutate({ id: String(active.id), status: colKey });
    }
  };

  const filteredTasks = filterProject === 'all' ? tasks : tasks.filter(t => t.project_id === filterProject);

  return (
    <div className="page-shell">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center">
              <CheckSquare className="h-5 w-5 text-primary" />
            </div>
            <div>
              <h1 className="text-2xl font-bold">Tasks</h1>
              <p className="text-muted-foreground text-sm">{tasks.length} total · {backlogTasks.length} overdue</p>
            </div>
          </div>
        </div>
        <div className="flex gap-2 flex-wrap">
          <div className="flex rounded-lg border border-border overflow-hidden">
            <button onClick={() => setView('kanban')} className={`px-3 py-1.5 text-xs font-medium flex items-center gap-1.5 ${view === 'kanban' ? 'bg-primary text-primary-foreground' : 'bg-background text-muted-foreground hover:bg-accent'}`}>
              <LayoutGrid className="h-3.5 w-3.5" /> Board
            </button>
            <button onClick={() => setView('table')} className={`px-3 py-1.5 text-xs font-medium flex items-center gap-1.5 border-l border-border ${view === 'table' ? 'bg-primary text-primary-foreground' : 'bg-background text-muted-foreground hover:bg-accent'}`}>
              <List className="h-3.5 w-3.5" /> Table
            </button>
            <button onClick={() => setView('backlog')} className={`px-3 py-1.5 text-xs font-medium flex items-center gap-1.5 border-l border-border ${view === 'backlog' ? 'bg-destructive text-destructive-foreground' : 'bg-background text-muted-foreground hover:bg-accent'}`}>
              <AlertTriangle className="h-3.5 w-3.5" /> Backlog ({backlogTasks.length})
            </button>
          </div>
          {projects.length > 0 && (
            <Select value={filterProject} onValueChange={(v) => v && setFilterProject(v)}>
              <SelectTrigger className="h-8 text-xs w-36"><Folder className="h-3 w-3 mr-1" /><SelectValue placeholder="All Projects" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Projects</SelectItem>
                {projects.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
              </SelectContent>
            </Select>
          )}
          <Button size="sm" onClick={() => setShowCreate(true)} className="h-8 text-xs">
            <Plus className="h-3.5 w-3.5 mr-1" /> Add Task
          </Button>
        </div>
      </div>

      {view === 'kanban' && (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {STATUS_COLS.map(col => {
              const colTasks = filteredTasks.filter(t => t.status === col.key);
              return (
                <div key={col.key} className={`rounded-xl p-3 ${col.color} min-h-64`}>
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-sm font-semibold">{col.label}</h3>
                    <span className="text-xs bg-background rounded-full px-2 py-0.5 text-muted-foreground">{colTasks.length}</span>
                  </div>
                  <SortableContext items={colTasks.map(t => t.id)} strategy={verticalListSortingStrategy}>
                    <div className="space-y-2">
                      {colTasks.map(task => (
                        <TaskCard key={task.id} task={task} onClick={() => setSelectedTask(task)} />
                      ))}
                    </div>
                  </SortableContext>
                  {/* Drop target overlay */}
                  <div id={col.key} className="mt-2 min-h-8 rounded-lg border-2 border-dashed border-border/0 hover:border-border/50 transition-colors" />
                </div>
              );
            })}
          </div>
        </DndContext>
      )}

      {view === 'table' && (
        <TaskTable tasks={filteredTasks} onRowClick={setSelectedTask} />
      )}

      {view === 'backlog' && (
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <h2 className="font-semibold text-destructive">Overdue Tasks</h2>
            <Button variant="outline" size="sm" onClick={() => fetchPlan()} disabled={planLoading} className="text-xs">
              <Sparkles className={`h-3 w-3 mr-1 ${planLoading ? 'animate-spin' : ''}`} /> AI Catch-up Plan
            </Button>
          </div>
          {backlogPlan && (
            <Card className="border-primary/20 bg-primary/5">
              <CardContent className="pt-4 space-y-3">
                <p className="text-sm font-medium">{backlogPlan.summary}</p>
                <p className="text-xs text-destructive font-semibold">Estimated daily penalty: {backlogPlan.total_penalty_risk}</p>
                {backlogPlan.plan.map(item => (
                  <div key={item.rank} className="flex items-start gap-3 py-2 border-b border-border last:border-0">
                    <span className="text-sm font-bold text-primary shrink-0">#{item.rank}</span>
                    <div>
                      <p className="text-sm font-medium">{item.title}</p>
                      <p className="text-xs text-muted-foreground">{item.client} · {item.reason}</p>
                      <p className="text-xs text-muted-foreground">Effort: {item.estimated_effort}</p>
                    </div>
                  </div>
                ))}
                <p className="text-xs text-muted-foreground italic">AI-generated. Review priorities before acting.</p>
              </CardContent>
            </Card>
          )}
          <TaskTable tasks={backlogTasks} onRowClick={setSelectedTask} />
        </div>
      )}

      {/* Task Detail Panel */}
      {selectedTask && (
        <TaskDetailPanel
          task={selectedTask}
          clients={clients}
          staff={staff}
          onClose={() => setSelectedTask(null)}
        />
      )}

      {/* Create Task Dialog */}
      <CreateTaskDialog
        open={showCreate}
        onClose={() => setShowCreate(false)}
        clients={clients}
        projects={projects}
        staff={staff}
      />
    </div>
  );
}

function CreateTaskDialog({ open, onClose, clients, projects, staff }: {
  open: boolean; onClose: () => void;
  clients: Client[];
  projects: Array<{ id: string; name: string }>;
  staff: Array<{ id: string; name: string }>;
}) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    title: '', description: '', priority: 'med', due_date: '',
    client_id: '', project_id: '', assignee_ids: [] as string[],
  });

  const mutation = useMutation({
    mutationFn: (data: typeof form) => api.post('/tasks', {
      ...data,
      due_date: data.due_date || null,
      client_id: data.client_id || null,
      project_id: data.project_id || null,
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      onClose();
      setForm({ title: '', description: '', priority: 'med', due_date: '', client_id: '', project_id: '', assignee_ids: [] });
    },
  });

  const toggleAssignee = (id: string) => setForm(p => ({
    ...p,
    assignee_ids: p.assignee_ids.includes(id) ? p.assignee_ids.filter(x => x !== id) : [...p.assignee_ids, id],
  }));

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-lg">
        <DialogHeader><DialogTitle>Create Task</DialogTitle></DialogHeader>
        <form onSubmit={(e) => { e.preventDefault(); mutation.mutate(form); }} className="space-y-3">
          <Input placeholder="Task title" value={form.title} onChange={(e) => setForm(p => ({ ...p, title: e.target.value }))} required />
          <Textarea placeholder="Description (optional)" value={form.description} onChange={(e) => setForm(p => ({ ...p, description: e.target.value }))} className="min-h-16" />
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label className="text-xs">Priority</Label>
              <Select value={form.priority} onValueChange={(v) => v && setForm(p => ({ ...p, priority: v }))}>
                <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>{PRIORITIES.map(p => <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Due Date</Label>
              <Input type="date" className="h-8 text-xs" value={form.due_date} onChange={(e) => setForm(p => ({ ...p, due_date: e.target.value }))} />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Client</Label>
              <Select value={form.client_id || '__none__'} onValueChange={(v) => v && setForm(p => ({ ...p, client_id: v === '__none__' ? '' : v }))}>
                <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="None" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">None</SelectItem>
                  {clients.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Project</Label>
              <Select value={form.project_id || '__none__'} onValueChange={(v) => v && setForm(p => ({ ...p, project_id: v === '__none__' ? '' : v }))}>
                <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="None" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">None</SelectItem>
                  {projects.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          {/* Assignees */}
          <div className="space-y-1">
            <Label className="text-xs">Assignees</Label>
            <div className="flex flex-wrap gap-1">
              {staff.map(u => {
                const assigned = form.assignee_ids.includes(u.id);
                return (
                  <button type="button" key={u.id} onClick={() => toggleAssignee(u.id)}
                    className={`text-xs px-2 py-0.5 rounded-full border transition-colors ${assigned ? 'bg-primary text-primary-foreground border-primary' : 'bg-background border-border text-muted-foreground hover:border-primary/50'}`}>
                    {assigned && '✓ '}{u.name}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" size="sm" onClick={onClose}>Cancel</Button>
            <Button type="submit" size="sm" disabled={mutation.isPending}>{mutation.isPending ? 'Creating...' : 'Create Task'}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
