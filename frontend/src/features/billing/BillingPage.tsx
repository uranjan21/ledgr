/**
 * BillingPage — fully migrated to @ledgr/ui. No Tailwind, no shadcn.
 */
import React, { useState, useMemo, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import styled from 'styled-components';
import {
  Card,
  Button,
  Input,
  Label,
  Select,
  Tabs, TabsList, TabsTrigger, TabsContent,
  Dialog,
  Tooltip,
  DropdownMenu, DropdownMenuTrigger, DropdownMenuContent,
  DropdownMenuItem, DropdownMenuSeparator,
  PageHeader, EmptyState, Skeleton, Stack, Badge,
  ConfirmDialog, DatePicker,
  toast,
} from '@ledgr/ui';
import {
  Plus, FileText, RefreshCw, Zap, ToggleLeft, ToggleRight, Trash2,
  TrendingUp, Send, CheckCircle2, Clock, ArrowUpDown,
  Calendar, AlertCircle, CircleDollarSign, ReceiptText, Repeat, Eye,
  MoreHorizontal, CreditCard, Ban, Download, MessageSquare,
  Search, ChevronDown, ChevronRight, Pencil, IndianRupee,
  XCircle, ShieldCheck as ShieldCheckIcon, ThumbsUp, ThumbsDown,
} from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { api } from '@/api/client';
import { openWhatsApp, daysUntil } from '@/lib/format';
import { PaymentRecoveryDialog } from '@/features/agents/PaymentRecoveryDialog';
import { INVOICE_STATUS_OPTIONS, BILLING_FREQ_OPTIONS } from '@/lib/selectIcons';
import { CmdBar, ToolbarSpacer, SearchField, FilterMenu } from '@/components/Toolbar';
import { CollapsibleMobileCard, CardField, CardActions, hideBelowSm } from '@/components/MobileCard';
import {
  MDShell, MDLeft, MDLeftTop, MDLeftTitle, MDSearchWrap, MDList, MDRow, MDAvatar,
  MDRowInfo, MDRowName, MDRowMeta, MDRowBadge, MDRight, MDRightHeader, MDRightTitle,
  MDStatRow, MDStatPill, MDRightBody, MDGroup, MDGroupHeader, MDItemRow, MDEmptyRight,
} from '@/components/MasterDetail';
import type { Invoice, Client, Firm, RecurringBilling } from '@/types';
import { InvoiceReceipt } from './InvoiceReceipt';

/* ── Constants ──────────────────────────────────────────────────────── */

type SortField = 'date' | 'amount' | 'status' | 'client';
type SortDir = 'asc' | 'desc';

const STATUS_TONE: Record<string, 'neutral' | 'info' | 'success' | 'destructive' | 'warning' | 'primary'> = {
  draft: 'neutral', pending_approval: 'warning', approved: 'primary', rejected: 'destructive',
  sent: 'info', paid: 'success', overdue: 'destructive',
};

const STATUS_ICONS: Record<string, React.ElementType> = {
  draft: FileText, pending_approval: Clock, approved: ShieldCheckIcon, rejected: XCircle,
  sent: Send, paid: CheckCircle2, overdue: AlertCircle,
};

const FREQ_TONE: Record<string, 'info' | 'primary' | 'warning'> = {
  monthly: 'info', quarterly: 'primary', annually: 'warning',
};

/* ── Layout ─────────────────────────────────────────────────────────── */

const Shell = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing[5]};
  padding: ${({ theme }) => theme.spacing[5]};

  @media (min-width: ${({ theme }) => theme.breakpoint.sm}) {
    padding: ${({ theme }) => theme.spacing[6]};
    gap: ${({ theme }) => theme.spacing[6]};
  }
`;

/* ── KPI strip (joined cells — matches Deadlines / Filing) ───────────── */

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
  &:last-child { border-right: none; }

  @media (max-width: ${({ theme }) => theme.breakpoint.sm}) {
    &:nth-child(2) { border-right: none; }
    &:nth-child(3) { border-top: 1px solid ${({ theme }) => theme.color.border}; }
    &:nth-child(4) { border-top: 1px solid ${({ theme }) => theme.color.border}; }
  }
`;

const StatIcon = styled.div<{ $tone: 'primary' | 'warning' | 'success' | 'muted' }>`
  width: 32px;
  height: 32px;
  border-radius: ${({ theme }) => theme.radii.md};
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  & svg { width: 15px; height: 15px; }
  ${({ theme, $tone }) => {
    if ($tone === 'primary') return `background: ${theme.color.primary}14; color: ${theme.color.primary};`;
    if ($tone === 'warning') return `background: ${theme.color.warning}18; color: ${theme.color.warning};`;
    if ($tone === 'success') return `background: ${theme.color.success}18; color: ${theme.color.success};`;
    return `background: ${theme.color.muted}; color: ${theme.color.mutedForeground};`;
  }}
`;

const StatValue = styled.p`
  margin: 0;
  font-family: ${({ theme }) => theme.typography.fontFamily.serif};
  font-size: ${({ theme }) => theme.typography.fontSize.xl};
  font-weight: ${({ theme }) => theme.typography.fontWeight.bold};
  line-height: 1;
  font-variant-numeric: tabular-nums;
  color: ${({ theme }) => theme.color.foreground};
`;

const StatLabel = styled.p`
  margin: 2px 0 0;
  font-size: 11px;
  color: ${({ theme }) => theme.color.mutedForeground};
`;

/* Shared table-header treatment (kept identical to Filing Hub):
   subtle muted band + uppercase micro-label, matching the app's eyebrow style. */
const TableHeader = styled.div<{ $cols: string }>`
  display: grid;
  grid-template-columns: ${({ $cols }) => $cols};
  gap: ${({ theme }) => theme.spacing[3]};
  padding: ${({ theme }) => `${theme.spacing[3]} ${theme.spacing[4]}`};
  align-items: center;
  background: ${({ theme }) => theme.color.muted + '55'};
  border-bottom: 1px solid ${({ theme }) => theme.color.border};
  font-size: 11px;
  font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.color.mutedForeground};

  ${hideBelowSm}
`;

const TableRow = styled.div<{ $cols: string; $faded?: boolean }>`
  display: grid;
  grid-template-columns: ${({ $cols }) => $cols};
  gap: ${({ theme }) => theme.spacing[3]};
  padding: ${({ theme }) => `${theme.spacing[3]} ${theme.spacing[4]}`};
  align-items: center;
  border-top: 1px solid ${({ theme }) => theme.color.border};
  opacity: ${({ $faded }) => ($faded ? 0.5 : 1)};
  transition: background-color ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};

  &:hover { background: ${({ theme }) => theme.color.muted + '40'}; }

  ${hideBelowSm}
`;

/* Horizontal scroll wrapper so multi-column tables stay readable on mobile
   instead of squishing fr-columns into illegible slivers. */
const TableScroll = styled.div`
  overflow-x: auto;
  width: 100%;
  -webkit-overflow-scrolling: touch;
`;

const TableMin = styled.div<{ $min: number }>`
  min-width: ${({ $min }) => $min}px;
`;

const StatusIconBox = styled.div<{ $tone: 'neutral' | 'info' | 'success' | 'destructive' | 'primary' | 'warning' }>`
  width: 32px;
  height: 32px;
  border-radius: ${({ theme }) => theme.radii.md};
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  background: ${({ theme, $tone }) => ({
    neutral:     theme.color.muted,
    info:        theme.color.info + '15',
    success:     theme.color.success + '15',
    destructive: theme.color.destructive + '15',
    primary:     theme.color.primary + '15',
    warning:     theme.color.warning + '15',
  }[$tone])};
  color: ${({ theme, $tone }) => ({
    neutral:     theme.color.mutedForeground,
    info:        theme.color.info,
    success:     theme.color.success,
    destructive: theme.color.destructive,
    primary:     theme.color.primary,
    warning:     theme.color.warning,
  }[$tone])};
  & svg { width: 16px; height: 16px; }
`;

const InvoiceNumber = styled.p`
  margin: 0;
  font-family: ${({ theme }) => theme.typography.fontFamily.mono};
  font-size: ${({ theme }) => theme.typography.fontSize.base};
  font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
`;

const Cell = styled.div<{ $align?: 'left' | 'right' | 'center' }>`
  text-align: ${({ $align }) => $align ?? 'left'};
  min-width: 0;
`;

const CellTitle = styled.p`
  margin: 0;
  font-size: ${({ theme }) => theme.typography.fontSize.base};
  font-weight: ${({ theme }) => theme.typography.fontWeight.medium};
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const CellSub = styled.p`
  margin: 0;
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  color: ${({ theme }) => theme.color.mutedForeground};
`;

const Amount = styled.p`
  margin: 0;
  font-size: ${({ theme }) => theme.typography.fontSize.base};
  font-weight: ${({ theme }) => theme.typography.fontWeight.bold};
  font-variant-numeric: tabular-nums;
`;

const TinyHint = styled.p`
  margin: 0;
  font-size: 10px;
  color: ${({ theme }) => theme.color.mutedForeground};
`;

const ActionsCell = styled.div`
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
`;

const IconBtn = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 6px;
  border-radius: ${({ theme }) => theme.radii.md};
  background: transparent;
  border: none;
  color: ${({ theme }) => theme.color.mutedForeground};
  cursor: pointer;
  @media (pointer: coarse) { min-width: 40px; min-height: 40px; }
  transition: background-color ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard},
              color ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};

  &:hover { background: ${({ theme }) => theme.color.muted}; color: ${({ theme }) => theme.color.foreground}; }
  &:focus-visible { outline: 2px solid ${({ theme }) => theme.color.ring}; outline-offset: 2px; }
  & svg { width: 16px; height: 16px; }
`;

const SummaryBox = styled.div`
  background: ${({ theme }) => theme.color.muted + '60'};
  border-radius: ${({ theme }) => theme.radii.md};
  padding: ${({ theme }) => theme.spacing[3]};
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing[1]};
`;

const SummaryRow = styled.div<{ $bold?: boolean }>`
  display: flex;
  justify-content: space-between;
  font-size: ${({ theme }) => theme.typography.fontSize.base};
  font-weight: ${({ theme, $bold }) =>
    $bold ? theme.typography.fontWeight.bold : theme.typography.fontWeight.regular};
  ${({ $bold, theme }) => $bold && `
    border-top: 1px solid ${theme.color.border};
    padding-top: ${theme.spacing[1]};
    margin-top: 2px;
  `}
`;

const SummaryMuted = styled.span`
  color: ${({ theme }) => theme.color.mutedForeground};
`;

const FormGrid = styled.div<{ $cols: number }>`
  display: grid;
  grid-template-columns: repeat(${({ $cols }) => $cols}, 1fr);
  gap: ${({ theme }) => theme.spacing[4]};
`;

const InvoiceCols = '2fr 1fr 1fr 1fr auto';
const RecurringCols = '2fr 1fr 1fr 1fr 1fr 100px';

/* ── Page ───────────────────────────────────────────────────────────── */

export function BillingPage() {
  const { role } = useAuth();
  const isOwner = role === 'owner';
  const [statusFilter, setStatusFilter] = useState('all');
  const [receiptInv, setReceiptInv] = useState<Invoice | null>(null);
  const [editInvoice, setEditInvoice] = useState<Invoice | null>(null);
  const [deleteInvoice, setDeleteInvoice] = useState<Invoice | null>(null);
  const [adjustInvoice, setAdjustInvoice] = useState<Invoice | null>(null);
  const [rejectInvoiceTarget, setRejectInvoiceTarget] = useState<Invoice | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [showCreateRecurring, setShowCreateRecurring] = useState(false);
  const [recoverOpen, setRecoverOpen] = useState(false);
  // Mark-paid dialog state
  const [markPaidTarget, setMarkPaidTarget] = useState<Invoice | null>(null);
  const [paymentMethod, setPaymentMethod] = useState('upi');
  const [paymentRef, setPaymentRef] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortField, setSortField] = useState<SortField>('date');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const [prefill, setPrefill] = useState<{ clientId: string; description: string } | null>(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();

  // Ad-hoc quick-bill entry point: a task's "Bill Client" action links here
  // with ?client=<id>&title=<task title> to prefill the create-invoice dialog.
  useEffect(() => {
    const clientId = searchParams.get('client');
    if (clientId) {
      setPrefill({ clientId, description: searchParams.get('title') || '' });
      setShowCreate(true);
      setSearchParams({}, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
  const { data: recoverData } = useQuery<{ summary: { client_count: number } }>({
    queryKey: ['agent-recover-count'],
    queryFn: () => api.get('/agents/payment-recovery'),
  });
  const recoverCount = recoverData?.summary?.client_count ?? 0;

  const updateStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) => api.patch(`/invoices/${id}`, { status }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['invoices'] }),
    onError: (err: unknown) => toast.error('Could not update invoice', { description: err instanceof Error ? err.message : undefined }),
  });

  const submitForApproval = useMutation({
    mutationFn: (id: string) => api.post(`/invoices/${id}/submit-for-approval`, {}),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      toast.success('Sent to Admin for approval');
    },
    onError: (err: unknown) => toast.error('Could not submit for approval', { description: err instanceof Error ? err.message : undefined }),
  });

  const approveInvoice = useMutation({
    mutationFn: (id: string) => api.post(`/invoices/${id}/approve`, {}),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      toast.success('Invoice approved');
    },
    onError: (err: unknown) => toast.error('Could not approve invoice', { description: err instanceof Error ? err.message : undefined }),
  });

  const rejectInvoice = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => api.post(`/invoices/${id}/reject`, { reason: reason || null }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      toast.success('Invoice rejected');
    },
    onError: (err: unknown) => toast.error('Could not reject invoice', { description: err instanceof Error ? err.message : undefined }),
  });

  const sendWhatsApp = useMutation({
    mutationFn: (id: string) => api.post<{ status: string; upi_link: string | null }>(`/invoices/${id}/send-whatsapp`, {}),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      toast.success('Invoice sent on WhatsApp', { description: data.upi_link ? 'Includes a UPI pay link.' : undefined });
    },
    onError: (err: unknown) => toast.error('Could not send invoice', { description: err instanceof Error ? err.message : undefined }),
  });

  const removeInvoice = useMutation({
    mutationFn: (id: string) => api.delete(`/invoices/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      toast.success('Invoice deleted');
      setDeleteInvoice(null);
    },
    onError: (err: unknown) => toast.error('Could not delete invoice', { description: err instanceof Error ? err.message : undefined }),
  });

  const markPaid = useMutation({
    mutationFn: ({ id, payment_method, payment_reference }: { id: string; payment_method: string; payment_reference?: string }) =>
      api.post(`/invoices/${id}/mark-paid`, { payment_method, payment_reference: payment_reference || null }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      toast.success('Invoice marked as paid');
      setMarkPaidTarget(null); setPaymentMethod('upi'); setPaymentRef('');
    },
    onError: (err: unknown) => toast.error('Could not mark paid', { description: err instanceof Error ? err.message : undefined }),
  });

  const handleMarkPaidOpen = (inv: Invoice) => {
    setMarkPaidTarget(inv);
    setPaymentMethod('upi');
    setPaymentRef('');
  };

  const totalBilled = invoices.reduce((s, i) => s + i.total, 0);
  const totalPaid = invoices.filter(i => i.status === 'paid').reduce((s, i) => s + i.total, 0);
  const totalOutstanding = invoices.filter(i => ['sent', 'overdue'].includes(i.status)).reduce((s, i) => s + i.total, 0);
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
        default:       return ((a.issued_on || '') > (b.issued_on || '') ? 1 : -1) * dir;
      }
    });

  const toggleSort = (field: SortField) => {
    if (sortField === field) setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    else { setSortField(field); setSortDir('desc'); }
  };

  return (
    <Shell>
      <PageHeader
        icon={<ReceiptText />}
        eyebrow="Finance"
        title="Billing"
        subtitle={`${invoices.length} invoices · ${recurringBillings.filter(r => r.is_active).length} recurring`}
        actions={
          <Stack direction="row" gap={2} wrap>
            <Button variant="outline" startIcon={<IndianRupee size={15} />} onClick={() => setRecoverOpen(true)}>Recover{recoverCount > 0 ? ` (${recoverCount})` : ''}</Button>
            <Button variant="outline" startIcon={<Repeat />} onClick={() => setShowCreateRecurring(true)}>Add Recurring</Button>
            <Button startIcon={<Plus />} onClick={() => setShowCreate(true)}>New Invoice</Button>
          </Stack>
        }
      />

      <Tabs defaultValue="invoices" variant="underline">
        <TabsList>
          <TabsTrigger value="invoices">
            <ReceiptText style={{ width: 14, height: 14 }} />
            Invoices ({invoices.length})
          </TabsTrigger>
          <TabsTrigger value="recurring">
            <Repeat style={{ width: 14, height: 14 }} />
            Recurring ({recurringBillings.filter(r => r.is_active).length})
          </TabsTrigger>
          <TabsTrigger value="by-client">
            <CircleDollarSign style={{ width: 14, height: 14 }} />
            By Client
          </TabsTrigger>
        </TabsList>

        <TabsContent value="invoices">
          <Stack gap={4}>
            <StatStrip>
              <StatCell>
                <StatIcon $tone="primary"><CircleDollarSign /></StatIcon>
                <div><StatValue>₹{totalBilled.toLocaleString('en-IN')}</StatValue><StatLabel>Total Billed</StatLabel></div>
              </StatCell>
              <StatCell>
                <StatIcon $tone="success"><CheckCircle2 /></StatIcon>
                <div><StatValue>₹{totalPaid.toLocaleString('en-IN')}</StatValue><StatLabel>Collected</StatLabel></div>
              </StatCell>
              <StatCell>
                <StatIcon $tone="warning"><Clock /></StatIcon>
                <div><StatValue>₹{totalOutstanding.toLocaleString('en-IN')}</StatValue><StatLabel>Outstanding</StatLabel></div>
              </StatCell>
              <StatCell>
                <StatIcon $tone="success"><TrendingUp /></StatIcon>
                <div><StatValue>{collectionRate}%</StatValue><StatLabel>Collection Rate</StatLabel></div>
              </StatCell>
            </StatStrip>

            <CmdBar>
              <SearchField value={searchQuery} onChange={setSearchQuery} placeholder="Search invoices…" />
              <FilterMenu label="Status" value={statusFilter} onChange={setStatusFilter} options={INVOICE_STATUS_OPTIONS} />
              <ToolbarSpacer />
              {(['date', 'amount', 'client'] as SortField[]).map(f => (
                <Button
                  key={f}
                  variant={sortField === f ? 'secondary' : 'outline'}
                  size="sm"
                  onClick={() => toggleSort(f)}
                  endIcon={sortField === f ? <ArrowUpDown /> : undefined}
                >
                  {f.charAt(0).toUpperCase() + f.slice(1)}
                </Button>
              ))}
            </CmdBar>

            <Card noPadding>
              {isLoading ? (
                <Stack gap={2} style={{ padding: 24 }}>{[1, 2, 3, 4].map(i => <Skeleton key={i} height={48} />)}</Stack>
              ) : filteredInvoices.length === 0 ? (
                <EmptyState
                  icon={<ReceiptText />}
                  title={invoices.length === 0 ? 'No invoices yet' : 'No matches'}
                  description={invoices.length === 0
                    ? 'Create your first invoice to start collecting payments.'
                    : 'Try adjusting your search or status filter.'}
                  action={invoices.length === 0
                    ? <Button startIcon={<Plus />} onClick={() => setShowCreate(true)}>New Invoice</Button>
                    : undefined}
                />
              ) : (
                <TableScroll>
                  <TableMin $min={680}>
                  <TableHeader $cols={InvoiceCols}>
                    <div>Invoice</div>
                    <div>Client</div>
                    <div>Date</div>
                    <Cell $align="right">Amount</Cell>
                    <div style={{ width: 96, textAlign: 'center' }}>Actions</div>
                  </TableHeader>
                  {filteredInvoices.map(inv => {
                    const StatusIcon = STATUS_ICONS[inv.status] || FileText;
                    const tone = STATUS_TONE[inv.status] || 'neutral';
                    return (
                      <React.Fragment key={inv.id}>
                      <TableRow $cols={InvoiceCols}>
                        <Stack direction="row" align="center" gap={3}>
                          <StatusIconBox $tone={tone}><StatusIcon /></StatusIconBox>
                          <div>
                            <InvoiceNumber>{inv.number}</InvoiceNumber>
                            <Badge tone={tone} size="sm">{inv.status}</Badge>
                          </div>
                        </Stack>
                        <Cell>
                          <CellTitle>{inv.client_name}</CellTitle>
                          <CellSub>{(inv.line_items ?? []).length} item{(inv.line_items ?? []).length !== 1 ? 's' : ''}</CellSub>
                        </Cell>
                        <Cell>
                          <CellTitle style={{ fontWeight: 400 }}>{inv.issued_on || 'Not issued'}</CellTitle>
                        </Cell>
                        <Cell $align="right">
                          {inv.adjustment_amount > 0 ? (
                            <>
                              <TinyHint style={{ textDecoration: 'line-through' }}>₹{(inv.total + inv.adjustment_amount).toLocaleString()}</TinyHint>
                              <Amount>₹{inv.total.toLocaleString()}</Amount>
                              <TinyHint>Discount ₹{inv.adjustment_amount.toLocaleString()}</TinyHint>
                            </>
                          ) : (
                            <>
                              <Amount>₹{inv.total.toLocaleString()}</Amount>
                              {inv.gst_amount > 0 && <TinyHint>incl. GST ₹{inv.gst_amount.toLocaleString()}</TinyHint>}
                            </>
                          )}
                        </Cell>
                        <ActionsCell>
                          <Tooltip content="View invoice receipt">
                            <IconBtn type="button" onClick={() => setReceiptInv(inv)} aria-label="View invoice receipt"><Eye /></IconBtn>
                          </Tooltip>
                          <DropdownMenu>
                            <DropdownMenuTrigger>
                              <IconBtn type="button" aria-label="More actions"><MoreHorizontal /></IconBtn>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              {inv.status === 'draft' && isOwner && (
                                <DropdownMenuItem onSelect={() => updateStatus.mutate({ id: inv.id, status: 'sent' })}>
                                  <Send />Mark as Sent
                                </DropdownMenuItem>
                              )}
                              {inv.status === 'draft' && !isOwner && (
                                <DropdownMenuItem onSelect={() => submitForApproval.mutate(inv.id)}>
                                  <Clock />Submit for Approval
                                </DropdownMenuItem>
                              )}
                              {inv.status === 'pending_approval' && isOwner && (
                                <>
                                  <DropdownMenuItem onSelect={() => approveInvoice.mutate(inv.id)}>
                                    <ThumbsUp />Approve
                                  </DropdownMenuItem>
                                  <DropdownMenuItem onSelect={() => setRejectInvoiceTarget(inv)} destructive>
                                    <ThumbsDown />Reject
                                  </DropdownMenuItem>
                                </>
                              )}
                              {inv.status === 'approved' && (
                                <DropdownMenuItem onSelect={() => updateStatus.mutate({ id: inv.id, status: 'sent' })}>
                                  <Send />Mark as Sent
                                </DropdownMenuItem>
                              )}
                              {(inv.status === 'sent' || inv.status === 'overdue') && (
                                <DropdownMenuItem onSelect={() => handleMarkPaidOpen(inv)}>
                                  <CheckCircle2 />Mark as Paid
                                </DropdownMenuItem>
                              )}
                              {inv.status === 'sent' && (
                                <DropdownMenuItem onSelect={() => updateStatus.mutate({ id: inv.id, status: 'overdue' })}>
                                  <AlertCircle />Mark Overdue
                                </DropdownMenuItem>
                              )}
                              {inv.status !== 'draft' && (
                                <DropdownMenuItem onSelect={() => updateStatus.mutate({ id: inv.id, status: 'draft' })}>
                                  <FileText />Revert to Draft
                                </DropdownMenuItem>
                              )}
                              <DropdownMenuSeparator />
                              <DropdownMenuItem onSelect={() => sendWhatsApp.mutate(inv.id)}>
                                <MessageSquare />Send on WhatsApp
                              </DropdownMenuItem>
                              <DropdownMenuItem onSelect={() => setReceiptInv(inv)}>
                                <Download />View / Print
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem onSelect={() => setAdjustInvoice(inv)}>
                                <IndianRupee />{inv.adjustment_amount > 0 ? 'Edit discount' : 'Add discount / adjustment'}
                              </DropdownMenuItem>
                              <DropdownMenuItem onSelect={() => setEditInvoice(inv)}>
                                <Pencil />Edit invoice
                              </DropdownMenuItem>
                              <DropdownMenuItem onSelect={() => setDeleteInvoice(inv)} destructive>
                                <Trash2 />Delete invoice
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </ActionsCell>
                      </TableRow>

                      {/* ── Mobile card (shown < sm) — same data + handlers ── */}
                      <CollapsibleMobileCard
                        leading={<StatusIconBox $tone={tone}><StatusIcon /></StatusIconBox>}
                        title={inv.number}
                        subtitle={inv.client_name}
                        trailing={<Badge tone={tone} size="sm">{inv.status}</Badge>}
                      >
                        <CardField label="Amount">
                          {inv.adjustment_amount > 0
                            ? `₹${inv.total.toLocaleString()} (discounted ₹${inv.adjustment_amount.toLocaleString()} from ₹${(inv.total + inv.adjustment_amount).toLocaleString()})`
                            : `₹${inv.total.toLocaleString()}`}
                        </CardField>
                        {inv.gst_amount > 0 && <CardField label="GST">₹{inv.gst_amount.toLocaleString()}</CardField>}
                        <CardField label="Items">{(inv.line_items ?? []).length} item{(inv.line_items ?? []).length !== 1 ? 's' : ''}</CardField>
                        <CardField label="Date">{inv.issued_on || 'Not issued'}</CardField>
                        {inv.due_on && <CardField label="Due">{inv.due_on}</CardField>}
                        <CardActions>
                          <Button variant="outline" size="sm" startIcon={<Eye />} onClick={() => setReceiptInv(inv)}>View</Button>
                          {inv.status === 'draft' && isOwner && (
                            <Button variant="outline" size="sm" startIcon={<Send />} onClick={() => updateStatus.mutate({ id: inv.id, status: 'sent' })}>Mark Sent</Button>
                          )}
                          {inv.status === 'draft' && !isOwner && (
                            <Button variant="outline" size="sm" startIcon={<Clock />} onClick={() => submitForApproval.mutate(inv.id)}>Submit for Approval</Button>
                          )}
                          {inv.status === 'pending_approval' && isOwner && (
                            <>
                              <Button variant="outline" size="sm" startIcon={<ThumbsUp />} onClick={() => approveInvoice.mutate(inv.id)}>Approve</Button>
                              <Button variant="outline" size="sm" startIcon={<ThumbsDown />} onClick={() => setRejectInvoiceTarget(inv)}>Reject</Button>
                            </>
                          )}
                          {inv.status === 'approved' && (
                            <Button variant="outline" size="sm" startIcon={<Send />} onClick={() => updateStatus.mutate({ id: inv.id, status: 'sent' })}>Mark Sent</Button>
                          )}
                          {(inv.status === 'sent' || inv.status === 'overdue') && (
                            <Button variant="outline" size="sm" startIcon={<CheckCircle2 />} onClick={() => handleMarkPaidOpen(inv)}>Mark Paid</Button>
                          )}
                          <Button variant="outline" size="sm" startIcon={<MessageSquare />} onClick={() => sendWhatsApp.mutate(inv.id)}>WhatsApp</Button>
                          <Button variant="outline" size="sm" startIcon={<IndianRupee />} onClick={() => setAdjustInvoice(inv)}>Discount</Button>
                          <Button variant="outline" size="sm" startIcon={<Pencil />} onClick={() => setEditInvoice(inv)}>Edit</Button>
                          <Button variant="outline" size="sm" startIcon={<Trash2 />} onClick={() => setDeleteInvoice(inv)}>Delete</Button>
                        </CardActions>
                      </CollapsibleMobileCard>
                      </React.Fragment>
                    );
                  })}
                  </TableMin>
                </TableScroll>
              )}
            </Card>
          </Stack>
        </TabsContent>

        <TabsContent value="recurring">
          <Stack gap={4}>
            <Stack direction="row" align="center" gap={2}>
              <Repeat style={{ width: 16, height: 16, color: 'var(--ledgr-muted, #6b7280)' }} />
              <CellSub>Fixed recurring charges per client. Generate invoices in one click when due.</CellSub>
            </Stack>
            <Card noPadding>
              {rbLoading ? (
                <Stack gap={2} style={{ padding: 24 }}>{[1, 2, 3].map(i => <Skeleton key={i} height={48} />)}</Stack>
              ) : recurringBillings.length === 0 ? (
                <EmptyState
                  icon={<Repeat />}
                  title="No recurring billing configured"
                  description="Add recurring charges for clients with fixed monthly, quarterly, or annual fees. Invoices auto-generate on schedule."
                  action={<Button startIcon={<Plus />} onClick={() => setShowCreateRecurring(true)}>Add Recurring</Button>}
                />
              ) : (
                <TableScroll>
                  <TableMin $min={780}>
                  <TableHeader $cols={RecurringCols}>
                    <div>Client · Service</div>
                    <div>Amount</div>
                    <div>Frequency</div>
                    <div>Next Due</div>
                    <div>Status</div>
                    <div style={{ textAlign: 'center' }}>Actions</div>
                  </TableHeader>
                  {recurringBillings.map(rb => <RecurringRow key={rb.id} rb={rb} />)}
                  </TableMin>
                </TableScroll>
              )}
            </Card>
          </Stack>
        </TabsContent>

        <TabsContent value="by-client">
          <ByClientView invoices={invoices} clients={clients} isLoading={isLoading}
            onViewInvoice={setReceiptInv} onEdit={setEditInvoice} onDelete={setDeleteInvoice} />
        </TabsContent>
      </Tabs>

      <InvoiceFormDialog
        open={showCreate}
        onClose={() => { setShowCreate(false); setPrefill(null); }}
        prefill={prefill}
      />
      <InvoiceFormDialog open={!!editInvoice} invoice={editInvoice} onClose={() => setEditInvoice(null)} />
      <InvoiceAdjustmentDialog invoice={adjustInvoice} open={!!adjustInvoice} onClose={() => setAdjustInvoice(null)} />
      <Dialog
        open={!!rejectInvoiceTarget}
        onOpenChange={(o) => { if (!o) { setRejectInvoiceTarget(null); setRejectReason(''); } }}
        title="Reject invoice?"
        description={rejectInvoiceTarget ? `Invoice ${rejectInvoiceTarget.number} will be marked rejected. The staff member will need to fix and resubmit it.` : undefined}
        size="sm"
      >
        <Stack gap={4}>
          <Stack gap={1}>
            <Label>Reason (optional)</Label>
            <Input value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} placeholder="e.g. Rate looks too high for this service" />
          </Stack>
          <Stack direction="row" justify="end" gap={2}>
            <Button variant="outline" onClick={() => { setRejectInvoiceTarget(null); setRejectReason(''); }}>Cancel</Button>
            <Button
              variant="destructive"
              loading={rejectInvoice.isPending}
              onClick={() => { if (rejectInvoiceTarget) { rejectInvoice.mutate({ id: rejectInvoiceTarget.id, reason: rejectReason }); setRejectInvoiceTarget(null); setRejectReason(''); } }}
            >
              Reject
            </Button>
          </Stack>
        </Stack>
      </Dialog>
      <CreateRecurringDialog open={showCreateRecurring} onClose={() => setShowCreateRecurring(false)} />
      <PaymentRecoveryDialog open={recoverOpen} onClose={() => setRecoverOpen(false)} />

      <Dialog
        open={!!markPaidTarget}
        onOpenChange={(o) => { if (!o) { setMarkPaidTarget(null); setPaymentMethod('upi'); setPaymentRef(''); } }}
        title="Mark Invoice as Paid"
        description={markPaidTarget ? `Record payment for ${markPaidTarget.number} (₹${markPaidTarget.total.toLocaleString('en-IN')})` : undefined}
        size="sm"
      >
        <Stack gap={4}>
          <Stack gap={1}>
            <Label>Payment Method</Label>
            <Select value={paymentMethod} onChange={setPaymentMethod} options={[
              { value: 'upi', label: 'UPI' },
              { value: 'card', label: 'Credit / Debit Card' },
              { value: 'bank_transfer', label: 'Bank Transfer (NEFT/RTGS)' },
              { value: 'cash', label: 'Cash' },
              { value: 'cheque', label: 'Cheque' },
            ]} />
          </Stack>
          <Stack gap={1}>
            <Label>Payment Reference (optional)</Label>
            <Input value={paymentRef} onChange={(e) => setPaymentRef(e.target.value)} placeholder="e.g. UPI Transaction ID or Cheque No." />
          </Stack>
          <Stack direction="row" justify="end" gap={2}>
            <Button variant="outline" onClick={() => { setMarkPaidTarget(null); setPaymentMethod('upi'); setPaymentRef(''); }}>Cancel</Button>
            <Button
              loading={markPaid.isPending}
              onClick={() => markPaidTarget && markPaid.mutate({ id: markPaidTarget.id, payment_method: paymentMethod, payment_reference: paymentRef })}
              style={{ background: 'var(--ledgr-success)', borderColor: 'var(--ledgr-success)' }}
            >
              Record Payment
            </Button>
          </Stack>
        </Stack>
      </Dialog>

      <ConfirmDialog
        open={!!deleteInvoice}
        onOpenChange={(o) => { if (!o) setDeleteInvoice(null); }}
        title="Delete invoice?"
        description={deleteInvoice ? `Invoice ${deleteInvoice.number} (₹${deleteInvoice.total.toLocaleString('en-IN')}) will be permanently deleted. This cannot be undone.` : ''}
        confirmLabel="Delete"
        destructive
        loading={removeInvoice.isPending}
        onConfirm={() => { if (deleteInvoice) removeInvoice.mutate(deleteInvoice.id); }}
      />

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
    </Shell>
  );
}

/* ── Recurring Row ──────────────────────────────────────────────────── */

function RecurringRow({ rb }: { rb: RecurringBilling }) {
  const queryClient = useQueryClient();
  const [confirmDelete, setConfirmDelete] = useState(false);

  const toggleActive = useMutation({
    mutationFn: () => api.patch(`/recurring-billing/${rb.id}`, { is_active: !rb.is_active }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['recurring-billing'] });
      toast.success(rb.is_active ? 'Recurring billing paused' : 'Recurring billing activated');
    },
    onError: (err: unknown) => toast.error('Could not update billing', { description: err instanceof Error ? err.message : undefined }),
  });

  const deleteRb = useMutation({
    mutationFn: () => api.delete(`/recurring-billing/${rb.id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['recurring-billing'] });
      toast.success('Recurring billing deleted');
    },
    onError: (err: unknown) => toast.error('Could not delete billing', { description: err instanceof Error ? err.message : undefined }),
  });

  const generateInvoice = useMutation({
    mutationFn: () => api.post<{ invoice_number: string; total: number }>(`/recurring-billing/${rb.id}/generate-invoice`, {}),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      queryClient.invalidateQueries({ queryKey: ['recurring-billing'] });
      toast.success(`Invoice ${data.invoice_number} created`, { description: `₹${data.total.toLocaleString()}` });
    },
    onError: (err: unknown) => toast.error('Could not generate invoice', { description: err instanceof Error ? err.message : undefined }),
  });

  // Local-midnight diff so a bill due *today* isn't flagged early in IST mornings.
  const isDue = daysUntil(rb.next_billing_date) <= 0;

  return (
    <>
    <TableRow $cols={RecurringCols} $faded={!rb.is_active}>
      <Stack direction="row" align="center" gap={3}>
        <StatusIconBox $tone="info"><CreditCard /></StatusIconBox>
        <div>
          <CellTitle>{rb.client_name}</CellTitle>
          <CellSub>{rb.service_name}</CellSub>
        </div>
      </Stack>
      <Amount>₹{rb.amount.toLocaleString()}</Amount>
      <div>
        <Badge tone={FREQ_TONE[rb.frequency] ?? 'neutral'} size="sm">
          <Calendar style={{ width: 12, height: 12 }} />{rb.frequency}
        </Badge>
      </div>
      <Cell style={{
        color: isDue && rb.is_active ? 'var(--ledgr-destructive)' : 'var(--ledgr-muted)',
        fontWeight: isDue && rb.is_active ? 600 : 400,
        whiteSpace: 'nowrap',
      }}>
        {rb.next_billing_date}
        {isDue && rb.is_active && <AlertCircle style={{ display: 'inline', marginLeft: 4, width: 12, height: 12 }} />}
      </Cell>
      <div>
        {rb.is_active
          ? <Badge tone="success" size="sm" dot>Active</Badge>
          : <Badge tone="neutral" size="sm"><Ban style={{ width: 12, height: 12 }} />Paused</Badge>}
      </div>
      <ActionsCell>
        {rb.is_active && isDue && (
          <Tooltip content="Generate invoice now">
            <IconBtn type="button" onClick={() => generateInvoice.mutate()} disabled={generateInvoice.isPending} aria-label="Generate invoice now" style={{ color: 'var(--ledgr-primary)' }}>
              {generateInvoice.isPending ? <RefreshCw style={{ animation: 'ledgr-spin 0.6s linear infinite' }} /> : <Zap />}
            </IconBtn>
          </Tooltip>
        )}
        <Tooltip content={rb.is_active ? 'Pause recurring billing' : 'Activate recurring billing'}>
          <IconBtn type="button" onClick={() => toggleActive.mutate()} aria-label={rb.is_active ? 'Pause' : 'Activate'}>
            {rb.is_active ? <ToggleRight style={{ color: 'var(--ledgr-success)' }} /> : <ToggleLeft />}
          </IconBtn>
        </Tooltip>
        <Tooltip content="Delete recurring billing">
          <IconBtn type="button" onClick={() => setConfirmDelete(true)} aria-label="Delete recurring billing" style={{ color: 'inherit' }}>
            <Trash2 />
          </IconBtn>
        </Tooltip>
      </ActionsCell>
    </TableRow>

    {/* ── Mobile card (shown < sm) — same data + handlers ── */}
    <CollapsibleMobileCard
      leading={<StatusIconBox $tone={isDue && rb.is_active ? 'destructive' : 'info'}><CreditCard /></StatusIconBox>}
      title={rb.client_name}
      subtitle={`₹${rb.amount.toLocaleString()} · ${rb.frequency}`}
      trailing={
        isDue && rb.is_active
          ? <Badge tone="destructive" size="sm">Due</Badge>
          : rb.is_active
            ? <Badge tone="success" size="sm" dot>Active</Badge>
            : <Badge tone="neutral" size="sm"><Ban style={{ width: 12, height: 12 }} />Paused</Badge>
      }
    >
      <CardField label="Amount">₹{rb.amount.toLocaleString()}</CardField>
      <CardField label="Frequency">
        <Badge tone={FREQ_TONE[rb.frequency] ?? 'neutral'} size="sm">
          <Calendar style={{ width: 12, height: 12 }} />{rb.frequency}
        </Badge>
      </CardField>
      <CardField label="Next billing">{rb.next_billing_date || '—'}</CardField>
      <CardActions>
        {rb.is_active && isDue && (
          <Button variant="outline" size="sm" startIcon={generateInvoice.isPending ? <RefreshCw style={{ animation: 'ledgr-spin 0.6s linear infinite' }} /> : <Zap />}
            onClick={() => generateInvoice.mutate()} disabled={generateInvoice.isPending}>Generate</Button>
        )}
        <Button variant="outline" size="sm"
          startIcon={rb.is_active ? <ToggleRight /> : <ToggleLeft />}
          onClick={() => toggleActive.mutate()}>{rb.is_active ? 'Pause' : 'Activate'}</Button>
        <Button variant="outline" size="sm" startIcon={<Trash2 />} onClick={() => setConfirmDelete(true)}>Delete</Button>
      </CardActions>
    </CollapsibleMobileCard>

    <ConfirmDialog
      open={confirmDelete}
      onOpenChange={setConfirmDelete}
      title="Delete recurring billing?"
      description={`This will stop the recurring schedule for "${rb.client_name}". Already-generated invoices are not affected.`}
      confirmLabel="Delete"
      destructive
      loading={deleteRb.isPending}
      onConfirm={() => deleteRb.mutate()}
    />
    </>
  );
}

/* ── Invoice Form Dialog (create + edit) ────────────────────────────── */

function InvoiceFormDialog({
  open, onClose, invoice, prefill,
}: {
  open: boolean; onClose: () => void; invoice?: Invoice | null;
  prefill?: { clientId: string; description: string } | null;
}) {
  const queryClient = useQueryClient();
  const { data: clients = [] } = useQuery<Client[]>({ queryKey: ['clients'], queryFn: () => api.get('/clients') });
  const isEdit = !!invoice;
  const [form, setForm] = useState({ client_id: '', number: '', description: '', quantity: 1, rate: 0, gst_rate: 18 });

  // Prefill from the invoice when opening in edit mode, or from an ad-hoc
  // quick-bill link (task title → description); reset otherwise.
  useEffect(() => {
    if (!open) return;
    if (invoice) {
      const li = invoice.line_items?.[0] ?? { description: '', quantity: 1, rate: 0 };
      const gstRate = invoice.subtotal > 0 ? Math.round((invoice.gst_amount / invoice.subtotal) * 100) : 18;
      setForm({
        client_id: invoice.client_id,
        number: invoice.number,
        description: (li.description as string) ?? '',
        quantity: Number(li.quantity) || 1,
        rate: Number(li.rate) || 0,
        gst_rate: gstRate,
      });
    } else if (prefill) {
      setForm({ client_id: prefill.clientId, number: '', description: prefill.description, quantity: 1, rate: 0, gst_rate: 18 });
    } else {
      setForm({ client_id: '', number: '', description: '', quantity: 1, rate: 0, gst_rate: 18 });
    }
  }, [open, invoice, prefill]);

  const mutation = useMutation({
    mutationFn: () => {
      const round2 = (n: number) => Math.round(n * 100) / 100;
      const amount = round2(form.quantity * form.rate);
      const gst = round2(amount * form.gst_rate / 100);
      const payload = {
        number: form.number,
        line_items: [{ description: form.description, quantity: form.quantity, rate: form.rate, amount }],
        subtotal: amount, gst_amount: gst, total: round2(amount + gst),
      };
      return isEdit
        ? api.patch(`/invoices/${invoice!.id}`, payload)
        : api.post('/invoices', { ...payload, client_id: form.client_id, issued_on: new Date().toISOString().split('T')[0] });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      toast.success(isEdit ? 'Invoice updated' : 'Invoice created');
      onClose();
    },
    onError: (err: unknown) => toast.error(isEdit ? 'Could not update invoice' : 'Could not create invoice', { description: err instanceof Error ? err.message : undefined }),
  });

  return (
    <Dialog open={open} onOpenChange={onClose} title={isEdit ? 'Edit Invoice' : 'Create Invoice'} size="md">
      <form onSubmit={e => { e.preventDefault(); mutation.mutate(); }}>
        <Stack gap={4}>
          <Stack gap={1}>
            <Label required>Client</Label>
            <Select
              value={form.client_id}
              onChange={(v) => setForm({ ...form, client_id: v })}
              options={clients.map(c => ({ value: c.id, label: c.name }))}
              placeholder="Select client"
              disabled={isEdit}
            />
            {isEdit && <SummaryMuted style={{ fontSize: 11 }}>Client can’t be changed on an existing invoice.</SummaryMuted>}
          </Stack>

          <Stack gap={1}>
            <Label required>Invoice Number</Label>
            <Input value={form.number} onChange={e => setForm({ ...form, number: e.target.value })} required placeholder="INV-2026-XXX" />
          </Stack>

          <Stack gap={1}>
            <Label required>Description</Label>
            <Input value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} required />
          </Stack>

          <FormGrid $cols={3}>
            <Stack gap={1}>
              <Label>Qty</Label>
              <Input type="number" value={form.quantity} onChange={e => setForm({ ...form, quantity: +e.target.value })} min={1} />
            </Stack>
            <Stack gap={1}>
              <Label>Rate (₹)</Label>
              <Input type="number" value={form.rate} onChange={e => setForm({ ...form, rate: +e.target.value })} min={0} />
            </Stack>
            <Stack gap={1}>
              <Label>GST %</Label>
              <Input type="number" value={form.gst_rate} onChange={e => setForm({ ...form, gst_rate: +e.target.value })} />
            </Stack>
          </FormGrid>

          {form.rate > 0 && (
            <SummaryBox>
              <SummaryRow>
                <SummaryMuted>Subtotal</SummaryMuted>
                <span>₹{(form.quantity * form.rate).toLocaleString()}</span>
              </SummaryRow>
              <SummaryRow>
                <SummaryMuted>GST ({form.gst_rate}%)</SummaryMuted>
                <span>₹{(form.quantity * form.rate * form.gst_rate / 100).toLocaleString()}</span>
              </SummaryRow>
              <SummaryRow $bold>
                <span>Total</span>
                <span>₹{(form.quantity * form.rate * (1 + form.gst_rate / 100)).toLocaleString()}</span>
              </SummaryRow>
            </SummaryBox>
          )}

          <Stack direction="row" justify="end" gap={2}>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" loading={mutation.isPending} disabled={!form.client_id || !form.number}>
              {isEdit ? 'Save changes' : 'Create Invoice'}
            </Button>
          </Stack>
        </Stack>
      </form>
    </Dialog>
  );
}

/* ── Invoice Adjustment Dialog (discounts / write-offs) ─────────────── */

const ADJUSTMENT_TYPE_OPTIONS = [
  { value: 'pre_payment_discount', label: 'Pre-payment discount — reduced before client pays' },
  { value: 'cash_discount',        label: 'Cash discount — client paid less than billed' },
  { value: 'write_off',            label: 'Write-off — amount will not be collected' },
];

function InvoiceAdjustmentDialog({ invoice, open, onClose }: { invoice: Invoice | null; open: boolean; onClose: () => void }) {
  const queryClient = useQueryClient();
  const billed = invoice ? invoice.total + invoice.adjustment_amount : 0;
  const [form, setForm] = useState({ amount: '', adjustment_type: 'cash_discount', reason: '' });

  useEffect(() => {
    if (open && invoice) {
      setForm({
        amount: invoice.adjustment_amount > 0 ? String(invoice.adjustment_amount) : '',
        adjustment_type: invoice.adjustment_type || 'cash_discount',
        reason: invoice.adjustment_reason || '',
      });
    }
  }, [open, invoice]);

  const mutation = useMutation({
    mutationFn: () => api.post(`/invoices/${invoice!.id}/adjustment`, {
      amount: parseFloat(form.amount) || 0,
      adjustment_type: form.adjustment_type,
      reason: form.reason || null,
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      toast.success('Invoice adjusted');
      onClose();
    },
    onError: (err: unknown) => toast.error('Could not adjust invoice', { description: err instanceof Error ? err.message : undefined }),
  });

  const amountNum = parseFloat(form.amount) || 0;
  const netTotal = invoice ? Math.max(0, billed - amountNum) : 0;

  return (
    <Dialog
      open={open}
      onOpenChange={onClose}
      title="Add Discount / Adjustment"
      description={invoice ? `Invoice ${invoice.number} — billed ₹${billed.toLocaleString('en-IN')}` : undefined}
      size="md"
    >
      <form onSubmit={(e) => { e.preventDefault(); mutation.mutate(); }}>
        <Stack gap={4}>
          <Stack gap={1}>
            <Label required>Adjustment Type</Label>
            <Select
              value={form.adjustment_type}
              onChange={(v) => setForm({ ...form, adjustment_type: v })}
              options={ADJUSTMENT_TYPE_OPTIONS}
            />
          </Stack>
          <Stack gap={1}>
            <Label required>Adjustment Amount (₹)</Label>
            <Input
              type="number" min={0} max={billed}
              value={form.amount}
              onChange={(e) => setForm({ ...form, amount: e.target.value })}
              required
            />
          </Stack>
          <Stack gap={1}>
            <Label>Reason</Label>
            <Input
              value={form.reason}
              onChange={(e) => setForm({ ...form, reason: e.target.value })}
              placeholder="e.g. Long-standing client relationship"
            />
          </Stack>
          {invoice && (
            <SummaryBox>
              <SummaryRow><SummaryMuted>Billed</SummaryMuted><span>₹{billed.toLocaleString('en-IN')}</span></SummaryRow>
              <SummaryRow><SummaryMuted>Adjustment</SummaryMuted><span>−₹{amountNum.toLocaleString('en-IN')}</span></SummaryRow>
              <SummaryRow $bold><span>Net Total</span><span>₹{netTotal.toLocaleString('en-IN')}</span></SummaryRow>
            </SummaryBox>
          )}
          {mutation.isError && <SummaryMuted style={{ color: 'var(--ledgr-destructive)' }}>{mutation.error instanceof Error ? mutation.error.message : 'Could not save adjustment'}</SummaryMuted>}
          <Stack direction="row" justify="end" gap={2}>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" loading={mutation.isPending} disabled={!form.amount || amountNum > billed}>Save Adjustment</Button>
          </Stack>
        </Stack>
      </form>
    </Dialog>
  );
}

/* ── Create Recurring Dialog ────────────────────────────────────────── */

function CreateRecurringDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const queryClient = useQueryClient();
  const { data: clients = [] } = useQuery<Client[]>({ queryKey: ['clients'], queryFn: () => api.get('/clients') });
  const [form, setForm] = useState({
    client_id: '', service_name: 'GST Filing', amount: '',
    frequency: 'monthly', next_billing_date: new Date().toISOString().split('T')[0],
  });

  const mutation = useMutation({
    mutationFn: () => api.post('/recurring-billing', { ...form, amount: parseFloat(form.amount) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['recurring-billing'] });
      toast.success('Recurring billing added');
      onClose();
      setForm({ client_id: '', service_name: 'GST Filing', amount: '', frequency: 'monthly', next_billing_date: new Date().toISOString().split('T')[0] });
    },
    onError: (err: unknown) => toast.error('Could not add recurring billing', { description: err instanceof Error ? err.message : undefined }),
  });

  return (
    <Dialog open={open} onOpenChange={onClose} title="Add Recurring Billing" size="md">
      <form onSubmit={e => { e.preventDefault(); mutation.mutate(); }}>
        <Stack gap={4}>
          <Stack gap={1}>
            <Label required>Client</Label>
            <Select
              value={form.client_id}
              onChange={(v) => setForm({ ...form, client_id: v })}
              options={clients.map(c => ({ value: c.id, label: c.name }))}
              placeholder="Select client"
            />
          </Stack>
          <Stack gap={1}>
            <Label required>Service Name</Label>
            <Input value={form.service_name} onChange={e => setForm({ ...form, service_name: e.target.value })} required />
          </Stack>
          <FormGrid $cols={2}>
            <Stack gap={1}>
              <Label required>Amount (₹)</Label>
              <Input type="number" value={form.amount} onChange={e => setForm({ ...form, amount: e.target.value })} required min={0} />
            </Stack>
            <Stack gap={1}>
              <Label>Frequency</Label>
              <Select
                value={form.frequency}
                onChange={(v) => setForm({ ...form, frequency: v })}
                options={BILLING_FREQ_OPTIONS}
              />
            </Stack>
          </FormGrid>
          <Stack gap={1}>
            <Label>First Billing Date</Label>
            <DatePicker value={form.next_billing_date} onChange={(v) => setForm({ ...form, next_billing_date: v })} aria-label="First billing date" />
          </Stack>
          <Stack direction="row" justify="end" gap={2}>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" loading={mutation.isPending} disabled={!form.client_id || !form.amount}>Add Recurring</Button>
          </Stack>
        </Stack>
      </form>
    </Dialog>
  );
}

/* ── By-Client Consolidated View (master-detail tracker) ────────────────── */

/* Invoice status → collapsible group config for the By-Client tracker. */
interface InvGroup { key: string; label: string; hue: string; Icon: React.ElementType; match: (s: string) => boolean }
const INV_GROUPS: InvGroup[] = [
  { key: 'overdue', label: 'Overdue',     hue: 'var(--ledgr-destructive)',        Icon: AlertCircle,   match: s => s === 'overdue' },
  { key: 'sent',    label: 'Outstanding', hue: 'var(--ledgr-warning)',            Icon: Clock,         match: s => s === 'sent' },
  { key: 'draft',   label: 'Draft',       hue: 'var(--ledgr-muted-foreground)',   Icon: FileText,      match: s => s === 'draft' },
  { key: 'paid',    label: 'Paid',        hue: 'var(--ledgr-success)',            Icon: CheckCircle2,  match: s => s === 'paid' },
];

function BillingInvoiceGroup({
  group, items, defaultOpen, onView, onMarkPaid, onEdit, onDelete,
}: {
  group: InvGroup;
  items: Invoice[];
  defaultOpen: boolean;
  onView: (inv: Invoice) => void;
  onMarkPaid: (id: string) => void;
  onEdit: (inv: Invoice) => void;
  onDelete: (inv: Invoice) => void;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const sum = items.reduce((s, i) => s + i.total, 0);
  return (
    <MDGroup>
      <MDGroupHeader $hue={group.hue} type="button" onClick={() => setOpen(o => !o)}>
        <div className="g-icon"><group.Icon /></div>
        <span className="g-label">{group.label}</span>
        <span style={{ fontSize: 12, color: 'var(--ledgr-muted-foreground)', marginLeft: 'auto', fontVariantNumeric: 'tabular-nums' }}>
          {items.length} · ₹{sum.toLocaleString('en-IN')}
        </span>
        {open ? <ChevronDown className="chevron" /> : <ChevronRight className="chevron" />}
      </MDGroupHeader>
      {open && items.map(inv => (
        <MDItemRow key={inv.id}>
          <span style={{ fontFamily: 'var(--ledgr-font-mono)', fontSize: 12, fontWeight: 600, flexShrink: 0 }}>{inv.number}</span>
          <div className="grow">
            <span style={{ fontSize: 12, color: 'var(--ledgr-muted-foreground)' }}>
              {inv.issued_on || '—'}{inv.due_on ? ` · due ${inv.due_on}` : ''}
            </span>
          </div>
          <span style={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>₹{inv.total.toLocaleString('en-IN')}</span>
          <Tooltip content="View invoice">
            <IconBtn type="button" onClick={() => onView(inv)} style={{ padding: 4 }}><Eye style={{ width: 13, height: 13 }} /></IconBtn>
          </Tooltip>
          {inv.status !== 'paid' && (
            <Tooltip content="Mark as paid (cash/manual)">
              <IconBtn type="button" onClick={() => onMarkPaid(inv.id)} style={{ padding: 4, color: 'var(--ledgr-success)' }}>
                <CheckCircle2 style={{ width: 13, height: 13 }} />
              </IconBtn>
            </Tooltip>
          )}
          <Tooltip content="Edit invoice">
            <IconBtn type="button" onClick={() => onEdit(inv)} style={{ padding: 4 }}><Pencil style={{ width: 13, height: 13 }} /></IconBtn>
          </Tooltip>
          <Tooltip content="Delete invoice">
            <IconBtn type="button" onClick={() => onDelete(inv)} style={{ padding: 4, color: 'var(--ledgr-destructive)' }}><Trash2 style={{ width: 13, height: 13 }} /></IconBtn>
          </Tooltip>
        </MDItemRow>
      ))}
    </MDGroup>
  );
}

function ByClientView({
  invoices,
  clients,
  isLoading,
  onViewInvoice,
  onEdit,
  onDelete,
}: {
  invoices: Invoice[];
  clients: Client[];
  isLoading: boolean;
  onViewInvoice: (inv: Invoice) => void;
  onEdit: (inv: Invoice) => void;
  onDelete: (inv: Invoice) => void;
}) {
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [selectedClientId, setSelectedClientId] = useState<string | null>(null);

  // Mark-paid dialog state (by-client view)
  const [markPaidTarget, setMarkPaidTarget] = useState<Invoice | null>(null);
  const [paymentMethod, setPaymentMethod] = useState('upi');
  const [paymentRef, setPaymentRef] = useState('');

  const markPaid = useMutation({
    mutationFn: ({ id, payment_method, payment_reference }: { id: string; payment_method: string; payment_reference?: string }) =>
      api.post(`/invoices/${id}/mark-paid`, { payment_method, payment_reference: payment_reference || null }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      toast.success('Invoice marked as paid');
      setMarkPaidTarget(null); setPaymentMethod('upi'); setPaymentRef('');
    },
    onError: (err: unknown) => toast.error('Could not mark paid', { description: err instanceof Error ? err.message : undefined }),
  });

  const handleMarkPaidOpen = (inv: Invoice) => {
    setMarkPaidTarget(inv);
    setPaymentMethod('upi');
    setPaymentRef('');
  };

  // Group invoices by client
  const byClient = useMemo(() => {
    const map = new Map<string, { clientId: string; name: string; invoices: Invoice[] }>();
    for (const inv of invoices) {
      const key = inv.client_id;
      if (!map.has(key)) map.set(key, { clientId: inv.client_id, name: inv.client_name || 'Unknown', invoices: [] });
      map.get(key)!.invoices.push(inv);
    }
    // Sort clients by outstanding amount desc (most urgent first)
    return Array.from(map.values()).sort((a, b) => {
      const outA = a.invoices.filter(i => ['sent', 'overdue'].includes(i.status)).reduce((s, i) => s + i.total, 0);
      const outB = b.invoices.filter(i => ['sent', 'overdue'].includes(i.status)).reduce((s, i) => s + i.total, 0);
      return outB - outA;
    });
  }, [invoices]);

  const filteredClients = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q ? byClient.filter(c => c.name.toLowerCase().includes(q)) : byClient;
  }, [byClient, search]);

  // Default the right panel to the most-urgent client once data arrives.
  const effectiveSelectedId = selectedClientId ?? filteredClients[0]?.clientId ?? null;
  const selected = byClient.find(c => c.clientId === effectiveSelectedId) ?? null;

  // Build the consolidated outstanding reminder + send via WhatsApp (or copy as fallback)
  const sendPaymentReminder = (clientId: string, name: string, clientInvs: Invoice[], outstanding: number) => {
    const unpaid = clientInvs.filter(i => ['sent', 'overdue'].includes(i.status));
    const refList = unpaid.map(i => `• ${i.number} — ₹${i.total.toLocaleString('en-IN')}${i.status === 'overdue' ? ' (overdue)' : ''}`).join('\n');
    const msg =
      `Dear ${name},\n\n` +
      `This is a gentle reminder regarding the following pending invoice${unpaid.length > 1 ? 's' : ''}:\n${refList}\n\n` +
      `Total Outstanding: ₹${outstanding.toLocaleString('en-IN')}\n\n` +
      `Kindly arrange payment at your earliest convenience. Thank you!`;

    const client = clients.find(c => c.id === clientId);
    const mobile = client?.mobile || client?.phone || '';
    if (mobile.replace(/\D/g, '')) {
      openWhatsApp(mobile, msg);
      toast.success(`Opening WhatsApp for ${name}`, { description: `₹${outstanding.toLocaleString('en-IN')} across ${unpaid.length} invoice${unpaid.length > 1 ? 's' : ''}` });
    } else {
      navigator.clipboard?.writeText(msg);
      toast.info(`No mobile on file for ${name}`, { description: 'Reminder copied to clipboard — paste into email or WhatsApp.' });
    }
  };

  if (isLoading) {
    return <Stack gap={3} style={{ paddingTop: 16 }}>{[1, 2, 3].map(i => <Skeleton key={i} height={120} />)}</Stack>;
  }

  if (byClient.length === 0) {
    return (
      <EmptyState
        icon={<CircleDollarSign />}
        title="No invoices yet"
        description="Create invoices for clients to see a consolidated billing view here."
      />
    );
  }

  const sel = selected;
  const selInvs = sel?.invoices ?? [];
  const sTotal = selInvs.reduce((s, i) => s + i.total, 0);
  const sPaid = selInvs.filter(i => i.status === 'paid').reduce((s, i) => s + i.total, 0);
  const sOut = selInvs.filter(i => ['sent', 'overdue'].includes(i.status)).reduce((s, i) => s + i.total, 0);
  const sOverdue = selInvs.filter(i => i.status === 'overdue').length;
  const sPct = sTotal > 0 ? Math.round((sPaid / sTotal) * 100) : 0;

  return (
    <div style={{ paddingTop: 8 }}>
      <MDShell>
        {/* Left — client list, sorted by outstanding */}
        <MDLeft>
          <MDLeftTop>
            <MDLeftTitle>Clients · {byClient.length}</MDLeftTitle>
            <MDSearchWrap>
              <Search className="s" />
              <Input placeholder="Search clients…" value={search} onChange={e => setSearch(e.target.value)} style={{ paddingLeft: 30, fontSize: 13 }} />
            </MDSearchWrap>
          </MDLeftTop>
          <MDList>
            {filteredClients.length === 0 ? (
              <div style={{ padding: '28px 16px', textAlign: 'center', color: 'var(--ledgr-muted-foreground)', fontSize: 13 }}>No clients match.</div>
            ) : filteredClients.map(c => {
              const out = c.invoices.filter(i => ['sent', 'overdue'].includes(i.status)).reduce((s, i) => s + i.total, 0);
              const od = c.invoices.some(i => i.status === 'overdue');
              return (
                <MDRow key={c.clientId} $selected={c.clientId === effectiveSelectedId} onClick={() => setSelectedClientId(c.clientId)}>
                  <MDAvatar>{c.name.charAt(0).toUpperCase()}</MDAvatar>
                  <MDRowInfo>
                    <MDRowName>{c.name}</MDRowName>
                    <MDRowMeta>{c.invoices.length} invoice{c.invoices.length !== 1 ? 's' : ''}</MDRowMeta>
                  </MDRowInfo>
                  <MDRowBadge $tone={out === 0 ? 'success' : od ? 'destructive' : 'warning'}>
                    {out === 0 ? '✓ Paid up' : `₹${out.toLocaleString('en-IN')}`}
                  </MDRowBadge>
                </MDRow>
              );
            })}
          </MDList>
        </MDLeft>

        {/* Right — selected client's invoices, grouped by status */}
        <MDRight>
          {!sel ? (
            <MDEmptyRight>
              <EmptyState icon={<CircleDollarSign />} title="Select a client" description="Choose a client to see their invoices and collection status." />
            </MDEmptyRight>
          ) : (
            <>
              <MDRightHeader>
                <Stack direction="row" align="start" justify="between" gap={3}>
                  <div>
                    <MDRightTitle>{sel.name}</MDRightTitle>
                    <MDStatRow style={{ marginTop: 6 }}>
                      <MDStatPill $tone="muted"><CircleDollarSign /> ₹{sTotal.toLocaleString('en-IN')} billed</MDStatPill>
                      <MDStatPill $tone="success"><CheckCircle2 /> ₹{sPaid.toLocaleString('en-IN')} collected</MDStatPill>
                      <MDStatPill $tone={sOut > 0 ? 'warning' : 'success'}><Clock /> ₹{sOut.toLocaleString('en-IN')} outstanding</MDStatPill>
                      {sOverdue > 0 && <MDStatPill $tone="destructive"><AlertCircle /> {sOverdue} overdue</MDStatPill>}
                      <MDStatPill $tone="info"><TrendingUp /> {sPct}% collected</MDStatPill>
                    </MDStatRow>
                  </div>
                  {sOut > 0 && (
                    <Button size="sm" startIcon={<Send style={{ width: 13, height: 13 }} />}
                      onClick={() => sendPaymentReminder(sel.clientId, sel.name, selInvs, sOut)}>
                      Send reminder
                    </Button>
                  )}
                </Stack>
              </MDRightHeader>

              <MDRightBody>
                {INV_GROUPS.map(g => {
                  const items = selInvs.filter(i => g.match(i.status)).sort((a, b) => (b.issued_on || '') > (a.issued_on || '') ? 1 : -1);
                  if (items.length === 0) return null;
                  return (
                    <BillingInvoiceGroup
                      key={g.key}
                      group={g}
                      items={items}
                      defaultOpen={g.key !== 'paid'}
                      onView={onViewInvoice}
                      onMarkPaid={(id) => {
                        const inv = items.find(i => i.id === id);
                        if (inv) handleMarkPaidOpen(inv);
                      }}
                      onEdit={onEdit}
                      onDelete={onDelete}
                    />
                  );
                })}
              </MDRightBody>
            </>
          )}
        </MDRight>
      </MDShell>

      <Dialog
        open={!!markPaidTarget}
        onOpenChange={(o) => { if (!o) { setMarkPaidTarget(null); setPaymentMethod('upi'); setPaymentRef(''); } }}
        title="Mark Invoice as Paid"
        description={markPaidTarget ? `Record payment for ${markPaidTarget.number} (₹${markPaidTarget.total.toLocaleString('en-IN')})` : undefined}
        size="sm"
      >
        <Stack gap={4}>
          <Stack gap={1}>
            <Label>Payment Method</Label>
            <Select value={paymentMethod} onChange={setPaymentMethod} options={[
              { value: 'upi', label: 'UPI' },
              { value: 'card', label: 'Credit / Debit Card' },
              { value: 'bank_transfer', label: 'Bank Transfer (NEFT/RTGS)' },
              { value: 'cash', label: 'Cash' },
              { value: 'cheque', label: 'Cheque' },
            ]} />
          </Stack>
          <Stack gap={1}>
            <Label>Payment Reference (optional)</Label>
            <Input value={paymentRef} onChange={(e) => setPaymentRef(e.target.value)} placeholder="e.g. UPI Transaction ID or Cheque No." />
          </Stack>
          <Stack direction="row" justify="end" gap={2}>
            <Button variant="outline" size="sm" onClick={() => setMarkPaidTarget(null)}>Cancel</Button>
            <Button
              size="sm"
              loading={markPaid.isPending}
              onClick={() => markPaidTarget && markPaid.mutate({ id: markPaidTarget.id, payment_method: paymentMethod, payment_reference: paymentRef })}
              style={{ background: 'var(--ledgr-success)', borderColor: 'var(--ledgr-success)' }}
            >
              Record Payment
            </Button>
          </Stack>
        </Stack>
      </Dialog>
    </div>
  );
}

