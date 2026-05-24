/**
 * GST Filing Hub — The central workflow tracker for GST filing cycles.
 * One row per client per period. Status flows:
 *   pending_data → data_requested → data_received → data_verified → filing_in_progress → filed
 */
import { useState, useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api/client';
import type { GSTFilingCycle, FilingSummary } from '@/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import {
  FileText, Phone, MessageSquare, ExternalLink, Search,
  ChevronDown, CheckCircle2, RefreshCw, AlertCircle,
  Zap, BarChart3, Plus, Send, Clock,
} from 'lucide-react';

// ── Constants ─────────────────────────────────────────────────────────────────

const GST_PORTAL_URL = 'https://www.gst.gov.in/';

const STATUS_CONFIG: Record<string, { label: string; color: string; dot: string }> = {
  pending_data:       { label: 'Pending Data',     color: 'bg-gray-100 text-gray-600',      dot: 'bg-gray-400' },
  data_requested:     { label: 'Requested',         color: 'bg-amber-100 text-amber-700',    dot: 'bg-amber-400' },
  data_received:      { label: 'Data Received',     color: 'bg-blue-100 text-blue-700',      dot: 'bg-blue-500' },
  data_verified:      { label: 'Verified',          color: 'bg-indigo-100 text-indigo-700',  dot: 'bg-indigo-500' },
  filing_in_progress: { label: 'Filing…',          color: 'bg-orange-100 text-orange-700',  dot: 'bg-orange-500 animate-pulse' },
  filed:              { label: 'Filed ✓',           color: 'bg-green-100 text-green-700',    dot: 'bg-green-500' },
};

const DOC_STATUS_CONFIG: Record<string, { label: string; color: string }> = {
  not_received:       { label: 'Not Received',  color: 'text-red-500' },
  partially_received: { label: 'Partial',       color: 'text-amber-600' },
  received:           { label: 'Received ✓',   color: 'text-green-600' },
};

const PRIORITY_CONFIG: Record<string, { label: string; dot: string }> = {
  high:   { label: 'High',   dot: '🔴' },
  medium: { label: 'Medium', dot: '🟡' },
  low:    { label: 'Low',    dot: '🟢' },
};

const FREQ_LABELS: Record<string, string> = {
  monthly: 'Monthly', quarterly: 'Quarterly', annually: 'Annually',
};

// Period helpers
function currentMonthPeriod() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
function currentQuarterPeriod() {
  const m = new Date().getMonth();
  const q = Math.floor(m / 3) + 1;
  return `${new Date().getFullYear()}-Q${q}`;
}
function currentFYPeriod() {
  const y = new Date().getFullYear();
  const m = new Date().getMonth();
  return m >= 3 ? `${y}-${y + 1 - 2000}` : `${y - 1}-${y - 2000}`;
}

// ── Sub-components ────────────────────────────────────────────────────────────

function StatCard({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="bg-card border border-border rounded-xl px-4 py-3 flex flex-col gap-1">
      <p className="text-xs text-muted-foreground font-medium">{label}</p>
      <p className={`text-2xl font-bold ${color}`}>{value}</p>
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const cfg = STATUS_CONFIG[status] ?? { label: status, color: 'bg-gray-100 text-gray-600', dot: 'bg-gray-400' };
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium px-2 py-0.5 rounded-full ${cfg.color}`}>
      <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${cfg.dot}`} />
      {cfg.label}
    </span>
  );
}

// ── Main Component ────────────────────────────────────────────────────────────

export function FilingHubPage() {
  const queryClient = useQueryClient();

  // Period & frequency state
  const [activeFreq, setActiveFreq] = useState<'monthly' | 'quarterly' | 'annually'>('monthly');
  const [period, setPeriod] = useState(currentMonthPeriod());
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [showGenerate, setShowGenerate] = useState(false);
  const [showBulkReminder, setShowBulkReminder] = useState(false);

  // When tab changes, update default period
  const switchFreq = (f: 'monthly' | 'quarterly' | 'annually') => {
    setActiveFreq(f);
    setSelected(new Set());
    if (f === 'monthly') setPeriod(currentMonthPeriod());
    else if (f === 'quarterly') setPeriod(currentQuarterPeriod());
    else setPeriod(currentFYPeriod());
  };

  // Data
  const { data: cycles = [], isLoading } = useQuery<GSTFilingCycle[]>({
    queryKey: ['gst-filing', period, activeFreq],
    queryFn: () => api.get(`/gst-filing?period=${period}&frequency=${activeFreq}`),
  });

  const { data: summary } = useQuery<FilingSummary>({
    queryKey: ['gst-filing-summary', period],
    queryFn: () => api.get(`/gst-filing/summary?period=${period}`),
  });

  // Filtered list
  const filtered = useMemo(() => {
    return cycles.filter(c => {
      if (search && !c.client_name?.toLowerCase().includes(search.toLowerCase())) return false;
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      if (priorityFilter !== 'all' && c.client_priority !== priorityFilter) return false;
      return true;
    });
  }, [cycles, search, statusFilter, priorityFilter]);

  // Status update mutation
  const updateCycle = useMutation({
    mutationFn: ({ id, status, doc_status }: { id: string; status?: string; doc_status?: string }) =>
      api.patch(`/gst-filing/${id}`, { status, doc_status }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['gst-filing'] }),
  });

  // Open GST portal mutation
  const openPortal = useMutation({
    mutationFn: (cycleId: string) => api.post(`/gst-filing/${cycleId}/open-portal`, {}),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['gst-filing'] });
      window.open(GST_PORTAL_URL, '_blank');
    },
  });

  // Select all toggle
  const allSelected = filtered.length > 0 && filtered.every(c => selected.has(c.id));
  const toggleAll = () => {
    if (allSelected) setSelected(new Set());
    else setSelected(new Set(filtered.map(c => c.id)));
  };
  const toggleOne = (id: string) => {
    const s = new Set(selected);
    s.has(id) ? s.delete(id) : s.add(id);
    setSelected(s);
  };

  const selectedCycles = filtered.filter(c => selected.has(c.id));

  return (
    <div className="p-6 space-y-5 h-full overflow-auto">
      {/* ── Page Header ── */}
      <div className="flex items-start justify-between">
        <div>
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center">
              <BarChart3 className="h-5 w-5 text-primary" />
            </div>
            <div>
              <h1 className="text-2xl font-bold">GST Filing Hub</h1>
              <p className="text-muted-foreground text-sm">Track data collection, filing status, and bulk communications for all GST clients.</p>
            </div>
          </div>
        </div>
        <Button onClick={() => setShowGenerate(true)}>
          <Plus className="h-4 w-4 mr-2" /> Generate Cycles
        </Button>
      </div>

      {/* ── Summary Stats ── */}
      {summary && (
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
          <StatCard label="Total" value={summary.total} color="text-foreground" />
          <StatCard label="Pending Data" value={summary.pending_data} color="text-gray-500" />
          <StatCard label="Requested" value={summary.data_requested} color="text-amber-600" />
          <StatCard label="Received" value={summary.data_received} color="text-blue-600" />
          <StatCard label="Verified" value={summary.data_verified} color="text-indigo-600" />
          <StatCard label="In Progress" value={summary.filing_in_progress} color="text-orange-600" />
          <StatCard label="Filed ✓" value={summary.filed} color="text-green-600" />
        </div>
      )}

      {/* ── Frequency Tabs + Period picker ── */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex gap-1 bg-muted rounded-xl p-1">
          {(['monthly', 'quarterly', 'annually'] as const).map(f => (
            <button
              key={f}
              onClick={() => switchFreq(f)}
              className={`px-4 py-1.5 rounded-lg text-sm font-medium transition-all ${
                activeFreq === f
                  ? 'bg-background shadow-sm text-foreground'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {FREQ_LABELS[f]}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <Label className="text-xs text-muted-foreground">Period</Label>
          <Input
            value={period}
            onChange={e => setPeriod(e.target.value)}
            className="w-32 h-8 text-sm"
            placeholder="2026-01"
          />
        </div>
      </div>

      {/* ── Filters + Bulk actions ── */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-48">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <Input value={search} onChange={e => setSearch(e.target.value)}
            placeholder="Search client…" className="pl-9 h-8 text-sm" />
        </div>
        <Select value={statusFilter} onValueChange={v => v && setStatusFilter(v)}>
          <SelectTrigger className="h-8 w-40 text-sm"><SelectValue placeholder="All statuses" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            {Object.entries(STATUS_CONFIG).map(([k, v]) => (
              <SelectItem key={k} value={k}>{v.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={priorityFilter} onValueChange={v => v && setPriorityFilter(v)}>
          <SelectTrigger className="h-8 w-36 text-sm"><SelectValue placeholder="All priority" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All priority</SelectItem>
            <SelectItem value="high">🔴 High</SelectItem>
            <SelectItem value="medium">🟡 Medium</SelectItem>
            <SelectItem value="low">🟢 Low</SelectItem>
          </SelectContent>
        </Select>

        {selected.size > 0 && (
          <div className="flex items-center gap-2 ml-auto">
            <span className="text-xs text-muted-foreground">{selected.size} selected</span>
            <Button size="sm" variant="outline" onClick={() => setShowBulkReminder(true)}
              className="h-8 text-xs gap-1.5">
              <Send className="h-3.5 w-3.5" /> Bulk Reminder
            </Button>
          </div>
        )}
      </div>

      {/* ── Table ── */}
      <div className="bg-card border border-border rounded-xl overflow-hidden">
        {/* Table header */}
        <div className="grid grid-cols-[32px_2fr_80px_120px_120px_110px_160px] gap-2 px-4 py-2.5 bg-muted/50 border-b border-border text-xs font-semibold text-muted-foreground uppercase tracking-wide">
          <div>
            <input type="checkbox" checked={allSelected} onChange={toggleAll}
              className="rounded border-border" />
          </div>
          <div>Client</div>
          <div>Priority</div>
          <div>Doc Status</div>
          <div>Filing Status</div>
          <div>Reminders</div>
          <div>Actions</div>
        </div>

        {isLoading ? (
          <div className="py-16 text-center text-muted-foreground text-sm">Loading cycles…</div>
        ) : filtered.length === 0 ? (
          <div className="py-16 text-center space-y-3">
            <FileText className="h-8 w-8 text-muted-foreground/30 mx-auto" />
            <p className="text-sm text-muted-foreground">
              {cycles.length === 0
                ? `No cycles for ${period}. Click "Generate Cycles" to create them.`
                : 'No clients match the current filter.'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-border">
            {filtered.map(cycle => (
              <CycleRow
                key={cycle.id}
                cycle={cycle}
                selected={selected.has(cycle.id)}
                onToggle={() => toggleOne(cycle.id)}
                onStatusChange={(status) => updateCycle.mutate({ id: cycle.id, status })}
                onDocStatusChange={(doc_status) => updateCycle.mutate({ id: cycle.id, doc_status })}
                onOpenPortal={() => openPortal.mutate(cycle.id)}
              />
            ))}
          </div>
        )}

        {/* Footer summary */}
        {filtered.length > 0 && (
          <div className="px-4 py-2.5 border-t border-border bg-muted/30 flex items-center justify-between text-xs text-muted-foreground">
            <span>{filtered.length} clients · {filtered.filter(c => c.status === 'filed').length} filed</span>
            <span className="text-green-600 font-medium">
              {Math.round((filtered.filter(c => c.status === 'filed').length / Math.max(filtered.length, 1)) * 100)}% complete
            </span>
          </div>
        )}
      </div>

      {/* ── Dialogs ── */}
      <GenerateCyclesDialog
        open={showGenerate}
        defaultFreq={activeFreq}
        defaultPeriod={period}
        onClose={() => setShowGenerate(false)}
        onGenerated={() => {
          queryClient.invalidateQueries({ queryKey: ['gst-filing'] });
          setShowGenerate(false);
        }}
      />

      <BulkReminderDialog
        open={showBulkReminder}
        cycles={selectedCycles}
        onClose={() => setShowBulkReminder(false)}
        onSent={() => {
          queryClient.invalidateQueries({ queryKey: ['gst-filing'] });
          setShowBulkReminder(false);
          setSelected(new Set());
        }}
      />
    </div>
  );
}

// ── Cycle Row ─────────────────────────────────────────────────────────────────

function CycleRow({
  cycle, selected, onToggle, onStatusChange, onDocStatusChange, onOpenPortal,
}: {
  cycle: GSTFilingCycle;
  selected: boolean;
  onToggle: () => void;
  onStatusChange: (s: string) => void;
  onDocStatusChange: (s: string) => void;
  onOpenPortal: () => void;
}) {
  const [showStatusMenu, setShowStatusMenu] = useState(false);
  const [showDocMenu, setShowDocMenu] = useState(false);

  const docCfg = DOC_STATUS_CONFIG[cycle.doc_status] ?? DOC_STATUS_CONFIG.not_received;
  const priorCfg = PRIORITY_CONFIG[cycle.client_priority] ?? PRIORITY_CONFIG.medium;

  const nextStatus: Record<string, string> = {
    pending_data: 'data_requested',
    data_requested: 'data_received',
    data_received: 'data_verified',
    data_verified: 'filing_in_progress',
    filing_in_progress: 'filed',
    filed: 'filed',
  };

  return (
    <div className={`grid grid-cols-[32px_2fr_80px_120px_120px_110px_160px] gap-2 px-4 py-3 items-center text-sm hover:bg-muted/20 transition-colors ${selected ? 'bg-primary/5' : ''}`}>
      {/* Checkbox */}
      <input type="checkbox" checked={selected} onChange={onToggle} className="rounded border-border" />

      {/* Client */}
      <div>
        <p className="font-medium leading-tight">{cycle.client_name}</p>
        {cycle.client_mobile && (
          <p className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
            <Phone className="h-3 w-3" />{cycle.client_mobile}
          </p>
        )}
        {cycle.return_type && (
          <span className="text-[10px] font-mono text-muted-foreground bg-muted px-1 rounded">{cycle.return_type}</span>
        )}
      </div>

      {/* Priority */}
      <div className="text-xs font-medium">{priorCfg.dot} {priorCfg.label}</div>

      {/* Doc Status — click to cycle */}
      <div className="relative">
        <button
          onClick={() => setShowDocMenu(!showDocMenu)}
          className={`text-xs font-medium flex items-center gap-1 hover:opacity-70 ${docCfg.color}`}
        >
          {docCfg.label} <ChevronDown className="h-3 w-3" />
        </button>
        {showDocMenu && (
          <div className="absolute top-6 left-0 z-20 bg-card border border-border rounded-lg shadow-lg py-1 w-40">
            {Object.entries(DOC_STATUS_CONFIG).map(([k, v]) => (
              <button
                key={k}
                onClick={() => { onDocStatusChange(k); setShowDocMenu(false); }}
                className={`w-full text-left px-3 py-1.5 text-xs hover:bg-muted ${v.color}`}
              >
                {v.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Filing Status — click to cycle */}
      <div className="relative">
        <button onClick={() => setShowStatusMenu(!showStatusMenu)}>
          <StatusBadge status={cycle.status} />
        </button>
        {showStatusMenu && (
          <div className="absolute top-7 left-0 z-20 bg-card border border-border rounded-lg shadow-lg py-1 w-48">
            {Object.entries(STATUS_CONFIG).map(([k, v]) => (
              <button
                key={k}
                onClick={() => { onStatusChange(k); setShowStatusMenu(false); }}
                className="w-full text-left px-3 py-1.5 text-xs hover:bg-muted flex items-center gap-2"
              >
                <span className={`h-1.5 w-1.5 rounded-full ${v.dot}`} />{v.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Reminders */}
      <div className="text-xs text-muted-foreground">
        {cycle.reminder_count > 0 ? (
          <span className={`flex items-center gap-1 ${cycle.reminder_count >= 2 ? 'text-red-500' : ''}`}>
            <MessageSquare className="h-3 w-3" /> {cycle.reminder_count}×
            {cycle.reminder_count >= 2 && <AlertCircle className="h-3 w-3" />}
          </span>
        ) : (
          <span className="text-muted-foreground/40">—</span>
        )}
      </div>

      {/* Actions */}
      <div className="flex items-center gap-1.5">
        {/* Quick advance */}
        {cycle.status !== 'filed' && (
          <button
            onClick={() => onStatusChange(nextStatus[cycle.status])}
            title={`Advance to: ${STATUS_CONFIG[nextStatus[cycle.status]]?.label}`}
            className="p-1 rounded hover:bg-primary/10 text-muted-foreground hover:text-primary transition-colors"
          >
            <CheckCircle2 className="h-4 w-4" />
          </button>
        )}

        {/* WhatsApp reminder */}
        {cycle.client_mobile && (
          <a
            href={`https://wa.me/${cycle.client_mobile.replace(/[^0-9]/g, '')}?text=Dear+${encodeURIComponent(cycle.client_name || 'Client')}%2C+please+share+your+GST+documents+for+${encodeURIComponent(cycle.period)}.+Thank+you.`}
            target="_blank"
            rel="noopener noreferrer"
            title="Send WhatsApp reminder"
            className="p-1 rounded hover:bg-green-100 text-muted-foreground hover:text-green-700 transition-colors"
          >
            <MessageSquare className="h-4 w-4" />
          </a>
        )}

        {/* Open GST portal (marks in-progress) */}
        {['data_verified', 'filing_in_progress'].includes(cycle.status) && (
          <button
            onClick={onOpenPortal}
            title="Open GST Portal & mark In Progress"
            className="p-1 rounded hover:bg-orange-100 text-muted-foreground hover:text-orange-600 transition-colors"
          >
            <ExternalLink className="h-4 w-4" />
          </button>
        )}

        {/* Filed indicator */}
        {cycle.status === 'filed' && (
          <span className="text-green-500 flex items-center gap-1 text-[11px] font-medium">
            <CheckCircle2 className="h-3.5 w-3.5" /> Done
          </span>
        )}
      </div>
    </div>
  );
}

// ── Generate Cycles Dialog ────────────────────────────────────────────────────

function GenerateCyclesDialog({
  open, defaultFreq, defaultPeriod, onClose, onGenerated,
}: {
  open: boolean;
  defaultFreq: string;
  defaultPeriod: string;
  onClose: () => void;
  onGenerated: () => void;
}) {
  const [form, setForm] = useState({
    period: defaultPeriod,
    frequency: defaultFreq,
    return_type: '',
  });
  const [result, setResult] = useState<{ count: number } | null>(null);

  const generate = useMutation({
    mutationFn: () => api.post<GSTFilingCycle[]>('/gst-filing/generate', {
      period: form.period,
      frequency: form.frequency,
      return_type: form.return_type || null,
    }),
    onSuccess: (data) => {
      setResult({ count: data.length });
    },
  });

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Zap className="h-4 w-4 text-primary" /> Generate Filing Cycles
          </DialogTitle>
        </DialogHeader>
        {result ? (
          <div className="space-y-4">
            <div className="rounded-xl bg-green-50 border border-green-200 p-4 text-center space-y-1">
              <CheckCircle2 className="h-8 w-8 text-green-500 mx-auto" />
              <p className="font-semibold text-green-800">{result.count} cycles created / verified</p>
              <p className="text-xs text-green-600">
                Cycles already existing were skipped. New clients got fresh cycles.
              </p>
            </div>
            <div className="flex gap-2 justify-end">
              <Button variant="outline" onClick={onClose}>Close</Button>
              <Button onClick={onGenerated}>View Cycles</Button>
            </div>
          </div>
        ) : (
          <form onSubmit={e => { e.preventDefault(); generate.mutate(); }} className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Creates one filing cycle per client whose <strong>GST Frequency</strong> matches the selected frequency.
              Existing cycles for the same period are skipped (idempotent).
            </p>
            <div className="space-y-2">
              <Label>Frequency</Label>
              <Select value={form.frequency} onValueChange={v => v && setForm({ ...form, frequency: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="monthly">Monthly (e.g. GSTR-3B)</SelectItem>
                  <SelectItem value="quarterly">Quarterly (e.g. GSTR-1)</SelectItem>
                  <SelectItem value="annually">Annually (e.g. GSTR-9)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Period</Label>
              <Input value={form.period} onChange={e => setForm({ ...form, period: e.target.value })}
                placeholder="2026-01 / 2026-Q1 / 2025-26" />
              <p className="text-[11px] text-muted-foreground">
                Monthly: 2026-01 · Quarterly: 2026-Q2 · Annual: 2025-26
              </p>
            </div>
            <div className="space-y-2">
              <Label>Return Type (optional)</Label>
              <Input value={form.return_type} onChange={e => setForm({ ...form, return_type: e.target.value })}
                placeholder="GSTR-3B, GSTR-1, GSTR-9…" />
            </div>
            <div className="flex gap-2 justify-end">
              <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
              <Button type="submit" disabled={generate.isPending}>
                {generate.isPending ? <><RefreshCw className="h-3.5 w-3.5 mr-2 animate-spin" />Generating…</> : 'Generate'}
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ── Bulk Reminder Dialog ──────────────────────────────────────────────────────

const DEFAULT_TEMPLATE = `Dear {client_name},

This is a reminder to please share your GST documents for the period {period} at your earliest convenience so we can file your {return_type} on time.

Kindly send the following:
• Sales invoices / purchase bills
• Bank statements
• Any other relevant documents

Please share on WhatsApp or email at your earliest.

Thank you,
Your CA Team`;

function BulkReminderDialog({
  open, cycles, onClose, onSent,
}: {
  open: boolean;
  cycles: GSTFilingCycle[];
  onClose: () => void;
  onSent: () => void;
}) {
  const [template, setTemplate] = useState(DEFAULT_TEMPLATE);
  const [sentContacts, setSentContacts] = useState<{ client_name: string; mobile: string; message: string }[] | null>(null);
  const [openedCount, setOpenedCount] = useState(0);

  const sendMutation = useMutation({
    mutationFn: () => api.post<{ updated: number; contacts: { client_name: string; mobile: string; message: string }[] }>('/gst-filing/bulk-reminder', {
      cycle_ids: cycles.map(c => c.id),
      channel: 'whatsapp',
      message_template: template,
    }),
    onSuccess: (data) => {
      setSentContacts(data.contacts);
    },
  });

  const openWhatsApp = (mobile: string, msg: string) => {
    const clean = mobile.replace(/[^0-9]/g, '');
    const url = `https://wa.me/${clean}?text=${encodeURIComponent(msg)}`;
    window.open(url, '_blank');
    setOpenedCount(c => c + 1);
  };

  if (!open) return null;

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <MessageSquare className="h-4 w-4 text-green-600" />
            Bulk WhatsApp Reminder — {cycles.length} clients
          </DialogTitle>
        </DialogHeader>

        {sentContacts ? (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <p className="text-sm text-muted-foreground">
                Messages generated. Open WhatsApp for each client to send. ({openedCount}/{sentContacts.length} opened)
              </p>
              <Button size="sm" variant="outline" onClick={onSent}>Done</Button>
            </div>
            <div className="space-y-2 max-h-[400px] overflow-y-auto pr-1">
              {sentContacts.map((c, i) => (
                <div key={i} className="rounded-xl border border-border p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-medium text-sm">{c.client_name}</p>
                      <p className="text-xs text-muted-foreground">{c.mobile || 'No mobile'}</p>
                    </div>
                    {c.mobile ? (
                      <button
                        onClick={() => openWhatsApp(c.mobile, c.message)}
                        className="flex items-center gap-1.5 text-xs bg-green-600 text-white px-3 py-1.5 rounded-lg hover:bg-green-700 transition-colors"
                      >
                        <MessageSquare className="h-3.5 w-3.5" /> Open WhatsApp
                      </button>
                    ) : (
                      <span className="text-xs text-red-500">No mobile</span>
                    )}
                  </div>
                  <pre className="text-xs text-muted-foreground whitespace-pre-wrap bg-muted/50 rounded-lg p-2 max-h-28 overflow-y-auto font-sans">
                    {c.message}
                  </pre>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="rounded-xl bg-blue-50 border border-blue-100 p-3 text-xs text-blue-800">
              <strong>Variables:</strong> {'{client_name}'} · {'{period}'} · {'{return_type}'} · {'{frequency}'}
            </div>
            <div className="rounded-xl border border-green-200 bg-green-50/50 p-3 space-y-1.5">
              <p className="text-xs font-semibold text-green-800 flex items-center gap-1">
                <Clock className="h-3 w-3" /> Selected clients ({cycles.length})
              </p>
              <div className="flex flex-wrap gap-1.5 max-h-20 overflow-y-auto">
                {cycles.map(c => (
                  <span key={c.id} className="text-[11px] bg-green-100 text-green-800 px-2 py-0.5 rounded-full">
                    {c.client_name} {c.client_mobile ? '✓' : '⚠️'}
                  </span>
                ))}
              </div>
              {cycles.some(c => !c.client_mobile) && (
                <p className="text-[11px] text-amber-600">⚠️ Some clients have no mobile — they'll be skipped on WhatsApp.</p>
              )}
            </div>
            <div className="space-y-2">
              <Label>Message Template</Label>
              <Textarea
                value={template}
                onChange={e => setTemplate(e.target.value)}
                rows={10}
                className="text-sm font-mono resize-none"
              />
            </div>
            <div className="flex gap-2 justify-end">
              <Button variant="outline" onClick={onClose}>Cancel</Button>
              <Button onClick={() => sendMutation.mutate()} disabled={sendMutation.isPending}
                className="bg-green-600 hover:bg-green-700">
                {sendMutation.isPending
                  ? <><RefreshCw className="h-3.5 w-3.5 mr-2 animate-spin" />Generating…</>
                  : <><Send className="h-3.5 w-3.5 mr-2" />Generate Messages</>}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
