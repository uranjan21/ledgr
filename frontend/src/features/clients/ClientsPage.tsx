import { useState } from 'react';
import { TableSkeleton } from '@/components/LoadingScreen';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { api } from '@/api/client';
import type { Client } from '@/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Plus, Search, Building2, User as UserIcon, Phone, Mail } from 'lucide-react';

const CLIENT_TYPES: Record<string, string> = {
  individual: 'Individual', proprietorship: 'Proprietorship', partnership: 'Partnership',
  llp: 'LLP', pvt_ltd: 'Pvt Ltd', trust: 'Trust',
};

const PRIORITY_DOT: Record<string, string> = { high: '🔴', medium: '🟡', low: '🟢' };
const FREQ_BADGE: Record<string, string> = { monthly: 'Monthly', quarterly: 'Quarterly', annually: 'Annual' };

export function ClientsPage() {
  const [search, setSearch] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [freqFilter, setFreqFilter] = useState('all');
  const [showCreate, setShowCreate] = useState(false);

  const { data: clients = [], isLoading } = useQuery<Client[]>({
    queryKey: ['clients', search],
    queryFn: () => api.get(`/clients?search=${search}`),
  });

  const filtered = clients.filter(c => {
    if (priorityFilter !== 'all' && c.priority !== priorityFilter) return false;
    if (freqFilter !== 'all' && c.gst_frequency !== freqFilter) return false;
    return true;
  });

  return (
    <div className="p-8 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center">
              <Building2 className="h-5 w-5 text-primary" />
            </div>
            <div>
              <h1 className="text-2xl font-bold">Clients</h1>
              <p className="text-muted-foreground text-sm">{filtered.length} of {clients.length} clients</p>
            </div>
          </div>
        </div>
        <Button onClick={() => setShowCreate(true)}>
          <Plus className="h-4 w-4 mr-2" /> Add Client
        </Button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-48">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input placeholder="Search clients…" value={search} onChange={e => setSearch(e.target.value)} className="pl-10" />
        </div>
        <Select value={priorityFilter} onValueChange={v => v && setPriorityFilter(v)}>
          <SelectTrigger className="w-36"><SelectValue placeholder="All priority" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All priority</SelectItem>
            <SelectItem value="high">🔴 High</SelectItem>
            <SelectItem value="medium">🟡 Medium</SelectItem>
            <SelectItem value="low">🟢 Low</SelectItem>
          </SelectContent>
        </Select>
        <Select value={freqFilter} onValueChange={v => v && setFreqFilter(v)}>
          <SelectTrigger className="w-40"><SelectValue placeholder="All frequencies" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All frequencies</SelectItem>
            <SelectItem value="monthly">Monthly GST</SelectItem>
            <SelectItem value="quarterly">Quarterly GST</SelectItem>
            <SelectItem value="annually">Annual GST</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {isLoading ? (
        <TableSkeleton rows={4} />
      ) : filtered.length === 0 ? (
        <div className="py-16 text-center text-muted-foreground">No clients found.</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map(client => (
            <Link key={client.id} to={`/clients/${client.id}`}>
              <Card className="hover:border-primary/50 transition-all hover:shadow-md cursor-pointer group">
                <CardContent className="pt-5 pb-4">
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center group-hover:bg-primary/15 transition-colors">
                        {client.client_type === 'individual'
                          ? <UserIcon className="h-5 w-5 text-primary" />
                          : <Building2 className="h-5 w-5 text-primary" />}
                      </div>
                      <div>
                        <p className="font-semibold leading-tight">{client.name}</p>
                        <p className="text-xs text-muted-foreground">{CLIENT_TYPES[client.client_type]}</p>
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <Badge variant={client.status === 'active' ? 'default' : 'secondary'} className="text-xs">
                        {client.status}
                      </Badge>
                      {client.priority && (
                        <span className="text-xs">{PRIORITY_DOT[client.priority]} {client.priority}</span>
                      )}
                    </div>
                  </div>

                  {/* Contact info */}
                  <div className="space-y-1 text-xs text-muted-foreground mb-3">
                    {(client.mobile || client.phone) && (
                      <div className="flex items-center gap-1.5">
                        <Phone className="h-3 w-3" />{client.mobile || client.phone}
                      </div>
                    )}
                    {client.email && (
                      <div className="flex items-center gap-1.5 truncate">
                        <Mail className="h-3 w-3 shrink-0" />{client.email}
                      </div>
                    )}
                    {client.pan && <div>PAN: <span className="font-mono">{client.pan}</span></div>}
                    {client.gstin && <div>GSTIN: <span className="font-mono">{client.gstin}</span></div>}
                  </div>

                  {/* Tags row */}
                  <div className="flex flex-wrap gap-1.5">
                    {client.gst_frequency && (
                      <span className="text-[10px] bg-primary/10 text-primary px-1.5 py-0.5 rounded-full font-semibold">
                        GST {FREQ_BADGE[client.gst_frequency]}
                      </span>
                    )}
                    {client.billing_amount && (
                      <span className="text-[10px] bg-green-100 text-green-700 px-1.5 py-0.5 rounded-full font-semibold">
                        ₹{client.billing_amount.toLocaleString()}/{client.billing_frequency?.[0] ?? 'm'}
                      </span>
                    )}
                    {client.compliance_profile?.gst_applicable && !client.gst_frequency && (
                      <Badge variant="outline" className="text-[10px] py-0">GST</Badge>
                    )}
                    {client.compliance_profile?.tds_applicable && (
                      <Badge variant="outline" className="text-[10px] py-0">TDS</Badge>
                    )}
                    {client.compliance_profile?.roc_applicable && (
                      <Badge variant="outline" className="text-[10px] py-0">ROC</Badge>
                    )}
                  </div>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}

      <CreateClientDialog open={showCreate} onClose={() => setShowCreate(false)} />
    </div>
  );
}

function CreateClientDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    name: '', client_type: 'individual', pan: '', gstin: '', cin: '',
    email: '', phone: '', mobile: '', address: '',
    priority: 'medium', gst_frequency: '', billing_amount: '', billing_frequency: '',
  });

  const mutation = useMutation({
    mutationFn: (data: typeof form) => api.post('/clients', {
      ...data,
      billing_amount: data.billing_amount ? parseFloat(data.billing_amount) : null,
      gst_frequency: data.gst_frequency || null,
      billing_frequency: data.billing_frequency || null,
      compliance_profile: { gst_applicable: !!data.gstin },
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['clients'] });
      onClose();
      setForm({ name: '', client_type: 'individual', pan: '', gstin: '', cin: '', email: '', phone: '', mobile: '', address: '', priority: 'medium', gst_frequency: '', billing_amount: '', billing_frequency: '' });
    },
  });

  const f = form;
  const set = (k: keyof typeof form, v: string) => setForm({ ...f, [k]: v });

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Add New Client</DialogTitle>
        </DialogHeader>
        <form onSubmit={e => { e.preventDefault(); mutation.mutate(form); }} className="space-y-5">

          {/* Basic info */}
          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2 space-y-2">
              <Label>Name <span className="text-red-500">*</span></Label>
              <Input value={f.name} onChange={e => set('name', e.target.value)} required />
            </div>
            <div className="space-y-2">
              <Label>Type</Label>
              <Select value={f.client_type} onValueChange={v => v && set('client_type', v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(CLIENT_TYPES).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Priority</Label>
              <Select value={f.priority} onValueChange={v => v && set('priority', v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="high">🔴 High</SelectItem>
                  <SelectItem value="medium">🟡 Medium</SelectItem>
                  <SelectItem value="low">🟢 Low</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Identifiers */}
          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-2"><Label>PAN</Label><Input value={f.pan} onChange={e => set('pan', e.target.value)} maxLength={10} placeholder="ABCDE1234F" /></div>
            <div className="space-y-2"><Label>GSTIN</Label><Input value={f.gstin} onChange={e => set('gstin', e.target.value)} maxLength={15} /></div>
            <div className="space-y-2"><Label>CIN</Label><Input value={f.cin} onChange={e => set('cin', e.target.value)} maxLength={21} /></div>
          </div>

          {/* Contact */}
          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-2"><Label>Email</Label><Input type="email" value={f.email} onChange={e => set('email', e.target.value)} /></div>
            <div className="space-y-2">
              <Label>Mobile <span className="text-xs text-green-600">(WhatsApp)</span></Label>
              <Input value={f.mobile} onChange={e => set('mobile', e.target.value)} placeholder="+91 98765 43210" />
            </div>
            <div className="space-y-2"><Label>Phone (alt)</Label><Input value={f.phone} onChange={e => set('phone', e.target.value)} /></div>
          </div>

          <div className="space-y-2">
            <Label>Address</Label>
            <Input value={f.address} onChange={e => set('address', e.target.value)} />
          </div>

          {/* GST & Billing */}
          <div className="border border-border rounded-xl p-4 space-y-4">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">GST & Billing</p>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>GST Filing Frequency</Label>
                <Select value={f.gst_frequency} onValueChange={v => v && set('gst_frequency', v)}>
                  <SelectTrigger><SelectValue placeholder="Select frequency" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="monthly">Monthly (GSTR-3B)</SelectItem>
                    <SelectItem value="quarterly">Quarterly (QRMP)</SelectItem>
                    <SelectItem value="annually">Annually (GSTR-9)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Recurring Fee (₹)</Label>
                <Input type="number" value={f.billing_amount} onChange={e => set('billing_amount', e.target.value)} placeholder="2000" />
              </div>
              <div className="space-y-2">
                <Label>Billing Frequency</Label>
                <Select value={f.billing_frequency} onValueChange={v => v && set('billing_frequency', v)}>
                  <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="monthly">Monthly</SelectItem>
                    <SelectItem value="quarterly">Quarterly</SelectItem>
                    <SelectItem value="annually">Annually</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? 'Creating…' : 'Create Client'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
