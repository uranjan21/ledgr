/**
 * DocumentWorkspace — the unified per-client document hub.
 *
 * Master-detail (shared MasterDetail primitives): pick a client on the left,
 * then work in three sub-tabs on the right (app-standard underline Tabs):
 *   • Checklist — the collection checklist (what we still NEED), grouped by
 *     service, with status toggles + reminders.
 *   • Files     — every file we HAVE for this client, with AI analysis + detail.
 *   • To map    — only the uploaded files not yet mapped to a checklist line;
 *     one Select maps a file to a required document (marks it received).
 *
 * Page-native scroll (no inner scroll containers): the client rail is sticky,
 * the right header is sticky, and the page scrolls the content.
 */
import { useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import styled from 'styled-components';
import {
  Badge, Button, Dialog, EmptyState, Input, Select, Skeleton, Stack,
  Tabs, TabsList, TabsTrigger, TabsContent, toast,
} from '@ledgr/ui';
import {
  Search, CheckCircle2, Clock, Bell, Ban, Send, ChevronDown, ChevronRight, Info,
  BarChart2, ShieldCheck, FileText, Building2, Receipt, ClipboardList, Upload, Eye,
  Trash2, Sparkles, Loader2, FileCheck, ListChecks, FolderOpen, Link2,
} from 'lucide-react';
import { api } from '@/api/client';
import { useFeatures } from '@/lib/features';
import type { DocumentChecklistItem, Client, Document as Doc } from '@/types';
import {
  MDShell, MDLeft, MDLeftTop, MDLeftTitle, MDSearchWrap, MDList, MDRow, MDAvatar,
  MDRowInfo, MDRowName, MDRowMeta, MDRowBadge, MDRight, MDRightHeader, MDRightTitle,
  MDStatRow, MDStatPill, MDRightBody, MDGroup, MDGroupHeader, MDItemRow, MDEmptyRight,
} from '@/components/MasterDetail';

const API_BASE = import.meta.env.VITE_API_URL || '/api';

/* ── Service + status metadata (checklist) ───────────────────────────── */
const SERVICE_META: Record<string, { label: string; Icon: React.ElementType; hue: string }> = {
  gst:   { label: 'GST Filing',        Icon: BarChart2,   hue: '#0ea5e9' },
  tds:   { label: 'TDS / TCS Returns', Icon: ShieldCheck, hue: '#8b5cf6' },
  itr:   { label: 'Income Tax Return', Icon: FileText,    hue: '#10b981' },
  roc:   { label: 'ROC / MCA Filings', Icon: Building2,   hue: '#f59e0b' },
  audit: { label: 'Tax Audit',         Icon: Receipt,     hue: '#ef4444' },
};
const SERVICE_ORDER = ['gst', 'tds', 'itr', 'roc', 'audit'];

/** Which Filing Hub tab handles each document service (audit lives under ITR/Tax). */
const SERVICE_FILING_TAB: Record<string, string> = { gst: 'gst', tds: 'tds', itr: 'itr', roc: 'roc', audit: 'itr' };

const STATUS = {
  pending:        { label: 'Pending',  Icon: Clock,        color: '#d97706' },
  received:       { label: 'Received', Icon: CheckCircle2, color: '#059669' },
  reminded:       { label: 'Reminded', Icon: Bell,         color: '#2563eb' },
  not_applicable: { label: 'N/A',      Icon: Ban,          color: '#9ca3af' },
} as const;
type StatusKey = keyof typeof STATUS;

function isPending(s: string) { return s === 'pending' || s === 'reminded'; }
function pendingCount(items: DocumentChecklistItem[]) { return items.filter(i => isPending(i.status)).length; }
function sizeStr(n: number | null | undefined) {
  if (!n) return '—';
  return n < 1024 * 1024 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`;
}

/* ── Local styled (theme-based, consistent with Filing/Compliance) ───── */
const SectionLabel = styled.p`
  margin: ${({ theme }) => theme.spacing[2]} 0 0;
  font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em;
  color: ${({ theme }) => theme.color.mutedForeground};
`;
const ProgressTrack = styled.div`
  width: 60px; height: 5px; border-radius: 9999px; overflow: hidden;
  background: ${({ theme }) => theme.color.muted};
`;
const ProgressFill = styled.div<{ $pct: number; $done: boolean }>`
  width: ${({ $pct }) => $pct}%; height: 100%;
  background: ${({ $done, theme }) => ($done ? theme.color.success : theme.color.warning)};
  transition: width 260ms ${({ theme }) => theme.motion.easing.standard};
  @media (prefers-reduced-motion: reduce) { transition: none; }
`;
const StatusToggle = styled.button<{ $status: StatusKey }>`
  display: inline-flex; align-items: center; gap: 4px; font-size: 11px; font-weight: 600;
  padding: 4px 9px; border-radius: 9999px; border: 1px solid; cursor: pointer; white-space: nowrap; flex-shrink: 0;
  background: ${({ $status }) => STATUS[$status].color + '14'};
  border-color: ${({ $status }) => STATUS[$status].color + '55'};
  color: ${({ $status }) => STATUS[$status].color};
  &:hover { filter: brightness(0.96); }
  &:disabled { opacity: 0.5; cursor: not-allowed; }
  & svg { width: 11px; height: 11px; }
`;
const MiniBtn = styled.button<{ $tone?: 'info' | 'destructive' }>`
  display: inline-flex; align-items: center; gap: 4px; font-size: 11px; font-weight: 600;
  padding: 4px 9px; border-radius: ${({ theme }) => theme.radii.sm}; cursor: pointer; white-space: nowrap; flex-shrink: 0;
  border: 1px solid ${({ theme, $tone }) => ($tone === 'destructive' ? theme.color.destructive + '40' : $tone === 'info' ? theme.color.info + '40' : theme.color.border)};
  background: ${({ theme, $tone }) => ($tone === 'destructive' ? theme.color.destructive + '0d' : $tone === 'info' ? theme.color.info + '0d' : theme.color.background)};
  color: ${({ theme, $tone }) => ($tone === 'destructive' ? theme.color.destructive : $tone === 'info' ? theme.color.info : theme.color.foreground)};
  &:hover { filter: brightness(0.97); }
  &:disabled { opacity: 0.5; cursor: not-allowed; }
  & svg { width: 12px; height: 12px; }
`;
const ActionBtn = styled.button<{ $tone?: 'info' | 'destructive' }>`
  display: inline-flex; align-items: center; justify-content: center;
  width: 28px; height: 28px; border-radius: ${({ theme }) => theme.radii.sm}; cursor: pointer; flex-shrink: 0;
  border: 1px solid transparent; background: transparent;
  color: ${({ theme, $tone }) => ($tone === 'destructive' ? theme.color.destructive : $tone === 'info' ? theme.color.info : theme.color.mutedForeground)};
  &:hover { background: ${({ theme }) => theme.color.muted + '55'}; border-color: ${({ theme }) => theme.color.border}; }
  &:disabled { opacity: 0.5; cursor: not-allowed; }
  & svg { width: 15px; height: 15px; }
`;
const ClassChip = styled.span`
  font-size: 10px; font-weight: 600; padding: 1px 7px; border-radius: 9999px;
  background: ${({ theme }) => theme.color.primary + '14'}; color: ${({ theme }) => theme.color.primary};
  text-transform: capitalize; white-space: nowrap; flex-shrink: 0;
`;
const KVRow = styled.div`
  display: grid; grid-template-columns: 140px 1fr; gap: ${({ theme }) => theme.spacing[2]};
  align-items: center;
`;
const TabCount = styled(Badge)`margin-left: 6px;`;

/* Aligned checklist row — [dot] label·caption | status toggle | action */
const CheckRow = styled.div`
  display: grid;
  grid-template-columns: 10px minmax(0, 1fr) auto 32px;
  gap: ${({ theme }) => theme.spacing[3]};
  align-items: center;
  padding: ${({ theme }) => `9px ${theme.spacing[4]}`};
  border-top: 1px solid ${({ theme }) => theme.color.border};
  transition: background 120ms ease;
  &:hover { background: ${({ theme }) => theme.color.muted + '33'}; }
`;
const Dot = styled.span<{ $c: string }>`
  width: 9px; height: 9px; border-radius: 50%; background: ${({ $c }) => $c}; flex-shrink: 0;
`;
const LinkedDoc = styled.button`
  display: flex; align-items: center; gap: 8px; width: 100%;
  padding: 7px 11px 7px 38px;
  border: none; border-top: 1px solid ${({ theme }) => theme.color.border + '80'};
  background: ${({ theme }) => theme.color.muted + '22'};
  cursor: pointer; text-align: left; font: inherit;
  &:hover { background: ${({ theme }) => theme.color.muted + '55'}; }
  & svg { width: 14px; height: 14px; color: ${({ theme }) => theme.color.mutedForeground}; flex-shrink: 0; }
`;

/* ── Checklist service section ───────────────────────────────────────── */
function ChecklistSection({ serviceType, items, onCycle, onRemind, busyId, allDocs, onOpenDoc }: {
  serviceType: string; items: DocumentChecklistItem[];
  onCycle: (id: string, next: StatusKey) => void; onRemind: (ids: string[]) => void; busyId: string | null;
  allDocs: Doc[]; onOpenDoc: (d: Doc) => void;
}) {
  const [open, setOpen] = useState(true);
  const meta = SERVICE_META[serviceType] ?? { label: serviceType, Icon: ClipboardList, hue: '#6b7280' };
  const applicableItems = items.filter(i => i.status !== 'not_applicable');
  const received = applicableItems.filter(i => i.status === 'received').length;
  const pend = applicableItems.filter(i => isPending(i.status));
  const unreminded = applicableItems.filter(i => i.status === 'pending');
  const pct = applicableItems.length ? Math.round((received / applicableItems.length) * 100) : 0;
  const cycle = (s: string): StatusKey => (isPending(s) ? 'received' : s === 'received' ? 'not_applicable' : 'pending');

  return (
    <MDGroup>
      {/* Rendered as a div, not a button: this header contains its own action
          buttons ("Remind", "File now"), and a <button> inside a <button> is
          invalid HTML — browsers resolve the nesting inconsistently and the
          inner control can become unreachable by keyboard. role/tabIndex/
          aria-expanded plus the key handler keep the disclosure operable. */}
      <MDGroupHeader
        as="div"
        role="button"
        tabIndex={0}
        aria-expanded={open}
        $hue={meta.hue}
        onClick={() => setOpen(o => !o)}
        onKeyDown={e => {
          if (e.target !== e.currentTarget) return;   // let the inner buttons handle their own keys
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setOpen(o => !o);
          }
        }}
        style={{ borderBottom: open ? undefined : 'none' }}
      >
        <div className="g-icon"><meta.Icon /></div>
        <span className="g-label">{meta.label}</span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginLeft: 'auto' }}>
          <ProgressTrack><ProgressFill $pct={pct} $done={pct === 100} /></ProgressTrack>
          <Badge tone={pend.length === 0 ? 'success' : 'warning'} size="sm">{received}/{applicableItems.length}</Badge>
          {unreminded.length > 0 && open && (
            <MiniBtn $tone="info" type="button" onClick={e => { e.stopPropagation(); onRemind(unreminded.map(i => i.id)); }}><Bell /> Remind ({unreminded.length})</MiniBtn>
          )}
          {pct === 100 && items.length > 0 && (
            <MiniBtn as={Link} to={`/filing?tab=${SERVICE_FILING_TAB[serviceType] ?? 'gst'}`} $tone="info" style={{ textDecoration: 'none' }} onClick={e => e.stopPropagation()}>
              <FileCheck /> File now
            </MiniBtn>
          )}
        </div>
        {open ? <ChevronDown className="chevron" /> : <ChevronRight className="chevron" />}
      </MDGroupHeader>
      {open && items.map(item => {
        const st = item.status as StatusKey;
        const Icon = STATUS[st]?.Icon ?? Clock;
        const linkedDoc = item.document_id ? allDocs.find(d => d.id === item.document_id) : null;
        return (
          <div key={item.id}>
            <CheckRow>
              <Dot $c={STATUS[st]?.color ?? '#9ca3af'} />
              <div style={{ minWidth: 0 }}>
                <p style={{ margin: 0, fontSize: 13, fontWeight: 500, textDecoration: st === 'not_applicable' ? 'line-through' : 'none', color: st === 'not_applicable' ? 'var(--ledgr-muted-foreground)' : undefined, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{item.label}</p>
                {st !== 'not_applicable' && item.received_date && <p style={{ margin: '1px 0 0', fontSize: 10, color: 'var(--ledgr-muted-foreground)' }}>Received {new Date(item.received_date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</p>}
              </div>
              <StatusToggle $status={st} type="button" disabled={busyId === item.id} onClick={() => onCycle(item.id, cycle(item.status))}>
                <Icon /> {STATUS[st]?.label}
              </StatusToggle>
              {isPending(item.status)
                ? <ActionBtn $tone="info" title="Send reminder" type="button" disabled={busyId === item.id} onClick={() => onRemind([item.id])}><Send /></ActionBtn>
                : <span />}
            </CheckRow>
            {linkedDoc && (
              <LinkedDoc type="button" onClick={() => onOpenDoc(linkedDoc)}>
                <FileText />
                <span style={{ flex: 1, minWidth: 0, fontSize: 12, fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{linkedDoc.filename}</span>
                <span style={{ fontSize: 11, color: 'var(--ledgr-muted-foreground)', flexShrink: 0 }}>{sizeStr(linkedDoc.size)}</span>
              </LinkedDoc>
            )}
          </div>
        );
      })}
    </MDGroup>
  );
}

/* ── File row (Files tab + To map tab) ───────────────────────────────── */
function FileRow({ doc, analyzing, onOpen, right }: { doc: Doc; analyzing: boolean; onOpen: () => void; right?: React.ReactNode }) {
  return (
    <MDItemRow>
      <FileText style={{ width: 16, height: 16, color: 'var(--ledgr-muted-foreground)', flexShrink: 0 }} />
      <div className="grow" style={{ cursor: 'pointer', minWidth: 0 }} onClick={onOpen}>
        <Stack direction="row" align="center" gap={2} style={{ minWidth: 0 }}>
          <p style={{ margin: 0, fontSize: 13, fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0, flexShrink: 1 }} title={doc.filename}>{doc.filename}</p>
          {doc.doc_class && <ClassChip>{doc.doc_class.replace(/_/g, ' ')}</ClassChip>}
        </Stack>
        <p style={{ margin: '1px 0 0', fontSize: 11, color: 'var(--ledgr-muted-foreground)' }}>{sizeStr(doc.size)} · {new Date(doc.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</p>
      </div>
      {analyzing
        ? <MDStatPill $tone="info"><Loader2 style={{ width: 12, height: 12, animation: 'spin 0.8s linear infinite' }} /> Analyzing</MDStatPill>
        : doc.ai_analyzed_at
          ? <MDStatPill $tone="success"><Sparkles /> Analyzed</MDStatPill>
          : <MDStatPill $tone="muted">Not analyzed</MDStatPill>}
      {right ?? <MiniBtn $tone="info" type="button" onClick={onOpen}><Info /> Details</MiniBtn>}
    </MDItemRow>
  );
}

/* ── File detail dialog (preview + AI summary + extracted fields) ─────── */
function FileDetailDialog({ doc, onClose, onExtract, onSaveFields, onDelete, extracting, pendingItems, onLink, aiEnabled }: {
  doc: Doc; onClose: () => void; onExtract: () => void; aiEnabled: boolean;
  onSaveFields: (fields: Record<string, unknown>) => void; onDelete: () => void; extracting: boolean;
  pendingItems: { id: string; label: string }[]; onLink: (itemId: string) => void;
}) {
  const initial = (doc.extracted_fields ?? {}) as Record<string, unknown>;
  const [fields, setFields] = useState<Record<string, string>>(
    Object.fromEntries(Object.entries(initial).map(([k, v]) => [k, String(v ?? '')])),
  );
  const dirty = useMemo(
    () => JSON.stringify(Object.fromEntries(Object.entries(initial).map(([k, v]) => [k, String(v ?? '')]))) !== JSON.stringify(fields),
    [initial, fields],
  );
  const keys = Object.keys(fields);

  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }} title={doc.filename} size="md">
      <Stack gap={4}>
        <Stack direction="row" align="center" gap={2} wrap>
          {doc.doc_class && <ClassChip>{doc.doc_class.replace(/_/g, ' ')}</ClassChip>}
          <span style={{ fontSize: 12, color: 'var(--ledgr-muted-foreground)' }}>{sizeStr(doc.size)} · {new Date(doc.created_at).toLocaleString('en-IN')}</span>
          <div style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
            <Button as="a" size="sm" variant="outline" href={`${API_BASE}/documents/${doc.id}/file`} target="_blank" rel="noopener noreferrer" startIcon={<Eye />}>Open file</Button>
            {/* Extraction is an AI feature, off for this release — the rest of
                the dialog (open the file, edit fields, map to the checklist)
                works without it. */}
            {aiEnabled && (
              <Button size="sm" variant="outline" loading={extracting} startIcon={<Sparkles />} onClick={onExtract}>{doc.ai_analyzed_at ? 'Re-analyze' : 'Analyze'}</Button>
            )}
          </div>
        </Stack>

        <div>
          <SectionLabel>AI summary</SectionLabel>
          <p style={{ margin: '6px 0 0', fontSize: 13, lineHeight: 1.55, color: doc.ai_summary ? 'var(--ledgr-foreground)' : 'var(--ledgr-muted-foreground)' }}>
            {doc.ai_summary
              || (aiEnabled
                ? 'Not analyzed yet — click Analyze to extract a summary and key fields.'
                : 'Automatic summaries are coming soon.')}
          </p>
        </div>

        <div>
          <SectionLabel>Extracted data</SectionLabel>
          {keys.length > 0 ? (
            <Stack gap={2} style={{ marginTop: 8 }}>
              {keys.map(k => (
                <KVRow key={k}>
                  <span style={{ fontSize: 12, color: 'var(--ledgr-muted-foreground)', textTransform: 'capitalize' }}>{k.replace(/_/g, ' ')}</span>
                  <Input value={fields[k]} onChange={e => setFields(f => ({ ...f, [k]: e.target.value }))} />
                </KVRow>
              ))}
            </Stack>
          ) : (
            <p style={{ margin: '6px 0 0', fontSize: 13, color: 'var(--ledgr-muted-foreground)' }}>
              {aiEnabled ? (
                <>No fields extracted yet. Click <strong>{doc.ai_analyzed_at ? 'Re-analyze' : 'Analyze'}</strong> to pull structured data (amounts, dates, GSTIN…) from this file.</>
              ) : (
                <>Automatic extraction is coming soon. Until then, work from the file itself — everything else on this document still applies.</>
              )}
            </p>
          )}
        </div>

        {pendingItems.length > 0 && (
          <div>
            <SectionLabel>Mark a required document received</SectionLabel>
            <p style={{ margin: '4px 0 8px', fontSize: 11, color: 'var(--ledgr-muted-foreground)' }}>Link this file to a pending item from the onboarding checklist.</p>
            <Select value="" onChange={(v) => v && onLink(v)} placeholder="Choose a pending document…"
              options={pendingItems.map(i => ({ value: i.id, label: i.label }))} />
          </div>
        )}

        <Stack direction="row" justify="between" align="center">
          <MiniBtn $tone="destructive" type="button" onClick={onDelete}><Trash2 /> Delete file</MiniBtn>
          <Stack direction="row" gap={2}>
            <Button size="sm" variant="outline" onClick={onClose}>Close</Button>
            {keys.length > 0 && <Button size="sm" disabled={!dirty} onClick={() => onSaveFields(fields)}>Save fields</Button>}
          </Stack>
        </Stack>
      </Stack>
    </Dialog>
  );
}

type View = 'checklist' | 'files' | 'tomap';

/* ── Main ─────────────────────────────────────────────────────────────── */
export function DocumentWorkspace() {
  const qc = useQueryClient();
  const { ai } = useFeatures();
  const [params] = useSearchParams();
  const [search, setSearch] = useState('');
  const [selectedClientId, setSelectedClientId] = useState<string | null>(params.get('client'));
  const [view, setView] = useState<View>('checklist');
  const [busyChecklistId, setBusyChecklistId] = useState<string | null>(null);
  const [openDoc, setOpenDoc] = useState<Doc | null>(null);
  const [analyzingId, setAnalyzingId] = useState<string | null>(null);
  const [remindIds, setRemindIds] = useState<string[] | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const { data: clients = [], isLoading: clientsLoading } = useQuery<Client[]>({ queryKey: ['clients'], queryFn: () => api.get('/clients') });
  const { data: checklist = [], isLoading: clLoading } = useQuery<DocumentChecklistItem[]>({ queryKey: ['document-checklist-all'], queryFn: () => api.get('/document-checklist') });
  const { data: docs = [] } = useQuery<Doc[]>({ queryKey: ['documents', 'all'], queryFn: () => api.get('/documents') });

  const updateStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) => api.patch(`/document-checklist/${id}`, { status }),
    onMutate: ({ id }) => setBusyChecklistId(id),
    onSettled: () => setBusyChecklistId(null),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['document-checklist-all'] }),
  });
  const bulkRemind = useMutation({
    mutationFn: (ids: string[]) => api.post<{ reminded_count: number; clients_notified: number }>('/document-checklist/bulk-remind', { checklist_ids: ids }),
    onSuccess: (d) => { qc.invalidateQueries({ queryKey: ['document-checklist-all'] }); setRemindIds(null); toast.success(`Reminder logged for ${d.reminded_count} document${d.reminded_count !== 1 ? 's' : ''}.`); },
  });
  const upload = useMutation({
    mutationFn: async (file: File) => {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('client_id', selectedClientId!);
      return api.upload<Doc>('/documents', fd);
    },
    onSuccess: async (newDoc) => {
      qc.invalidateQueries({ queryKey: ['documents'] });
      // Auto-extract on upload, but only when AI is on: otherwise every upload
      // fires a request we already know answers 503.
      if (ai) {
        setAnalyzingId(newDoc.id);
        try { await api.post(`/ai/extract-document/${newDoc.id}`); qc.invalidateQueries({ queryKey: ['documents'] }); }
        catch { /* non-blocking */ } finally { setAnalyzingId(null); }
      }
      toast.success('Document uploaded');
    },
    onError: (e: unknown) => toast.error('Upload failed', { description: e instanceof Error ? e.message : undefined }),
  });
  const extract = useMutation({
    mutationFn: (docId: string) => api.post(`/ai/extract-document/${docId}`),
    onMutate: (docId) => setAnalyzingId(docId),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['documents'] }),
    onSettled: () => setAnalyzingId(null),
  });
  const saveFields = useMutation({
    mutationFn: ({ docId, fields }: { docId: string; fields: Record<string, unknown> }) => api.patch<Doc>(`/documents/${docId}/fields`, { extracted_fields: fields }),
    onSuccess: (updated) => { qc.invalidateQueries({ queryKey: ['documents'] }); setOpenDoc(updated); toast.success('Fields saved'); },
  });
  const removeDoc = useMutation({
    mutationFn: (docId: string) => api.delete<void>(`/documents/${docId}`),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['documents'] }); setOpenDoc(null); toast.success('Document deleted'); },
  });
  // From the dialog (marks received). From the To-map queue we also associate the file.
  const linkChecklist = useMutation({
    mutationFn: ({ itemId, docId }: { itemId: string; docId?: string }) =>
      api.patch(`/document-checklist/${itemId}`, docId ? { status: 'received', document_id: docId } : { status: 'received' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['document-checklist-all'] });
      qc.invalidateQueries({ queryKey: ['documents'] });
      toast.success('Mapped & marked received');
    },
  });

  // Per-client maps.
  const clById = useMemo(() => new Map(clients.map(c => [c.id, c])), [clients]);
  const checklistByClient = useMemo(() => {
    const m = new Map<string, DocumentChecklistItem[]>();
    checklist.forEach(i => { if (!m.has(i.client_id)) m.set(i.client_id, []); m.get(i.client_id)!.push(i); });
    return m;
  }, [checklist]);
  const docsByClient = useMemo(() => {
    const m = new Map<string, Doc[]>();
    docs.forEach(d => { if (!m.has(d.client_id)) m.set(d.client_id, []); m.get(d.client_id)!.push(d); });
    return m;
  }, [docs]);

  const rows = useMemo(() => {
    const ids = new Set<string>([...checklistByClient.keys(), ...docsByClient.keys()]);
    return [...ids]
      .map(id => ({ id, client: clById.get(id), cl: checklistByClient.get(id) ?? [], docs: docsByClient.get(id) ?? [] }))
      .filter(r => r.client)
      .filter(r => !search.trim() || r.client!.name.toLowerCase().includes(search.trim().toLowerCase()))
      .sort((a, b) => pendingCount(b.cl) - pendingCount(a.cl) || a.client!.name.localeCompare(b.client!.name));
  }, [checklistByClient, docsByClient, clById, search]);

  const effectiveId = selectedClientId ?? rows[0]?.id ?? null;
  const sel = rows.find(r => r.id === effectiveId) ?? null;
  const selClient = sel?.client ?? null;
  const selChecklist = sel?.cl ?? [];
  const selDocs = sel?.docs ?? [];
  const linkedDocIds = useMemo(() => new Set(selChecklist.map(c => c.document_id).filter(Boolean)), [selChecklist]);
  const unlinkedDocs = useMemo(() => selDocs.filter(d => !linkedDocIds.has(d.id)), [selDocs, linkedDocIds]);

  const itemsByService = useMemo(() => {
    const m = new Map<string, DocumentChecklistItem[]>();
    selChecklist.forEach(i => { const k = i.service_type ?? 'other'; if (!m.has(k)) m.set(k, []); m.get(k)!.push(i); });
    return m;
  }, [selChecklist]);
  const orderedServices = useMemo(() => {
    const out: string[] = [];
    SERVICE_ORDER.forEach(s => { if (itemsByService.has(s)) out.push(s); });
    itemsByService.forEach((_, k) => { if (!out.includes(k)) out.push(k); });
    return out;
  }, [itemsByService]);

  const received = selChecklist.filter(i => i.status === 'received').length;
  const pend = selChecklist.filter(i => isPending(i.status));
  const pendingItems = pend.map(i => ({ id: i.id, label: i.label }));
  const isLoading = clientsLoading || clLoading;

  return (
    <>
      <MDShell>
        <MDLeft>
          <MDLeftTop>
            <MDLeftTitle>Clients · {rows.length}</MDLeftTitle>
            <MDSearchWrap>
              <Search className="s" />
              <Input placeholder="Search clients…" value={search} onChange={e => setSearch(e.target.value)} style={{ paddingLeft: 30, fontSize: 13 }} />
            </MDSearchWrap>
          </MDLeftTop>
          <MDList>
            {isLoading ? (
              <Stack gap={2} style={{ padding: 12 }}>{[1, 2, 3, 4].map(i => <Skeleton key={i} height={52} />)}</Stack>
            ) : rows.length === 0 ? (
              <div style={{ padding: '28px 16px', textAlign: 'center', color: 'var(--ledgr-muted-foreground)', fontSize: 13 }}>
                {search ? 'No clients match.' : 'No document activity yet.'}
              </div>
            ) : rows.map(r => {
              const p = pendingCount(r.cl);
              return (
                <MDRow key={r.id} $selected={r.id === effectiveId} onClick={() => setSelectedClientId(r.id)}>
                  <MDAvatar>{r.client!.name.charAt(0).toUpperCase()}</MDAvatar>
                  <MDRowInfo>
                    <MDRowName>{r.client!.name}</MDRowName>
                    <MDRowMeta>{r.docs.length} file{r.docs.length !== 1 ? 's' : ''} · {r.cl.length} tracked</MDRowMeta>
                  </MDRowInfo>
                  <MDRowBadge $tone={p === 0 ? 'success' : 'warning'}>{p === 0 ? '✓ Clear' : `${p} pending`}</MDRowBadge>
                </MDRow>
              );
            })}
          </MDList>
        </MDLeft>

        <MDRight>
          {!selClient ? (
            <MDEmptyRight>
              <EmptyState icon={<ClipboardList />} title="Select a client" description="Choose a client to manage their required documents and uploaded files." />
            </MDEmptyRight>
          ) : (
            <Tabs value={view} onValueChange={(v) => setView(v as View)} variant="underline">
              <MDRightHeader>
                <Stack direction="row" align="center" justify="between" gap={3}>
                  <div style={{ minWidth: 0 }}>
                    <MDRightTitle>{selClient.name}</MDRightTitle>
                    <MDStatRow style={{ marginTop: 6 }}>
                      <MDStatPill $tone="success"><CheckCircle2 /> {received} received</MDStatPill>
                      <MDStatPill $tone="warning"><Clock /> {pend.length} pending</MDStatPill>
                      <MDStatPill $tone="muted"><FileText /> {selDocs.length} file{selDocs.length !== 1 ? 's' : ''}</MDStatPill>
                    </MDStatRow>
                  </div>
                  <Stack direction="row" gap={2} wrap>
                    {selChecklist.length > 0 && pend.length === 0 && (
                      <Button as={Link} to="/filing" size="sm" variant="outline" startIcon={<FileCheck />}>Go to Filing</Button>
                    )}
                    {pend.length > 0 && (
                      <Button size="sm" variant="outline" startIcon={<Send />} onClick={() => setRemindIds(pend.map(i => i.id))}>Remind pending</Button>
                    )}
                    <input ref={fileRef} type="file" style={{ display: 'none' }} onChange={e => { if (e.target.files?.[0]) { upload.mutate(e.target.files[0]); e.target.value = ''; } }} />
                    <Button size="sm" startIcon={<Upload />} loading={upload.isPending} onClick={() => fileRef.current?.click()}>Upload</Button>
                  </Stack>
                </Stack>

                <div style={{ marginTop: 12 }}>
                  <TabsList>
                    <TabsTrigger value="checklist"><ListChecks style={{ width: 15, height: 15 }} />Checklist</TabsTrigger>
                    <TabsTrigger value="files">
                      <FolderOpen style={{ width: 15, height: 15 }} />Files
                      {selDocs.length > 0 && <TabCount tone="neutral" size="sm">{selDocs.length}</TabCount>}
                    </TabsTrigger>
                    <TabsTrigger value="tomap">
                      <Link2 style={{ width: 15, height: 15 }} />To map
                      {unlinkedDocs.length > 0 && <TabCount tone="warning" size="sm">{unlinkedDocs.length}</TabCount>}
                    </TabsTrigger>
                  </TabsList>
                </div>
              </MDRightHeader>

              <MDRightBody>
                <TabsContent value="checklist">
                  {orderedServices.length === 0 ? (
                    <EmptyState icon={<ListChecks />} title="No checklist configured" description="Set this client's compliance services in their profile to generate a document checklist." />
                  ) : (
                    <Stack gap={3}>
                      {orderedServices.map(s => (
                        <ChecklistSection
                          key={s} serviceType={s} items={itemsByService.get(s) ?? []}
                          busyId={busyChecklistId}
                          onCycle={(id, next) => updateStatus.mutate({ id, status: next })}
                          onRemind={(ids) => setRemindIds(ids)}
                          allDocs={selDocs}
                          onOpenDoc={setOpenDoc}
                        />
                      ))}
                    </Stack>
                  )}
                </TabsContent>

                <TabsContent value="files">
                  {selDocs.length === 0 ? (
                    <EmptyState icon={<FolderOpen />} title="No files yet" description="Upload a file above, or accept one from WhatsApp — it'll show up here." />
                  ) : (
                    <MDGroup>
                      {selDocs.map(d => (
                        <FileRow key={d.id} doc={d} analyzing={analyzingId === d.id} onOpen={() => setOpenDoc(d)} />
                      ))}
                    </MDGroup>
                  )}
                </TabsContent>

                <TabsContent value="tomap">
                  {unlinkedDocs.length === 0 ? (
                    <EmptyState icon={<CheckCircle2 />} title="Everything's mapped" description="No uploaded files are waiting to be mapped to a required document." />
                  ) : (
                    <MDGroup>
                      {unlinkedDocs.map(d => (
                        <FileRow
                          key={d.id} doc={d} analyzing={analyzingId === d.id} onOpen={() => setOpenDoc(d)}
                          right={
                            pendingItems.length > 0 ? (
                              <div style={{ width: 220, flexShrink: 0 }}>
                                <Select
                                  value="" onChange={(v) => v && linkChecklist.mutate({ itemId: v, docId: d.id })}
                                  placeholder="Map to required doc…"
                                  options={pendingItems.map(i => ({ value: i.id, label: i.label }))}
                                />
                              </div>
                            ) : (
                              <MiniBtn $tone="info" type="button" onClick={() => setOpenDoc(d)}><Info /> Details</MiniBtn>
                            )
                          }
                        />
                      ))}
                    </MDGroup>
                  )}
                </TabsContent>
              </MDRightBody>
            </Tabs>
          )}
        </MDRight>
      </MDShell>

      {openDoc && (
        <FileDetailDialog
          doc={openDoc}
          extracting={analyzingId === openDoc.id}
          aiEnabled={ai}
          pendingItems={pendingItems}
          onLink={(itemId) => linkChecklist.mutate({ itemId, docId: openDoc.id })}
          onClose={() => setOpenDoc(null)}
          onExtract={() => extract.mutate(openDoc.id)}
          onSaveFields={(fields) => saveFields.mutate({ docId: openDoc.id, fields })}
          onDelete={() => removeDoc.mutate(openDoc.id)}
        />
      )}

      <Dialog open={!!remindIds} onOpenChange={(o) => { if (!o) setRemindIds(null); }} title="Send reminder" size="sm">
        <Stack gap={4}>
          <div style={{ display: 'flex', gap: 10, padding: '10px 14px', background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 8, fontSize: 13, color: '#92400e' }}>
            <Info style={{ width: 16, height: 16, flexShrink: 0, marginTop: 1 }} />
            <span>Reminder for <strong>{remindIds?.length ?? 0} document{(remindIds?.length ?? 0) !== 1 ? 's' : ''}</strong>. Items are marked <em>Reminded</em> with a timestamp.</span>
          </div>
          <Stack direction="row" gap={2} justify="end">
            <Button variant="outline" onClick={() => setRemindIds(null)}>Cancel</Button>
            <Button loading={bulkRemind.isPending} startIcon={<Send />} onClick={() => remindIds && bulkRemind.mutate(remindIds)}>Confirm &amp; send</Button>
          </Stack>
        </Stack>
      </Dialog>
    </>
  );
}
