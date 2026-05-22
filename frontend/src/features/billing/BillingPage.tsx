import { useState } from 'react';
import { TableSkeleton } from '@/components/LoadingScreen';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api/client';
import type { Invoice, Client, Firm } from '@/types';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Plus, IndianRupee, FileText } from 'lucide-react';
import { InvoiceReceipt } from './InvoiceReceipt';

const STATUS_COLORS: Record<string, string> = {
  draft: 'bg-gray-100 text-gray-700', sent: 'bg-blue-100 text-blue-700',
  paid: 'bg-green-100 text-green-700', overdue: 'bg-red-100 text-red-700',
};

export function BillingPage() {
  const [showCreate, setShowCreate] = useState(false);
  const [statusFilter, setStatusFilter] = useState('all');
  const [receiptInv, setReceiptInv] = useState<Invoice | null>(null);

  const { data: invoices = [], isLoading } = useQuery<Invoice[]>({
    queryKey: ['invoices', statusFilter],
    queryFn: () => api.get(`/invoices${statusFilter !== 'all' ? `?status_filter=${statusFilter}` : ''}`),
  });
  const { data: clients = [] } = useQuery<Client[]>({ queryKey: ['clients'], queryFn: () => api.get('/clients') });
  const { data: firm } = useQuery<Firm>({ queryKey: ['firm'], queryFn: () => api.get('/settings/firm') });

  const totalBilled = invoices.reduce((sum, i) => sum + i.total, 0);
  const totalPaid = invoices.filter(i => i.status === 'paid').reduce((sum, i) => sum + i.total, 0);
  const totalOutstanding = invoices.filter(i => ['sent', 'overdue'].includes(i.status)).reduce((sum, i) => sum + i.total, 0);

  return (
    <div className="p-8 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Billing & Invoices</h1>
          <p className="text-muted-foreground">{invoices.length} invoices</p>
        </div>
        <Button onClick={() => setShowCreate(true)}><Plus className="h-4 w-4 mr-2" /> New Invoice</Button>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <Card>
          <CardContent className="pt-6">
            <p className="text-sm text-muted-foreground">Total Billed</p>
            <p className="text-2xl font-bold flex items-center"><IndianRupee className="h-5 w-5" />{totalBilled.toLocaleString()}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p className="text-sm text-muted-foreground">Collected</p>
            <p className="text-2xl font-bold text-success flex items-center"><IndianRupee className="h-5 w-5" />{totalPaid.toLocaleString()}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p className="text-sm text-muted-foreground">Outstanding</p>
            <p className="text-2xl font-bold text-warning flex items-center"><IndianRupee className="h-5 w-5" />{totalOutstanding.toLocaleString()}</p>
          </CardContent>
        </Card>
      </div>

      <Select value={statusFilter} onValueChange={(v) => v && setStatusFilter(v)}>
        <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value="all">All</SelectItem>
          <SelectItem value="draft">Draft</SelectItem>
          <SelectItem value="sent">Sent</SelectItem>
          <SelectItem value="paid">Paid</SelectItem>
          <SelectItem value="overdue">Overdue</SelectItem>
        </SelectContent>
      </Select>

      <Card>
        <CardContent className="pt-6">
          {isLoading ? <TableSkeleton rows={4} /> : invoices.length === 0 ? (
            <p className="text-muted-foreground">No invoices found.</p>
          ) : (
            <div className="space-y-2">
              {invoices.map((inv) => (
                <div key={inv.id} className="flex items-center justify-between py-3 border-b border-border last:border-0">
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-medium font-mono">{inv.number}</p>
                      <span className={`text-xs px-2 py-0.5 rounded ${STATUS_COLORS[inv.status]}`}>{inv.status}</span>
                    </div>
                    <p className="text-xs text-muted-foreground">{inv.client_name} — {inv.issued_on || 'Not issued'}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-bold">₹{inv.total.toLocaleString()}</p>
                    <p className="text-xs text-muted-foreground">{inv.line_items.length} items</p>
                  </div>
                  <Button variant="ghost" size="icon" onClick={() => setReceiptInv(inv)} title="View / Print Invoice">
                    <FileText className="h-4 w-4" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <CreateInvoiceDialog open={showCreate} onClose={() => setShowCreate(false)} />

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

function CreateInvoiceDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const queryClient = useQueryClient();
  const { data: clients = [] } = useQuery<Client[]>({ queryKey: ['clients'], queryFn: () => api.get('/clients') });
  const [form, setForm] = useState({
    client_id: '', number: '', description: '', quantity: 1, rate: 0, gst_rate: 18,
  });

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
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      onClose();
    },
  });

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader><DialogTitle>Create Invoice</DialogTitle></DialogHeader>
        <form onSubmit={(e) => { e.preventDefault(); mutation.mutate(); }} className="space-y-4">
          <div className="space-y-2">
            <Label>Client</Label>
            <Select value={form.client_id} onValueChange={(v) => v && setForm({ ...form, client_id: v })}>
              <SelectTrigger><SelectValue placeholder="Select client" /></SelectTrigger>
              <SelectContent>{clients.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Invoice Number</Label>
            <Input value={form.number} onChange={(e) => setForm({ ...form, number: e.target.value })} required placeholder="INV-2026-XXX" />
          </div>
          <div className="space-y-2">
            <Label>Description</Label>
            <Input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} required />
          </div>
          <div className="grid grid-cols-3 gap-4">
            <div className="space-y-2">
              <Label>Qty</Label>
              <Input type="number" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: +e.target.value })} min={1} />
            </div>
            <div className="space-y-2">
              <Label>Rate (₹)</Label>
              <Input type="number" value={form.rate} onChange={(e) => setForm({ ...form, rate: +e.target.value })} min={0} />
            </div>
            <div className="space-y-2">
              <Label>GST %</Label>
              <Input type="number" value={form.gst_rate} onChange={(e) => setForm({ ...form, gst_rate: +e.target.value })} />
            </div>
          </div>
          {form.rate > 0 && (
            <div className="text-sm text-right space-y-1">
              <p>Subtotal: ₹{(form.quantity * form.rate).toLocaleString()}</p>
              <p>GST: ₹{(form.quantity * form.rate * form.gst_rate / 100).toLocaleString()}</p>
              <p className="font-bold">Total: ₹{(form.quantity * form.rate * (1 + form.gst_rate / 100)).toLocaleString()}</p>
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
