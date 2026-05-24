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
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Users, IndianRupee, Shield, Trash2, Edit2, Plus,
  ChevronRight, AlertTriangle, Banknote, CheckCircle2, Clock,
  Search, MoreHorizontal, TrendingUp, Wallet, PauseCircle,
  Download, Filter, UserCog, ChevronLeft, ChevronDown,
  Building2, CreditCard, BarChart3,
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
const ROLE_ICONS: Record<string, React.ElementType> = {
  owner: Shield, maintainer: UserCog, staff: Users,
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
        <div className="flex items-center gap-3">
          <Building2 className="h-7 w-7 text-[#e0c781]" />
          <h1 className="text-3xl font-bold text-white">Admin Panel</h1>
        </div>
        <p className="text-sm text-[#c5d3cd] mt-1">Manage your team, track payments, and monitor firm performance</p>
      </div>

      <Tabs defaultValue="team" className="space-y-4">
        <TabsList>
          <TabsTrigger value="team"><Users className="h-4 w-4 mr-1.5" /> Team</TabsTrigger>
          <TabsTrigger value="salary"><Banknote className="h-4 w-4 mr-1.5" /> Salary</TabsTrigger>
          <TabsTrigger value="payments"><CreditCard className="h-4 w-4 mr-1.5" /> Payments</TabsTrigger>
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

const SALARY_STATUS_COLORS: Record<string, string> = {
  paid: 'bg-green-100 text-green-700', pending: 'bg-yellow-100 text-yellow-700', on_hold: 'bg-red-100 text-red-700',
};
const SALARY_STATUS_ICONS: Record<string, React.ElementType> = {
  paid: CheckCircle2, pending: Clock, on_hold: PauseCircle,
};

function SalaryTab() {
  const queryClient = useQueryClient();
  const [showAdd, setShowAdd] = useState(false);
  const [filterMonth, setFilterMonth] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  const { data: staff = [] } = useQuery<Array<{ id: string; name: string; role: string }>>({
    queryKey: ['admin-staff'], queryFn: () => api.get('/admin/staff'),
  });
  const { data: records = [] } = useQuery<SalaryRecord[]>({
    queryKey: ['salary', filterMonth],
    queryFn: () => api.get(`/salary${filterMonth ? `?month=${filterMonth}` : ''}`),
  });

  const filteredRecords = records
    .filter(r => filterStatus === 'all' || r.status === filterStatus)
    .filter(r => {
      if (!searchQuery) return true;
      return r.employee_name?.toLowerCase().includes(searchQuery.toLowerCase());
    });

  const totalGross = records.reduce((s, r) => s + r.gross_salary, 0);
  const totalNet = records.reduce((s, r) => s + r.net_salary, 0);
  const totalPaid = records.filter(r => r.status === 'paid').reduce((s, r) => s + r.net_salary, 0);
  const totalPending = records.filter(r => r.status === 'pending').reduce((s, r) => s + r.net_salary, 0);

  const markPaid = useMutation({
    mutationFn: (id: string) => api.patch(`/salary/${id}`, { status: 'paid' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['salary'] }),
  });
  const updateStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) => api.patch(`/salary/${id}`, { status }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['salary'] }),
  });

  return (
    <div className="space-y-5">
      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="hover:shadow-md transition-shadow">
          <CardContent className="pt-5 pb-4">
            <div className="flex items-center gap-2 mb-2">
              <Wallet className="h-4 w-4 text-muted-foreground" />
              <p className="text-xs text-muted-foreground font-medium">Gross Payroll</p>
            </div>
            <p className="text-xl font-bold">₹{totalGross.toLocaleString()}</p>
          </CardContent>
        </Card>
        <Card className="hover:shadow-md transition-shadow">
          <CardContent className="pt-5 pb-4">
            <div className="flex items-center gap-2 mb-2">
              <Banknote className="h-4 w-4 text-blue-500" />
              <p className="text-xs text-muted-foreground font-medium">Net Payroll</p>
            </div>
            <p className="text-xl font-bold">₹{totalNet.toLocaleString()}</p>
          </CardContent>
        </Card>
        <Card className="hover:shadow-md transition-shadow">
          <CardContent className="pt-5 pb-4">
            <div className="flex items-center gap-2 mb-2">
              <CheckCircle2 className="h-4 w-4 text-green-500" />
              <p className="text-xs text-muted-foreground font-medium">Paid</p>
            </div>
            <p className="text-xl font-bold text-green-600">₹{totalPaid.toLocaleString()}</p>
          </CardContent>
        </Card>
        <Card className="hover:shadow-md transition-shadow">
          <CardContent className="pt-5 pb-4">
            <div className="flex items-center gap-2 mb-2">
              <Clock className="h-4 w-4 text-amber-500" />
              <p className="text-xs text-muted-foreground font-medium">Pending</p>
            </div>
            <p className="text-xl font-bold text-amber-600">₹{totalPending.toLocaleString()}</p>
          </CardContent>
        </Card>
      </div>

      {/* Toolbar */}
      <div className="flex items-center gap-3 flex-wrap">
        <div className="relative flex-1 max-w-xs">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search employee..."
            className="w-full h-9 pl-8 pr-3 text-sm rounded-lg border border-border bg-background focus:outline-none focus:ring-2 focus:ring-ring/50"
          />
        </div>
        <Input
          type="month"
          value={filterMonth}
          onChange={e => setFilterMonth(e.target.value)}
          className="h-9 text-sm w-40"
          title="Filter by month"
        />
        <Select value={filterStatus} onValueChange={v => setFilterStatus(v)}>
          <SelectTrigger className="w-36 h-9" title="Filter by payment status">
            <div className="flex items-center gap-1.5">
              <Filter className="h-3.5 w-3.5" />
              <SelectValue />
            </div>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Statuses</SelectItem>
            <SelectItem value="paid">
              <span className="flex items-center gap-1.5"><CheckCircle2 className="h-3.5 w-3.5 text-green-500" /> Paid</span>
            </SelectItem>
            <SelectItem value="pending">
              <span className="flex items-center gap-1.5"><Clock className="h-3.5 w-3.5 text-amber-500" /> Pending</span>
            </SelectItem>
            <SelectItem value="on_hold">
              <span className="flex items-center gap-1.5"><PauseCircle className="h-3.5 w-3.5 text-red-500" /> On Hold</span>
            </SelectItem>
          </SelectContent>
        </Select>
        <Button size="sm" onClick={() => setShowAdd(true)} className="ml-auto" title="Add a new salary record">
          <Plus className="h-4 w-4 mr-1" /> Add Record
        </Button>
      </div>

      {/* Salary Table */}
      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-muted/40">
                  {[
                    { label: 'Employee', icon: Users },
                    { label: 'Month', icon: Clock },
                    { label: 'Gross', icon: Wallet },
                    { label: 'Deductions', icon: null },
                    { label: 'Net', icon: Banknote },
                    { label: 'Status', icon: null },
                    { label: 'Actions', icon: null },
                  ].map(h => (
                    <th key={h.label} className="px-4 py-3 text-xs font-semibold text-muted-foreground text-left uppercase tracking-wide">
                      <span className="flex items-center gap-1.5">
                        {h.icon && <h.icon className="h-3.5 w-3.5" />}
                        {h.label}
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredRecords.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-12 text-center">
                      <Banknote className="h-8 w-8 mx-auto mb-2 text-muted-foreground/30" />
                      <p className="text-muted-foreground text-sm">No salary records found.</p>
                    </td>
                  </tr>
                ) : filteredRecords.map(r => {
                  const StatusIcon = SALARY_STATUS_ICONS[r.status] || Clock;
                  return (
                    <tr key={r.id} className="hover:bg-accent/30 transition-colors">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold text-xs shrink-0">
                            {r.employee_name?.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase() || '??'}
                          </div>
                          <span className="font-medium">{r.employee_name || '—'}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono text-sm">{r.month}</td>
                      <td className="px-4 py-3">₹{r.gross_salary.toLocaleString()}</td>
                      <td className="px-4 py-3 text-muted-foreground">₹{r.deductions.toLocaleString()}</td>
                      <td className="px-4 py-3 font-semibold">₹{r.net_salary.toLocaleString()}</td>
                      <td className="px-4 py-3">
                        <span className={`text-xs px-2.5 py-1 rounded-full font-semibold inline-flex items-center gap-1 ${SALARY_STATUS_COLORS[r.status] || 'bg-gray-100 text-gray-600'}`}>
                          <StatusIcon className="h-3 w-3" />
                          {r.status === 'on_hold' ? 'On Hold' : r.status.charAt(0).toUpperCase() + r.status.slice(1)}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1">
                          {r.status === 'pending' && (
                            <button
                              onClick={() => markPaid.mutate(r.id)}
                              title="Mark as paid"
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-lg bg-green-50 text-green-700 hover:bg-green-100 transition-colors"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" /> Pay
                            </button>
                          )}
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <button title="More actions" className="p-1.5 rounded-lg hover:bg-accent text-muted-foreground hover:text-foreground transition-colors">
                                <MoreHorizontal className="h-4 w-4" />
                              </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-44">
                              {r.status !== 'paid' && (
                                <DropdownMenuItem onClick={() => updateStatus.mutate({ id: r.id, status: 'paid' })}>
                                  <CheckCircle2 className="h-4 w-4 mr-2 text-green-500" /> Mark Paid
                                </DropdownMenuItem>
                              )}
                              {r.status !== 'pending' && (
                                <DropdownMenuItem onClick={() => updateStatus.mutate({ id: r.id, status: 'pending' })}>
                                  <Clock className="h-4 w-4 mr-2 text-amber-500" /> Mark Pending
                                </DropdownMenuItem>
                              )}
                              {r.status !== 'on_hold' && (
                                <DropdownMenuItem onClick={() => updateStatus.mutate({ id: r.id, status: 'on_hold' })}>
                                  <PauseCircle className="h-4 w-4 mr-2 text-red-500" /> Put On Hold
                                </DropdownMenuItem>
                              )}
                              {r.paid_on && (
                                <>
                                  <DropdownMenuSeparator />
                                  <DropdownMenuItem disabled>
                                    <Clock className="h-4 w-4 mr-2" /> Paid on {r.paid_on}
                                  </DropdownMenuItem>
                                </>
                              )}
                              {r.notes && (
                                <DropdownMenuItem disabled>
                                  <span className="text-xs text-muted-foreground truncate">{r.notes}</span>
                                </DropdownMenuItem>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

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
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Banknote className="h-5 w-5 text-primary" /> Add Salary Record</DialogTitle>
        </DialogHeader>
        <form onSubmit={e => { e.preventDefault(); mutation.mutate(); }} className="space-y-4">
          <div className="space-y-2">
            <Label>Employee</Label>
            <Select value={form.user_id} onValueChange={v => v && setForm(p => ({ ...p, user_id: v }))}>
              <SelectTrigger className="h-10">
                <SelectValue placeholder="Select employee" />
              </SelectTrigger>
              <SelectContent>
                {staff.map(s => (
                  <SelectItem key={s.id} value={s.id}>
                    <span className="flex items-center gap-2">
                      <div className="h-5 w-5 rounded-full bg-primary/10 flex items-center justify-center text-primary text-[10px] font-bold shrink-0">
                        {s.name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()}
                      </div>
                      {s.name}
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Month</Label>
              <Input type="month" value={form.month} onChange={e => setForm(p => ({ ...p, month: e.target.value }))} className="h-10" />
            </div>
            <div className="space-y-2">
              <Label>Gross Salary (₹)</Label>
              <Input type="number" value={form.gross_salary || ''} onChange={e => setForm(p => ({ ...p, gross_salary: +e.target.value }))} className="h-10" placeholder="0" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Deductions (₹)</Label>
              <Input type="number" value={form.deductions || ''} onChange={e => setForm(p => ({ ...p, deductions: +e.target.value }))} className="h-10" placeholder="0" />
            </div>
            <div className="space-y-2">
              <Label>Net Salary</Label>
              <div className="h-10 flex items-center px-3 rounded-lg bg-muted border border-border font-semibold text-green-600">
                ₹{net.toLocaleString()}
              </div>
            </div>
          </div>
          <div className="space-y-2">
            <Label>Notes (optional)</Label>
            <Input value={form.notes} onChange={e => setForm(p => ({ ...p, notes: e.target.value }))} placeholder="Any additional notes..." className="h-10" />
          </div>
          {mutation.isError && <p className="text-xs text-destructive">{(mutation.error as Error).message}</p>}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={mutation.isPending || !form.user_id}>{mutation.isPending ? 'Saving...' : 'Add Record'}</Button>
          </div>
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
        <div className="flex items-center gap-2">
          <Users className="h-4 w-4 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">{staff.length} team members</p>
        </div>
        <Button size="sm" onClick={() => setShowAdd(true)} title="Add a new team member">
          <Plus className="h-4 w-4 mr-1" /> Add Member
        </Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {staff.map(u => {
          const RoleIcon = ROLE_ICONS[u.role] || Users;
          return (
            <Card key={u.id} className="hover:shadow-md transition-shadow cursor-pointer group" onClick={() => navigate(`/admin/staff/${u.id}`)}>
              <CardContent className="pt-5">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold text-sm">
                      {u.name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()}
                    </div>
                    <div>
                      <p className="font-semibold text-sm group-hover:text-primary transition-colors">{u.name}</p>
                      <p className="text-xs text-muted-foreground">{u.email}</p>
                    </div>
                  </div>
                  <span className={`text-xs px-2 py-0.5 rounded-full font-semibold inline-flex items-center gap-1 ${ROLE_COLORS[u.role] || ROLE_COLORS.staff}`}>
                    <RoleIcon className="h-3 w-3" />
                    {u.role}
                  </span>
                </div>
                <div className="flex items-center justify-between mt-4">
                  <span className="text-xs text-muted-foreground">Joined {new Date(u.created_at).toLocaleDateString()}</span>
                  <div className="flex gap-1" onClick={e => e.stopPropagation()}>
                    <button onClick={() => setEditUser(u)} title="Edit member" className="p-1.5 text-muted-foreground hover:text-foreground rounded-lg hover:bg-accent transition-colors">
                      <Edit2 className="h-3.5 w-3.5" />
                    </button>
                    <button onClick={() => setDeleteUser(u)} title="Remove member" className="p-1.5 text-muted-foreground hover:text-destructive rounded-lg hover:bg-red-50 transition-colors">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                    <ChevronRight className="h-4 w-4 text-muted-foreground self-center group-hover:text-primary transition-colors" />
                  </div>
                </div>
              </CardContent>
            </Card>
          );
        })}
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
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Users className="h-5 w-5 text-primary" /> Add Team Member</DialogTitle>
        </DialogHeader>
        <form onSubmit={(e) => { e.preventDefault(); mutation.mutate(form); }} className="space-y-4">
          <div className="space-y-2"><Label>Name</Label><Input value={form.name} onChange={(e) => setForm(p => ({ ...p, name: e.target.value }))} required className="h-10" /></div>
          <div className="space-y-2"><Label>Email</Label><Input type="email" value={form.email} onChange={(e) => setForm(p => ({ ...p, email: e.target.value }))} required className="h-10" /></div>
          <div className="space-y-2"><Label>Password</Label><Input type="password" value={form.password} onChange={(e) => setForm(p => ({ ...p, password: e.target.value }))} required minLength={8} className="h-10" /></div>
          <div className="space-y-2">
            <Label>Role</Label>
            <Select value={form.role} onValueChange={(v) => v && setForm(p => ({ ...p, role: v }))}>
              <SelectTrigger className="h-10"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="staff">
                  <span className="flex items-center gap-2"><Users className="h-3.5 w-3.5 text-gray-500" /> Staff / Employee</span>
                </SelectItem>
                <SelectItem value="maintainer">
                  <span className="flex items-center gap-2"><UserCog className="h-3.5 w-3.5 text-blue-500" /> Maintainer (Senior Staff)</span>
                </SelectItem>
                <SelectItem value="owner">
                  <span className="flex items-center gap-2"><Shield className="h-3.5 w-3.5 text-amber-500" /> Owner / Admin</span>
                </SelectItem>
              </SelectContent>
            </Select>
          </div>
          {mutation.isError && <p className="text-xs text-destructive">{(mutation.error as Error).message}</p>}
          <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" disabled={mutation.isPending}>{mutation.isPending ? 'Adding...' : 'Add Member'}</Button></div>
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
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Edit2 className="h-5 w-5 text-primary" /> Edit {user.name}</DialogTitle>
        </DialogHeader>
        <form onSubmit={(e) => { e.preventDefault(); mutation.mutate(form); }} className="space-y-4">
          <div className="space-y-2"><Label>Name</Label><Input value={form.name} onChange={(e) => setForm(p => ({ ...p, name: e.target.value }))} className="h-10" /></div>
          <div className="space-y-2">
            <Label>Role</Label>
            <Select value={form.role} onValueChange={(v) => v && setForm(p => ({ ...p, role: v }))}>
              <SelectTrigger className="h-10"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="staff">
                  <span className="flex items-center gap-2"><Users className="h-3.5 w-3.5" /> Staff</span>
                </SelectItem>
                <SelectItem value="maintainer">
                  <span className="flex items-center gap-2"><UserCog className="h-3.5 w-3.5" /> Maintainer</span>
                </SelectItem>
                <SelectItem value="owner">
                  <span className="flex items-center gap-2"><Shield className="h-3.5 w-3.5" /> Owner</span>
                </SelectItem>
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
    <div className="space-y-5">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="hover:shadow-md transition-shadow">
          <CardContent className="pt-5 pb-4">
            <div className="flex items-center gap-2 mb-2">
              <IndianRupee className="h-4 w-4 text-muted-foreground" />
              <p className="text-xs text-muted-foreground font-medium">Total Billed</p>
            </div>
            <p className="text-2xl font-bold">₹{totalBilled.toLocaleString()}</p>
          </CardContent>
        </Card>
        <Card className="hover:shadow-md transition-shadow">
          <CardContent className="pt-5 pb-4">
            <div className="flex items-center gap-2 mb-2">
              <CheckCircle2 className="h-4 w-4 text-green-500" />
              <p className="text-xs text-muted-foreground font-medium">Collected</p>
            </div>
            <p className="text-2xl font-bold text-green-600">₹{totalPaid.toLocaleString()}</p>
          </CardContent>
        </Card>
        <Card className="hover:shadow-md transition-shadow">
          <CardContent className="pt-5 pb-4">
            <div className="flex items-center gap-2 mb-2">
              <Clock className="h-4 w-4 text-amber-500" />
              <p className="text-xs text-muted-foreground font-medium">Outstanding</p>
            </div>
            <p className="text-2xl font-bold text-amber-600">₹{totalOutstanding.toLocaleString()}</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-muted/40 text-left">
                  <th className="px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wide">Client</th>
                  <th className="px-3 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wide">Invoices</th>
                  <th className="px-3 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wide">Billed</th>
                  <th className="px-3 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wide">Paid</th>
                  <th className="px-3 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wide">Outstanding</th>
                  <th className="px-3 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wide">Collection Rate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {payments.map(row => {
                  const rate = row.total_billed > 0 ? Math.round((row.total_paid / row.total_billed) * 100) : 0;
                  return (
                    <tr key={row.client_id} className="hover:bg-accent/30 transition-colors">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <div className="h-7 w-7 rounded-full bg-primary/10 flex items-center justify-center text-primary text-[10px] font-bold shrink-0">
                            {row.client_name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()}
                          </div>
                          <span className="font-medium">{row.client_name}</span>
                        </div>
                      </td>
                      <td className="px-3 py-3 text-muted-foreground">{row.invoice_count}</td>
                      <td className="px-3 py-3">₹{row.total_billed.toLocaleString()}</td>
                      <td className="px-3 py-3 text-green-600 font-medium">₹{row.total_paid.toLocaleString()}</td>
                      <td className="px-3 py-3 text-amber-600 font-medium">₹{row.total_outstanding.toLocaleString()}</td>
                      <td className="px-3 py-3">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-2 bg-muted rounded-full overflow-hidden max-w-20">
                            <div
                              className={`h-full rounded-full transition-all ${rate >= 80 ? 'bg-green-500' : rate >= 50 ? 'bg-amber-500' : 'bg-red-500'}`}
                              style={{ width: `${rate}%` }}
                            />
                          </div>
                          <span className="text-xs font-medium text-muted-foreground w-8">{rate}%</span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
