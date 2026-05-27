/**
 * ClientPortalPage — fully migrated to @ledgr/ui. Public-facing client portal.
 */
import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import styled, { keyframes, css } from 'styled-components';
import { Card, Badge, Tabs, TabsList, TabsTrigger, TabsContent, EmptyState, Stack, Skeleton } from '@ledgr/ui';
import {
  FileText, Upload, AlertCircle, CheckCircle2, Clock,
  Calendar, Receipt, Shield, FileCheck, BarChart2,
  RefreshCw, Info,
} from 'lucide-react';
import { api } from '@/api/client';

interface PortalClient { id: string; name: string; entity_type: string; firm_name: string; firm_logo_url?: string; }
interface PortalDocument { id: string; name: string; doc_type: string; status: 'pending' | 'uploaded' | 'approved'; notes?: string; uploaded_at?: string; }
interface PortalInvoice { id: string; invoice_number: string; amount: number; currency: string; status: 'unpaid' | 'partial' | 'paid'; due_date: string; description?: string; }
interface PortalDeadline { id: string; title: string; compliance_type: string; due_date: string; status: 'upcoming' | 'due' | 'overdue' | 'filed'; notes?: string; }

function formatDate(d: string) {
  return new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}
function formatCurrency(amount: number, currency = 'INR') {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency, maximumFractionDigits: 0 }).format(amount);
}
function daysUntil(date: string) {
  return Math.ceil((new Date(date).getTime() - Date.now()) / 86400000);
}

const COMPLIANCE_ICONS: Record<string, React.ReactNode> = {
  GST:   <BarChart2 style={{ width: 16, height: 16 }} />,
  TDS:   <FileText style={{ width: 16, height: 16 }} />,
  ROC:   <Shield style={{ width: 16, height: 16 }} />,
  ITR:   <FileCheck style={{ width: 16, height: 16 }} />,
  Audit: <Receipt style={{ width: 16, height: 16 }} />,
};

/* ── Styled ─────────────────────────────────────────────────────────── */

const Page = styled.div`
  min-height: 100vh;
  background: ${({ theme }) => theme.color.background};
`;

const Header = styled.div`
  background: ${({ theme }) => theme.palette.teal[700]};
  color: ${({ theme }) => theme.color.primaryForeground};
`;

const HeaderInner = styled.div`
  max-width: 48rem;
  margin: 0 auto;
  padding: ${({ theme }) => `${theme.spacing[6]} ${theme.spacing[4]}`};
`;

const HeaderTop = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[3]};
`;

const HeaderBadge = styled.div`
  width: 44px;
  height: 44px;
  border-radius: ${({ theme }) => theme.radii.lg};
  background: rgba(255, 255, 255, 0.1);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  & svg { width: 20px; height: 20px; color: rgba(255, 255, 255, 0.9); }
`;

const HeaderEyebrow = styled.p`
  margin: 0;
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
  text-transform: uppercase;
  letter-spacing: ${({ theme }) => theme.typography.letterSpacing.wide};
  color: ${({ theme }) => theme.color.accent};
`;

const HeaderTitle = styled.h1`
  margin: 0;
  font-family: ${({ theme }) => theme.typography.fontFamily.serif};
  font-size: ${({ theme }) => theme.typography.fontSize.lg};
  font-weight: ${({ theme }) => theme.typography.fontWeight.bold};
  line-height: 1.2;
`;

const HeaderSub = styled.p`
  margin: 0;
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  color: rgba(255, 255, 255, 0.6);
`;

const Pill = styled.div<{ $tone: 'warning' | 'destructive' | 'success' }>`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 12px;
  border-radius: ${({ theme }) => theme.radii.full};
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  font-weight: ${({ theme }) => theme.typography.fontWeight.medium};
  ${({ theme, $tone }) => css`
    background: ${theme.color[$tone] + '33'};
    border: 1px solid ${theme.color[$tone] + '4D'};
    color: ${theme.color[$tone] + 'E0'};
  `}
  & svg { width: 12px; height: 12px; }
`;

const PillRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.spacing[2]};
  margin-top: ${({ theme }) => theme.spacing[4]};
`;

const Content = styled.div`
  max-width: 48rem;
  margin: 0 auto;
  padding: ${({ theme }) => `${theme.spacing[6]} ${theme.spacing[4]}`};
`;

const Footer = styled.div`
  margin-top: ${({ theme }) => theme.spacing[8]};
  padding-top: ${({ theme }) => theme.spacing[6]};
  border-top: 1px solid ${({ theme }) => theme.color.border + '80'};
  text-align: center;

  & p { margin: 0; font-size: ${({ theme }) => theme.typography.fontSize.xs}; color: ${({ theme }) => theme.color.mutedForeground}; }
  & strong { color: ${({ theme }) => theme.color.foreground}; font-weight: 500; }
  & .smaller { font-size: 10px; color: ${({ theme }) => theme.color.mutedForeground + '99'}; margin-top: 4px; }
`;

const DocCard = styled.div<{ $tone: 'success' | 'info' | 'default' }>`
  border-radius: ${({ theme }) => theme.radii.lg};
  border: 1px solid;
  padding: ${({ theme }) => theme.spacing[4]};
  transition: background-color ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};
  ${({ theme, $tone }) => $tone === 'success' ? css`
    border-color: ${theme.color.success + '40'};
    background: ${theme.color.success + '0D'};
  ` : $tone === 'info' ? css`
    border-color: ${theme.color.info + '40'};
    background: ${theme.color.info + '0D'};
  ` : css`
    border-color: ${theme.color.border};
    background: ${theme.color.background};
  `}
`;

const DocIconBox = styled.div<{ $tone: 'success' | 'info' | 'muted' }>`
  width: 36px;
  height: 36px;
  border-radius: ${({ theme }) => theme.radii.md};
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  ${({ theme, $tone }) => $tone === 'success' ? css`
    background: ${theme.color.success + '20'};
    color: ${theme.color.success};
  ` : $tone === 'info' ? css`
    background: ${theme.color.info + '20'};
    color: ${theme.color.info};
  ` : css`
    background: ${theme.color.muted};
    color: ${theme.color.mutedForeground};
  `}
  & svg { width: 16px; height: 16px; }
`;

const spin = keyframes`from { transform: rotate(0deg); } to { transform: rotate(360deg); }`;

const UploadLabel = styled.label<{ $uploading: boolean; $dragging: boolean }>`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  padding: 6px 12px;
  border-radius: ${({ theme }) => theme.radii.md};
  border: 1px solid ${({ theme, $dragging }) => $dragging ? theme.color.primary : theme.color.border};
  background: ${({ theme, $dragging }) => $dragging ? theme.color.primary + '15' : theme.color.background};
  cursor: pointer;
  transition: all ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};
  flex-shrink: 0;
  ${({ $uploading }) => $uploading && css`opacity: 0.6; pointer-events: none;`}

  &:hover { background: ${({ theme }) => theme.color.muted}; border-color: ${({ theme }) => theme.color.primary + '66'}; }
  & svg { width: 14px; height: 14px; }
  & .spinning { animation: ${spin} 0.6s linear infinite; }
  & input { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0,0,0,0); white-space: nowrap; border: 0; }
`;

const Note = styled.div`
  display: flex;
  align-items: flex-start;
  gap: ${({ theme }) => theme.spacing[2]};
  border-radius: ${({ theme }) => theme.radii.lg};
  border: 1px solid ${({ theme }) => theme.color.warning + '40'};
  background: ${({ theme }) => theme.color.warning + '15'};
  padding: ${({ theme }) => `${theme.spacing[2]} ${theme.spacing[3]}`};
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  color: ${({ theme }) => theme.color.warning + 'D9'};
  & svg { width: 16px; height: 16px; color: ${({ theme }) => theme.color.warning}; flex-shrink: 0; margin-top: 2px; }
`;

const DeadlineRow = styled.div<{ $tone: 'destructive' | 'warning' | 'success' | 'default' }>`
  display: flex;
  align-items: flex-start;
  gap: ${({ theme }) => theme.spacing[3]};
  border-radius: ${({ theme }) => theme.radii.lg};
  border: 1px solid;
  padding: 14px;
  ${({ theme, $tone }) => $tone === 'destructive' ? css`
    border-color: ${theme.color.destructive + '40'};
    background: ${theme.color.destructive + '0D'};
  ` : $tone === 'warning' ? css`
    border-color: ${theme.color.warning + '40'};
    background: ${theme.color.warning + '0D'};
  ` : $tone === 'success' ? css`
    border-color: ${theme.color.success + '40'};
    background: ${theme.color.success + '08'};
  ` : css`
    border-color: ${theme.color.border};
    background: ${theme.color.background};
  `}
`;

const DeadlineIconBox = styled.div<{ $tone: 'destructive' | 'success' | 'primary' }>`
  width: 32px;
  height: 32px;
  border-radius: ${({ theme }) => theme.radii.md};
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  ${({ theme, $tone }) => css`
    background: ${theme.color[$tone] + '20'};
    color: ${theme.color[$tone]};
  `}
`;

const SmallChip = styled.span`
  font-size: 10px;
  padding: 1px 6px;
  border-radius: ${({ theme }) => theme.radii.sm};
  background: ${({ theme }) => theme.color.muted};
  color: ${({ theme }) => theme.color.mutedForeground};
`;

const CenterLoading = styled.div`
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  background: ${({ theme }) => theme.color.background};

  & .pad { display: flex; flex-direction: column; align-items: center; gap: 12px; text-align: center; }
  & .spinner {
    width: 48px;
    height: 48px;
    border-radius: 50%;
    border: 4px solid ${({ theme }) => theme.color.primary};
    border-top-color: transparent;
    animation: ${spin} 0.8s linear infinite;
  }
  & p { margin: 0; font-size: 14px; color: ${({ theme }) => theme.color.mutedForeground}; font-weight: 500; }
`;

const InvoiceCard = styled(Card)<{ $overdue: boolean }>`
  ${({ $overdue, theme }) => $overdue && css`border-color: ${theme.color.destructive + '4D'};`}
`;

/* ── DocumentUploadCard ─────────────────────────────────────────────── */

function DocumentUploadCard({ doc, clientId }: { doc: PortalDocument; clientId: string }) {
  const queryClient = useQueryClient();
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [done, setDone] = useState(false);

  const handleFile = async (file: File) => {
    if (!file) return;
    setUploading(true);
    const formData = new FormData();
    formData.append('file', file);
    formData.append('doc_id', doc.id);
    try {
      await api.upload(`/portal/${clientId}/documents/${doc.id}/upload`, formData);
      setDone(true);
      queryClient.invalidateQueries({ queryKey: ['portal-docs', clientId] });
    } catch { /* silent */ } finally { setUploading(false); }
  };

  const cardTone: 'success' | 'info' | 'default' = doc.status === 'approved' ? 'success' : doc.status === 'uploaded' ? 'info' : 'default';
  const iconTone: 'success' | 'info' | 'muted' = doc.status === 'approved' ? 'success' : doc.status === 'uploaded' ? 'info' : 'muted';

  return (
    <DocCard $tone={cardTone}>
      <Stack direction="row" align="start" gap={3}>
        <DocIconBox $tone={iconTone}><FileText /></DocIconBox>
        <div style={{ flex: 1, minWidth: 0 }}>
          <Stack direction="row" align="center" gap={2} wrap>
            <strong style={{ fontSize: 14 }}>{doc.name}</strong>
            {doc.status === 'approved' && <Badge tone="success" size="sm"><CheckCircle2 style={{ width: 12, height: 12 }} />Approved</Badge>}
            {doc.status === 'uploaded' && <Badge tone="info" size="sm"><Clock style={{ width: 12, height: 12 }} />Under Review</Badge>}
            {doc.status === 'pending' && <Badge tone="warning" size="sm"><AlertCircle style={{ width: 12, height: 12 }} />Required</Badge>}
          </Stack>
          {doc.notes && <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--ledgr-muted, #6b7280)' }}>{doc.notes}</p>}
          {doc.uploaded_at && <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--ledgr-muted)' }}>Uploaded {formatDate(doc.uploaded_at)}</p>}
        </div>

        {(doc.status === 'pending' || doc.status === 'uploaded') && !done && (
          <UploadLabel
            $uploading={uploading}
            $dragging={dragging}
            onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => { e.preventDefault(); setDragging(false); const f = e.dataTransfer.files[0]; if (f) handleFile(f); }}
          >
            {uploading ? <RefreshCw className="spinning" /> : done ? <CheckCircle2 style={{ color: 'var(--ledgr-success)' }} /> : <Upload />}
            {uploading ? 'Uploading…' : 'Upload'}
            <input
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,.xlsx,.csv"
              onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); }}
            />
          </UploadLabel>
        )}
        {done && <CheckCircle2 style={{ width: 20, height: 20, color: 'var(--ledgr-success)', flexShrink: 0, marginTop: 4 }} />}
      </Stack>
    </DocCard>
  );
}

/* ── Page ───────────────────────────────────────────────────────────── */

export function ClientPortalPage() {
  const { id: clientId } = useParams<{ id: string }>();

  const { data: info, isLoading: infoLoading, isError } = useQuery<PortalClient>({
    queryKey: ['portal-info', clientId],
    queryFn: () => api.get(`/portal/${clientId}/info`),
    retry: false,
  });

  const { data: documents = [], isLoading: docsLoading } = useQuery<PortalDocument[]>({
    queryKey: ['portal-docs', clientId],
    queryFn: () => api.get(`/portal/${clientId}/documents`),
    enabled: !!clientId,
  });

  const { data: invoices = [], isLoading: invLoading } = useQuery<PortalInvoice[]>({
    queryKey: ['portal-invoices', clientId],
    queryFn: () => api.get(`/portal/${clientId}/invoices`),
    enabled: !!clientId,
  });

  const { data: deadlines = [], isLoading: ddLoading } = useQuery<PortalDeadline[]>({
    queryKey: ['portal-deadlines', clientId],
    queryFn: () => api.get(`/portal/${clientId}/deadlines`),
    enabled: !!clientId,
  });

  if (infoLoading) {
    return (
      <CenterLoading>
        <div className="pad">
          <div className="spinner" aria-hidden="true" />
          <p>Loading your portal…</p>
        </div>
      </CenterLoading>
    );
  }

  if (isError || !info) {
    return (
      <CenterLoading>
        <EmptyState
          icon={<AlertCircle />}
          title="Portal Not Found"
          description="This portal link may have expired or the client ID is invalid. Please contact your CA for a fresh link."
        />
      </CenterLoading>
    );
  }

  const pendingDocs = documents.filter(d => d.status === 'pending').length;
  const unpaidAmount = invoices.filter(i => i.status !== 'paid').reduce((sum, i) => sum + i.amount, 0);
  const overdueDeadlines = deadlines.filter(d => d.status === 'overdue').length;

  return (
    <Page>
      <Header>
        <HeaderInner>
          <HeaderTop>
            <HeaderBadge><FileText /></HeaderBadge>
            <div>
              <HeaderEyebrow>{info.firm_name}</HeaderEyebrow>
              <HeaderTitle>{info.name}</HeaderTitle>
              <HeaderSub>{info.entity_type} · Client Portal</HeaderSub>
            </div>
          </HeaderTop>

          <PillRow>
            {pendingDocs > 0 && (
              <Pill $tone="warning"><Upload />{pendingDocs} document{pendingDocs > 1 ? 's' : ''} needed</Pill>
            )}
            {unpaidAmount > 0 && (
              <Pill $tone="destructive"><Receipt />{formatCurrency(unpaidAmount)} outstanding</Pill>
            )}
            {overdueDeadlines > 0 && (
              <Pill $tone="destructive"><AlertCircle />{overdueDeadlines} overdue filing{overdueDeadlines > 1 ? 's' : ''}</Pill>
            )}
            {pendingDocs === 0 && unpaidAmount === 0 && overdueDeadlines === 0 && (
              <Pill $tone="success"><CheckCircle2 />All clear — no action needed</Pill>
            )}
          </PillRow>
        </HeaderInner>
      </Header>

      <Content>
        <Tabs defaultValue="documents" variant="segmented">
          <TabsList>
            <TabsTrigger value="documents">
              <Upload style={{ width: 14, height: 14 }} />
              Documents
              {pendingDocs > 0 && <Badge tone="warning" size="sm">{pendingDocs}</Badge>}
            </TabsTrigger>
            <TabsTrigger value="invoices"><Receipt style={{ width: 14, height: 14 }} />Invoices</TabsTrigger>
            <TabsTrigger value="deadlines"><Calendar style={{ width: 14, height: 14 }} />Deadlines</TabsTrigger>
          </TabsList>

          <TabsContent value="documents">
            <Stack gap={3}>
              {docsLoading ? (
                <Stack gap={2}>{[1, 2, 3].map(i => <Skeleton key={i} height={64} />)}</Stack>
              ) : documents.length === 0 ? (
                <Card><EmptyState icon={<FileText />} title="No document requests" description="Your CA hasn't requested any documents yet." /></Card>
              ) : (
                <>
                  {pendingDocs > 0 && (
                    <Note><Info />Please upload the requested documents at your earliest convenience to avoid delays in filing.</Note>
                  )}
                  <Stack gap={2}>
                    {documents.map(doc => <DocumentUploadCard key={doc.id} doc={doc} clientId={clientId!} />)}
                  </Stack>
                </>
              )}
            </Stack>
          </TabsContent>

          <TabsContent value="invoices">
            <Stack gap={3}>
              {invLoading ? (
                <Stack gap={2}>{[1, 2].map(i => <Skeleton key={i} height={80} />)}</Stack>
              ) : invoices.length === 0 ? (
                <Card><EmptyState icon={<Receipt />} title="No invoices" description="You have no outstanding invoices." /></Card>
              ) : (
                <Stack gap={2}>
                  {invoices.map(inv => {
                    const days = daysUntil(inv.due_date);
                    const overdue = days < 0 && inv.status !== 'paid';
                    const statusTone: 'success' | 'info' | 'destructive' | 'warning' =
                      inv.status === 'paid'    ? 'success' :
                      inv.status === 'partial' ? 'info' :
                      overdue                  ? 'destructive' : 'warning';
                    return (
                      <InvoiceCard key={inv.id} $overdue={overdue}>
                        <Stack direction="row" justify="between" align="start" gap={3}>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <Stack direction="row" align="center" gap={2} wrap>
                              <strong style={{ fontSize: 14 }}>{inv.invoice_number}</strong>
                              <Badge tone={statusTone} size="sm">
                                {inv.status === 'paid' ? 'Paid' : inv.status === 'partial' ? 'Partial' : overdue ? 'Overdue' : 'Unpaid'}
                              </Badge>
                            </Stack>
                            {inv.description && <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--ledgr-muted, #6b7280)' }}>{inv.description}</p>}
                            <Stack direction="row" align="center" gap={3} style={{ marginTop: 4, fontSize: 12, color: 'var(--ledgr-muted)' }}>
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}>
                                <Calendar style={{ width: 12, height: 12 }} />Due {formatDate(inv.due_date)}
                              </span>
                              {overdue && <span style={{ color: 'var(--ledgr-destructive)', fontWeight: 500 }}>{Math.abs(days)}d overdue</span>}
                              {!overdue && days >= 0 && inv.status !== 'paid' && <span style={{ color: 'var(--ledgr-warning)' }}>Due in {days}d</span>}
                            </Stack>
                          </div>
                          <div style={{ textAlign: 'right', flexShrink: 0 }}>
                            <p style={{ margin: 0, fontSize: 16, fontWeight: 700, color: overdue ? 'var(--ledgr-destructive)' : 'inherit' }}>
                              {formatCurrency(inv.amount, inv.currency)}
                            </p>
                            {inv.status !== 'paid' && (
                              <p style={{ margin: '2px 0 0', fontSize: 10, color: 'var(--ledgr-muted)' }}>Contact your CA to pay</p>
                            )}
                          </div>
                        </Stack>
                      </InvoiceCard>
                    );
                  })}
                </Stack>
              )}
            </Stack>
          </TabsContent>

          <TabsContent value="deadlines">
            <Stack gap={3}>
              {ddLoading ? (
                <Stack gap={2}>{[1, 2, 3].map(i => <Skeleton key={i} height={64} />)}</Stack>
              ) : deadlines.length === 0 ? (
                <Card><EmptyState icon={<Calendar />} title="No upcoming deadlines" description="All your compliance filings are up to date." /></Card>
              ) : (
                <Stack gap={2}>
                  {deadlines.map(dl => {
                    const days = daysUntil(dl.due_date);
                    const rowTone: 'destructive' | 'warning' | 'success' | 'default' =
                      dl.status === 'overdue' ? 'destructive' :
                      dl.status === 'due'     ? 'warning' :
                      dl.status === 'filed'   ? 'success' : 'default';
                    const iconTone: 'destructive' | 'success' | 'primary' =
                      dl.status === 'overdue' ? 'destructive' :
                      dl.status === 'filed'   ? 'success' : 'primary';
                    const badgeTone: 'destructive' | 'warning' | 'info' | 'success' =
                      dl.status === 'overdue'  ? 'destructive' :
                      dl.status === 'due'      ? 'warning' :
                      dl.status === 'filed'    ? 'success' : 'info';
                    const label =
                      dl.status === 'overdue' ? `${Math.abs(days)}d overdue` :
                      dl.status === 'due'     ? 'Due today' :
                      dl.status === 'filed'   ? 'Filed' :
                      days === 1              ? 'Tomorrow' : `In ${days}d`;
                    return (
                      <DeadlineRow key={dl.id} $tone={rowTone}>
                        <DeadlineIconBox $tone={iconTone}>
                          {COMPLIANCE_ICONS[dl.compliance_type] || <Calendar />}
                        </DeadlineIconBox>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <Stack direction="row" align="center" gap={2} wrap>
                            <strong style={{ fontSize: 14 }}>{dl.title}</strong>
                            <Badge tone={badgeTone} size="sm">{label}</Badge>
                          </Stack>
                          <Stack direction="row" align="center" gap={3} style={{ marginTop: 2, fontSize: 12, color: 'var(--ledgr-muted)' }}>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}>
                              <Calendar style={{ width: 12, height: 12 }} />{formatDate(dl.due_date)}
                            </span>
                            <SmallChip>{dl.compliance_type}</SmallChip>
                          </Stack>
                          {dl.notes && <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--ledgr-muted)' }}>{dl.notes}</p>}
                        </div>
                      </DeadlineRow>
                    );
                  })}
                </Stack>
              )}
            </Stack>
          </TabsContent>
        </Tabs>

        <Footer>
          <p>This portal is provided by <strong>{info.firm_name}</strong>. For queries, please contact your CA directly.</p>
          <p className="smaller">Powered by Ledgr</p>
        </Footer>
      </Content>
    </Page>
  );
}
