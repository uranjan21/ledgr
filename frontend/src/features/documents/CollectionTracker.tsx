import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api/client';
import type { DocumentChecklistItem, Client } from '@/types';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import {
  ClipboardList, CheckCircle2, Clock, Bell, BanIcon, Search,
  Send, RefreshCw, Users, FileCheck, AlertTriangle, ChevronDown,
  ChevronRight, Mail, Filter, Sparkles, Package,
} from 'lucide-react';

const STATUS_CONFIG: Record<string, { label: string; color: string; icon: typeof CheckCircle2; bg: string }> = {
  received:       { label: 'Received',       color: 'text-emerald-600', icon: CheckCircle2,  bg: 'bg-emerald-50 border-emerald-200' },
  pending:        { label: 'Pending',         color: 'text-amber-600',   icon: Clock,         bg: 'bg-amber-50 border-amber-200' },
  reminded:       { label: 'Reminded',        color: 'text-blue-600',    icon: Bell,          bg: 'bg-blue-50 border-blue-200' },
  not_applicable: { label: 'N/A',             color: 'text-gray-400',    icon: BanIcon,       bg: 'bg-gray-50 border-gray-200' },
};

function StatusBadgeCustom({ status }: { status: string }) {
  const cfg = STATUS_CONFIG[status] || STATUS_CONFIG.pending;
  const Icon = cfg.icon;
  return (
    <span className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full border ${cfg.bg} ${cfg.color}`}>
      <Icon className="h-3 w-3" /> {cfg.label}
    </span>
  );
}

// ── KPI Cards ───────────────────────────────────────────────────────────
function KpiCard({ icon: Icon, label, value, color }: {
  icon: typeof CheckCircle2; label: string; value: number; color: string;
}) {
  return (
    <div className="flex items-center gap-3 p-4 rounded-xl border border-border bg-card hover:shadow-md transition-shadow">
      <div className={`h-10 w-10 rounded-xl ${color} flex items-center justify-center shrink-0`}>
        <Icon className="h-5 w-5" />
      </div>
      <div>
        <p className="text-2xl font-bold tabular-nums">{value}</p>
        <p className="text-xs text-muted-foreground">{label}</p>
      </div>
    </div>
  );
}

// ── Client group (collapsible) ──────────────────────────────────────────
function ClientGroup({ clientName, items, onUpdateStatus }: {
  clientName: string;
  items: DocumentChecklistItem[];
  onUpdateStatus: (id: string, status: string) => void;
}) {
  const [open, setOpen] = useState(true);
  const received = items.filter(i => i.status === 'received').length;
  const total = items.length;
  const pct = total > 0 ? Math.round((received / total) * 100) : 0;

  return (
    <div className="border border-border rounded-xl overflow-hidden">
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center justify-between px-4 py-3 bg-muted/40 hover:bg-muted/60 transition-colors text-left"
      >
        <div className="flex items-center gap-3">
          <div className="h-8 w-8 rounded-lg bg-primary/10 flex items-center justify-center text-sm font-bold text-primary">
            {clientName.charAt(0)}
          </div>
          <div>
            <span className="text-sm font-semibold">{clientName}</span>
            <span className="text-xs text-muted-foreground ml-2">{received}/{total} received</span>
          </div>
        </div>
        <div className="flex items-center gap-3">
          {/* Progress bar */}
          <div className="w-24 h-1.5 bg-muted rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${pct === 100 ? 'bg-emerald-500' : pct > 50 ? 'bg-amber-500' : 'bg-red-400'}`}
              style={{ width: `${pct}%` }}
            />
          </div>
          <span className="text-xs font-medium text-muted-foreground w-8">{pct}%</span>
          {open ? <ChevronDown className="h-4 w-4 text-muted-foreground" /> : <ChevronRight className="h-4 w-4 text-muted-foreground" />}
        </div>
      </button>
      {open && (
        <div className="divide-y divide-border">
          {items.map(item => (
            <div key={item.id} className="flex items-center justify-between px-4 py-2.5 hover:bg-accent/30 transition-colors">
              <div className="flex items-center gap-3 min-w-0">
                <FileCheck className="h-4 w-4 text-muted-foreground shrink-0" />
                <div className="min-w-0">
                  <p className="text-sm font-medium truncate">{item.label}</p>
                  {item.last_reminded_at && (
                    <p className="text-[10px] text-muted-foreground">
                      Last reminded: {new Date(item.last_reminded_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                    </p>
                  )}
                  {item.received_date && (
                    <p className="text-[10px] text-emerald-600">
                      Received: {new Date(item.received_date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                    </p>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <StatusBadgeCustom status={item.status} />
                <Select value={item.status} onValueChange={(v) => onUpdateStatus(item.id, v)}>
                  <SelectTrigger className="h-7 w-7 p-0 border-0 bg-transparent [&>svg]:hidden" title="Change status">
                    <ChevronDown className="h-3 w-3 text-muted-foreground" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="pending">
                      <span className="flex items-center gap-1.5"><Clock className="h-3 w-3 text-amber-600" /> Pending</span>
                    </SelectItem>
                    <SelectItem value="received">
                      <span className="flex items-center gap-1.5"><CheckCircle2 className="h-3 w-3 text-emerald-600" /> Received</span>
                    </SelectItem>
                    <SelectItem value="reminded">
                      <span className="flex items-center gap-1.5"><Bell className="h-3 w-3 text-blue-600" /> Reminded</span>
                    </SelectItem>
                    <SelectItem value="not_applicable">
                      <span className="flex items-center gap-1.5"><BanIcon className="h-3 w-3 text-gray-400" /> N/A</span>
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Matrix View ─────────────────────────────────────────────────────────
function MatrixView({ items, onUpdateStatus }: {
  items: DocumentChecklistItem[];
  onUpdateStatus: (id: string, status: string) => void;
}) {
  // Get unique clients and doc types
  const clientMap = new Map<string, string>();
  const docTypes = new Set<string>();
  items.forEach(item => {
    if (item.client_name) clientMap.set(item.client_id, item.client_name);
    docTypes.add(item.doc_type);
  });
  const clients = Array.from(clientMap.entries());
  const types = Array.from(docTypes);

  // Create lookup
  const lookup = new Map<string, DocumentChecklistItem>();
  items.forEach(item => {
    lookup.set(`${item.client_id}|${item.doc_type}`, item);
  });

  // Doc type labels
  const typeLabels: Record<string, string> = {};
  items.forEach(item => { typeLabels[item.doc_type] = item.label; });

  const statusCycle = ['pending', 'received', 'reminded', 'not_applicable'];

  return (
    <div className="rounded-xl border border-border overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-muted/60">
              <th className="px-4 py-2.5 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wide sticky left-0 bg-muted/60 z-10 min-w-40">
                Client
              </th>
              {types.map(t => (
                <th key={t} className="px-3 py-2.5 text-center text-[10px] font-semibold text-muted-foreground uppercase tracking-wide min-w-24">
                  {(typeLabels[t] || t).replace(/ /g, '\n').split('\n').map((line, i) => (
                    <span key={i}>{line}<br /></span>
                  ))}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {clients.map(([cid, cname]) => (
              <tr key={cid} className="border-t border-border hover:bg-accent/20 transition-colors">
                <td className="px-4 py-2 sticky left-0 bg-card z-10">
                  <div className="flex items-center gap-2">
                    <div className="h-6 w-6 rounded-md bg-primary/10 flex items-center justify-center text-[10px] font-bold text-primary">
                      {cname.charAt(0)}
                    </div>
                    <span className="text-sm font-medium truncate max-w-32">{cname}</span>
                  </div>
                </td>
                {types.map(t => {
                  const item = lookup.get(`${cid}|${t}`);
                  if (!item) {
                    return <td key={t} className="px-3 py-2 text-center"><span className="text-muted-foreground/30">—</span></td>;
                  }
                  const cfg = STATUS_CONFIG[item.status] || STATUS_CONFIG.pending;
                  const Icon = cfg.icon;
                  return (
                    <td key={t} className="px-3 py-2 text-center">
                      <button
                        onClick={() => {
                          const idx = statusCycle.indexOf(item.status);
                          const next = statusCycle[(idx + 1) % statusCycle.length];
                          onUpdateStatus(item.id, next);
                        }}
                        className={`inline-flex items-center justify-center h-7 w-7 rounded-lg border transition-all hover:scale-110 ${cfg.bg}`}
                        title={`${cfg.label} — Click to change`}
                      >
                        <Icon className={`h-3.5 w-3.5 ${cfg.color}`} />
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── Main Component ──────────────────────────────────────────────────────
export function CollectionTracker() {
  const [period, setPeriod] = useState('FY 2025-26');
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'list' | 'matrix'>('list');
  const [showGenerateDialog, setShowGenerateDialog] = useState(false);
  const [showReminderDialog, setShowReminderDialog] = useState(false);
  const [generatePeriod, setGeneratePeriod] = useState('FY 2025-26');
  const queryClient = useQueryClient();

  const { data: items = [], isLoading } = useQuery<DocumentChecklistItem[]>({
    queryKey: ['document-checklist', period, statusFilter],
    queryFn: () => {
      const p = new URLSearchParams();
      if (period) p.set('period', period);
      if (statusFilter !== 'all') p.set('status', statusFilter);
      return api.get(`/document-checklist?${p.toString()}`);
    },
  });

  const { data: clients = [] } = useQuery<Client[]>({
    queryKey: ['clients'],
    queryFn: () => api.get('/clients'),
  });

  const updateStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      api.patch(`/document-checklist/${id}`, { status }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['document-checklist'] }),
  });

  const generate = useMutation({
    mutationFn: (body: { period: string }) =>
      api.post('/document-checklist/generate', body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['document-checklist'] });
      setShowGenerateDialog(false);
    },
  });

  const bulkRemind = useMutation({
    mutationFn: (body: { checklist_ids?: string[] }) =>
      api.post<{ reminded_count: number; clients_notified: number; details: Array<{ client_name: string; documents: string[] }> }>('/document-checklist/bulk-remind', body),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['document-checklist'] });
      setReminderResult(data);
    },
  });

  const [reminderResult, setReminderResult] = useState<{
    reminded_count: number; clients_notified: number;
    details: Array<{ client_name: string; documents: string[] }>;
  } | null>(null);

  // Filter by search
  const filtered = search
    ? items.filter(i =>
        i.client_name?.toLowerCase().includes(search.toLowerCase()) ||
        i.label.toLowerCase().includes(search.toLowerCase())
      )
    : items;

  // Group by client
  const grouped = new Map<string, DocumentChecklistItem[]>();
  filtered.forEach(item => {
    const key = item.client_name || 'Unknown';
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key)!.push(item);
  });

  // Summary counts
  const total = items.length;
  const received = items.filter(i => i.status === 'received').length;
  const pending = items.filter(i => i.status === 'pending').length;
  const reminded = items.filter(i => i.status === 'reminded').length;

  const pendingItems = items.filter(i => i.status === 'pending' || i.status === 'reminded');

  return (
    <div className="space-y-5">
      {/* ── KPI Row ── */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <KpiCard icon={Package} label="Total Required" value={total} color="bg-primary/10 text-primary" />
        <KpiCard icon={CheckCircle2} label="Received" value={received} color="bg-emerald-100 text-emerald-600" />
        <KpiCard icon={Clock} label="Pending" value={pending} color="bg-amber-100 text-amber-600" />
        <KpiCard icon={Bell} label="Reminded" value={reminded} color="bg-blue-100 text-blue-600" />
      </div>

      {/* ── Collection Rate Progress ── */}
      {total > 0 && (
        <Card>
          <CardContent className="py-3 px-4">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-sm font-medium">Collection Rate</span>
              <span className="text-sm font-bold text-primary">{Math.round((received / total) * 100)}%</span>
            </div>
            <div className="w-full h-2 bg-muted rounded-full overflow-hidden">
              <div
                className="h-full bg-emerald-500 rounded-full transition-all"
                style={{ width: `${(received / total) * 100}%` }}
              />
            </div>
            <p className="text-[10px] text-muted-foreground mt-1">{received} of {total} documents collected for {period}</p>
          </CardContent>
        </Card>
      )}

      {/* ── Toolbar ── */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 max-w-64">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            placeholder="Search client or document…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="pl-8 h-8 text-sm"
          />
        </div>

        <Select value={statusFilter} onValueChange={v => setStatusFilter(v)}>
          <SelectTrigger className="w-32 h-8 text-sm">
            <Filter className="h-3 w-3 mr-1 text-muted-foreground" />
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Status</SelectItem>
            <SelectItem value="pending">Pending</SelectItem>
            <SelectItem value="received">Received</SelectItem>
            <SelectItem value="reminded">Reminded</SelectItem>
            <SelectItem value="not_applicable">N/A</SelectItem>
          </SelectContent>
        </Select>

        <Select value={period} onValueChange={v => setPeriod(v)}>
          <SelectTrigger className="w-36 h-8 text-sm">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="FY 2025-26">FY 2025-26</SelectItem>
            <SelectItem value="FY 2024-25">FY 2024-25</SelectItem>
            <SelectItem value="Q1 2025">Q1 2025</SelectItem>
            <SelectItem value="Q2 2025">Q2 2025</SelectItem>
          </SelectContent>
        </Select>

        <div className="flex gap-1 p-0.5 bg-muted rounded-lg">
          <button
            onClick={() => setViewMode('list')}
            className={`text-xs px-2.5 py-1 rounded-md transition-colors ${viewMode === 'list' ? 'bg-card shadow-sm text-foreground' : 'text-muted-foreground'}`}
            title="List view grouped by client"
          >
            <Users className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => setViewMode('matrix')}
            className={`text-xs px-2.5 py-1 rounded-md transition-colors ${viewMode === 'matrix' ? 'bg-card shadow-sm text-foreground' : 'text-muted-foreground'}`}
            title="Matrix view — clients vs documents"
          >
            <ClipboardList className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="flex gap-2 ml-auto">
          <Button
            variant="outline" size="sm"
            onClick={() => setShowGenerateDialog(true)}
            title="Generate document checklist for all clients"
          >
            <Sparkles className="h-3.5 w-3.5 mr-1.5" /> Generate Checklist
          </Button>
          <Button
            size="sm"
            onClick={() => setShowReminderDialog(true)}
            disabled={pendingItems.length === 0}
            title="Send bulk reminders to all clients with pending documents"
          >
            <Send className="h-3.5 w-3.5 mr-1.5" /> Bulk Remind ({pendingItems.length})
          </Button>
        </div>
      </div>

      {/* ── Content ── */}
      {isLoading ? (
        <div className="flex items-center justify-center py-12 gap-2 text-muted-foreground">
          <RefreshCw className="h-4 w-4 animate-spin" /> Loading collection tracker…
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border flex flex-col items-center justify-center py-16 gap-3">
          <ClipboardList className="h-12 w-12 text-muted-foreground/20" />
          <p className="text-muted-foreground font-medium">No document checklist found</p>
          <p className="text-sm text-muted-foreground">Click "Generate Checklist" to create a document collection tracker for all clients.</p>
          <Button size="sm" onClick={() => setShowGenerateDialog(true)}>
            <Sparkles className="h-3.5 w-3.5 mr-1.5" /> Generate Now
          </Button>
        </div>
      ) : viewMode === 'matrix' ? (
        <MatrixView items={filtered} onUpdateStatus={(id, status) => updateStatus.mutate({ id, status })} />
      ) : (
        <div className="space-y-3">
          {Array.from(grouped.entries()).map(([clientName, clientItems]) => (
            <ClientGroup
              key={clientName}
              clientName={clientName}
              items={clientItems}
              onUpdateStatus={(id, status) => updateStatus.mutate({ id, status })}
            />
          ))}
        </div>
      )}

      {/* ── Generate Dialog ── */}
      <Dialog open={showGenerateDialog} onOpenChange={setShowGenerateDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-primary" /> Generate Document Checklist
            </DialogTitle>
            <DialogDescription>
              Create a checklist of required documents for all active clients.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <label className="text-sm font-medium">Period</label>
              <Input value={generatePeriod} onChange={e => setGeneratePeriod(e.target.value)} placeholder="e.g. FY 2025-26" className="mt-1" />
            </div>
            <p className="text-xs text-muted-foreground">
              This will generate standard document requirements (Form 16, Bank Statement, PAN, etc.) for {clients.filter(c => c.status === 'active').length} active clients.
              Existing items for the same period won't be duplicated.
            </p>
          </div>
          <div className="flex justify-end gap-2 mt-2">
            <Button variant="outline" onClick={() => setShowGenerateDialog(false)}>Cancel</Button>
            <Button onClick={() => generate.mutate({ period: generatePeriod })} disabled={generate.isPending}>
              {generate.isPending ? <><RefreshCw className="h-3.5 w-3.5 mr-1.5 animate-spin" /> Generating…</> : <><Sparkles className="h-3.5 w-3.5 mr-1.5" /> Generate</>}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* ── Bulk Remind Dialog ── */}
      <Dialog open={showReminderDialog} onOpenChange={(open) => { setShowReminderDialog(open); if (!open) setReminderResult(null); }}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Mail className="h-5 w-5 text-blue-600" /> Bulk Document Reminder
            </DialogTitle>
            <DialogDescription>
              Send reminders to all clients with pending documents.
            </DialogDescription>
          </DialogHeader>

          {reminderResult ? (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-emerald-600 bg-emerald-50 px-3 py-2 rounded-lg">
                <CheckCircle2 className="h-5 w-5" />
                <span className="text-sm font-medium">
                  {reminderResult.reminded_count} reminders queued for {reminderResult.clients_notified} clients
                </span>
              </div>
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {reminderResult.details.map((d, i) => (
                  <div key={i} className="flex items-start gap-2 text-sm border-b border-border pb-2 last:border-0">
                    <div className="h-6 w-6 rounded-md bg-primary/10 flex items-center justify-center text-[10px] font-bold text-primary shrink-0 mt-0.5">
                      {d.client_name.charAt(0)}
                    </div>
                    <div>
                      <p className="font-medium text-sm">{d.client_name}</p>
                      <p className="text-xs text-muted-foreground">{d.documents.join(', ')}</p>
                    </div>
                  </div>
                ))}
              </div>
              <Button className="w-full" onClick={() => { setShowReminderDialog(false); setReminderResult(null); }}>Done</Button>
            </div>
          ) : (
            <>
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-amber-600 bg-amber-50 px-3 py-2 rounded-lg">
                  <AlertTriangle className="h-4 w-4" />
                  <span className="text-sm">{pendingItems.length} pending documents across multiple clients</span>
                </div>
                <p className="text-xs text-muted-foreground">
                  This will mark all pending/reminded items as "reminded" and log the reminder timestamp.
                  In production, this would trigger WhatsApp/Email notifications to each client.
                </p>
              </div>
              <div className="flex justify-end gap-2 mt-2">
                <Button variant="outline" onClick={() => setShowReminderDialog(false)}>Cancel</Button>
                <Button onClick={() => bulkRemind.mutate({})} disabled={bulkRemind.isPending}>
                  {bulkRemind.isPending ? <><RefreshCw className="h-3.5 w-3.5 mr-1.5 animate-spin" /> Sending…</> : <><Send className="h-3.5 w-3.5 mr-1.5" /> Send Reminders</>}
                </Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
