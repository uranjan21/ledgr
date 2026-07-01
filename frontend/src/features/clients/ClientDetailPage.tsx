/**
 * ClientDetailPage — fully migrated to @ledgr/ui. No Tailwind, no shadcn.
 */
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import styled from 'styled-components';
import {
  Card, CardHeader, CardTitle,
  Badge, StatusBadge, Button, Input, Label, Select,
  Tabs, TabsList, TabsTrigger, TabsContent,
  Dialog, Tooltip, EmptyState, Skeleton, Stack, } from '@ledgr/ui';
import {
  Calendar as CalendarIcon, ListChecks, Receipt as ReceiptIcon, StickyNote, History,
  AlertTriangle, Building2, Edit, User as UserIcon, Mail, Phone, MapPin,
  FileText, Clock, Trash2, IndianRupee, CheckCircle2, Activity,
  TrendingUp, TrendingDown, Minus, Link as LinkIcon,
  KeyRound, Eye, EyeOff, Copy, Plus,
} from 'lucide-react';
import { api } from '@/api/client';
import { CLIENT_STATUS_EDIT_OPTIONS } from '@/lib/selectIcons';
import type { Client, ClientGroup, ClientCredential, ComplianceEvent, Task, Document as Doc, Note, TimelineEntry, Invoice } from '@/types';
import { useAuth } from '@/lib/auth';
import { ClientMessaging } from '@/features/communications/ClientMessaging';
import { GroupPicker, ITR_CATEGORY_LABEL } from '@/features/clients/ClientsPage';

/* ── Constants ──────────────────────────────────────────────────────── */

const CLIENT_TYPES: Record<string, string> = {
  individual: 'Individual', proprietorship: 'Proprietorship', partnership: 'Partnership',
  llp: 'LLP', pvt_ltd: 'Pvt Ltd', trust: 'Trust',
};

/* ── Layout ─────────────────────────────────────────────────────────── */

const Shell = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing[4]};
  padding: ${({ theme }) => theme.spacing[5]};

  @media (min-width: ${({ theme }) => theme.breakpoint.sm}) {
    padding: ${({ theme }) => theme.spacing[6]};
    gap: ${({ theme }) => theme.spacing[5]};
  }
`;

const Header = styled.div`
  display: flex;
  align-items: flex-start;
  gap: ${({ theme }) => theme.spacing[4]};
  flex-wrap: wrap;
`;

const HeaderIcon = styled.div`
  width: 40px;
  height: 40px;
  border-radius: ${({ theme }) => theme.radii.lg};
  background: ${({ theme }) => theme.color.primary + '15'};
  color: ${({ theme }) => theme.color.primary};
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  & svg { width: 20px; height: 20px; }
`;

const HeaderMain = styled.div`
  flex: 1;
  min-width: 220px;  /* forces action buttons to wrap below on narrow screens */
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing[1]};
`;

/* Mirrors @ledgr/ui PageHeader eyebrow — accent dash + uppercase label */
const Eyebrow = styled.span`
  display: inline-flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[2]};
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
  text-transform: uppercase;
  letter-spacing: ${({ theme }) => theme.typography.letterSpacing.wider};
  color: ${({ theme }) => theme.color.accent};

  &::before {
    content: '';
    width: 14px;
    height: 2px;
    background: ${({ theme }) => theme.color.accent};
    border-radius: 1px;
  }
`;

const Title = styled.h1`
  font-family: ${({ theme }) => theme.typography.fontFamily.serif};
  font-size: ${({ theme }) => theme.typography.fontSize['2xl']};
  font-weight: ${({ theme }) => theme.typography.fontWeight.bold};
  line-height: ${({ theme }) => theme.typography.lineHeight.tight};
  margin: 0;
`;

const Subtitle = styled.p`
  margin: 0;
  font-size: ${({ theme }) => theme.typography.fontSize.base};
  color: ${({ theme }) => theme.color.mutedForeground};
`;

const HealthChip = styled.span<{ $tone: 'success' | 'primary' | 'warning' | 'destructive' }>`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
  padding: 4px 10px;
  border-radius: ${({ theme }) => theme.radii.full};
  background: ${({ theme, $tone }) => ({
    success:     theme.color.success + '15',
    primary:     theme.color.primary + '15',
    warning:     theme.color.warning + '20',
    destructive: theme.color.destructive + '15',
  }[$tone])};
  color: ${({ theme, $tone }) => ({
    success:     theme.color.success,
    primary:     theme.color.primary,
    warning:     theme.color.warning,
    destructive: theme.color.destructive,
  }[$tone])};
  & svg { width: 12px; height: 12px; }
  & .denom { font-weight: 400; opacity: 0.7; }
`;

const TwoCol = styled.div`
  display: grid;
  grid-template-columns: 1fr;
  gap: ${({ theme }) => theme.spacing[4]};
  @media (min-width: ${({ theme }) => theme.breakpoint.md}) {
    grid-template-columns: 1fr 1fr;
  }
`;

const ThreeCol = styled.div`
  display: grid;
  grid-template-columns: 1fr;
  gap: ${({ theme }) => theme.spacing[4]};
  @media (min-width: ${({ theme }) => theme.breakpoint.md}) {
    grid-template-columns: 1fr 1fr;
  }
  @media (min-width: ${({ theme }) => theme.breakpoint.lg}) {
    grid-template-columns: 1fr 1fr 1fr;
  }
`;

/* Compact 4-cell horizontal stat strip */
const StatStrip = styled.div`
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  background: ${({ theme }) => theme.color.card};
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radii.lg};
  box-shadow: ${({ theme }) => theme.shadow.xs};
  overflow: hidden;

  @media (min-width: ${({ theme }) => theme.breakpoint.sm}) {
    grid-template-columns: repeat(4, 1fr);
  }
`;

const StatCell = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[3]};
  padding: ${({ theme }) => `${theme.spacing[3]} ${theme.spacing[4]}`};
  border-right: 1px solid ${({ theme }) => theme.color.border};
  border-bottom: 1px solid ${({ theme }) => theme.color.border};

  @media (min-width: ${({ theme }) => theme.breakpoint.sm}) {
    border-bottom: none;
    &:last-child { border-right: none; }
  }

  /* On mobile 2-col: bottom row has no bottom border */
  &:nth-child(n+3) { border-bottom: none; }
  /* On mobile 2-col: right column cells */
  &:nth-child(even) { border-right: none; }
  @media (min-width: ${({ theme }) => theme.breakpoint.sm}) {
    &:nth-child(even) { border-right: 1px solid ${({ theme }) => theme.color.border}; }
  }
`;

const StatIcon = styled.div<{ $tone: 'destructive' | 'warning' | 'success' | 'info' }>`
  width: 32px;
  height: 32px;
  border-radius: ${({ theme }) => theme.radii.md};
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  & svg { width: 15px; height: 15px; }
  ${({ theme, $tone }) => {
    const c = theme.color[$tone];
    return `background: ${c}18; color: ${c};`;
  }}
`;

const StatCellValue = styled.p`
  margin: 0;
  font-family: ${({ theme }) => theme.typography.fontFamily.serif};
  font-size: ${({ theme }) => theme.typography.fontSize.xl};
  font-weight: ${({ theme }) => theme.typography.fontWeight.bold};
  line-height: 1;
  font-variant-numeric: tabular-nums;
`;

const StatCellLabel = styled.p`
  margin: 2px 0 0;
  font-size: 11px;
  color: ${({ theme }) => theme.color.mutedForeground};
  white-space: nowrap;
`;

const InfoRow = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[2]};
  font-size: ${({ theme }) => theme.typography.fontSize.base};
  & svg { width: 14px; height: 14px; color: ${({ theme }) => theme.color.mutedForeground}; }
`;

const InfoLabel = styled.span`
  width: 80px;
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  color: ${({ theme }) => theme.color.mutedForeground};
`;

const Mono = styled.span`
  font-family: ${({ theme }) => theme.typography.fontFamily.mono};
  font-weight: ${({ theme }) => theme.typography.fontWeight.medium};
`;

const RowItem = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: ${({ theme }) => `${theme.spacing[2]} 0`};
  border-bottom: 1px solid ${({ theme }) => theme.color.border};
  gap: ${({ theme }) => theme.spacing[2]};

  &:last-child { border-bottom: none; }
`;

const RowMeta = styled.div`
  min-width: 0;
  flex: 1;
`;

const RowTitle = styled.p`
  margin: 0;
  font-size: ${({ theme }) => theme.typography.fontSize.base};
  font-weight: ${({ theme }) => theme.typography.fontWeight.medium};
  overflow: hidden;
  text-overflow: ellipsis;
  /* Wrap on mobile so long activity summaries aren't truncated; single-line on wider screens */
  white-space: nowrap;
  @media (max-width: 639px) {
    white-space: normal;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
  }
`;

const RowSub = styled.p`
  margin: 0;
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  color: ${({ theme }) => theme.color.mutedForeground};
`;

const BarTrack = styled.div`
  height: 8px;
  width: 100%;
  background: ${({ theme }) => theme.color.muted};
  border-radius: ${({ theme }) => theme.radii.full};
  overflow: hidden;
`;

const BarFill = styled.div<{ $pct: number; $tone: 'success' | 'primary' | 'warning' | 'destructive' }>`
  height: 100%;
  width: ${({ $pct }) => $pct}%;
  border-radius: ${({ theme }) => theme.radii.full};
  background: ${({ theme, $tone }) => ({
    success:     theme.color.success,
    primary:     theme.color.primary,
    warning:     theme.color.warning,
    destructive: theme.color.destructive,
  }[$tone])};
  transition: width ${({ theme }) => theme.motion.duration.slow} ${({ theme }) => theme.motion.easing.standard};
`;

const FactorGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: ${({ theme }) => theme.spacing[2]};

  @media (min-width: ${({ theme }) => theme.breakpoint.sm}) {
    grid-template-columns: repeat(4, 1fr);
  }
`;

const FactorCell = styled.div<{ $bad: boolean }>`
  border: 1px solid ${({ theme, $bad }) => $bad ? theme.color.destructive + '33' : theme.color.border};
  background: ${({ theme, $bad }) => $bad ? theme.color.destructive + '0A' : theme.color.muted + '30'};
  border-radius: ${({ theme }) => theme.radii.md};
  padding: ${({ theme }) => `${theme.spacing[2]} ${theme.spacing[3]}`};
`;

const Disclaimer = styled.p`
  margin: 0;
  text-align: center;
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  color: ${({ theme }) => theme.color.mutedForeground};
`;

const PendingBannerBase = styled.div<{ $tone: 'warning' | 'destructive' }>`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: ${({ theme }) => theme.spacing[3]};
  padding: ${({ theme }) => theme.spacing[3]} ${({ theme }) => theme.spacing[4]};
  background: ${({ theme, $tone }) => theme.color[$tone] + '15'};
  border: 1px solid ${({ theme, $tone }) => theme.color[$tone] + '4D'};
  border-radius: ${({ theme }) => theme.radii.lg};
  font-size: ${({ theme }) => theme.typography.fontSize.sm};

  & svg { width: 16px; height: 16px; color: ${({ theme, $tone }) => theme.color[$tone]}; flex-shrink: 0; }
`;

const FormGrid = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: ${({ theme }) => theme.spacing[4]};
`;

const FormFull = styled.div`
  grid-column: 1 / -1;
`;

/* ── Page ───────────────────────────────────────────────────────────── */

export function ClientDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { role } = useAuth();
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState('');
  const [portalCopied, setPortalCopied] = useState(false);

  const { data: client, isLoading } = useQuery<Client>({
    queryKey: ['client', id],
    queryFn: () => api.get(`/clients/${id}`),
  });
  const { data: groups = [] } = useQuery<ClientGroup[]>({
    queryKey: ['client-groups'],
    queryFn: () => api.get('/client-groups'),
  });
  const groupName = client?.group_id ? groups.find(g => g.id === client.group_id)?.name : undefined;
  const { data: events = [] } = useQuery<ComplianceEvent[]>({
    queryKey: ['compliance-events', id],
    queryFn: () => api.get(`/compliance/events?client_id=${id}`),
    enabled: !!id,
  });
  const { data: tasks = [] } = useQuery<Task[]>({
    queryKey: ['tasks', id],
    queryFn: () => api.get(`/tasks?client_id=${id}`),
    enabled: !!id,
  });
  const { data: docs = [] } = useQuery<Doc[]>({
    queryKey: ['documents', id],
    queryFn: () => api.get(`/documents?client_id=${id}`),
    enabled: !!id,
  });
  const { data: notes = [] } = useQuery<Note[]>({
    queryKey: ['notes', id],
    queryFn: () => api.get(`/notes?client_id=${id}`),
    enabled: !!id,
  });
  const { data: timeline = [] } = useQuery<TimelineEntry[]>({
    queryKey: ['timeline', id],
    queryFn: () => api.get(`/timeline?client_id=${id}`),
    enabled: !!id,
  });
  const { data: invoices = [] } = useQuery<Invoice[]>({
    queryKey: ['invoices', id],
    queryFn: () => api.get(`/invoices?client_id=${id}`),
    enabled: !!id,
  });

  if (isLoading) {
    return <Shell><Skeleton height={200} /></Shell>;
  }
  if (!client) {
    return (
      <Shell>
        <EmptyState icon={<AlertTriangle />} title="Client not found" description="This client may have been deleted." />
      </Shell>
    );
  }

  /* ── Health Score ─────────────────────────────────────────────────── */
  const overdueEvents = events.filter(e => e.status === 'overdue').length;
  const overdueTasks = tasks.filter(t => t.due_date && new Date(t.due_date) < new Date() && t.status !== 'done').length;
  const unpaidInvoices = invoices.filter(i => i.status !== 'paid' && i.due_on && new Date(i.due_on) < new Date()).length;

  let healthScore = 100;
  healthScore -= Math.min(overdueEvents * 8, 40);
  healthScore -= Math.min(overdueTasks * 5, 25);
  healthScore -= Math.min(unpaidInvoices * 10, 20);
  if (docs.length === 0) healthScore -= 5;
  if (timeline.length > 2) healthScore = Math.min(100, healthScore + 5);
  healthScore = Math.max(0, healthScore);

  const healthCfg =
    healthScore >= 80 ? { label: 'Excellent',       tone: 'success'     as const, Icon: TrendingUp }   :
    healthScore >= 60 ? { label: 'Good',            tone: 'primary'     as const, Icon: Minus }        :
    healthScore >= 40 ? { label: 'Needs Attention', tone: 'warning'     as const, Icon: TrendingDown } :
                        { label: 'At Risk',         tone: 'destructive' as const, Icon: TrendingDown };

  const portalLink = `${window.location.origin}/portal/${client.id}`;
  const copyPortalLink = () => {
    navigator.clipboard.writeText(portalLink).then(() => {
      setPortalCopied(true);
      setTimeout(() => setPortalCopied(false), 2000);
    });
  };

  return (
    <Shell>
      <Header>
        <HeaderIcon>{client.client_type === 'individual' ? <UserIcon /> : <Building2 />}</HeaderIcon>
        <HeaderMain>
          <Eyebrow>Client Profile</Eyebrow>
          <Stack direction="row" align="center" gap={3} wrap>
            <Title>{client.name}</Title>
            <Badge tone={client.status === 'active' ? 'success' : 'neutral'}>{client.status}</Badge>
            <HealthChip $tone={healthCfg.tone}>
              <healthCfg.Icon />
              Health {healthScore}<span className="denom">/ 100</span>
            </HealthChip>
          </Stack>
          <Subtitle>{CLIENT_TYPES[client.client_type]}{groupName && ` · ${groupName}`}</Subtitle>
        </HeaderMain>
        <Stack direction="row" gap={2} wrap style={{ flexShrink: 0 }}>
          <Tooltip content="Copy client portal link">
            <Button variant="outline" size="sm" onClick={copyPortalLink} startIcon={portalCopied ? <CheckCircle2 /> : <LinkIcon />}>
              {portalCopied ? 'Copied!' : 'Portal Link'}
            </Button>
          </Tooltip>
          <Button variant="outline" size="sm" startIcon={<Edit />} onClick={() => setEditOpen(true)}>Edit</Button>
          {role === 'owner' && (
            <Button variant="destructive" size="sm" startIcon={<Trash2 />} onClick={() => setDeleteOpen(true)}>Delete</Button>
          )}
        </Stack>
      </Header>

      {client.onboarding_status === 'pending_approval' && (
        <PendingApprovalBanner client={client} isOwner={role === 'owner'} />
      )}
      {client.onboarding_status === 'rejected' && (
        <PendingBannerBase $tone="destructive">
          <AlertTriangle />
          <span>This client's onboarding was rejected and is not active.</span>
        </PendingBannerBase>
      )}

      <Tabs defaultValue="overview" variant="underline">
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="compliance">
            Compliance
            {events.filter(e => e.status !== 'filed').length > 0 && (
              <Badge tone="warning" size="sm">{events.filter(e => e.status !== 'filed').length}</Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="tasks">Tasks ({tasks.filter(t => t.status !== 'done').length})</TabsTrigger>
          <TabsTrigger value="documents">Documents ({docs.length})</TabsTrigger>
          <TabsTrigger value="billing">
            Billing
            {invoices.filter(i => i.status !== 'paid').length > 0 && (
              <Badge tone="warning" size="sm">{invoices.filter(i => i.status !== 'paid').length}</Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="communication"><Mail style={{ width: 14, height: 14 }} />Messages</TabsTrigger>
          <TabsTrigger value="credentials"><KeyRound style={{ width: 14, height: 14 }} />Credentials</TabsTrigger>
          <TabsTrigger value="notes">Notes ({notes.length})</TabsTrigger>
          <TabsTrigger value="activity"><Activity style={{ width: 14, height: 14 }} />Activity</TabsTrigger>
        </TabsList>

        {/* ── Overview ── */}
        <TabsContent value="overview">
          <Stack gap={4}>
            {/* ── Compact stat strip ── */}
            <StatStrip>
              <StatCell>
                <StatIcon $tone={tasks.filter(t => t.status !== 'done').length > 0 ? 'warning' : 'success'}>
                  <ListChecks />
                </StatIcon>
                <div>
                  <StatCellValue>{tasks.filter(t => t.status !== 'done').length}</StatCellValue>
                  <StatCellLabel>Open tasks</StatCellLabel>
                </div>
              </StatCell>
              <StatCell>
                <StatIcon $tone={events.filter(e => e.status === 'overdue').length > 0 ? 'destructive' : 'success'}>
                  <AlertTriangle />
                </StatIcon>
                <div>
                  <StatCellValue>{events.filter(e => e.status === 'overdue').length}</StatCellValue>
                  <StatCellLabel>Overdue filings</StatCellLabel>
                </div>
              </StatCell>
              <StatCell>
                <StatIcon $tone="info"><FileText /></StatIcon>
                <div>
                  <StatCellValue>{docs.length}</StatCellValue>
                  <StatCellLabel>Documents</StatCellLabel>
                </div>
              </StatCell>
              <StatCell>
                <StatIcon $tone={invoices.filter(i => i.status !== 'paid').length > 0 ? 'warning' : 'success'}>
                  <ReceiptIcon />
                </StatIcon>
                <div>
                  <StatCellValue>{invoices.filter(i => i.status !== 'paid').length}</StatCellValue>
                  <StatCellLabel>Unpaid invoices</StatCellLabel>
                </div>
              </StatCell>
            </StatStrip>

            {/* ── Three-column: Contact | Compliance | Health Score ── */}
            <ThreeCol>
              {/* Contact Info */}
              <Card>
                <CardHeader><CardTitle style={{ fontSize: 14 }}>Contact & Identity</CardTitle></CardHeader>
                <Stack gap={2}>
                  {client.pan    && <InfoRow><InfoLabel>PAN</InfoLabel><Mono>{client.pan}</Mono></InfoRow>}
                  {client.gstin  && <InfoRow><InfoLabel>GSTIN</InfoLabel><Mono>{client.gstin}</Mono></InfoRow>}
                  {client.cin    && <InfoRow><InfoLabel>CIN</InfoLabel><Mono>{client.cin}</Mono></InfoRow>}
                  {(client.mobile || client.phone) && (
                    <InfoRow>
                      <Phone />
                      <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis' }}>{client.mobile || client.phone}</span>
                      {client.mobile && <Badge tone="success" size="sm">WA</Badge>}
                    </InfoRow>
                  )}
                  {client.email && (
                    <InfoRow>
                      <Mail />
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0 }}>{client.email}</span>
                    </InfoRow>
                  )}
                  {client.address && (
                    <InfoRow style={{ alignItems: 'flex-start' }}>
                      <MapPin style={{ marginTop: 2 }} />
                      <span style={{ flex: 1, fontSize: 13 }}>{client.address}</span>
                    </InfoRow>
                  )}
                  {!client.pan && !client.gstin && !client.email && !client.mobile && !client.phone && (
                    <RowSub>No contact details recorded.</RowSub>
                  )}
                </Stack>
              </Card>

              {/* Compliance Profile */}
              <Card>
                <CardHeader><CardTitle style={{ fontSize: 14 }}>Compliance Profile</CardTitle></CardHeader>
                {client.compliance_profile ? (
                  <Stack gap={3}>
                    <Stack direction="row" gap={1} wrap>
                      {client.compliance_profile.gst_applicable && (
                        <Badge tone="neutral" outline size="sm">
                          GST{client.gst_frequency ? ` · ${client.gst_frequency}` : ''}{client.compliance_profile.gst_scheme ? ` · ${client.compliance_profile.gst_scheme}` : ''}
                        </Badge>
                      )}
                      {client.compliance_profile.tds_applicable  && <Badge tone="neutral" outline size="sm">TDS</Badge>}
                      {client.compliance_profile.itr_type        && <Badge tone="neutral" outline size="sm">{ITR_CATEGORY_LABEL[client.compliance_profile.itr_type] ?? client.compliance_profile.itr_type}</Badge>}
                      {client.compliance_profile.roc_applicable  && <Badge tone="neutral" outline size="sm">ROC / MCA</Badge>}
                      {client.compliance_profile.audit_applicable && <Badge tone="neutral" outline size="sm">Audit</Badge>}
                    </Stack>
                    {client.onboarded_on && (
                      <InfoRow>
                        <InfoLabel>Onboarded</InfoLabel>
                        <span style={{ fontSize: 13 }}>{new Date(client.onboarded_on).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                      </InfoRow>
                    )}
                    {client.priority !== 'normal' && (
                      <InfoRow>
                        <InfoLabel>Priority</InfoLabel>
                        <Badge tone={client.priority === 'high' ? 'destructive' : client.priority === 'low' ? 'neutral' : 'warning'} size="sm">{client.priority}</Badge>
                      </InfoRow>
                    )}
                    {client.compliance_profile.notes && (
                      <RowSub style={{ borderTop: '1px solid var(--ledgr-border)', paddingTop: 8 }}>
                        {client.compliance_profile.notes}
                      </RowSub>
                    )}
                  </Stack>
                ) : (
                  <RowSub>No compliance profile set. Edit client to configure.</RowSub>
                )}
              </Card>

              {/* Health Score */}
              <Card>
                <CardHeader>
                  <Stack direction="row" align="center" justify="between" style={{ width: '100%' }}>
                    <CardTitle style={{ fontSize: 14 }}>Health Score</CardTitle>
                    <HealthChip $tone={healthCfg.tone}>
                      <healthCfg.Icon />
                      {healthScore}<span className="denom">/100</span>
                    </HealthChip>
                  </Stack>
                </CardHeader>
                <Stack gap={3}>
                  <BarTrack><BarFill $pct={healthScore} $tone={healthCfg.tone} /></BarTrack>
                  <FactorGrid>
                    {[
                      { label: 'Overdue Filings',   value: overdueEvents,  bad: overdueEvents > 0,  impact: `-${Math.min(overdueEvents * 8, 40)}` },
                      { label: 'Overdue Tasks',      value: overdueTasks,   bad: overdueTasks > 0,   impact: `-${Math.min(overdueTasks * 5, 25)}` },
                      { label: 'Unpaid Invoices',    value: unpaidInvoices, bad: unpaidInvoices > 0, impact: `-${Math.min(unpaidInvoices * 10, 20)}` },
                      { label: 'Docs on File',       value: docs.length,    bad: docs.length === 0,  impact: docs.length > 0 ? '✓' : '-5' },
                    ].map(f => (
                      <FactorCell key={f.label} $bad={f.bad}>
                        <RowSub style={{ fontSize: 10 }}>{f.label}</RowSub>
                        <strong style={{ fontSize: 14, color: f.bad ? 'var(--ledgr-destructive)' : 'var(--ledgr-success)' }}>{f.value}</strong>
                        {f.bad && f.value > 0 && <p style={{ margin: 0, fontSize: 10, color: 'var(--ledgr-destructive)' }}>{f.impact} pts</p>}
                      </FactorCell>
                    ))}
                  </FactorGrid>
                </Stack>
              </Card>
            </ThreeCol>

            {/* ── Recent Activity (only when populated) ── */}
            {timeline.length > 0 && (
              <Card>
                <CardHeader><CardTitle style={{ fontSize: 14 }}>Recent Activity</CardTitle></CardHeader>
                <TwoCol style={{ gap: 0 }}>
                  {timeline.slice(0, 6).map(t => (
                    <Stack key={t.id} direction="row" align="start" gap={3} style={{ padding: '8px 4px', borderBottom: '1px solid var(--ledgr-border)' }}>
                      <Clock style={{ width: 13, height: 13, color: 'var(--ledgr-muted-foreground)', marginTop: 3, flexShrink: 0 }} />
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <RowTitle style={{ fontWeight: 400, fontSize: 13 }}>{t.summary}</RowTitle>
                        <RowSub>{new Date(t.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</RowSub>
                      </div>
                    </Stack>
                  ))}
                </TwoCol>
              </Card>
            )}
          </Stack>
        </TabsContent>

        <TabsContent value="compliance">
          <Card>
            {events.length === 0 ? (
              <EmptyState icon={<CalendarIcon />} title="No compliance events" description="Generate deadlines from the Compliance page to populate this client's calendar." />
            ) : (
              <Stack gap={0}>
                {events.map((e) => (
                  <RowItem key={e.id}>
                    <RowMeta>
                      <RowTitle>{e.title}</RowTitle>
                      <RowSub>Due: {e.due_date}{e.filed_on ? ` · Filed: ${e.filed_on}` : ''}</RowSub>
                    </RowMeta>
                    <StatusBadge status={e.status} size="sm" />
                  </RowItem>
                ))}
              </Stack>
            )}
          </Card>
        </TabsContent>

        <TabsContent value="tasks">
          <Card>
            {tasks.length === 0 ? (
              <EmptyState icon={<ListChecks />} title="No tasks linked" description="Tasks created for this client will show up here." />
            ) : (
              <Stack gap={0}>
                {tasks.map((t) => (
                  <RowItem key={t.id}>
                    <RowMeta>
                      <RowTitle>{t.title}</RowTitle>
                      <RowSub>
                        {t.due_date ? `Due: ${t.due_date}` : 'No due date'} · {t.priority}
                      </RowSub>
                    </RowMeta>
                    <StatusBadge status={t.status} size="sm" />
                  </RowItem>
                ))}
              </Stack>
            )}
          </Card>
        </TabsContent>

        <TabsContent value="documents">
          <Card>
            {docs.length === 0 ? (
              <EmptyState
                icon={<FileText />}
                title="No documents yet"
                description="Upload from the Documents page; files tagged to this client will appear here."
                action={<Button variant="outline" size="sm" onClick={() => navigate('/documents')}>Go to Documents</Button>}
              />
            ) : (
              <Stack gap={0}>
                <Stack direction="row" justify="end" style={{ padding: '8px 0' }}>
                  <Button variant="outline" size="sm" startIcon={<FileText style={{ width: 13, height: 13 }} />} onClick={() => navigate('/documents')}>
                    View in Documents
                  </Button>
                </Stack>
                {docs.map((d) => (
                  <RowItem key={d.id}>
                    <Stack direction="row" align="center" gap={2} style={{ flex: 1, minWidth: 0 }}>
                      <FileText style={{ width: 16, height: 16, color: 'var(--ledgr-muted-foreground)', flexShrink: 0 }} />
                      <RowMeta>
                        <RowTitle>{d.filename}</RowTitle>
                        <RowSub>{d.doc_class ? d.doc_class.replace(/_/g, ' ') : 'Unclassified'}</RowSub>
                      </RowMeta>
                    </Stack>
                    <Stack direction="row" align="center" gap={2}>
                      {d.ai_analyzed_at && <Badge tone="success" size="sm">AI</Badge>}
                      <RowSub>{new Date(d.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</RowSub>
                    </Stack>
                  </RowItem>
                ))}
              </Stack>
            )}
          </Card>
        </TabsContent>

        <TabsContent value="billing">
          <Card>
            {invoices.length === 0 ? (
              <EmptyState icon={<ReceiptIcon />} title="No invoices yet" description="Invoices raised against this client will appear here." />
            ) : (
              <Stack gap={0}>
                {invoices.map((inv) => (
                  <RowItem key={inv.id}>
                    <RowMeta>
                      <Stack direction="row" align="center" gap={2}>
                        <IndianRupee style={{ width: 14, height: 14, color: 'var(--ledgr-muted-foreground)' }} />
                        <RowTitle>Invoice #{inv.number}</RowTitle>
                      </Stack>
                      <RowSub>
                        ₹{inv.total.toLocaleString()} · {inv.issued_on ? `Issued: ${inv.issued_on}` : 'Draft'}
                        {inv.due_on ? ` · Due: ${inv.due_on}` : ''}
                      </RowSub>
                    </RowMeta>
                    <StatusBadge status={inv.status} size="sm" />
                  </RowItem>
                ))}
                <div style={{ paddingTop: 12, display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <Stack direction="row" justify="between"><RowSub>Total invoiced</RowSub><strong>₹{invoices.reduce((s, i) => s + i.total, 0).toLocaleString()}</strong></Stack>
                  <Stack direction="row" justify="between"><RowSub>Collected</RowSub><strong style={{ color: 'var(--ledgr-success)' }}>₹{invoices.filter(i => i.status === 'paid').reduce((s, i) => s + i.total, 0).toLocaleString()}</strong></Stack>
                  <Stack direction="row" justify="between"><RowSub>Outstanding</RowSub><strong style={{ color: 'var(--ledgr-warning)' }}>₹{invoices.filter(i => i.status !== 'paid').reduce((s, i) => s + i.total, 0).toLocaleString()}</strong></Stack>
                </div>
              </Stack>
            )}
          </Card>
        </TabsContent>

        <TabsContent value="communication">
          <ClientMessaging clientId={client.id} clientName={client.name} />
        </TabsContent>

        <TabsContent value="credentials">
          <CredentialsTab clientId={client.id} />
        </TabsContent>

        <TabsContent value="notes">
          <Card>
            {notes.length === 0 ? (
              <EmptyState icon={<StickyNote />} title="No notes yet" description="Use notes to capture conversations, decisions, or internal context for this client." />
            ) : (
              <Stack gap={3}>
                {notes.map((n) => (
                  <div key={n.id} style={{ padding: '8px 0', borderBottom: '1px solid var(--ledgr-border)' }}>
                    <p style={{ margin: 0, fontSize: 14, whiteSpace: 'pre-wrap' }}>{n.body}</p>
                    <RowSub style={{ marginTop: 4 }}>{new Date(n.created_at).toLocaleString()}</RowSub>
                  </div>
                ))}
              </Stack>
            )}
          </Card>
        </TabsContent>

        <TabsContent value="activity">
          <Card>
            {timeline.length === 0 ? (
              <EmptyState icon={<History />} title="No activity yet" description="Status changes, uploads, and communications will appear here as a timeline." />
            ) : (
              <Stack gap={3}>
                {timeline.map((t) => (
                  <Stack key={t.id} direction="row" align="start" gap={3} style={{ padding: '8px 0', borderBottom: '1px solid var(--ledgr-border)' }}>
                    <Clock style={{ width: 16, height: 16, color: 'var(--ledgr-muted-foreground)', marginTop: 2, flexShrink: 0 }} />
                    <div>
                      <p style={{ margin: 0, fontSize: 14 }}>{t.summary}</p>
                      <RowSub>{new Date(t.created_at).toLocaleString('en-IN')} · {t.entry_type}</RowSub>
                    </div>
                  </Stack>
                ))}
              </Stack>
            )}
          </Card>
        </TabsContent>
      </Tabs>

      <Disclaimer>Due dates are indicative. Always verify against official GST/MCA/Income-Tax portals.</Disclaimer>

      <EditClientDialog client={client} open={editOpen} onClose={() => setEditOpen(false)} />
      <DeleteClientDialog
        client={client}
        open={deleteOpen}
        confirm={deleteConfirm}
        onConfirmChange={setDeleteConfirm}
        onClose={() => { setDeleteOpen(false); setDeleteConfirm(''); }}
        onDeleted={() => {
          queryClient.invalidateQueries({ queryKey: ['clients'] });
          navigate('/clients');
        }}
      />
    </Shell>
  );
}

/* ── Edit Client Dialog ─────────────────────────────────────────────── */

function PendingApprovalBanner({ client, isOwner }: { client: Client; isOwner: boolean }) {
  const queryClient = useQueryClient();
  const [reviewing, setReviewing] = useState(false);
  const [billing, setBilling] = useState({ billing_amount: '', billing_frequency: 'monthly' });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['client', client.id] });
    queryClient.invalidateQueries({ queryKey: ['clients'] });
  };

  const approve = useMutation({
    mutationFn: () => api.post(`/clients/${client.id}/approve`, {
      billing_amount: billing.billing_amount ? parseFloat(billing.billing_amount) : null,
      billing_frequency: billing.billing_amount ? billing.billing_frequency : null,
    }),
    onSuccess: () => { invalidate(); setReviewing(false); },
  });
  const reject = useMutation({
    mutationFn: () => api.post(`/clients/${client.id}/reject`, {}),
    onSuccess: invalidate,
  });

  return (
    <PendingBannerBase $tone="warning">
      <Stack direction="row" align="center" gap={2} style={{ flex: 1 }}>
        <AlertTriangle />
        <span>
          {isOwner
            ? 'This client was onboarded by staff and needs your approval before billing/filing go live.'
            : 'Awaiting Admin approval before billing and filing can begin.'}
        </span>
      </Stack>
      {isOwner && !reviewing && (
        <Stack direction="row" gap={2}>
          <Button size="sm" variant="outline" onClick={() => reject.mutate()} loading={reject.isPending}>Reject</Button>
          <Button size="sm" onClick={() => setReviewing(true)}>Approve</Button>
        </Stack>
      )}
      {isOwner && reviewing && (
        <Stack direction="row" align="center" gap={2}>
          <Input type="number" min="0" placeholder="Fee ₹" value={billing.billing_amount} onChange={(e) => setBilling({ ...billing, billing_amount: e.target.value })} style={{ width: 100 }} />
          <Select
            value={billing.billing_frequency}
            onChange={(v) => setBilling({ ...billing, billing_frequency: v })}
            options={[{ value: 'monthly', label: 'Monthly' }, { value: 'quarterly', label: 'Quarterly' }, { value: 'annually', label: 'Annually' }]}
          />
          <Button size="sm" variant="outline" onClick={() => setReviewing(false)}>Cancel</Button>
          <Button size="sm" loading={approve.isPending} onClick={() => approve.mutate()}>Confirm</Button>
        </Stack>
      )}
    </PendingBannerBase>
  );
}

function EditClientDialog({ client, open, onClose }: { client: Client; open: boolean; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    name: client.name,
    client_type: client.client_type,
    pan: client.pan || '',
    gstin: client.gstin || '',
    cin: client.cin || '',
    email: client.email || '',
    phone: client.phone || '',
    address: client.address || '',
    status: client.status,
    group_id: client.group_id || '',
  });

  useEffect(() => {
    if (open) {
      setForm({
        name: client.name,
        client_type: client.client_type,
        pan: client.pan || '',
        gstin: client.gstin || '',
        cin: client.cin || '',
        email: client.email || '',
        phone: client.phone || '',
        address: client.address || '',
        status: client.status,
        group_id: client.group_id || '',
      });
    }
  }, [client, open]);

  const update = useMutation({
    mutationFn: () => api.patch(`/clients/${client.id}`, {
      ...form,
      pan: form.pan || null,
      gstin: form.gstin || null,
      cin: form.cin || null,
      email: form.email || null,
      phone: form.phone || null,
      address: form.address || null,
      group_id: form.group_id || null,
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['client', client.id] });
      queryClient.invalidateQueries({ queryKey: ['clients'] });
      onClose();
    },
  });

  return (
    <Dialog open={open} onOpenChange={onClose} title="Edit Client Details" description="Update the permanent client profile. History and linked work are preserved." size="md">
      <form onSubmit={(e) => { e.preventDefault(); update.mutate(); }}>
        <Stack gap={4}>
          <FormGrid>
            <FormFull><Stack gap={1}><Label>Name</Label><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></Stack></FormFull>
            <Stack gap={1}>
              <Label>Type</Label>
              <Select value={form.client_type} onChange={(v) => setForm({ ...form, client_type: v })} options={Object.entries(CLIENT_TYPES).map(([k, v]) => ({ value: k, label: v }))} />
            </Stack>
            <Stack gap={1}>
              <Label>Status</Label>
              <Select value={form.status} onChange={(v) => setForm({ ...form, status: v })} options={CLIENT_STATUS_EDIT_OPTIONS} />
            </Stack>
            <Stack gap={1}><Label>PAN</Label><Input value={form.pan} onChange={(e) => setForm({ ...form, pan: e.target.value })} maxLength={10} /></Stack>
            <Stack gap={1}><Label>GSTIN</Label><Input value={form.gstin} onChange={(e) => setForm({ ...form, gstin: e.target.value })} maxLength={15} /></Stack>
            <Stack gap={1}><Label>CIN/LLPIN</Label><Input value={form.cin} onChange={(e) => setForm({ ...form, cin: e.target.value })} /></Stack>
            <Stack gap={1}><Label>Phone</Label><Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></Stack>
            <Stack gap={1}>
              <Label>Group</Label>
              <GroupPicker value={form.group_id} onChange={(v) => setForm({ ...form, group_id: v })} />
            </Stack>
            <FormFull><Stack gap={1}><Label>Email</Label><Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Stack></FormFull>
            <FormFull><Stack gap={1}><Label>Address</Label><Input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></Stack></FormFull>
          </FormGrid>
          {update.isError && <RowSub style={{ color: 'var(--ledgr-destructive)' }}>{update.error instanceof Error ? update.error.message : 'Could not update client'}</RowSub>}
          <Stack direction="row" justify="end" gap={2}>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" loading={update.isPending}>Save Changes</Button>
          </Stack>
        </Stack>
      </form>
    </Dialog>
  );
}

/* ── Delete Client Dialog ───────────────────────────────────────────── */

function DeleteClientDialog({
  client, open, confirm, onConfirmChange, onClose, onDeleted,
}: {
  client: Client; open: boolean; confirm: string;
  onConfirmChange: (value: string) => void; onClose: () => void; onDeleted: () => void;
}) {
  const hardDelete = useMutation({
    mutationFn: () => api.post(`/settings/clients/${client.id}/delete`, { client_name_confirm: confirm }),
    onSuccess: onDeleted,
  });

  return (
    <Dialog
      open={open}
      onOpenChange={onClose}
      title={<span style={{ color: 'var(--ledgr-destructive)', display: 'inline-flex', alignItems: 'center', gap: 8 }}><AlertTriangle style={{ width: 18, height: 18 }} />Permanently Delete Client</span>}
      description={`This permanently deletes all records for ${client.name}: documents, tasks, deadlines, invoices, notes, and history. This cannot be undone.`}
      size="md"
    >
      <Stack gap={4}>
        <Stack gap={1}>
          <Label>Type the client name to confirm: <strong>{client.name}</strong></Label>
          <Input value={confirm} onChange={(e) => onConfirmChange(e.target.value)} />
        </Stack>
        {hardDelete.isError && <RowSub style={{ color: 'var(--ledgr-destructive)' }}>{hardDelete.error instanceof Error ? hardDelete.error.message : 'Could not delete client'}</RowSub>}
        <Stack direction="row" justify="end" gap={2}>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button
            variant="destructive"
            disabled={confirm.toLowerCase() !== client.name.toLowerCase()}
            loading={hardDelete.isPending}
            onClick={() => hardDelete.mutate()}
          >
            Permanently Delete
          </Button>
        </Stack>
      </Stack>
    </Dialog>
  );
}

/* ── Credentials Tab (secure portal logins) ─────────────────────────── */

const CredentialRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: ${({ theme }) => theme.spacing[3]};
  padding: ${({ theme }) => theme.spacing[3]} 0;
  border-bottom: 1px solid ${({ theme }) => theme.color.border};
  &:last-child { border-bottom: none; }
`;

function CredentialsTab({ clientId }: { clientId: string }) {
  const queryClient = useQueryClient();
  const [showAdd, setShowAdd] = useState(false);
  const [revealed, setRevealed] = useState<Record<string, string | null>>({});

  const { data: credentials = [], isLoading } = useQuery<ClientCredential[]>({
    queryKey: ['client-credentials', clientId],
    queryFn: () => api.get(`/clients/${clientId}/credentials`),
  });

  const reveal = useMutation({
    mutationFn: (id: string) => api.post<{ password: string | null }>(`/client-credentials/${id}/reveal`, {}),
    onSuccess: (res, id) => setRevealed(r => ({ ...r, [id]: res.password })),
  });

  const remove = useMutation({
    mutationFn: (id: string) => api.delete(`/client-credentials/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['client-credentials', clientId] }),
  });

  const copy = async (id: string) => {
    let password = revealed[id];
    if (password === undefined) {
      const res = await reveal.mutateAsync(id);
      password = res.password;
    }
    if (password) await navigator.clipboard.writeText(password);
  };

  return (
    <Card>
      <CardHeader>
        <Stack direction="row" justify="between" align="center">
          <CardTitle style={{ fontSize: 14 }}>Portal Credentials</CardTitle>
          <Button size="sm" startIcon={<Plus />} onClick={() => setShowAdd(true)}>Add Credential</Button>
        </Stack>
      </CardHeader>
      {isLoading ? (
        <Skeleton height={80} />
      ) : credentials.length === 0 ? (
        <EmptyState
          icon={<KeyRound />}
          title="No credentials stored"
          description="Securely store GST portal, e-filing, MCA, or other login details for this client. Passwords are encrypted at rest."
          action={<Button startIcon={<Plus />} onClick={() => setShowAdd(true)}>Add Credential</Button>}
        />
      ) : (
        <Stack gap={0}>
          {credentials.map(cred => (
            <CredentialRow key={cred.id}>
              <div style={{ minWidth: 0 }}>
                <p style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>{cred.label}</p>
                <RowSub>
                  {cred.username || '—'}
                  {cred.has_password && (
                    <> · {revealed[cred.id] !== undefined ? (revealed[cred.id] || '(no password)') : '••••••••'}</>
                  )}
                </RowSub>
                {cred.notes && <RowSub>{cred.notes}</RowSub>}
              </div>
              <Stack direction="row" gap={1} align="center" style={{ flexShrink: 0 }}>
                {cred.has_password && (
                  <>
                    <Tooltip content={revealed[cred.id] !== undefined ? 'Hide password' : 'Reveal password'}>
                      <Button
                        variant="outline" size="sm"
                        onClick={() => revealed[cred.id] !== undefined
                          ? setRevealed(r => { const { [cred.id]: _drop, ...rest } = r; return rest; })
                          : reveal.mutate(cred.id)}
                      >
                        {revealed[cred.id] !== undefined ? <EyeOff /> : <Eye />}
                      </Button>
                    </Tooltip>
                    <Tooltip content="Copy password">
                      <Button variant="outline" size="sm" onClick={() => copy(cred.id)}><Copy /></Button>
                    </Tooltip>
                  </>
                )}
                <Button variant="destructive" size="sm" onClick={() => remove.mutate(cred.id)}><Trash2 /></Button>
              </Stack>
            </CredentialRow>
          ))}
        </Stack>
      )}
      <CredentialFormDialog clientId={clientId} open={showAdd} onClose={() => setShowAdd(false)} />
    </Card>
  );
}

function CredentialFormDialog({ clientId, open, onClose }: { clientId: string; open: boolean; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({ label: '', username: '', password: '', notes: '' });

  useEffect(() => {
    if (open) setForm({ label: '', username: '', password: '', notes: '' });
  }, [open]);

  const create = useMutation({
    mutationFn: () => api.post(`/clients/${clientId}/credentials`, {
      label: form.label,
      username: form.username || null,
      password: form.password || null,
      notes: form.notes || null,
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['client-credentials', clientId] });
      onClose();
    },
  });

  return (
    <Dialog open={open} onOpenChange={onClose} title="Add Portal Credential" description="Stored encrypted at rest. Only revealed on demand." size="md">
      <form onSubmit={(e) => { e.preventDefault(); create.mutate(); }}>
        <Stack gap={4}>
          <Stack gap={1}>
            <Label required>Label</Label>
            <Input
              autoFocus
              value={form.label}
              onChange={(e) => setForm({ ...form, label: e.target.value })}
              placeholder="e.g. GST Portal, Income Tax e-Filing, MCA, TRACES"
              required
            />
          </Stack>
          <FormGrid>
            <Stack gap={1}><Label>Username / User ID</Label><Input value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} /></Stack>
            <Stack gap={1}><Label>Password</Label><Input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></Stack>
          </FormGrid>
          <Stack gap={1}><Label>Notes</Label><Input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Optional — security questions, PIN, etc." /></Stack>
          {create.isError && <RowSub style={{ color: 'var(--ledgr-destructive)' }}>{create.error instanceof Error ? create.error.message : 'Could not save credential'}</RowSub>}
          <Stack direction="row" justify="end" gap={2}>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" loading={create.isPending} disabled={!form.label.trim()}>Save Credential</Button>
          </Stack>
        </Stack>
      </form>
    </Dialog>
  );
}
