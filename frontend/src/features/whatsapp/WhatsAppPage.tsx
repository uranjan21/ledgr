/**
 * WhatsApp Hub — review documents clients send on WhatsApp.
 *
 * Two views:
 *   • By client  — a per-client master-detail (tracker style, consistent with
 *                  Billing → By Client). Pick a client, see their documents grouped
 *                  by review status.
 *   • All documents — a single global table of every incoming document, with a
 *                  status filter + search, for fast triage across all clients.
 *
 * Note on "to review": these are documents a client has SENT that you haven't
 * accepted/rejected yet — different from the Documents page "pending", which
 * counts onboarding-required documents not yet received.
 *
 * Connection + credentials live in the global Settings page (Settings → WhatsApp).
 */
import { Fragment, useCallback, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import styled from 'styled-components';
import {
  Button, Dialog, EmptyState, Skeleton, Stack, Select, Label, Input, Badge,
  PageHeader, Textarea, toast, Tabs, TabsList, TabsTrigger, TabsContent,
} from '@ledgr/ui';
import {
  MessageSquare, Check, X, FileText, ExternalLink, Send, Settings as Cog,
  Clock, CheckCircle2, XCircle, Search, ChevronDown, ChevronRight, Users, List,
} from 'lucide-react';
import { api } from '@/api/client';
import { CmdBar, ToolbarSpacer, SearchField, FilterMenu } from '@/components/Toolbar';
import { CollapsibleMobileCard, CardField, CardActions, hideBelowSm } from '@/components/MobileCard';
import {
  MDShell, MDLeft, MDLeftTop, MDLeftTitle, MDSearchWrap, MDList, MDRow, MDAvatar,
  MDRowInfo, MDRowName, MDRowMeta, MDRowBadge, MDRight, MDRightHeader, MDRightTitle,
  MDStatRow, MDStatPill, MDRightBody, MDGroup, MDGroupHeader, MDItemRow, MDEmptyRight,
} from '@/components/MasterDetail';

const API_BASE = import.meta.env.VITE_API_URL || '/api';

interface ReviewDoc {
  id: string;
  client_id: string;
  client_name: string | null;
  filename: string;
  mime_type: string | null;
  size: number | null;
  review_status: string;
  created_at: string;
}
interface WaConfig { enabled: boolean; provider: string; connected: boolean }
interface ChecklistItem { id: string; doc_type: string; label: string; service_type: string | null; status: string }

const STATUS_TONE: Record<string, 'warning' | 'success' | 'destructive' | 'neutral'> = {
  pending: 'warning', accepted: 'success', rejected: 'destructive',
};
const STATUS_OPTIONS = [
  { value: 'all', label: 'All' },
  { value: 'pending', label: 'To review' },
  { value: 'accepted', label: 'Accepted' },
  { value: 'rejected', label: 'Rejected' },
];
interface DocGroupCfg { key: string; label: string; hue: string; Icon: React.ElementType }
const DOC_GROUPS: DocGroupCfg[] = [
  { key: 'pending',  label: 'To review', hue: 'var(--ledgr-warning)',     Icon: Clock },
  { key: 'accepted', label: 'Accepted',  hue: 'var(--ledgr-success)',     Icon: CheckCircle2 },
  { key: 'rejected', label: 'Rejected',  hue: 'var(--ledgr-destructive)', Icon: XCircle },
];

const Shell = styled.div`
  display: flex; flex-direction: column;
  gap: ${({ theme }) => theme.spacing[5]};
  padding: ${({ theme }) => theme.spacing[5]};
  @media (min-width: ${({ theme }) => theme.breakpoint.sm}) {
    padding: ${({ theme }) => theme.spacing[6]};
    gap: ${({ theme }) => theme.spacing[6]};
  }
`;
const Banner = styled.div`
  display: flex; align-items: center; justify-content: space-between; gap: ${({ theme }) => theme.spacing[3]};
  flex-wrap: wrap;
  border: 1px solid ${({ theme }) => theme.color.warning + '55'};
  background: ${({ theme }) => theme.color.warning + '10'};
  border-radius: ${({ theme }) => theme.radii.lg};
  padding: ${({ theme }) => `${theme.spacing[3]} ${theme.spacing[4]}`};
`;
/* Global flat table (shared uppercase header treatment) */
const TableShell = styled.div`
  background: ${({ theme }) => theme.color.card};
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radii.lg};
  overflow: hidden;
`;
const TableScroll = styled.div`overflow-x: auto; width: 100%; -webkit-overflow-scrolling: touch;`;
const COLS = '34px minmax(0, 1.8fr) minmax(0, 1.1fr) 104px 92px 168px';
const TableHeader = styled.div`
  display: grid; grid-template-columns: ${COLS}; gap: ${({ theme }) => theme.spacing[3]};
  padding: ${({ theme }) => `${theme.spacing[3]} ${theme.spacing[4]}`};
  align-items: center; min-width: 720px;
  background: ${({ theme }) => theme.color.muted + '55'};
  border-bottom: 1px solid ${({ theme }) => theme.color.border};
  font-size: 11px; font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
  letter-spacing: 0.06em; text-transform: uppercase; color: ${({ theme }) => theme.color.mutedForeground};

  ${hideBelowSm}
`;
const TableRow = styled.div`
  display: grid; grid-template-columns: ${COLS}; gap: ${({ theme }) => theme.spacing[3]};
  padding: ${({ theme }) => `${theme.spacing[3]} ${theme.spacing[4]}`};
  align-items: center; min-width: 720px;
  border-top: 1px solid ${({ theme }) => theme.color.border};
  & > * { min-width: 0; }
  &:hover { background: ${({ theme }) => theme.color.muted + '40'}; }

  ${hideBelowSm}
`;
const IconBubble = styled.div`
  width: 32px; height: 32px; border-radius: ${({ theme }) => theme.radii.md};
  display: flex; align-items: center; justify-content: center;
  background: ${({ theme }) => theme.color.success + '15'}; color: ${({ theme }) => theme.color.success};
  & svg { width: 15px; height: 15px; }
`;
const CellText = styled.p`margin: 0; font-size: 13px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;`;
const Sub = styled.p`margin: 1px 0 0; font-size: 11px; color: ${({ theme }) => theme.color.mutedForeground};`;
const Actions = styled.div`display: flex; gap: 6px; justify-content: flex-end;`;

function sizeStr(n: number | null) {
  if (!n) return '—';
  return n < 1024 * 1024 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`;
}

function DocGroup({ group, docs, defaultOpen, onAccept, onReject }: {
  group: DocGroupCfg; docs: ReviewDoc[]; defaultOpen: boolean;
  onAccept: (d: ReviewDoc) => void; onReject: (d: ReviewDoc) => void;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <MDGroup>
      <MDGroupHeader $hue={group.hue} type="button" onClick={() => setOpen(o => !o)}>
        <div className="g-icon"><group.Icon /></div>
        <span className="g-label">{group.label}</span>
        <span style={{ fontSize: 12, color: 'var(--ledgr-muted-foreground)', marginLeft: 'auto', fontVariantNumeric: 'tabular-nums' }}>{docs.length}</span>
        {open ? <ChevronDown className="chevron" /> : <ChevronRight className="chevron" />}
      </MDGroupHeader>
      {open && docs.map(d => (
        <MDItemRow key={d.id}>
          <FileText style={{ width: 16, height: 16, color: 'var(--ledgr-muted-foreground)', flexShrink: 0 }} />
          <div className="grow">
            <p style={{ margin: 0, fontSize: 13, fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={d.filename}>{d.filename}</p>
            <p style={{ margin: '1px 0 0', fontSize: 11, color: 'var(--ledgr-muted-foreground)' }}>{new Date(d.created_at).toLocaleString('en-IN')} · {sizeStr(d.size)}</p>
          </div>
          <Button as="a" variant="ghost" size="sm" href={`${API_BASE}/documents/${d.id}/download`} target="_blank" rel="noopener noreferrer" startIcon={<ExternalLink />}>View</Button>
          {d.review_status === 'pending' && (
            <>
              <Button size="sm" variant="outline" startIcon={<Check />} onClick={() => onAccept(d)} style={{ color: 'var(--ledgr-success)', borderColor: 'var(--ledgr-success)' }}>Accept</Button>
              <Button size="sm" variant="outline" startIcon={<X />} onClick={() => onReject(d)} style={{ color: 'var(--ledgr-destructive)', borderColor: 'var(--ledgr-destructive)' }}>Reject</Button>
            </>
          )}
        </MDItemRow>
      ))}
    </MDGroup>
  );
}

export function WhatsAppPage() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [tab, setTab] = useState('by-client');
  const [search, setSearch] = useState('');
  const [gSearch, setGSearch] = useState('');
  const [gStatus, setGStatus] = useState('all');
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [rejectDoc, setRejectDoc] = useState<ReviewDoc | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [showSim, setShowSim] = useState(false);
  const [simClient, setSimClient] = useState('');
  // Accept-with-categorization state
  const [acceptDoc, setAcceptDoc] = useState<ReviewDoc | null>(null);
  const [selectedChecklistId, setSelectedChecklistId] = useState<string>('');

  const { data: allDocs = [], isLoading } = useQuery<ReviewDoc[]>({
    queryKey: ['wa-review'], queryFn: () => api.get('/whatsapp/review-queue?status_filter=all'),
  });
  const { data: config } = useQuery<WaConfig>({ queryKey: ['wa-config'], queryFn: () => api.get('/whatsapp/config') });
  const { data: clients = [] } = useQuery<Array<{ id: string; name: string }>>({
    queryKey: ['clients-simple'], queryFn: () => api.get('/clients?search='),
  });

  // Fetch pending checklist when a doc is selected for acceptance
  const acceptClientId = acceptDoc?.client_id;
  const { data: pendingChecklist = [] } = useQuery<ChecklistItem[]>({
    queryKey: ['wa-pending-checklist', acceptClientId],
    queryFn: () => api.get(`/whatsapp/client/${acceptClientId}/pending-checklist`),
    enabled: !!acceptClientId,
  });

  const accept = useMutation({
    mutationFn: ({ id, checklist_item_id }: { id: string; checklist_item_id?: string }) =>
      api.post(`/whatsapp/documents/${id}/accept`, { checklist_item_id: checklist_item_id || null }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['wa-review'] });
      qc.invalidateQueries({ queryKey: ['document-checklist-all'] });
      qc.invalidateQueries({ queryKey: ['gst-filing'] });
      qc.invalidateQueries({ queryKey: ['wa-pending-checklist'] });
      qc.invalidateQueries({ queryKey: ['documents'] });
      toast.success('Document accepted & categorized');
      setAcceptDoc(null); setSelectedChecklistId('');
    },
  });

  const handleAcceptClick = useCallback((d: ReviewDoc) => {
    setAcceptDoc(d);
    setSelectedChecklistId('');
  }, []);
  const reject = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => api.post(`/whatsapp/documents/${id}/reject`, { reason }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['wa-review'] });
      toast.success('Rejected', { description: 'A WhatsApp note with your reason was sent to the client.' });
      setRejectDoc(null); setRejectReason('');
    },
  });
  const simulate = useMutation({
    mutationFn: (client_id: string) => api.post('/whatsapp/mock/inbound', { client_id }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['wa-review'] }); setShowSim(false); setSimClient(''); toast.success('Simulated an incoming document'); },
  });

  const byClient = useMemo(() => {
    const map = new Map<string, { key: string; name: string; docs: ReviewDoc[] }>();
    for (const d of allDocs) {
      const key = d.client_id || 'unmatched';
      const name = d.client_name || 'Unmatched senders';
      if (!map.has(key)) map.set(key, { key, name, docs: [] });
      map.get(key)!.docs.push(d);
    }
    const toReview = (ds: ReviewDoc[]) => ds.filter(x => x.review_status === 'pending').length;
    return Array.from(map.values()).sort((a, b) => {
      if (a.key === 'unmatched') return 1;
      if (b.key === 'unmatched') return -1;
      return toReview(b.docs) - toReview(a.docs) || a.name.localeCompare(b.name);
    });
  }, [allDocs]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q ? byClient.filter(c => c.name.toLowerCase().includes(q)) : byClient;
  }, [byClient, search]);
  const effectiveKey = selectedKey ?? filtered[0]?.key ?? null;
  const selected = byClient.find(c => c.key === effectiveKey) ?? null;
  const selDocs = selected?.docs ?? [];
  const sCount = (s: string) => selDocs.filter(d => d.review_status === s).length;

  // Global table rows
  const globalRows = useMemo(() => {
    const q = gSearch.trim().toLowerCase();
    return allDocs.filter(d => {
      if (gStatus !== 'all' && d.review_status !== gStatus) return false;
      if (q && !(d.filename.toLowerCase().includes(q) || (d.client_name ?? '').toLowerCase().includes(q))) return false;
      return true;
    }).sort((a, b) => (b.created_at > a.created_at ? 1 : -1));
  }, [allDocs, gSearch, gStatus]);

  const toReviewTotal = allDocs.filter(d => d.review_status === 'pending').length;
  const needsSetup = config && (!config.enabled || !config.connected);

  return (
    <Shell>
      <PageHeader
        icon={<MessageSquare />}
        eyebrow="Document Automation"
        title="WhatsApp"
        subtitle="Review documents clients send on WhatsApp — accept, or reject with an auto-reply."
        actions={
          <Stack direction="row" gap={2}>
            {config?.provider === 'mock' && (
              <Button variant="outline" size="sm" startIcon={<Send />} onClick={() => setShowSim(true)}>Simulate incoming</Button>
            )}
            <Button variant="outline" size="sm" startIcon={<Cog />} onClick={() => navigate('/settings?tab=whatsapp')}>Connection settings</Button>
          </Stack>
        }
      />

      {needsSetup && (
        <Banner>
          <div>
            <strong style={{ fontSize: 14 }}>{config && !config.connected ? 'WhatsApp isn’t connected yet' : 'WhatsApp integration is off'}</strong>
            <p style={{ margin: '2px 0 0', fontSize: 13, color: 'var(--ledgr-muted-foreground)' }}>
              {config?.provider === 'mock'
                ? 'Running in test mode — use “Simulate incoming” to try the flow, or connect your number in Settings.'
                : 'Finish setup in Settings → WhatsApp to start receiving documents.'}
            </p>
          </div>
          <Button size="sm" startIcon={<Cog />} onClick={() => navigate('/settings?tab=whatsapp')}>Open settings</Button>
        </Banner>
      )}

      <Tabs value={tab} onValueChange={setTab} variant="underline">
        <TabsList>
          <TabsTrigger value="by-client"><Users style={{ width: 14, height: 14 }} />By client</TabsTrigger>
          <TabsTrigger value="all">
            <List style={{ width: 14, height: 14 }} />All documents
            {toReviewTotal > 0 && <Badge tone="warning" size="sm">{toReviewTotal}</Badge>}
          </TabsTrigger>
        </TabsList>

        {/* ── Tab 1: by client ── */}
        <TabsContent value="by-client">
          {isLoading ? (
            <Stack gap={2}>{[1, 2, 3].map(i => <Skeleton key={i} height={64} />)}</Stack>
          ) : byClient.length === 0 ? (
            <EmptyState icon={<MessageSquare />} title="Nothing to review"
              description="No documents have arrived on WhatsApp yet. When a client sends one, it appears here." />
          ) : (
            <MDShell>
              <MDLeft>
                <MDLeftTop>
                  <MDLeftTitle>Clients · {byClient.length}</MDLeftTitle>
                  <MDSearchWrap>
                    <Search className="s" />
                    <Input placeholder="Search clients…" value={search} onChange={e => setSearch(e.target.value)} style={{ paddingLeft: 30, fontSize: 13 }} />
                  </MDSearchWrap>
                </MDLeftTop>
                <MDList>
                  {filtered.length === 0 ? (
                    <div style={{ padding: '28px 16px', textAlign: 'center', color: 'var(--ledgr-muted-foreground)', fontSize: 13 }}>No clients match.</div>
                  ) : filtered.map(c => {
                    const tr = c.docs.filter(d => d.review_status === 'pending').length;
                    return (
                      <MDRow key={c.key} $selected={c.key === effectiveKey} onClick={() => setSelectedKey(c.key)}>
                        <MDAvatar>{c.name.charAt(0).toUpperCase()}</MDAvatar>
                        <MDRowInfo>
                          <MDRowName>{c.name}</MDRowName>
                          <MDRowMeta>{c.docs.length} doc{c.docs.length !== 1 ? 's' : ''}</MDRowMeta>
                        </MDRowInfo>
                        <MDRowBadge $tone={tr === 0 ? 'success' : 'warning'}>{tr === 0 ? '✓ Clear' : `${tr} to review`}</MDRowBadge>
                      </MDRow>
                    );
                  })}
                </MDList>
              </MDLeft>
              <MDRight>
                {!selected ? (
                  <MDEmptyRight><EmptyState icon={<MessageSquare />} title="Select a client" description="Choose a client to review the documents they've sent." /></MDEmptyRight>
                ) : (
                  <>
                    <MDRightHeader>
                      <MDRightTitle>{selected.name}</MDRightTitle>
                      <MDStatRow style={{ marginTop: 6 }}>
                        <MDStatPill $tone="warning"><Clock /> {sCount('pending')} to review</MDStatPill>
                        <MDStatPill $tone="success"><CheckCircle2 /> {sCount('accepted')} accepted</MDStatPill>
                        <MDStatPill $tone="destructive"><XCircle /> {sCount('rejected')} rejected</MDStatPill>
                        <MDStatPill $tone="muted">{selDocs.length} total</MDStatPill>
                      </MDStatRow>
                    </MDRightHeader>
                    <MDRightBody>
                      {DOC_GROUPS.map(g => {
                        const docs = selDocs.filter(d => d.review_status === g.key).sort((a, b) => (b.created_at > a.created_at ? 1 : -1));
                        if (docs.length === 0) return null;
                        return (
                          <DocGroup key={g.key} group={g} docs={docs}
                            defaultOpen={g.key === 'pending' || selDocs.every(d => d.review_status !== 'pending')}
                            onAccept={(d) => handleAcceptClick(d)} onReject={(d) => { setRejectDoc(d); setRejectReason(''); }} />
                        );
                      })}
                    </MDRightBody>
                  </>
                )}
              </MDRight>
            </MDShell>
          )}
        </TabsContent>

        {/* ── Tab 2: global table ── */}
        <TabsContent value="all">
          <Stack gap={4}>
            <CmdBar>
              <SearchField value={gSearch} onChange={setGSearch} placeholder="Search documents or clients…" />
              <FilterMenu label="Status" value={gStatus} onChange={setGStatus} options={STATUS_OPTIONS} />
              <ToolbarSpacer />
              <span style={{ fontSize: 12, color: 'var(--ledgr-muted-foreground)', whiteSpace: 'nowrap' }}>{globalRows.length} doc{globalRows.length !== 1 ? 's' : ''}</span>
            </CmdBar>
            <TableShell>
              {isLoading ? (
                <Stack gap={2} style={{ padding: 16 }}>{[1, 2, 3].map(i => <Skeleton key={i} height={48} />)}</Stack>
              ) : globalRows.length === 0 ? (
                <EmptyState icon={<MessageSquare />} title="No documents" description="Nothing matches this view." />
              ) : (
                <TableScroll>
                  <TableHeader>
                    <span /><span>Document</span><span>Client</span><span>Status</span><span>Size</span><span style={{ textAlign: 'right' }}>Actions</span>
                  </TableHeader>
                  {globalRows.map(d => (
                    <Fragment key={d.id}>
                    <TableRow>
                      <IconBubble><FileText /></IconBubble>
                      <div>
                        <CellText title={d.filename} style={{ fontWeight: 500 }}>{d.filename}</CellText>
                        <Sub>{new Date(d.created_at).toLocaleString('en-IN')}</Sub>
                      </div>
                      <CellText title={d.client_name ?? 'Unmatched'}>{d.client_name ?? 'Unmatched'}</CellText>
                      <div><Badge tone={STATUS_TONE[d.review_status] ?? 'neutral'} size="sm" dot>{d.review_status === 'pending' ? 'to review' : d.review_status}</Badge></div>
                      <CellText style={{ fontVariantNumeric: 'tabular-nums', color: 'var(--ledgr-muted-foreground)', fontSize: 12 }}>{sizeStr(d.size)}</CellText>
                      <Actions>
                        <Button as="a" variant="ghost" size="sm" href={`${API_BASE}/documents/${d.id}/download`} target="_blank" rel="noopener noreferrer" startIcon={<ExternalLink />}>View</Button>
                        {d.review_status === 'pending' && (
                          <>
                            <Button size="sm" variant="outline" startIcon={<Check />} onClick={() => handleAcceptClick(d)} style={{ color: 'var(--ledgr-success)', borderColor: 'var(--ledgr-success)' }}>Accept</Button>
                            <Button size="sm" variant="outline" startIcon={<X />} onClick={() => { setRejectDoc(d); setRejectReason(''); }} style={{ color: 'var(--ledgr-destructive)', borderColor: 'var(--ledgr-destructive)' }}>Reject</Button>
                          </>
                        )}
                      </Actions>
                    </TableRow>

                    {/* ── Mobile card (shown < sm) — same data + handlers ── */}
                    <CollapsibleMobileCard
                      leading={<IconBubble><FileText /></IconBubble>}
                      title={d.filename}
                      subtitle={`${d.client_name ?? 'Unmatched'} · ${new Date(d.created_at).toLocaleString('en-IN')}`}
                      trailing={<Badge tone={STATUS_TONE[d.review_status] ?? 'neutral'} size="sm" dot>{d.review_status === 'pending' ? 'to review' : d.review_status}</Badge>}
                    >
                      <CardField label="Client">{d.client_name ?? 'Unmatched'}</CardField>
                      <CardField label="Size">{sizeStr(d.size)}</CardField>
                      <CardActions>
                        <Button as="a" variant="outline" size="sm" href={`${API_BASE}/documents/${d.id}/download`} target="_blank" rel="noopener noreferrer" startIcon={<ExternalLink />}>View</Button>
                        {d.review_status === 'pending' && (
                          <>
                            <Button size="sm" variant="outline" startIcon={<Check />} onClick={() => handleAcceptClick(d)} style={{ color: 'var(--ledgr-success)', borderColor: 'var(--ledgr-success)' }}>Accept</Button>
                            <Button size="sm" variant="outline" startIcon={<X />} onClick={() => { setRejectDoc(d); setRejectReason(''); }} style={{ color: 'var(--ledgr-destructive)', borderColor: 'var(--ledgr-destructive)' }}>Reject</Button>
                          </>
                        )}
                      </CardActions>
                    </CollapsibleMobileCard>
                    </Fragment>
                  ))}
                </TableScroll>
              )}
            </TableShell>
          </Stack>
        </TabsContent>
      </Tabs>

      {/* Accept & Categorize dialog */}
      <Dialog open={!!acceptDoc} onOpenChange={(o) => { if (!o) { setAcceptDoc(null); setSelectedChecklistId(''); } }} title="Accept & categorize document" size="sm">
        <Stack gap={4}>
          <div style={{ padding: '12px 14px', background: 'var(--ledgr-muted)', borderRadius: 'var(--ledgr-radius-md)', fontSize: 13 }}>
            <strong>{acceptDoc?.filename}</strong>
            <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--ledgr-muted-foreground)' }}>
              from {acceptDoc?.client_name ?? 'Unknown'} · {acceptDoc ? new Date(acceptDoc.created_at).toLocaleString('en-IN') : ''}
            </p>
          </div>
          <Stack gap={1}>
            <Label>Which required document is this?</Label>
            <p style={{ margin: 0, fontSize: 12, color: 'var(--ledgr-muted-foreground)' }}>
              Map this file to a checklist item so all pages stay in sync. Select "Skip" if unsure.
            </p>
            <Select
              value={selectedChecklistId}
              onChange={setSelectedChecklistId}
              placeholder={pendingChecklist.length === 0 ? 'No pending items for this client' : 'Select a required document…'}
              options={[
                ...pendingChecklist.map(item => ({
                  value: item.id,
                  label: `${item.label}${item.service_type ? ` (${item.service_type.toUpperCase()})` : ''}`,
                })),
                { value: 'other', label: 'Other (Accept without mapping)' }
              ]}
            />
          </Stack>
          <Stack direction="row" justify="end" gap={2}>
            <Button variant="outline" size="sm" onClick={() => { setAcceptDoc(null); setSelectedChecklistId(''); }}>Cancel</Button>
            <Button size="sm" startIcon={<Check />}
              loading={accept.isPending}
              disabled={!selectedChecklistId}
              onClick={() => acceptDoc && accept.mutate({ id: acceptDoc.id, checklist_item_id: selectedChecklistId === 'other' ? undefined : selectedChecklistId })}
              style={{ background: 'var(--ledgr-success)', borderColor: 'var(--ledgr-success)' }}
            >{selectedChecklistId === 'other' ? 'Accept' : 'Accept & map'}</Button>
          </Stack>
        </Stack>
      </Dialog>

      {/* Reject dialog */}
      <Dialog open={!!rejectDoc} onOpenChange={(o) => { if (!o) setRejectDoc(null); }} title="Reject document" size="sm">
        <Stack gap={4}>
          <p style={{ margin: 0, fontSize: 13, color: 'var(--ledgr-muted-foreground)' }}>
            The client will get a WhatsApp message with this reason (“verified by your CA”). Be specific so they can re-send correctly.
          </p>
          <Stack gap={1}>
            <Label required>Reason for rejection</Label>
            <Textarea value={rejectReason} onChange={e => setRejectReason(e.target.value)} rows={3}
              placeholder="e.g. Wrong period — please send the May 2026 GST invoice" />
          </Stack>
          <Stack direction="row" justify="end" gap={2}>
            <Button variant="outline" size="sm" onClick={() => setRejectDoc(null)}>Cancel</Button>
            <Button size="sm" variant="destructive" loading={reject.isPending} disabled={!rejectReason.trim()}
              onClick={() => rejectDoc && reject.mutate({ id: rejectDoc.id, reason: rejectReason.trim() })}>
              Reject &amp; notify
            </Button>
          </Stack>
        </Stack>
      </Dialog>

      {/* Simulate dialog (mock/test mode only) */}
      <Dialog open={showSim} onOpenChange={setShowSim} title="Simulate an incoming document" size="sm">
        <Stack gap={4}>
          <p style={{ margin: 0, fontSize: 13, color: 'var(--ledgr-muted-foreground)' }}>
            Test mode — pretend a client sent a document on WhatsApp so you can try the review flow end-to-end.
          </p>
          <Stack gap={1}>
            <Label>Client</Label>
            <Select value={simClient} onChange={setSimClient} options={clients.map(c => ({ value: c.id, label: c.name }))} placeholder="Pick a client" />
          </Stack>
          <Stack direction="row" justify="end" gap={2}>
            <Button variant="outline" size="sm" onClick={() => setShowSim(false)}>Cancel</Button>
            <Button size="sm" startIcon={<Send />} disabled={!simClient || simulate.isPending} onClick={() => simulate.mutate(simClient)}>Simulate incoming</Button>
          </Stack>
        </Stack>
      </Dialog>
    </Shell>
  );
}
