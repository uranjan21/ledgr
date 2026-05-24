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
import {
  Plus, IndianRupee, FileText, RefreshCw, Zap, ToggleLeft, ToggleRight, Trash2,
  TrendingUp, TrendingDown, Send, CheckCircle2, Clock, ArrowUpDown, Search,
  Calendar, AlertCircle, CircleDollarSign, ReceiptText, Repeat, Eye,
  ChevronDown, MoreHorizontal, CreditCard, Ban, Download,
} from 'lucide-react';
import { InvoiceReceipt } from './InvoiceReceipt';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

const STATUS_COLORS: Record<string, string> = {
  draft: 'bg-gray-100 text-gray-700', sent: 'bg-blue-100 text-blue-700',
  paid: 'bg-green-100 text-green-700', overdue: 'bg-red-100 text-red-700',
};
const STATUS_ICONS: Record<string, React.ElementType> = {
  draft: FileText, sent: Send, paid: CheckCircle2, overdue: AlertCircle,
};
const FREQ_COLORS: Record<string, string> = {
  monthly: 'bg-blue-100 text-blue-700',
  quarterly: 'bg-purple-100 text-purple-700',
  annually: 'bg-amber-100 text-amber-700',
};
const FREQ_ICONS: Record<string, React.ElementType> = {
  monthly: Calendar, quarterly: Calendar, annually: Calendar,
};

type SortField = 'date' | 'amount' | 'status' | 'client';
type SortDir = 'asc' | 'desc';

export function BillingPage() {
  const [statusFilter, setStatusFilter] = useState('all');
  const [receiptInv, setReceiptInv] = useState<Invoice | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [showCreateRecurring, setShowCreateRecurring] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortField, setSortField] = useState<SortField>('date');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const queryClient = useQueryClient();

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

  const updateStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) => api.patch(`/invoices/${id}`, { status }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['invoices'] }),
  });

  const totalBilled = invoices.reduce((s, i) => s + i.total, 0);
  const totalPaid = invoices.filter(i => i.status === 'paid').reduce((s, i) => s + i.total, 0);
  const totalOutstanding = invoices.filter(i => ['sent', 'overdue'].includes(i.status)).reduce((s, i) => s + i.total, 0);
  const recurringMonthly = recurringBillings
    .filter(r => r.is_active && r.frequency === 'monthly')
    .reduce((s, r) => s + r.amount, 0);
  const collectionRate = totalBilled > 0 ? Math.round((totalPaid / totalBilled) * 100) : 0;

  const filteredInvoices = invoices
    .filter(inv => {
      if (!searchQuery) return true;
      const q = searchQuery.toLowerCase();
      return inv.number?.toLowerCase().includes(q) ||
        inv.client_name?.toLowerCase().includes(q) ||
        inv.status.includes(q);
    })
    .sort((a, b) => {
      const dir = sortDir === 'asc' ? 1 : -1;
      switch (sortField) {
        case 'amount': return (a.total - b.total) * dir;
        case 'status': return a.status.localeCompare(b.status) * dir;
        case 'client': return (a.client_name || '').localeCompare(b.client_name || '') * dir;
        default: return ((a.issued_on || '') > (b.issued_on || '') ? 1 : -1) * dir;
      }
    });

  const toggleSort = (field: SortField) => {
    if (sortField === field) setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    else { setSortField(field); setSortDir('desc'); }
  };

  return (
    <div className="p-6 md:p-8 space-y-6">
      {/* Page Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center">
            <ReceiptText className="h-5 w-5 text-primary" />
          </div>
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">Billing & Invoices</h1>
            <p className="text-sm text-muted-foreground">{invoices.length} invoices · {recurringBillings.filter(r => r.is_active).length} recurring</p>
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setShowCreateRecurring(true)} title="Add a recurring billing schedule">
            <Repeat className="h-4 w-4 mr-2" /> Add Recurring
          </Button>
          <Button onClick={() => setShowCreate(true)} title="Create a new one-time invoice">
            <Plus className="h-4 w-4 mr-2" /> New Invoice
          </Button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <Card className="hover:shadow-md transition-shadow">
          <CardContent className="pt-5 pb-4">
            <div className="flex items-center gap-2 mb-2">
              <CircleDollarSign className="h-4 w-4 text-muted-foreground" />
              <p className="text-xs text-muted-foreground font-medium">Total Billed</p>
            </div>
            <p className="text-2xl font-bold flex items-center"><IndianRupee className="h-5 w-5" />{totalBilled.toLocaleString()}</p>
          </CardContent>
        </Card>
        <Card className="hover:shadow-md transition-shadow">
          <CardContent className="pt-5 pb-4">
            <div className="flex items-center gap-2 mb-2">
              <CheckCircle2 className="h-4 w-4 text-green-500" />
              <p className="text-xs text-muted-foreground font-medium">Collected</p>
            </div>
            <p className="text-2xl font-bold text-green-600 flex items-center"><IndianRupee className="h-5 w-5" />{totalPaid.toLocaleString()}</p>
          </CardContent>
        </Card>
        <Card className="hover:shadow-md transition-shadow">
          <CardContent className="pt-5 pb-4">
            <div className="flex items-center gap-2 mb-2">
              <Clock className="h-4 w-4 text-amber-500" />
              <p className="text-xs text-muted-foreground font-medium">Outstanding</p>
            </div>
            <p className="text-2xl font-bold text-amber-600 flex items-center"><IndianRupee className="h-5 w-5" />{totalOutstanding.toLocaleString()}</p>
          </CardContent>
        </Card>
        <Card className="hover:shadow-md transition-shadow">
          <CardContent className="pt-5 pb-4">
            <div className="flex items-center gap-2 mb-2">
              <Repeat className="h-4 w-4 text-blue-500" />
              <p className="text-xs text-muted-foreground font-medium">Recurring/Month</p>
            </div>
            <p className="text-2xl font-bold text-primary flex items-center"><IndianRupee className="h-5 w-5" />{recurringMonthly.toLocaleString()}</p>
          </CardContent>
        </Card>
        <Card className="hover:shadow-md transition-shadow col-span-2 lg:col-span-1">
          <CardContent className="pt-5 pb-4">
            <div className="flex items-center gap-2 mb-2">
              <TrendingUp className="h-4 w-4 text-primary" />
              <p className="text-xs text-muted-foreground font-medium">Collection Rate</p>
            </div>
            <div className="flex items-center gap-3">
              <p className="text-2xl font-bold">{collectionRate}%</p>
              <div className="flex-1 h-2 bg-muted rounded-full overflow-hidden">
                <div className="h-full bg-green-500 rounded-full transition-all" style={{ width: `${collectionRate}%` }} />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="invoices">
        <TabsList>
          <TabsTrigger value="invoices"><ReceiptText className="h-3.5 w-3.5 mr-1.5" /> Invoices ({invoices.length})</TabsTrigger>
          <TabsTrigger value="recurring"><Repeat className="h-3.5 w-3.5 mr-1.5" /> Recurring ({recurringBillings.filter(r => r.is_active).length})</TabsTrigger>
        </TabsList>

        {/* ── Invoices tab ── */}
        <TabsContent value="invoices" className="space-y-4">
          {/* Toolbar */}
          <div className="flex items-center gap-3 flex-wrap">
            <div className="relative flex-1 max-w-xs">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Search invoices..."
                className="w-full h-9 pl-8 pr-3 text-sm rounded-lg border border-border bg-background focus:outline-none focus:ring-2 focus:ring-ring/50"
              />
            </div>
            <Select value={statusFilter} onValueChange={v => v && setStatusFilter(v)}>
              <SelectTrigger className="w-36 h-9" title="Filter by invoice status">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Statuses</SelectItem>
                <SelectItem value="draft">Draft</SelectItem>
                <SelectItem value="sent">Sent</SelectItem>
                <SelectItem value="paid">Paid</SelectItem>
                <SelectItem value="overdue">Overdue</SelectItem>
              </SelectContent>
            </Select>
            <div className="flex gap-1 ml-auto">
              {(['date', 'amount', 'client'] as SortField[]).map(f => (
                <button
                  key={f}
                  onClick={() => toggleSort(f)}
                  title={`Sort by ${f}`}
                  className={`px-2.5 py-1.5 text-xs rounded-lg border transition-colors ${
                    sortField === f ? 'bg-primary/10 border-primary/30 text-primary font-medium' : 'border-border text-muted-foreground hover:bg-accent'
                  }`}
                >
                  {f.charAt(0).toUpperCase() + f.slice(1)}
                  {sortField === f && (
                    <ArrowUpDown className="h-3 w-3 inline ml-1" />
                  )}
                </button>
              ))}
            </div>
          </div>

          {/* Invoice Table */}
          <Card>
            <CardContent className="p-0">
              {isLoading ? <div className="p-6"><TableSkeleton rows={4} /></div> : filteredInvoices.length === 0 ? (
                <div className="py-12 text-center">
                  <ReceiptText className="h-8 w-8 mx-auto mb-2 text-muted-foreground/30" />
                  <p className="text-muted-foreground text-sm">No invoices found.</p>
                </div>
              ) : (
                <div className="divide-y divide-border">
                  {/* Table header */}
                  <div className="grid grid-cols-[2fr_1fr_1fr_1fr_auto] gap-3 px-4 py-2.5 text-xs font-semibold text-muted-foreground uppercase tracking-wide bg-muted/40">
                    <div>Invoice</div>
                    <div>Client</div>
                    <div>Date</div>
                    <div className="text-right">Amount</div>
                    <div className="w-24 text-center">Actions</div>
                  </div>
                  {filteredInvoices.map(inv => {
                    const StatusIcon = STATUS_ICONS[inv.status] || FileText;
                    return (
                      <div key={inv.id} className="grid grid-cols-[2fr_1fr_1fr_1fr_auto] gap-3 px-4 py-3 items-center hover:bg-accent/30 transition-colors">
                        <div className="flex items-center gap-3">
                          <div className={`h-8 w-8 rounded-lg flex items-center justify-center shrink-0 ${STATUS_COLORS[inv.status]}`}>
                            <StatusIcon className="h-4 w-4" />
                          </div>
                          <div>
                            <p className="text-sm font-semibold font-mono">{inv.number}</p>
                            <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${STATUS_COLORS[inv.status]}`}>{inv.status}</span>
                          </div>
                        </div>
                        <div>
                          <p className="text-sm font-medium truncate">{inv.client_name}</p>
                          <p className="text-xs text-muted-foreground">{inv.line_items.length} item{inv.line_items.length !== 1 ? 's' : ''}</p>
                        </div>
                        <div>
                          <p className="text-sm">{inv.issued_on || 'Not issued'}</p>
                        </div>
                        <div className="text-right">
                          <p className="text-sm font-bold">₹{inv.total.toLocaleString()}</p>
                          {inv.gst_amount > 0 && (
                            <p className="text-[10px] text-muted-foreground">incl. GST ₹{inv.gst_amount.toLocaleString()}</p>
                          )}
                        </div>
                        <div className="w-24 flex items-center justify-center gap-1">
                          <button
                            onClick={() => setReceiptInv(inv)}
                            title="View invoice receipt"
                            className="p-1.5 rounded-lg hover:bg-accent text-muted-foreground hover:text-foreground transition-colors"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <button
                                title="More actions"
                                className="p-1.5 rounded-lg hover:bg-accent text-muted-foreground hover:text-foreground transition-colors"
                              >
                                <MoreHorizontal className="h-4 w-4" />
                              </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-44">
                              {inv.status === 'draft' && (
                                <DropdownMenuItem onClick={() => updateStatus.mutate({ id: inv.id, status: 'sent' })}>
                                  <Send className="h-4 w-4 mr-2" /> Mark as Sent
                                </DropdownMenuItem>
                              )}
                              {(inv.status === 'sent' || inv.status === 'overdue') && (
                                <DropdownMenuItem onClick={() => updateStatus.mutate({ id: inv.id, status: 'paid' })}>
                                  <CheckCircle2 className="h-4 w-4 mr-2" /> Mark as Paid
                                </DropdownMenuItem>
                              )}
                              {inv.status === 'sent' && (
                                <DropdownMenuItem onClick={() => updateStatus.mutate({ id: inv.id, status: 'overdue' })}>
                                  <AlertCircle className="h-4 w-4 mr-2" /> Mark Overdue
                                </DropdownMenuItem>
                              )}
                              {inv.status !== 'draft' && (
                                <DropdownMenuItem onClick={() => updateStatus.mutate({ id: inv.id, status: 'draft' })}>
                                  <FileText className="h-4 w-4 mr-2" /> Revert to Draft
                                </DropdownMenuItem>
                              )}
                              <DropdownMenuSeparator />
                              <DropdownMenuItem onClick={() => setReceiptInv(inv)}>
                                <Download className="h-4 w-4 mr-2" /> View / Print
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ── Recurring tab ── */}
        <TabsContent value="recurring" className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Repeat className="h-4 w-4 text-muted-foreground" />
              <p className="text-sm text-muted-foreground">
                Fixed recurring charges per client. Generate invoices in one click when due.
              </p>
            </div>
          </div>
          <Card>
            <CardContent className="p-0">
              {rbLoading ? <div className="p-6"><TableSkeleton rows={3} /></div> : recurringBillings.length === 0 ? (
                <div className="py-12 text-center text-muted-foreground">
                  <Repeat className="h-8 w-8 mx-auto mb-2 opacity-20" />
                  <p className="text-sm">No recurring billing configured.</p>
                  <p className="text-xs mt-1">Add recurring charges for clients with fixed monthly/quarterly fees.</p>
                </div>
              ) : (
                <div>
                  <div className="grid grid-cols-[2fr_1fr_1fr_1fr_1fr_100px] gap-3 px-4 py-2.5 text-xs font-semibold text-muted-foreground uppercase tracking-wide bg-muted/40">
                    <div>Client · Service</div>
                    <div>Amount</div>
                    <div>Frequency</div>
                    <div>Next Due</div>
                    <div>Status</div>
                    <div className="text-center">Actions</div>
                  </div>
                  <div className="divide-y divide-border">
                    {recurringBillings.map(rb => (
                      <RecurringRow key={rb.id} rb={rb} />
                    ))}
                  </div>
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
  const FreqIcon = FREQ_ICONS[rb.frequency] || Calendar;

  return (
    <div className={`grid grid-cols-[2fr_1fr_1fr_1fr_1fr_100px] gap-3 px-4 py-3 items-center hover:bg-accent/30 transition-colors ${!rb.is_active ? 'opacity-50' : ''}`}>
      <div className="flex items-center gap-3">
        <div className="h-8 w-8 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
          <CreditCard className="h-4 w-4 text-primary" />
        </div>
        <div>
          <p className="font-medium text-sm">{rb.client_name}</p>
          <p className="text-xs text-muted-foreground">{rb.service_name}</p>
        </div>
      </div>
      <div className="font-semibold text-sm">₹{rb.amount.toLocaleString()}</div>
      <div>
        <span className={`text-xs px-2 py-1 rounded-full font-medium inline-flex items-center gap-1 ${FREQ_COLORS[rb.frequency] || 'bg-gray-100 text-gray-600'}`}>
          <FreqIcon className="h-3 w-3" />
          {rb.frequency}
        </span>
      </div>
      <div className={`text-sm ${isDue && rb.is_active ? 'text-red-500 font-semibold' : 'text-muted-foreground'}`}>
        {rb.next_billing_date}
        {isDue && rb.is_active && <AlertCircle className="h-3 w-3 inline ml-1" />}
      </div>
      <div>
        <span className={`text-xs px-2 py-1 rounded-full font-medium inline-flex items-center gap-1 ${rb.is_active ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
          {rb.is_active ? <><CheckCircle2 className="h-3 w-3" /> Active</> : <><Ban className="h-3 w-3" /> Paused</>}
        </span>
      </div>
      <div className="flex items-center justify-center gap-1">
        {rb.is_active && isDue && (
          <button
            onClick={() => generateInvoice.mutate()}
            disabled={generateInvoice.isPending}
            title="Generate invoice now"
            className="p-1.5 rounded-lg hover:bg-primary/10 text-primary transition-colors"
          >
            {generateInvoice.isPending ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Zap className="h-4 w-4" />}
          </button>
        )}
        <button onClick={() => toggleActive.mutate()} title={rb.is_active ? 'Pause recurring billing' : 'Activate recurring billing'}
          className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors">
          {rb.is_active ? <ToggleRight className="h-4 w-4 text-green-600" /> : <ToggleLeft className="h-4 w-4" />}
        </button>
        <button onClick={() => { if (confirm('Delete this recurring billing?')) deleteRb.mutate(); }}
          title="Delete recurring billing"
          className="p-1.5 rounded-lg hover:bg-red-50 text-muted-foreground hover:text-red-500 transition-colors">
          <Trash2 className="h-4 w-4" />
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
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><ReceiptText className="h-5 w-5 text-primary" /> Create Invoice</DialogTitle>
        </DialogHeader>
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
            <Button type="submit" disabled={mutation.isPending}>{mutation.isPending ? 'Creating...' : 'Create Invoice'}</Button>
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
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Repeat className="h-5 w-5 text-primary" /> Add Recurring Billing</DialogTitle>
        </DialogHeader>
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
              {mutation.isPending ? 'Adding...' : 'Add Recurring'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
