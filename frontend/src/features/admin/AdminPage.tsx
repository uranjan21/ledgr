import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { api } from '@/api/client';
import { useAuth } from '@/lib/auth';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Users, IndianRupee, Shield, Trash2, Edit2, Plus,
  ChevronRight, AlertTriangle, Banknote, CheckCircle2, Clock,
} from 'lucide-react';

interface StaffMember {
  id: string; name: string; email: string; role: string; avatar_url: string | null; created_at: string;
}
interface PaymentRow {
  client_id: string; client_name: string;
  total_billed: number; total_paid: number; total_outstanding: number; invoice_count: number;
}

const ROLE_COLORS: Record<string, string> = {
  owner: 'bg-[#e0c781] text-[#3a2c08]',
  maintainer: 'bg-blue-100 text-blue-800',
  staff: 'bg-gray-100 text-gray-700',
};

export function AdminPage() {
  const { role } = useAuth();

  if (role !== 'owner') {
    return (
      <div className="page-shell flex items-center justify-center min-h-64">
        <div className="text-center">
          <Shield className="h-12 w-12 text-muted-foreground/30 mx-auto mb-3" />
          <p className="text-muted-foreground">Admin access required</p>
        </div>
      </div>
    );
  }

  return (
    <div className="page-shell">
      <div className="brand-panel rounded-2xl p-6">
        <span className="page-eyebrow text-[#e0c781] before:bg-[#e0c781]">Firm Management</span>
        <h1 className="text-3xl font-bold text-white">Admin Panel</h1>
        <p className="text-sm text-[#c5d3cd] mt-1">Manage your team, track payments, and monitor firm performance</p>
      </div>

      <Tabs defaultValue="team" className="space-y-4">
        <TabsList>
          <TabsTrigger value="team"><Users className="h-4 w-4 mr-1.5" /> Team</TabsTrigger>
          <TabsTrigger value="salary"><Banknote className="h-4 w-4 mr-1.5" /> Salary</TabsTrigger>
          <TabsTrigger value="payments"><IndianRupee className="h-4 w-4 mr-1.5" /> Payments</TabsTrigger>
        </TabsList>
        <TabsContent value="team"><TeamTab /></TabsContent>
        <TabsContent value="salary"><SalaryTab /></TabsContent>
        <TabsContent value="payments"><PaymentsTab /></TabsContent>
      </Tabs>
    </div>
  );
}

// ── Salary Tab ────────────────────────────────────────────────────────────────
interface SalaryRecord {
  id: string; user_id: string; month: string; gross_salary: number; deductions: number;
  net_salary: number; status: string; paid_on: string | null; payment_ref: string | null;
  notes: string | null; employee_name: string | null;
}

const STATUS_COLORS: Record<string, string> = {
  paid: 'bg-green-100 text-green-700', pending: 'bg-yellow-100 text-yellow-700', on_hold: 'bg-red-100 text-red-700',
};

function SalaryTab() {
  const queryClient = useQueryClient();
  const [showAdd, setShowAdd] = useState(false);
  const [filterMonth, setFilterMonth] = useState('');

  const { data: staff = [] } = useQuery<Array<{ id: string; name: string; role: string }>>({
    queryKey: ['admin-staff'], queryFn: () => api.get('/admin/staff'),
  });
  const { data: records = [] } = useQuery<SalaryRecord[]>({
    queryKey: ['salary', filterMonth],
    queryFn: () => api.get(`/salary${filterMonth ? `?month=${filterMonth}` : ''}`),
  });

  const totalGross = records.reduce((s, r) => s + r.gross_salary, 0);
  const totalNet = records.reduce((s, r) => s + r.net_salary, 0);
  const totalPaid = records.filter(r => r.status === 'paid').reduce((s, r) => s + r.net_salary, 0);
  const totalPending = records.filter(r => r.status === 'pending').reduce((s, r) => s + r.net_salary, 0);

  const markPaid = useMutation({
    mutationFn: (id: string) => api.patch(`/salary/${id}`, { status: 'paid' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['salary'] }),
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex gap-3 flex-wrap">
          <div className="grid grid-cols-4 gap-3">
            {[
              { label: 'Gross Payroll', value: `₹${totalGross.toLocaleString()}`, color: '' },
              { label: 'Net Payroll', value: `₹${totalNet.toLocaleString()}`, color: '' },
              { label: 'Paid', value: `₹${totalPaid.toLocaleString()}`, color: 'text-success' },
              { label: 'Pending', value: `₹${totalPending.toLocaleString()}`, color: 'text-warning' },
            ].map(({ label, value, color }) => (
              <Card key={label}><CardContent className="pt-4 pb-3"><p className="text-xs text-muted-foreground">{label}</p><p className={`font-bold text-lg mt-0.5 ${color}`}>{value}</p></CardContent></Card>
            ))}
          </div>
        </div>
        <div className="flex gap-2">
          <Input type="month" value={filterMonth} onChange={e => setFilterMonth(e.target.value)} className="h-8 text-sm w-36" />
          <Button size="sm" onClick={() => setShowAdd(true)}><Plus className="h-4 w-4 mr-1" /> Add Record</Button>
        </div>
      </div>

      <div className="rounded-xl border border-border overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-muted/60">
              {['Employee', 'Month', 'Gross', 'Deductions', 'Net', 'Status', 'Actions'].map(h => (
                <th key={h} className="px-3 py-2.5 text-xs font-semibold text-muted-foreground text-left">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {records.length === 0 ? (
              <tr><td colSpan={7} className="px-4 py-8 text-center text-muted-foreground text-sm">No salary records. Add one to get started.</td></tr>
            ) : records.map(r => (
              <tr key={r.id} className="border-t border-border hover:bg-accent/30 transition-colors">
                <td className="px-3 py-2.5 font-medium">{r.employee_name || '—'}</td>
                <td className="px-3 py-2.5 font-mono text-sm">{r.month}</td>
                <td className="px-3 py-2.5">₹{r.gross_salary.toLocaleString()}</td>
                <td className="px-3 py-2.5 text-muted-foreground">₹{r.deductions.toLocaleString()}</td>
                <td className="px-3 py-2.5 font-semibold">₹{r.net_salary.toLocaleString()}</td>
                <td className="px-3 py-2.5">
                  <span className={`text-xs px-2 py-0.5 rounded-full font-semibold ${STATUS_COLORS[r.status] || 'bg-gray-100 text-gray-600'}`}>{r.status}</span>
                </td>
                <td className="px-3 py-2.5">
                  {r.status === 'pending' && (
                    <button
                      onClick={() => markPaid.mutate(r.id)}
                      className="text-xs flex items-center gap-1 text-success hover:underline"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Mark Paid
                    </button>
                  )}
                  {r.status === 'paid' && r.paid_on && (
                    <span className="text-xs text-muted-foreground flex items-center gap-1">
                      <Clock className="h-3 w-3" /> {r.paid_on}
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showAdd && <AddSalaryDialog staff={staff} onClose={() => setShowAdd(false)} />}
    </div>
  );
}

function AddSalaryDialog({ staff, onClose }: { staff: Array<{ id: string; name: string }>; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({ user_id: '', month: new Date().toISOString().slice(0, 7), gross_salary: 0, deductions: 0, notes: '' });
  const mutation = useMutation({
    mutationFn: () => api.post('/salary', { ...form, gross_salary: Number(form.gross_salary), deductions: Number(form.deductions) }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['salary'] }); onClose(); },
  });
  const net = Number(form.gross_salary) - Number(form.deductions);
  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader><DialogTitle>Add Salary Record</DialogTitle></DialogHeader>
        <form onSubmit={e => { e.preventDefault(); mutation.mutate(); }} className="space-y-3">
          <div className="space-y-1"><Label className="text-xs">Employee</Label>
            <Select value={form.user_id} onValueChange={v => v && setForm(p => ({ ...p, user_id: v }))}>
              <SelectTrigger className="h-9 text-sm"><SelectValue placeholder="Select employee" /></SelectTrigger>
              <SelectContent>{staff.map(s => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1"><Label className="text-xs">Month</Label><Input type="month" value={form.month} onChange={e => setForm(p => ({ ...p, month: e.target.value }))} className="h-9 text-sm" /></div>
            <div className="space-y-1"><Label className="text-xs">Gross Salary (₹)</Label><Input type="number" value={form.gross_salary} onChange={e => setForm(p => ({ ...p, gross_salary: +e.target.value }))} className="h-9 text-sm" /></div>
            <div className="space-y-1"><Label className="text-xs">Deductions (₹)</Label><Input type="number" value={form.deductions} onChange={e => setForm(p => ({ ...p, deductions: +e.target.value }))} className="h-9 text-sm" /></div>
            <div className="space-y-1"><Label className="text-xs">Net Salary</Label><div className="h-9 flex items-center px-3 rounded-lg bg-muted text-sm font-semibold text-success">₹{net.toLocaleString()}</div></div>
          </div>
          <div className="space-y-1"><Label className="text-xs">Notes (optional)</Label><Input value={form.notes} onChange={e => setForm(p => ({ ...p, notes: e.target.value }))} className="h-9 text-sm" /></div>
          {mutation.isError && <p className="text-xs text-destructive">{(mutation.error as Error).message}</p>}
          <div className="flex justify-end gap-2"><Button type="button" variant="outline" size="sm" onClick={onClose}>Cancel</Button><Button type="submit" size="sm" disabled={mutation.isPending || !form.user_id}>{mutation.isPending ? 'Saving…' : 'Add Record'}</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ── Team Tab ──────────────────────────────────────────────────────────────────
function TeamTab() {
  const [showAdd, setShowAdd] = useState(false);
  const [editUser, setEditUser] = useState<StaffMember | null>(null);
  const [deleteUser, setDeleteUser] = useState<StaffMember | null>(null);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data: staff = [] } = useQuery<StaffMember[]>({
    queryKey: ['admin-staff'],
    queryFn: () => api.get('/admin/staff'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete<void>(`/admin/staff/${id}`),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['admin-staff'] }); setDeleteUser(null); },
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">{staff.length} team members</p>
        <Button size="sm" onClick={() => setShowAdd(true)}><Plus className="h-4 w-4 mr-1" /> Add Member</Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {staff.map(u => (
          <Card key={u.id} className="hover:shadow-md transition-shadow cursor-pointer" onClick={() => navigate(`/admin/staff/${u.id}`)}>
            <CardContent className="pt-5">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold text-sm">
                    {u.name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()}
                  </div>
                  <div>
                    <p className="font-semibold text-sm">{u.name}</p>
                    <p className="text-xs text-muted-foreground">{u.email}</p>
                  </div>
                </div>
                <span className={`text-xs px-2 py-0.5 rounded-full font-semibold ${ROLE_COLORS[u.role] || ROLE_COLORS.staff}`}>{u.role}</span>
              </div>
              <div className="flex items-center justify-between mt-4">
                <span className="text-xs text-muted-foreground">Joined {new Date(u.created_at).toLocaleDateString()}</span>
                <div className="flex gap-1" onClick={e => e.stopPropagation()}>
                  <button onClick={() => setEditUser(u)} className="p-1 text-muted-foreground hover:text-foreground rounded">
                    <Edit2 className="h-3.5 w-3.5" />
                  </button>
                  <button onClick={() => setDeleteUser(u)} className="p-1 text-muted-foreground hover:text-destructive rounded">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                  <ChevronRight className="h-4 w-4 text-muted-foreground self-center" />
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {showAdd && <AddStaffDialog onClose={() => setShowAdd(false)} />}
      {editUser && <EditStaffDialog user={editUser} onClose={() => setEditUser(null)} />}

      <Dialog open={!!deleteUser} onOpenChange={() => setDeleteUser(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="text-destructive flex items-center gap-2"><AlertTriangle className="h-5 w-5" /> Remove Team Member</DialogTitle>
            <DialogDescription>Remove "{deleteUser?.name}" from the firm? Their data (tasks, documents) will remain but they won't be able to log in.</DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setDeleteUser(null)}>Cancel</Button>
            <Button variant="destructive" onClick={() => deleteUser && deleteMutation.mutate(deleteUser.id)} disabled={deleteMutation.isPending}>
              {deleteMutation.isPending ? 'Removing...' : 'Remove'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function AddStaffDialog({ onClose }: { onClose: () => void }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'staff' });
  const mutation = useMutation({
    mutationFn: (data: typeof form) => api.post('/admin/staff', data),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['admin-staff'] }); onClose(); },
  });
  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader><DialogTitle>Add Team Member</DialogTitle></DialogHeader>
        <form onSubmit={(e) => { e.preventDefault(); mutation.mutate(form); }} className="space-y-3">
          <div className="space-y-1"><Label className="text-xs">Name</Label><Input value={form.name} onChange={(e) => setForm(p => ({ ...p, name: e.target.value }))} required /></div>
          <div className="space-y-1"><Label className="text-xs">Email</Label><Input type="email" value={form.email} onChange={(e) => setForm(p => ({ ...p, email: e.target.value }))} required /></div>
          <div className="space-y-1"><Label className="text-xs">Password</Label><Input type="password" value={form.password} onChange={(e) => setForm(p => ({ ...p, password: e.target.value }))} required minLength={8} /></div>
          <div className="space-y-1">
            <Label className="text-xs">Role</Label>
            <Select value={form.role} onValueChange={(v) => v && setForm(p => ({ ...p, role: v }))}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="staff">Staff / Employee</SelectItem>
                <SelectItem value="maintainer">Maintainer (Senior Staff)</SelectItem>
                <SelectItem value="owner">Owner / Admin</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {mutation.isError && <p className="text-xs text-destructive">{(mutation.error as Error).message}</p>}
          <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" disabled={mutation.isPending}>{mutation.isPending ? 'Adding...' : 'Add'}</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function EditStaffDialog({ user, onClose }: { user: StaffMember; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({ name: user.name, role: user.role });
  const mutation = useMutation({
    mutationFn: (data: typeof form) => api.patch(`/admin/staff/${user.id}`, data),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['admin-staff'] }); onClose(); },
  });
  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader><DialogTitle>Edit {user.name}</DialogTitle></DialogHeader>
        <form onSubmit={(e) => { e.preventDefault(); mutation.mutate(form); }} className="space-y-3">
          <div className="space-y-1"><Label className="text-xs">Name</Label><Input value={form.name} onChange={(e) => setForm(p => ({ ...p, name: e.target.value }))} /></div>
          <div className="space-y-1">
            <Label className="text-xs">Role</Label>
            <Select value={form.role} onValueChange={(v) => v && setForm(p => ({ ...p, role: v }))}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="staff">Staff</SelectItem>
                <SelectItem value="maintainer">Maintainer</SelectItem>
                <SelectItem value="owner">Owner</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" disabled={mutation.isPending}>{mutation.isPending ? 'Saving...' : 'Save'}</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ── Payments Tab ──────────────────────────────────────────────────────────────
function PaymentsTab() {
  const { data: payments = [] } = useQuery<PaymentRow[]>({
    queryKey: ['admin-payments'],
    queryFn: () => api.get('/admin/payments'),
  });

  const totalBilled = payments.reduce((s, p) => s + p.total_billed, 0);
  const totalPaid = payments.reduce((s, p) => s + p.total_paid, 0);
  const totalOutstanding = payments.reduce((s, p) => s + p.total_outstanding, 0);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-4">
        <Card><CardContent className="pt-5"><p className="text-xs text-muted-foreground">Total Billed</p><p className="text-2xl font-bold">₹{totalBilled.toLocaleString()}</p></CardContent></Card>
        <Card><CardContent className="pt-5"><p className="text-xs text-muted-foreground">Collected</p><p className="text-2xl font-bold text-success">₹{totalPaid.toLocaleString()}</p></CardContent></Card>
        <Card><CardContent className="pt-5"><p className="text-xs text-muted-foreground">Outstanding</p><p className="text-2xl font-bold text-warning">₹{totalOutstanding.toLocaleString()}</p></CardContent></Card>
      </div>

      <div className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-muted/50 text-left">
              <th className="px-4 py-2.5 text-xs font-semibold text-muted-foreground">Client</th>
              <th className="px-3 py-2.5 text-xs font-semibold text-muted-foreground">Invoices</th>
              <th className="px-3 py-2.5 text-xs font-semibold text-muted-foreground">Billed</th>
              <th className="px-3 py-2.5 text-xs font-semibold text-muted-foreground">Paid</th>
              <th className="px-3 py-2.5 text-xs font-semibold text-muted-foreground">Outstanding</th>
              <th className="px-3 py-2.5 text-xs font-semibold text-muted-foreground">Collection Rate</th>
            </tr>
          </thead>
          <tbody>
            {payments.map(row => {
              const rate = row.total_billed > 0 ? Math.round((row.total_paid / row.total_billed) * 100) : 0;
              return (
                <tr key={row.client_id} className="border-t border-border hover:bg-accent/30 transition-colors">
                  <td className="px-4 py-2.5 font-medium">{row.client_name}</td>
                  <td className="px-3 py-2.5 text-muted-foreground">{row.invoice_count}</td>
                  <td className="px-3 py-2.5">₹{row.total_billed.toLocaleString()}</td>
                  <td className="px-3 py-2.5 text-success font-medium">₹{row.total_paid.toLocaleString()}</td>
                  <td className="px-3 py-2.5 text-warning font-medium">₹{row.total_outstanding.toLocaleString()}</td>
                  <td className="px-3 py-2.5">
                    <div className="flex items-center gap-2">
                      <div className="flex-1 h-1.5 bg-muted rounded-full overflow-hidden max-w-16">
                        <div className="h-full bg-success rounded-full" style={{ width: `${rate}%` }} />
                      </div>
                      <span className="text-xs text-muted-foreground">{rate}%</span>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
