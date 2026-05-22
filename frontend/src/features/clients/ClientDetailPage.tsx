import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api/client';
import type { Client, ComplianceEvent, Task, Document as Doc, Note, TimelineEntry } from '@/types';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAuth } from '@/lib/auth';
import { AlertTriangle, Building2, Edit, User as UserIcon, Mail, Phone, MapPin, FileText, Clock, Trash2 } from 'lucide-react';
import { ClientMessaging } from '@/features/communications/ClientMessaging';

const CLIENT_TYPES: Record<string, string> = {
  individual: 'Individual', proprietorship: 'Proprietorship', partnership: 'Partnership',
  llp: 'LLP', pvt_ltd: 'Pvt Ltd', trust: 'Trust',
};

export function ClientDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { role } = useAuth();
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState('');
  const { data: client, isLoading } = useQuery<Client>({
    queryKey: ['client', id],
    queryFn: () => api.get(`/clients/${id}`),
  });
  const { data: events = [] } = useQuery<ComplianceEvent[]>({
    queryKey: ['compliance-events', id],
    queryFn: () => api.get(`/compliance/events?client_id=${id}`),
    enabled: !!id,
  });
  const { data: tasks = [] } = useQuery<Task[]>({
    queryKey: ['tasks', id],
    queryFn: () => api.get(`/tasks?client_id=${id}`),
    enabled: !!id,
  });
  const { data: docs = [] } = useQuery<Doc[]>({
    queryKey: ['documents', id],
    queryFn: () => api.get(`/documents?client_id=${id}`),
    enabled: !!id,
  });
  const { data: notes = [] } = useQuery<Note[]>({
    queryKey: ['notes', id],
    queryFn: () => api.get(`/notes?client_id=${id}`),
    enabled: !!id,
  });
  const { data: timeline = [] } = useQuery<TimelineEntry[]>({
    queryKey: ['timeline', id],
    queryFn: () => api.get(`/timeline?client_id=${id}`),
    enabled: !!id,
  });

  if (isLoading) return <div className="p-8 text-muted-foreground">Loading client...</div>;
  if (!client) return <div className="p-8 text-muted-foreground">Client not found</div>;

  return (
    <div className="p-8 space-y-6">
      <div className="flex items-start gap-4">
        <div className="h-14 w-14 rounded-xl bg-primary/10 flex items-center justify-center">
          {client.client_type === 'individual' ? <UserIcon className="h-7 w-7 text-primary" /> : <Building2 className="h-7 w-7 text-primary" />}
        </div>
        <div className="flex-1">
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold">{client.name}</h1>
            <Badge variant={client.status === 'active' ? 'default' : 'secondary'}>{client.status}</Badge>
          </div>
          <p className="text-muted-foreground">{CLIENT_TYPES[client.client_type]}</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setEditOpen(true)}>
            <Edit className="h-4 w-4 mr-2" /> Edit
          </Button>
          {role === 'owner' && (
            <Button variant="destructive" onClick={() => setDeleteOpen(true)}>
              <Trash2 className="h-4 w-4 mr-2" /> Delete
            </Button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardContent className="pt-6 space-y-3 text-sm">
            {client.pan && <div className="flex items-center gap-2"><span className="text-muted-foreground w-16">PAN</span><span className="font-mono">{client.pan}</span></div>}
            {client.gstin && <div className="flex items-center gap-2"><span className="text-muted-foreground w-16">GSTIN</span><span className="font-mono">{client.gstin}</span></div>}
            {client.cin && <div className="flex items-center gap-2"><span className="text-muted-foreground w-16">CIN</span><span className="font-mono">{client.cin}</span></div>}
            {client.email && <div className="flex items-center gap-2"><Mail className="h-3.5 w-3.5 text-muted-foreground" />{client.email}</div>}
            {client.phone && <div className="flex items-center gap-2"><Phone className="h-3.5 w-3.5 text-muted-foreground" />{client.phone}</div>}
            {client.address && <div className="flex items-center gap-2"><MapPin className="h-3.5 w-3.5 text-muted-foreground" />{client.address}</div>}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-sm">Compliance Profile</CardTitle></CardHeader>
          <CardContent>
            {client.compliance_profile ? (
              <div className="flex flex-wrap gap-2">
                {client.compliance_profile.gst_applicable && <Badge variant="outline">GST ({client.compliance_profile.gst_scheme})</Badge>}
                {client.compliance_profile.tds_applicable && <Badge variant="outline">TDS</Badge>}
                {client.compliance_profile.itr_type && <Badge variant="outline">{client.compliance_profile.itr_type}</Badge>}
                {client.compliance_profile.roc_applicable && <Badge variant="outline">ROC</Badge>}
                {client.compliance_profile.audit_applicable && <Badge variant="outline">Audit</Badge>}
              </div>
            ) : <p className="text-sm text-muted-foreground">No compliance profile set</p>}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-sm">Quick Stats</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div className="flex justify-between"><span className="text-muted-foreground">Upcoming deadlines</span><span className="font-medium">{events.filter(e => e.status !== 'filed').length}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Open tasks</span><span className="font-medium">{tasks.filter(t => t.status !== 'done').length}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Documents</span><span className="font-medium">{docs.length}</span></div>
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="timeline" className="space-y-4">
        <TabsList className="flex-wrap h-auto">
          <TabsTrigger value="timeline">History</TabsTrigger>
          <TabsTrigger value="deadlines">Deadlines ({events.length})</TabsTrigger>
          <TabsTrigger value="tasks">Tasks ({tasks.length})</TabsTrigger>
          <TabsTrigger value="documents">Documents ({docs.length})</TabsTrigger>
          <TabsTrigger value="notes">Notes ({notes.length})</TabsTrigger>
          <TabsTrigger value="messages" className="flex items-center gap-1">
            <Mail className="h-3.5 w-3.5" /> Messages
          </TabsTrigger>
        </TabsList>

        <TabsContent value="timeline">
          <Card>
            <CardContent className="pt-6">
              {timeline.length === 0 ? <p className="text-sm text-muted-foreground">No history yet.</p> : (
                <div className="space-y-3">
                  {timeline.map((t) => (
                    <div key={t.id} className="flex items-start gap-3 py-2 border-b border-border last:border-0">
                      <Clock className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
                      <div>
                        <p className="text-sm">{t.summary}</p>
                        <p className="text-xs text-muted-foreground">{new Date(t.created_at).toLocaleString()} — {t.entry_type}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="deadlines">
          <Card>
            <CardContent className="pt-6">
              <div className="space-y-2">
                {events.map((e) => (
                  <div key={e.id} className="flex items-center justify-between py-2 border-b border-border last:border-0">
                    <div>
                      <p className="text-sm font-medium">{e.title}</p>
                      <p className="text-xs text-muted-foreground">Due: {e.due_date}</p>
                    </div>
                    <Badge variant={e.status === 'filed' ? 'default' : e.status === 'overdue' ? 'destructive' : 'secondary'}>{e.status}</Badge>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="tasks">
          <Card>
            <CardContent className="pt-6">
              <div className="space-y-2">
                {tasks.map((t) => (
                  <div key={t.id} className="flex items-center justify-between py-2 border-b border-border last:border-0">
                    <div>
                      <p className="text-sm font-medium">{t.title}</p>
                      <p className="text-xs text-muted-foreground">{t.due_date ? `Due: ${t.due_date}` : 'No due date'} — {t.priority}</p>
                    </div>
                    <Badge variant={t.status === 'done' ? 'default' : 'secondary'}>{t.status}</Badge>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="documents">
          <Card>
            <CardContent className="pt-6">
              {docs.length === 0 ? <p className="text-sm text-muted-foreground">No documents uploaded.</p> : (
                <div className="space-y-2">
                  {docs.map((d) => (
                    <div key={d.id} className="flex items-center justify-between py-2 border-b border-border last:border-0">
                      <div className="flex items-center gap-2">
                        <FileText className="h-4 w-4 text-muted-foreground" />
                        <div>
                          <p className="text-sm font-medium">{d.filename}</p>
                          <p className="text-xs text-muted-foreground">{d.doc_class || 'Unclassified'} — {d.ai_summary?.slice(0, 80) || 'No summary'}</p>
                        </div>
                      </div>
                      <span className="text-xs text-muted-foreground">{new Date(d.created_at).toLocaleDateString()}</span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="notes">
          <Card>
            <CardContent className="pt-6">
              {notes.length === 0 ? <p className="text-sm text-muted-foreground">No notes yet.</p> : (
                <div className="space-y-3">
                  {notes.map((n) => (
                    <div key={n.id} className="py-2 border-b border-border last:border-0">
                      <p className="text-sm whitespace-pre-wrap">{n.body}</p>
                      <p className="text-xs text-muted-foreground mt-1">{new Date(n.created_at).toLocaleString()}</p>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="messages">
          <ClientMessaging clientId={client.id} clientName={client.name} />
        </TabsContent>
      </Tabs>

      <p className="text-xs text-muted-foreground text-center">
        Due dates are indicative. Always verify against official GST/MCA/Income-Tax portals.
      </p>

      <EditClientDialog client={client} open={editOpen} onClose={() => setEditOpen(false)} />
      <DeleteClientDialog
        client={client}
        open={deleteOpen}
        confirm={deleteConfirm}
        onConfirmChange={setDeleteConfirm}
        onClose={() => { setDeleteOpen(false); setDeleteConfirm(''); }}
        onDeleted={() => {
          queryClient.invalidateQueries({ queryKey: ['clients'] });
          navigate('/clients');
        }}
      />
    </div>
  );
}

function EditClientDialog({ client, open, onClose }: { client: Client; open: boolean; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    name: client.name,
    client_type: client.client_type,
    pan: client.pan || '',
    gstin: client.gstin || '',
    cin: client.cin || '',
    email: client.email || '',
    phone: client.phone || '',
    address: client.address || '',
    status: client.status,
  });

  useEffect(() => {
    if (open) {
      setForm({
        name: client.name,
        client_type: client.client_type,
        pan: client.pan || '',
        gstin: client.gstin || '',
        cin: client.cin || '',
        email: client.email || '',
        phone: client.phone || '',
        address: client.address || '',
        status: client.status,
      });
    }
  }, [client, open]);

  const update = useMutation({
    mutationFn: () => api.patch(`/clients/${client.id}`, {
      ...form,
      pan: form.pan || null,
      gstin: form.gstin || null,
      cin: form.cin || null,
      email: form.email || null,
      phone: form.phone || null,
      address: form.address || null,
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['client', client.id] });
      queryClient.invalidateQueries({ queryKey: ['clients'] });
      onClose();
    },
  });

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit Client Details</DialogTitle>
          <DialogDescription>Update the permanent client profile. History and linked work are preserved.</DialogDescription>
        </DialogHeader>
        <form onSubmit={(e) => { e.preventDefault(); update.mutate(); }} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2 col-span-2">
              <Label>Name</Label>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
            </div>
            <div className="space-y-2">
              <Label>Type</Label>
              <Select value={form.client_type} onValueChange={(v) => v && setForm({ ...form, client_type: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{Object.entries(CLIENT_TYPES).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Status</Label>
              <Select value={form.status} onValueChange={(v) => v && setForm({ ...form, status: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="dormant">Dormant</SelectItem>
                  <SelectItem value="offboarded">Offboarded</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2"><Label>PAN</Label><Input value={form.pan} onChange={(e) => setForm({ ...form, pan: e.target.value })} maxLength={10} /></div>
            <div className="space-y-2"><Label>GSTIN</Label><Input value={form.gstin} onChange={(e) => setForm({ ...form, gstin: e.target.value })} maxLength={15} /></div>
            <div className="space-y-2"><Label>CIN/LLPIN</Label><Input value={form.cin} onChange={(e) => setForm({ ...form, cin: e.target.value })} /></div>
            <div className="space-y-2"><Label>Phone</Label><Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
            <div className="space-y-2 col-span-2"><Label>Email</Label><Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
            <div className="space-y-2 col-span-2"><Label>Address</Label><Input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></div>
          </div>
          {update.isError && <p className="text-sm text-destructive">{update.error instanceof Error ? update.error.message : 'Could not update client'}</p>}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={update.isPending}>{update.isPending ? 'Saving...' : 'Save Changes'}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function DeleteClientDialog({
  client,
  open,
  confirm,
  onConfirmChange,
  onClose,
  onDeleted,
}: {
  client: Client;
  open: boolean;
  confirm: string;
  onConfirmChange: (value: string) => void;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const hardDelete = useMutation({
    mutationFn: () => api.post(`/settings/clients/${client.id}/delete`, { client_name_confirm: confirm }),
    onSuccess: onDeleted,
  });

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-destructive">
            <AlertTriangle className="h-5 w-5" /> Permanently Delete Client
          </DialogTitle>
          <DialogDescription>
            This permanently deletes all records for {client.name}: documents, tasks, deadlines, invoices, notes, and history. This cannot be undone.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label>Type the client name to confirm: <strong>{client.name}</strong></Label>
            <Input value={confirm} onChange={(e) => onConfirmChange(e.target.value)} />
          </div>
          {hardDelete.isError && <p className="text-sm text-destructive">{hardDelete.error instanceof Error ? hardDelete.error.message : 'Could not delete client'}</p>}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onClose}>Cancel</Button>
            <Button
              variant="destructive"
              disabled={confirm.toLowerCase() !== client.name.toLowerCase() || hardDelete.isPending}
              onClick={() => hardDelete.mutate()}
            >
              {hardDelete.isPending ? 'Deleting...' : 'Permanently Delete'}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
