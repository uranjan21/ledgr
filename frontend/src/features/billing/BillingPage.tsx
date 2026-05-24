import { useState } from 'react';
import { TableSkeleton } from '@/components/LoadingScreen';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api/client';
import type { Invoice, Client, Firm, RecurringBilling } from '@/types';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Plus, IndianRupee, FileText, RefreshCw, Zap, ToggleLeft, ToggleRight, Trash2 } from 'lucide-react';
import { InvoiceReceipt } from './InvoiceReceipt';

const STATUS_COLORS: Record<string, string> = {
  draft: 'bg-gray-100 text-gray-700', sent: 'bg-blue-100 text-blue-700',
  paid: 'bg-green-100 text-green-700', overdue: 'bg-red-100 text-red-700',
};
const FREQ_COLORS: Record<string, string> = {
  monthly: 'bg-blue-100 text-blue-700',
  quarterly: 'bg-purple-100 text-purple-700',
  annually: 'bg-amber-100 text-amber-700',
};

export function BillingPage() {
  const [statusFilter, setStatusFilter] = useState('all');
  const [receiptInv, setReceiptInv] = useState<Invoice | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [showCreateRecurring, setShowCreateRecurring] = useState(false);

  const { data: invoices = [], isLoading } = useQuery<Invoice[]>({
    queryKey: ['invoices', statusFilter],
    queryFn: () => api.get(`/invoices${statusFilter !== 'all' ? `?status_filter=${statusFilter}` : ''}`),
  });
  const { data: recurringBillings = [], isLoading: rbLoading } = useQuery<RecurringBilling[]>({
    queryKey: ['recurring-billing'],
    queryFn: () => api.get('/recurring-billing'),
  });
  const { data: clients = [] } = useQuery<Client[]>({ queryKey: ['clients'], queryFn: () => api.get('/clients') });
  const { data: firm } = useQuery<Firm>({ queryKey: ['firm'], queryFn: () => api.get('/settings/firm') });

  const totalBilled = invoices.reduce((s, i) => s + i.total, 0);
  const totalPaid = invoices.filter(i => i.status === 'paid').reduce((s, i) => s + i.total, 0);
  const totalOutstanding = invoices.filter(i => ['sent', 'overdue'].includes(i.status)).reduce((s, i) => s + i.total, 0);
  const recurringMonthly = recurringBillings
    .filter(r => r.is_active && r.frequency === 'monthly')
    .reduce((s, r) => s + r.amount, 0);

  return (
    <div className="p-8 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Billing & Invoices</h1>
          <p className="text-muted-foreground">{invoices.length} invoices · {recurringBillings.filter(r => r.is_active).length} recurring</p>
        </div>
        <Button onClick={() => setShowCreate(true)}><Plus className="h-4 w-4 mr-2" /> New Invoice</Button>
      </div>

      {/* Summary stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card><CardContent className="pt-5">
          <p className="text-xs text-muted-foreground mb-1">Total Billed</p>
          <p className="text-2xl font-bold flex items-center"><IndianRupee className="h-5 w-5" />{totalBilled.toLocaleString()}</p>
        </CardContent></Card>
        <Card><CardContent className="pt-5">
          <p className="text-xs text-muted-foreground mb-1">Collected</p>
          <p className="text-2xl font-bold text-green-600 flex items-center"><IndianRupee className="h-5 w-5" />{totalPaid.toLocaleString()}</p>
        </CardContent></Card>
        <Card><CardContent className="pt-5">
          <p className="text-xs text-muted-foreground mb-1">Outstanding</p>
          <p className="text-2xl font-bold text-amber-600 flex items-center"><IndianRupee className="h-5 w-5" />{totalOutstanding.toLocaleString()}</p>
        </CardContent></Card>
        <Card><CardContent className="pt-5">
          <p className="text-xs text-muted-foreground mb-1">Recurring/Month</p>
          <p className="text-2xl font-bold text-primary flex items-center"><IndianRupee className="h-5 w-5" />{recurringMonthly.toLocaleString()}</p>
        </CardContent></Card>
      </div>

      <Tabs defaultValue="invoices">
        <TabsList>
          <TabsTrigger value="invoices">Invoices ({invoices.length})</TabsTrigger>
          <TabsTrigger value="recurring">Recurring ({recurringBillings.filter(r => r.is_active).length})</TabsTrigger>
        </TabsList>

        {/* ── Invoices tab ── */}
        <TabsContent value="invoices" className="space-y-4">
          <div className="flex items-center gap-3">
            <Select value={statusFilter} onValueChange={v => v && setStatusFilter(v)}>
              <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All</SelectItem>
                <SelectItem value="draft">Draft</SelectItem>
                <SelectItem value="sent">Sent</SelectItem>
                <SelectItem value="paid">Paid</SelectItem>
                <SelectItem value="overdue">Overdue</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <Card>
            <CardContent className="pt-6">
              {isLoading ? <TableSkeleton rows={4} /> : invoices.length === 0 ? (
                <p className="text-muted-foreground text-sm">No invoices found.</p>
              ) : (
                <div className="space-y-2">
                  {invoices.map(inv => (
                    <div key={inv.id} className="flex items-center justify-between py-3 border-b border-border last:border-0 hover:bg-muted/20 px-1 rounded transition-colors">
                      <div className="flex-1">
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-medium font-mono">{inv.number}</p>
                          <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${STATUS_COLORS[inv.status]}`}>{inv.status}</span>
                        </div>
                        <p className="text-xs text-muted-foreground mt-0.5">{inv.client_name} · {inv.issued_on || 'Not issued'}</p>
                      </div>
                      <div className="text-right mr-3">
                        <p className="text-sm font-bold">₹{inv.total.toLocaleString()}</p>
                        <p className="text-xs text-muted-foreground">{inv.line_items.length} items</p>
                      </div>
                      <Button variant="ghost" size="icon" onClick={() => setReceiptInv(inv)} title="View / Print">
                        <FileText className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ── Recurring tab ── */}
        <TabsContent value="recurring" className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-sm text-muted-foreground">
              Fixed recurring charges per client. Generate invoices in one click when due.
            </p>
            <Button size="sm" onClick={() => setShowCreateRecurring(true)}>
              <Plus className="h-4 w-4 mr-2" /> Add Recurring
            </Button>
          </div>
          <Card>
            <CardContent className="pt-6">
              {rbLoading ? <TableSkeleton rows={3} /> : recurringBillings.length === 0 ? (
                <div className="py-12 text-center text-muted-foreground">
                  <IndianRupee className="h-8 w-8 mx-auto mb-2 opacity-20" />
                  <p className="text-sm">No recurring billing configured.</p>
                  <p className="text-xs mt-1">Add recurring charges for clients with fixed monthly/quarterly fees.</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {/* Header */}
                  <div className="grid grid-cols-[2fr_1fr_1fr_1fr_1fr_80px] gap-3 px-3 py-2 text-xs font-semibold text-muted-foreground uppercase tracking-wide border-b border-border">
                    <div>Client · Service</div>
                    <div>Amount</div>
                    <div>Frequency</div>
                    <div>Next Due</div>
                    <div>Status</div>
                    <div>Actions</div>
                  </div>
                  {recurringBillings.map(rb => (
                    <RecurringRow key={rb.id} rb={rb} />
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <CreateInvoiceDialog open={showCreate} onClose={() => setShowCreate(false)} />
      <CreateRecurringDialog open={showCreateRecurring} onClose={() => setShowCreateRecurring(false)} />

      {receiptInv && (() => {
        const client = clients.find(c => c.id === receiptInv.client_id);
        return (
          <InvoiceReceipt
            invoice={receiptInv}
            firm={firm ?? null}
            clientName={receiptInv.client_name ?? client?.name ?? 'Client'}
            clientGstin={client?.gstin}
            clientAddress={client?.address}
            onClose={() => setReceiptInv(null)}
          />
        );
      })()}
    </div>
  );
}

// ── Recurring Row ─────────────────────────────────────────────────────────────

function RecurringRow({ rb }: { rb: RecurringBilling }) {
  const queryClient = useQueryClient();

  const toggleActive = useMutation({
    mutationFn: () => api.patch(`/recurring-billing/${rb.id}`, { is_active: !rb.is_active }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['recurring-billing'] }),
  });

  const deleteRb = useMutation({
    mutationFn: () => api.delete(`/recurring-billing/${rb.id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['recurring-billing'] }),
  });

  const generateInvoice = useMutation({
    mutationFn: () => api.post<{ invoice_number: string; total: number }>(`/recurring-billing/${rb.id}/generate-invoice`, {}),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      queryClient.invalidateQueries({ queryKey: ['recurring-billing'] });
      alert(`Invoice ${data.invoice_number} created · ₹${data.total}`);
    },
  });

  const isDue = new Date(rb.next_billing_date) <= new Date();

  return (
    <div className={`grid grid-cols-[2fr_1fr_1fr_1fr_1fr_80px] gap-3 px-3 py-3 text-sm items-center border-b border-border last:border-0 ${!rb.is_active ? 'opacity-50' : ''}`}>
      <div>
        <p className="font-medium">{rb.client_name}</p>
        <p className="text-xs text-muted-foreground">{rb.service_name}</p>
      </div>
      <div className="font-semibold">₹{rb.amount.toLocaleString()}</div>
      <div>
        <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${FREQ_COLORS[rb.frequency] || 'bg-gray-100 text-gray-600'}`}>
          {rb.frequency}
        </span>
      </div>
      <div className={`text-xs ${isDue && rb.is_active ? 'text-red-500 font-semibold' : 'text-muted-foreground'}`}>
        {rb.next_billing_date}{isDue && rb.is_active ? ' ⚠️' : ''}
      </div>
      <div>
        <span className={`text-xs font-medium ${rb.is_active ? 'text-green-600' : 'text-gray-400'}`}>
          {rb.is_active ? 'Active' : 'Paused'}
        </span>
      </div>
      <div className="flex items-center gap-1">
        {rb.is_active && isDue && (
          <button
            onClick={() => generateInvoice.mutate()}
            disabled={generateInvoice.isPending}
            title="Generate invoice now"
            className="p-1 rounded hover:bg-primary/10 text-primary transition-colors"
          >
            {generateInvoice.isPending ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Zap className="h-3.5 w-3.5" />}
          </button>
        )}
        <button onClick={() => toggleActive.mutate()} title={rb.is_active ? 'Pause' : 'Activate'}
          className="p-1 rounded hover:bg-muted text-muted-foreground hover:text-foreground transition-colors">
          {rb.is_active ? <ToggleRight className="h-4 w-4 text-green-600" /> : <ToggleLeft className="h-4 w-4" />}
        </button>
        <button onClick={() => { if (confirm('Delete this recurring billing?')) deleteRb.mutate(); }}
          className="p-1 rounded hover:bg-red-50 text-muted-foreground hover:text-red-500 transition-colors">
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

// ── Create Invoice Dialog ─────────────────────────────────────────────────────

function CreateInvoiceDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const queryClient = useQueryClient();
  const { data: clients = [] } = useQuery<Client[]>({ queryKey: ['clients'], queryFn: () => api.get('/clients') });
  const [form, setForm] = useState({ client_id: '', number: '', description: '', quantity: 1, rate: 0, gst_rate: 18 });

  const mutation = useMutation({
    mutationFn: () => {
      const amount = form.quantity * form.rate;
      const gst = amount * form.gst_rate / 100;
      return api.post('/invoices', {
        client_id: form.client_id, number: form.number,
        line_items: [{ description: form.description, quantity: form.quantity, rate: form.rate, amount }],
        subtotal: amount, gst_amount: gst, total: amount + gst,
        issued_on: new Date().toISOString().split('T')[0],
      });
    },
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['invoices'] }); onClose(); },
  });

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader><DialogTitle>Create Invoice</DialogTitle></DialogHeader>
        <form onSubmit={e => { e.preventDefault(); mutation.mutate(); }} className="space-y-4">
          <div className="space-y-2"><Label>Client</Label>
            <Select value={form.client_id} onValueChange={v => v && setForm({ ...form, client_id: v })}>
              <SelectTrigger><SelectValue placeholder="Select client" /></SelectTrigger>
              <SelectContent>{clients.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-2"><Label>Invoice Number</Label>
            <Input value={form.number} onChange={e => setForm({ ...form, number: e.target.value })} required placeholder="INV-2026-XXX" />
          </div>
          <div className="space-y-2"><Label>Description</Label>
            <Input value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} required />
          </div>
          <div className="grid grid-cols-3 gap-4">
            <div className="space-y-2"><Label>Qty</Label><Input type="number" value={form.quantity} onChange={e => setForm({ ...form, quantity: +e.target.value })} min={1} /></div>
            <div className="space-y-2"><Label>Rate (₹)</Label><Input type="number" value={form.rate} onChange={e => setForm({ ...form, rate: +e.target.value })} min={0} /></div>
            <div className="space-y-2"><Label>GST %</Label><Input type="number" value={form.gst_rate} onChange={e => setForm({ ...form, gst_rate: +e.target.value })} /></div>
          </div>
          {form.rate > 0 && (
            <div className="bg-muted/50 rounded-lg p-3 text-sm space-y-1">
              <div className="flex justify-between"><span className="text-muted-foreground">Subtotal</span><span>₹{(form.quantity * form.rate).toLocaleString()}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">GST ({form.gst_rate}%)</span><span>₹{(form.quantity * form.rate * form.gst_rate / 100).toLocaleString()}</span></div>
              <div className="flex justify-between font-bold border-t border-border pt-1 mt-1"><span>Total</span><span>₹{(form.quantity * form.rate * (1 + form.gst_rate / 100)).toLocaleString()}</span></div>
            </div>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={mutation.isPending}>{mutation.isPending ? 'Creating…' : 'Create Invoice'}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ── Create Recurring Dialog ───────────────────────────────────────────────────

function CreateRecurringDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const queryClient = useQueryClient();
  const { data: clients = [] } = useQuery<Client[]>({ queryKey: ['clients'], queryFn: () => api.get('/clients') });
  const [form, setForm] = useState({
    client_id: '', service_name: 'GST Filing', amount: '',
    frequency: 'monthly', next_billing_date: new Date().toISOString().split('T')[0],
  });

  const mutation = useMutation({
    mutationFn: () => api.post('/recurring-billing', {
      ...form, amount: parseFloat(form.amount),
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['recurring-billing'] });
      onClose();
      setForm({ client_id: '', service_name: 'GST Filing', amount: '', frequency: 'monthly', next_billing_date: new Date().toISOString().split('T')[0] });
    },
  });

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader><DialogTitle>Add Recurring Billing</DialogTitle></DialogHeader>
        <form onSubmit={e => { e.preventDefault(); mutation.mutate(); }} className="space-y-4">
          <div className="space-y-2"><Label>Client</Label>
            <Select value={form.client_id} onValueChange={v => v && setForm({ ...form, client_id: v })}>
              <SelectTrigger><SelectValue placeholder="Select client" /></SelectTrigger>
              <SelectContent>{clients.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-2"><Label>Service Name</Label>
            <Input value={form.service_name} onChange={e => setForm({ ...form, service_name: e.target.value })} required />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2"><Label>Amount (₹)</Label>
              <Input type="number" value={form.amount} onChange={e => setForm({ ...form, amount: e.target.value })} required min={0} />
            </div>
            <div className="space-y-2"><Label>Frequency</Label>
              <Select value={form.frequency} onValueChange={v => v && setForm({ ...form, frequency: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="monthly">Monthly</SelectItem>
                  <SelectItem value="quarterly">Quarterly</SelectItem>
                  <SelectItem value="annually">Annually</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-2"><Label>First Billing Date</Label>
            <Input type="date" value={form.next_billing_date} onChange={e => setForm({ ...form, next_billing_date: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={mutation.isPending || !form.client_id || !form.amount}>
              {mutation.isPending ? 'Adding…' : 'Add Recurring'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
