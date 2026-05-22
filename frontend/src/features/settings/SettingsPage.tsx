import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api/client';
import type { Firm, Client, AuditLogEntry } from '@/types';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { AlertTriangle, Download, Archive, Trash2, Shield } from 'lucide-react';
import { useAuth } from '@/lib/auth';

export function SettingsPage() {
  const { role } = useAuth();
  return (
    <div className="p-8 space-y-6">
      <h1 className="text-2xl font-bold">Settings</h1>
      <Tabs defaultValue="firm" className="space-y-4">
        <TabsList>
          <TabsTrigger value="firm">Firm Profile</TabsTrigger>
          <TabsTrigger value="staff">Team</TabsTrigger>
          <TabsTrigger value="data">Data Management</TabsTrigger>
          {role === 'owner' && <TabsTrigger value="audit">Audit Log</TabsTrigger>}
        </TabsList>
        <TabsContent value="firm"><FirmSettings /></TabsContent>
        <TabsContent value="staff"><StaffSettings /></TabsContent>
        <TabsContent value="data"><DataManagement /></TabsContent>
        {role === 'owner' && <TabsContent value="audit"><AuditLogView /></TabsContent>}
      </Tabs>
    </div>
  );
}

function FirmSettings() {
  const { data: firm } = useQuery<Firm>({ queryKey: ['firm'], queryFn: () => api.get('/settings/firm') });
  const [form, setForm] = useState<Partial<Firm>>({});
  const queryClient = useQueryClient();

  const update = useMutation({
    mutationFn: (data: Partial<Firm>) => api.patch('/settings/firm', data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['firm'] }),
  });

  if (!firm) return null;
  const f = { ...firm, ...form };

  return (
    <Card>
      <CardHeader><CardTitle>Firm Profile</CardTitle></CardHeader>
      <CardContent>
        <form onSubmit={(e) => { e.preventDefault(); update.mutate(form); }} className="space-y-4 max-w-lg">
          <div className="space-y-2"><Label>Firm Name</Label><Input value={f.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
          <div className="space-y-2"><Label>CA Name</Label><Input value={f.ca_name} onChange={(e) => setForm({ ...form, ca_name: e.target.value })} /></div>
          <div className="space-y-2"><Label>Membership No.</Label><Input value={f.membership_no || ''} onChange={(e) => setForm({ ...form, membership_no: e.target.value })} /></div>
          <div className="space-y-2"><Label>GSTIN</Label><Input value={f.gstin || ''} onChange={(e) => setForm({ ...form, gstin: e.target.value })} /></div>
          <div className="space-y-2"><Label>Address</Label><Input value={f.address || ''} onChange={(e) => setForm({ ...form, address: e.target.value })} /></div>
          <Button type="submit" disabled={update.isPending}>{update.isPending ? 'Saving...' : 'Save Changes'}</Button>
        </form>
      </CardContent>
    </Card>
  );
}

const ROLE_BADGE: Record<string, string> = {
  owner: 'bg-[#e0c781] text-[#3a2c08]',
  maintainer: 'bg-blue-100 text-blue-800',
  staff: 'bg-gray-100 text-gray-700',
};

function StaffSettings() {
  const { role: myRole } = useAuth();
  const navigate = useNavigate();
  const { data: staff = [] } = useQuery<Array<{ id: string; name: string; email: string; role: string }>>({
    queryKey: ['staff'], queryFn: () => api.get('/settings/staff'),
  });
  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle>Team Members</CardTitle>
          {myRole === 'owner' && (
            <button onClick={() => navigate('/admin')} className="text-xs text-primary hover:underline">Manage in Admin →</button>
          )}
        </div>
      </CardHeader>
      <CardContent>
        <div className="space-y-1">
          {staff.map((s) => (
            <div
              key={s.id}
              className={`flex items-center justify-between py-2.5 px-2 rounded-lg border-b border-border last:border-0 transition-colors ${myRole === 'owner' ? 'hover:bg-accent cursor-pointer' : ''}`}
              onClick={() => myRole === 'owner' && navigate(`/admin/staff/${s.id}`)}
            >
              <div className="flex items-center gap-3">
                <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center text-primary text-xs font-bold">
                  {s.name.split(' ').map((n: string) => n[0]).join('').slice(0, 2).toUpperCase()}
                </div>
                <div>
                  <p className="text-sm font-medium">{s.name}</p>
                  <p className="text-xs text-muted-foreground">{s.email}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className={`text-xs px-2 py-0.5 rounded-full font-semibold ${ROLE_BADGE[s.role] || ROLE_BADGE.staff}`}>{s.role}</span>
                {myRole === 'owner' && <span className="text-muted-foreground text-xs">›</span>}
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

function DataManagement() {
  const { data: clients = [] } = useQuery<Client[]>({ queryKey: ['clients'], queryFn: () => api.get('/clients') });
  const [selected, setSelected] = useState<string>('');
  const [action, setAction] = useState<'archive' | 'delete' | null>(null);
  const [confirm, setConfirm] = useState('');
  const queryClient = useQueryClient();
  const { role } = useAuth();

  const selectedClient = clients.find(c => c.id === selected);

  const exportData = useMutation({ mutationFn: (id: string) => api.post<Record<string, unknown>>(`/settings/clients/${id}/export`) });
  const archiveClient = useMutation({
    mutationFn: (id: string) => api.post(`/settings/clients/${id}/archive`, { client_name_confirm: confirm }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['clients'] }); setAction(null); setConfirm(''); },
  });
  const deleteClient = useMutation({
    mutationFn: (id: string) => api.post(`/settings/clients/${id}/delete`, { client_name_confirm: confirm }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['clients'] }); setAction(null); setConfirm(''); },
  });

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Shield className="h-5 w-5" /> Client Data Management</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label>Select Client</Label>
            <Select value={selected} onValueChange={(v) => v && setSelected(v)}>
              <SelectTrigger className="w-80"><SelectValue placeholder="Choose client" /></SelectTrigger>
              <SelectContent>{clients.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          {selected && (
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => exportData.mutate(selected)} disabled={exportData.isPending}>
                <Download className="h-4 w-4 mr-2" /> Export Data
              </Button>
              <Button variant="outline" onClick={() => setAction('archive')}>
                <Archive className="h-4 w-4 mr-2" /> Archive Client
              </Button>
              {role === 'owner' && (
                <Button variant="destructive" onClick={() => setAction('delete')}>
                  <Trash2 className="h-4 w-4 mr-2" /> Permanently Delete
                </Button>
              )}
            </div>
          )}
          {exportData.data && (
            <div className="bg-muted p-3 rounded-lg">
              <p className="text-sm font-medium">Export ready</p>
              <Button size="sm" variant="link" onClick={() => {
                const blob = new Blob([JSON.stringify(exportData.data, null, 2)], { type: 'application/json' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a'); a.href = url; a.download = `client-export-${selected}.json`; a.click();
              }}>Download JSON</Button>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={!!action} onOpenChange={() => { setAction(null); setConfirm(''); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="h-5 w-5" />
              {action === 'archive' ? 'Archive Client' : 'Permanently Delete Client'}
            </DialogTitle>
            <DialogDescription>
              {action === 'archive'
                ? `This will hide "${selectedClient?.name}" from active views. The data is preserved and can be recovered.`
                : `This permanently deletes ALL records for "${selectedClient?.name}" — documents, tasks, deadlines, invoices, history. This CANNOT be undone.`}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Type the client name to confirm: <strong>{selectedClient?.name}</strong></Label>
              <Input value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder={selectedClient?.name} />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => { setAction(null); setConfirm(''); }}>Cancel</Button>
              <Button
                variant="destructive"
                disabled={confirm.toLowerCase() !== selectedClient?.name.toLowerCase()}
                onClick={() => action === 'archive' ? archiveClient.mutate(selected) : deleteClient.mutate(selected)}
              >
                {action === 'archive' ? 'Archive' : 'Permanently Delete'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function AuditLogView() {
  const { data: logs = [] } = useQuery<AuditLogEntry[]>({
    queryKey: ['audit-log'],
    queryFn: () => api.get('/settings/audit-log'),
  });

  return (
    <Card>
      <CardHeader><CardTitle>Audit Log</CardTitle></CardHeader>
      <CardContent>
        {logs.length === 0 ? <p className="text-sm text-muted-foreground">No audit entries.</p> : (
          <div className="space-y-2">
            {logs.map((l) => (
              <div key={l.id} className="flex items-start justify-between py-2 border-b border-border last:border-0">
                <div>
                  <p className="text-sm font-medium">{l.action} — {l.target_type}</p>
                  <p className="text-xs text-muted-foreground">{l.detail ? JSON.stringify(l.detail) : ''}</p>
                </div>
                <span className="text-xs text-muted-foreground">{new Date(l.created_at).toLocaleString()}</span>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
