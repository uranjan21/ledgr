import { useState, useRef, useCallback } from 'react';
import { SelectionToolbar } from './MultiDocAnalysis';
import { CollectionTracker } from './CollectionTracker';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api/client';
import type { Document as Doc, Client } from '@/types';
import { useAuth } from '@/lib/auth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import {
  Upload, FileText, Sparkles, Brain, Trash2, Search, Table,
  Code, X, Download, File, ChevronDown, ChevronRight, Edit2,
  Image, FileSpreadsheet, FileType, AlertCircle, CheckCircle2, Clock,
  ClipboardList,
} from 'lucide-react';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:8000/api';

function filePreviewUrl(docId: string) {
  return `${API_BASE}/documents/${docId}/file`;
}

// ── Helpers ───────────────────────────────────────────────────────────────────
const DOC_CLASS_META: Record<string, { label: string; color: string }> = {
  gst_notice:          { label: 'GST Notice',          color: 'bg-red-100 text-red-700 border-red-200' },
  form_16:             { label: 'Form 16',              color: 'bg-blue-100 text-blue-700 border-blue-200' },
  bank_statement:      { label: 'Bank Statement',       color: 'bg-purple-100 text-purple-700 border-purple-200' },
  invoice:             { label: 'Invoice',              color: 'bg-amber-100 text-amber-700 border-amber-200' },
  pan_card:            { label: 'PAN Card',             color: 'bg-green-100 text-green-700 border-green-200' },
  financial_statement: { label: 'Financial Statement',  color: 'bg-orange-100 text-orange-700 border-orange-200' },
  itr_acknowledgement: { label: 'ITR Acknowledgement',  color: 'bg-teal-100 text-teal-700 border-teal-200' },
  tds_certificate:     { label: 'TDS Certificate',      color: 'bg-pink-100 text-pink-700 border-pink-200' },
  other:               { label: 'Other',                color: 'bg-gray-100 text-gray-600 border-gray-200' },
};

function DocClassChip({ cls }: { cls: string | null }) {
  const meta = cls ? DOC_CLASS_META[cls] ?? { label: cls.replace(/_/g, ' '), color: 'bg-gray-100 text-gray-600 border-gray-200' } : null;
  if (!meta) return <span className="text-xs text-muted-foreground">—</span>;
  return (
    <span className={`inline-flex items-center text-[11px] font-semibold px-2 py-0.5 rounded-full border ${meta.color}`}>
      {meta.label}
    </span>
  );
}

function FileIcon({ mime }: { mime: string | null }) {
  if (mime?.includes('pdf'))   return <FileType className="h-4 w-4 text-red-500 shrink-0" />;
  if (mime?.startsWith('image')) return <Image className="h-4 w-4 text-blue-500 shrink-0" />;
  if (mime?.includes('sheet') || mime?.includes('excel')) return <FileSpreadsheet className="h-4 w-4 text-green-600 shrink-0" />;
  return <FileText className="h-4 w-4 text-muted-foreground shrink-0" />;
}

function sizeStr(size: number | null) {
  if (!size) return '—';
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / 1024 / 1024).toFixed(1)} MB`;
}

// ── Collapsible Section ───────────────────────────────────────────────────────
function Section({
  title, icon, defaultOpen = true, badge, children,
}: {
  title: string; icon?: React.ReactNode; defaultOpen?: boolean;
  badge?: React.ReactNode; children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border border-border rounded-xl overflow-hidden">
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center justify-between px-4 py-3 bg-muted/40 hover:bg-muted/70 transition-colors text-left"
      >
        <div className="flex items-center gap-2">
          {icon}
          <span className="text-sm font-semibold">{title}</span>
          {badge}
        </div>
        {open
          ? <ChevronDown className="h-4 w-4 text-muted-foreground" />
          : <ChevronRight className="h-4 w-4 text-muted-foreground" />}
      </button>
      {open && <div className="px-4 py-3 bg-card">{children}</div>}
    </div>
  );
}

// ── Document Detail Panel (right drawer) ─────────────────────────────────────
function DocDetailPanel({
  doc, clients, canEdit, canDelete,
  onClose, onDelete, onExtract, onSaveFields,
  extractPending,
}: {
  doc: Doc; clients: Client[]; canEdit: boolean; canDelete: boolean;
  onClose: () => void; onDelete: () => void;
  onExtract: () => void; onSaveFields: (f: Record<string, unknown>) => void;
  extractPending: boolean;
}) {
  const previewUrl = filePreviewUrl(doc.id);
  const isPdf   = doc.mime_type?.includes('pdf');
  const isImage = doc.mime_type?.startsWith('image/');
  const clientName = clients.find(c => c.id === doc.client_id)?.name;

  const fields = doc.extracted_fields ?? {};
  const displayEntries = Object.entries(fields).filter(([k]) =>
    !['urgent', 'urgency_reason', 'deadline_date'].includes(k)
  );

  // JSON / Table toggle for extracted data
  const [dataView, setDataView] = useState<'table' | 'json'>('table');
  const [editing, setEditing] = useState(false);
  const [editJson, setEditJson] = useState(JSON.stringify(fields, null, 2));
  const [jsonError, setJsonError] = useState('');

  const handleSave = () => {
    try {
      const parsed = JSON.parse(editJson);
      onSaveFields(parsed);
      setEditing(false);
      setJsonError('');
    } catch {
      setJsonError('Invalid JSON');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      onClick={onClose}
    >
      {/* Dim backdrop */}
      <div className="absolute inset-0 bg-black/25" />

      {/* Panel */}
      <div
        className="relative w-full max-w-2xl h-full bg-card shadow-2xl flex flex-col overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        {/* ── Panel header ── */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-border bg-card shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <FileIcon mime={doc.mime_type} />
            <span className="font-semibold text-sm truncate">{doc.filename}</span>
            <DocClassChip cls={doc.doc_class} />
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <a
              href={previewUrl}
              download={doc.filename}
              className="flex items-center gap-1 text-xs px-2.5 py-1 rounded-lg border border-border hover:bg-accent transition-colors"
              onClick={e => e.stopPropagation()}
            >
              <Download className="h-3 w-3" /> Download
            </a>
            {!doc.ai_summary ? (
              <button
                onClick={onExtract}
                disabled={extractPending}
                className="flex items-center gap-1 text-xs px-2.5 py-1 rounded-lg border border-primary/40 text-primary hover:bg-primary/10 transition-colors disabled:opacity-50"
              >
                <Sparkles className={`h-3 w-3 ${extractPending ? 'animate-spin' : ''}`} />
                {extractPending ? 'Analyzing…' : 'Analyze'}
              </button>
            ) : (
              <button
                onClick={onExtract}
                disabled={extractPending}
                className="flex items-center gap-1 text-xs px-2.5 py-1 rounded-lg border border-border text-muted-foreground hover:bg-accent transition-colors disabled:opacity-50"
              >
                <Brain className={`h-3 w-3 ${extractPending ? 'animate-spin' : ''}`} />
                Re-analyze
              </button>
            )}
            {canDelete && (
              <button
                onClick={onDelete}
                className="flex items-center gap-1 text-xs px-2.5 py-1 rounded-lg border border-destructive/30 text-destructive hover:bg-destructive/10 transition-colors"
              >
                <Trash2 className="h-3 w-3" /> Delete
              </button>
            )}
            <button onClick={onClose} className="ml-1 p-1.5 rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground transition-colors">
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* ── Properties strip ── */}
        <div className="flex items-center gap-4 px-5 py-2 bg-muted/30 border-b border-border text-xs text-muted-foreground shrink-0 flex-wrap">
          {clientName && <span><span className="font-medium text-foreground">Client</span> · {clientName}</span>}
          <span><span className="font-medium text-foreground">Size</span> · {sizeStr(doc.size)}</span>
          <span><span className="font-medium text-foreground">Uploaded</span> · {new Date(doc.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
          {doc.ai_analyzed_at && (
            <span className="flex items-center gap-1 text-success">
              <CheckCircle2 className="h-3 w-3" /> AI analyzed
            </span>
          )}
        </div>

        {/* ── Scrollable content ── */}
        <div className="flex-1 overflow-y-auto p-5 space-y-3">

          {/* 1 — PREVIEW */}
          <Section
            title="Preview"
            icon={<File className="h-4 w-4 text-muted-foreground" />}
            defaultOpen
          >
            {isPdf ? (
              <div className="h-96 rounded-lg overflow-hidden border border-border">
                <iframe src={previewUrl} className="w-full h-full border-0" title={doc.filename} />
              </div>
            ) : isImage ? (
              <div className="flex items-center justify-center bg-muted/30 rounded-lg p-4 min-h-48">
                <img src={previewUrl} alt={doc.filename} className="max-w-full max-h-96 object-contain rounded-lg shadow" />
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center bg-muted/30 rounded-lg py-10 gap-3">
                <FileText className="h-10 w-10 text-muted-foreground/30" />
                <p className="text-sm text-muted-foreground">{doc.mime_type ?? 'Unknown format'}</p>
                <a href={previewUrl} download={doc.filename} className="flex items-center gap-1.5 text-sm text-primary hover:underline">
                  <Download className="h-4 w-4" /> Download to view
                </a>
              </div>
            )}
          </Section>

          {/* 2 — AI SUMMARY */}
          <Section
            title="AI Summary"
            icon={<Sparkles className="h-4 w-4 text-primary" />}
            defaultOpen={!!doc.ai_summary}
            badge={!doc.ai_summary ? (
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground ml-1">Not analyzed</span>
            ) : undefined}
          >
            {doc.ai_summary ? (
              <p className="text-sm text-foreground leading-relaxed">{doc.ai_summary}</p>
            ) : (
              <div className="flex items-center gap-2 text-sm text-muted-foreground py-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>No AI analysis yet. Click <strong>Analyze</strong> to extract data from this document.</span>
              </div>
            )}
            <p className="text-[10px] text-muted-foreground italic mt-2">AI-generated. Verify before use.</p>
          </Section>

          {/* 3 — EXTRACTED DATA */}
          <Section
            title="Extracted Data"
            icon={<Table className="h-4 w-4 text-muted-foreground" />}
            defaultOpen={displayEntries.length > 0}
            badge={displayEntries.length > 0 ? (
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-primary/10 text-primary ml-1">{displayEntries.length} fields</span>
            ) : undefined}
          >
            {displayEntries.length === 0 ? (
              <p className="text-sm text-muted-foreground py-1">No fields extracted yet.</p>
            ) : (
              <div className="space-y-2">
                {/* View mode + edit controls */}
                <div className="flex items-center justify-between">
                  <div className="flex gap-1 p-0.5 bg-muted rounded-lg">
                    <button
                      onClick={() => setDataView('table')}
                      className={`flex items-center gap-1 text-xs px-2.5 py-1 rounded-md transition-colors ${dataView === 'table' ? 'bg-card shadow-sm text-foreground' : 'text-muted-foreground hover:text-foreground'}`}
                    >
                      <Table className="h-3 w-3" /> Table
                    </button>
                    <button
                      onClick={() => setDataView('json')}
                      className={`flex items-center gap-1 text-xs px-2.5 py-1 rounded-md transition-colors ${dataView === 'json' ? 'bg-card shadow-sm text-foreground' : 'text-muted-foreground hover:text-foreground'}`}
                    >
                      <Code className="h-3 w-3" /> JSON
                    </button>
                  </div>
                  {canEdit && !editing && (
                    <button
                      onClick={() => { setEditing(true); setEditJson(JSON.stringify(fields, null, 2)); }}
                      className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground px-2 py-1 rounded-lg hover:bg-accent transition-colors"
                    >
                      <Edit2 className="h-3 w-3" /> Edit
                    </button>
                  )}
                </div>

                {editing ? (
                  <div className="space-y-2">
                    <Textarea
                      value={editJson}
                      onChange={e => { setEditJson(e.target.value); setJsonError(''); }}
                      className="font-mono text-xs min-h-40 bg-muted/50"
                    />
                    {jsonError && <p className="text-xs text-destructive">{jsonError}</p>}
                    <div className="flex gap-2">
                      <Button size="sm" className="h-7 text-xs" onClick={handleSave}>Save</Button>
                      <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => { setEditing(false); setJsonError(''); }}>Cancel</Button>
                    </div>
                  </div>
                ) : dataView === 'table' ? (
                  <div className="rounded-lg border border-border overflow-hidden">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="bg-muted/50 text-left">
                          <th className="px-3 py-2 text-xs font-semibold text-muted-foreground w-2/5">Property</th>
                          <th className="px-3 py-2 text-xs font-semibold text-muted-foreground">Value</th>
                        </tr>
                      </thead>
                      <tbody>
                        {displayEntries.map(([k, v]) => (
                          <tr key={k} className="border-t border-border hover:bg-muted/30 transition-colors">
                            <td className="px-3 py-2 text-muted-foreground capitalize font-medium text-xs">{k.replace(/_/g, ' ')}</td>
                            <td className="px-3 py-2 text-sm font-medium">{String(v)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="rounded-lg border border-border overflow-hidden">
                    <div className="flex items-center justify-between px-3 py-1.5 bg-muted/50 border-b border-border">
                      <span className="text-[10px] font-mono text-muted-foreground">extracted_fields.json</span>
                    </div>
                    <pre className="text-xs p-4 overflow-auto max-h-64 font-mono text-foreground bg-card leading-relaxed">
                      {JSON.stringify(fields, null, 2)}
                    </pre>
                  </div>
                )}
              </div>
            )}
          </Section>
        </div>
      </div>
    </div>
  );
}

// ── Notion-style Database Table ───────────────────────────────────────────────
function DocRow({
  doc, clientName, onClick, onAnalyze, analyzingId, selected, onSelect,
}: {
  doc: Doc; clientName: string | undefined;
  onClick: () => void; onAnalyze: (e: React.MouseEvent) => void; analyzingId: string | null;
  selected: boolean; onSelect: (e: React.ChangeEvent<HTMLInputElement>) => void;
}) {
  return (
    <tr
      className={`group border-t border-border hover:bg-accent/40 cursor-pointer transition-colors ${selected ? 'bg-primary/5' : ''}`}
      onClick={onClick}
    >
      {/* Checkbox */}
      <td className="pl-3 pr-1 py-2.5 w-8" onClick={e => e.stopPropagation()}>
        <input
          type="checkbox"
          checked={selected}
          onChange={onSelect}
          className="h-4 w-4 rounded border-border accent-primary cursor-pointer"
          title="Select for multi-doc analysis"
        />
      </td>

      {/* Name */}
      <td className="px-4 py-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <FileIcon mime={doc.mime_type} />
          <span className="text-sm font-medium truncate max-w-48 group-hover:text-primary transition-colors">
            {doc.filename}
          </span>
        </div>
      </td>

      {/* Client */}
      <td className="px-3 py-2.5">
        <span className="text-sm text-muted-foreground">{clientName ?? '—'}</span>
      </td>

      {/* Type */}
      <td className="px-3 py-2.5">
        <DocClassChip cls={doc.doc_class} />
      </td>

      {/* Size */}
      <td className="px-3 py-2.5 text-sm text-muted-foreground tabular-nums">
        {sizeStr(doc.size)}
      </td>

      {/* Uploaded */}
      <td className="px-3 py-2.5 text-sm text-muted-foreground tabular-nums whitespace-nowrap">
        {new Date(doc.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
      </td>

      {/* AI Status */}
      <td className="px-3 py-2.5">
        {doc.ai_analyzed_at ? (
          <span className="flex items-center gap-1 text-xs text-success font-medium">
            <CheckCircle2 className="h-3.5 w-3.5" /> Analyzed
          </span>
        ) : analyzingId === doc.id ? (
          <span className="flex items-center gap-1 text-xs text-primary font-medium">
            <Sparkles className="h-3.5 w-3.5 animate-spin" /> Analyzing…
          </span>
        ) : (
          <button
            onClick={onAnalyze}
            className="flex items-center gap-1 text-xs text-muted-foreground hover:text-primary transition-colors px-2 py-0.5 rounded-md hover:bg-primary/10"
          >
            <Sparkles className="h-3 w-3" /> Analyze
          </button>
        )}
      </td>
    </tr>
  );
}

// ── Main Page ────────────────────────────────────────────────────────────────
export function DocumentsPage() {
  const [activeTab, setActiveTab] = useState<'documents' | 'collection'>('documents');
  const [selectedClient, setSelectedClient] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [openDoc, setOpenDoc] = useState<Doc | null>(null);
  const [deleteDoc, setDeleteDoc] = useState<Doc | null>(null);
  const [analyzingId, setAnalyzingId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const fileRef = useRef<HTMLInputElement>(null);
  const queryClient = useQueryClient();
  const { role } = useAuth();
  const canDelete = role === 'owner' || role === 'maintainer';
  const canEdit   = true;

  const toggleSelect = useCallback((id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }, []);

  const toggleSelectAll = useCallback((allIds: string[]) => {
    setSelectedIds(prev => prev.size === allIds.length ? new Set() : new Set(allIds));
  }, []);

  const { data: clients = [] } = useQuery<Client[]>({
    queryKey: ['clients'],
    queryFn: () => api.get('/clients'),
  });

  const { data: docs = [], isLoading } = useQuery<Doc[]>({
    queryKey: ['documents', selectedClient, search],
    queryFn: () => {
      const p = new URLSearchParams();
      if (selectedClient !== 'all') p.set('client_id', selectedClient);
      if (search) p.set('search', search);
      return api.get(`/documents?${p.toString()}`);
    },
  });

  const upload = useMutation({
    mutationFn: async (file: File) => {
      if (!selectedClient || selectedClient === 'all') throw new Error('Select a client first');
      const fd = new FormData();
      fd.append('file', file);
      fd.append('client_id', selectedClient);
      return api.upload<Doc>('/documents', fd);
    },
    onSuccess: async (newDoc) => {
      queryClient.invalidateQueries({ queryKey: ['documents'] });
      setAnalyzingId(newDoc.id);
      try {
        await api.post(`/ai/extract-document/${newDoc.id}`);
        queryClient.invalidateQueries({ queryKey: ['documents'] });
        // Re-open with fresh data if panel is showing this doc
        if (openDoc?.id === newDoc.id) {
          setOpenDoc(prev => prev ? { ...prev, ...newDoc } : null);
        }
      } catch { /* non-blocking */ }
      finally { setAnalyzingId(null); }
    },
  });

  const extract = useMutation({
    mutationFn: async (docId: string) => {
      setAnalyzingId(docId);
      const res = await api.post<{ doc_class: string; summary: string; fields: Record<string, unknown> }>(`/ai/extract-document/${docId}`);
      return res;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['documents'] });
      setAnalyzingId(null);
    },
    onError: () => setAnalyzingId(null),
  });

  const updateFields = useMutation({
    mutationFn: ({ docId, fields }: { docId: string; fields: Record<string, unknown> }) =>
      api.patch<Doc>(`/documents/${docId}/fields`, { extracted_fields: fields }),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['documents'] });
      setOpenDoc(prev => prev?.id === updated.id ? updated : prev);
    },
  });

  const deleteDocument = useMutation({
    mutationFn: (docId: string) => api.delete<void>(`/documents/${docId}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['documents'] });
      setDeleteDoc(null);
      setOpenDoc(null);
    },
  });

  // Sync open doc with fresh data from cache
  const freshOpenDoc = openDoc
    ? (docs.find(d => d.id === openDoc.id) ?? openDoc)
    : null;

  return (
    <div className="page-shell">
      {/* ── Hero header ── */}
      <div className="brand-panel rounded-2xl p-6">
        <span className="page-eyebrow text-[#e0c781] before:bg-[#e0c781]">Document Database</span>
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-white flex items-center gap-2"><FileText className="h-7 w-7 text-[#e0c781]" /> Documents</h1>
            <p className="text-sm text-[#c5d3cd] mt-1">
              {docs.length} document{docs.length !== 1 ? 's' : ''} · PDF, images, spreadsheets, Word and more
            </p>
          </div>
          <div className="flex gap-2 items-center">
            {activeTab === 'documents' && (
              <>
                <Select value={selectedClient} onValueChange={v => v && setSelectedClient(v)}>
                  <SelectTrigger className="w-44 bg-white/10 border-white/20 text-white text-sm h-9">
                    <SelectValue placeholder="Select client" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Clients</SelectItem>
                    {clients.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                  </SelectContent>
                </Select>
                <input ref={fileRef} type="file" className="hidden" accept="*/*"
                  onChange={e => { if (e.target.files?.[0]) upload.mutate(e.target.files[0]); }} />
                <Button
                  onClick={() => fileRef.current?.click()}
                  disabled={selectedClient === 'all' || upload.isPending}
                  className="bg-[#e0c781] text-[#3a2c08] hover:bg-[#c8a449] font-semibold h-9"
                >
                  <Upload className="h-4 w-4 mr-2" />
                  {upload.isPending ? 'Uploading…' : 'Upload'}
                </Button>
              </>
            )}
          </div>
        </div>
        {/* ── Tab Bar ── */}
        <div className="flex gap-1 mt-4 -mb-6 px-1">
          <button
            onClick={() => setActiveTab('documents')}
            className={`flex items-center gap-1.5 px-4 py-2 rounded-t-lg text-sm font-medium transition-colors ${
              activeTab === 'documents'
                ? 'bg-card text-foreground shadow-sm'
                : 'text-white/70 hover:text-white hover:bg-white/10'
            }`}
          >
            <FileText className="h-3.5 w-3.5" /> Documents
          </button>
          <button
            onClick={() => setActiveTab('collection')}
            className={`flex items-center gap-1.5 px-4 py-2 rounded-t-lg text-sm font-medium transition-colors ${
              activeTab === 'collection'
                ? 'bg-card text-foreground shadow-sm'
                : 'text-white/70 hover:text-white hover:bg-white/10'
            }`}
          >
            <ClipboardList className="h-3.5 w-3.5" /> Collection Tracker
            <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-primary text-primary-foreground font-bold">NEW</span>
          </button>
        </div>
      </div>

      {activeTab === 'collection' ? (
        <CollectionTracker />
      ) : (
      <>

      {upload.isError && (
        <div className="text-sm text-destructive bg-destructive/10 border border-destructive/20 px-3 py-2 rounded-lg flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {(upload.error as Error).message}
        </div>
      )}

      {/* ── Filter bar ── */}
      <div className="flex items-center gap-3 flex-wrap">
        <div className="relative max-w-72 flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            placeholder="Search by filename…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="pl-8 h-8 text-sm"
          />
        </div>
        <span className="text-xs text-muted-foreground">{docs.length} item{docs.length !== 1 ? 's' : ''}</span>
      </div>

      {/* ── Database Table ── */}
      {isLoading ? (
        <div className="flex items-center gap-2 py-12 justify-center text-muted-foreground">
          <Clock className="h-4 w-4 animate-spin" /> Loading documents…
        </div>
      ) : docs.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border flex flex-col items-center justify-center py-20 gap-3">
          <FileText className="h-12 w-12 text-muted-foreground/20" />
          <p className="text-muted-foreground font-medium">No documents yet</p>
          <p className="text-sm text-muted-foreground">Select a client above, then upload any file.</p>
        </div>
      ) : (
        <div className="rounded-xl border border-border overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-muted/60">
                  <th className="pl-3 pr-1 py-2.5 w-8">
                    <input
                      type="checkbox"
                      checked={selectedIds.size === docs.length && docs.length > 0}
                      onChange={() => toggleSelectAll(docs.map(d => d.id))}
                      className="h-4 w-4 rounded border-border accent-primary cursor-pointer"
                      title="Select all"
                    />
                  </th>
                  <th className="px-4 py-2.5 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wide">Name</th>
                  <th className="px-3 py-2.5 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wide">Client</th>
                  <th className="px-3 py-2.5 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wide">Type</th>
                  <th className="px-3 py-2.5 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wide">Size</th>
                  <th className="px-3 py-2.5 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wide">Uploaded</th>
                  <th className="px-3 py-2.5 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wide">AI Status</th>
                </tr>
              </thead>
              <tbody>
                {docs.map(doc => (
                  <DocRow
                    key={doc.id}
                    doc={doc}
                    clientName={clients.find(c => c.id === doc.client_id)?.name}
                    onClick={() => setOpenDoc(doc)}
                    onAnalyze={e => { e.stopPropagation(); extract.mutate(doc.id); }}
                    analyzingId={analyzingId}
                    selected={selectedIds.has(doc.id)}
                    onSelect={e => { e.stopPropagation(); toggleSelect(doc.id); }}
                  />
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── Document Detail Panel ── */}
      {freshOpenDoc && (
        <DocDetailPanel
          doc={freshOpenDoc}
          clients={clients}
          canEdit={canEdit}
          canDelete={canDelete}
          onClose={() => setOpenDoc(null)}
          onDelete={() => setDeleteDoc(freshOpenDoc)}
          onExtract={() => extract.mutate(freshOpenDoc.id)}
          onSaveFields={fields => updateFields.mutate({ docId: freshOpenDoc.id, fields })}
          extractPending={extract.isPending && analyzingId === freshOpenDoc.id}
        />
      )}

      {/* ── Delete confirm dialog ── */}
      <Dialog open={!!deleteDoc} onOpenChange={() => setDeleteDoc(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <Trash2 className="h-5 w-5" /> Delete Document
            </DialogTitle>
            <DialogDescription>
              Permanently delete <strong>"{deleteDoc?.filename}"</strong>? This cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setDeleteDoc(null)}>Cancel</Button>
            <Button
              variant="destructive"
              onClick={() => deleteDoc && deleteDocument.mutate(deleteDoc.id)}
              disabled={deleteDocument.isPending}
            >
              {deleteDocument.isPending ? 'Deleting…' : 'Delete'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* ── Multi-doc selection toolbar + analysis panel ── */}
      <SelectionToolbar
        selectedDocs={docs.filter(d => selectedIds.has(d.id))}
        onClear={() => setSelectedIds(new Set())}
      />
      </>
      )}
    </div>
  );
}
