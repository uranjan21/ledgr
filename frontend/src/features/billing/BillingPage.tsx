/**
 * BillingPage — fully migrated to @ledgr/ui. No Tailwind, no shadcn.
 */
import React, { useState, useMemo } from 'react';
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
  PageHeader, EmptyState, Skeleton, Stack, Badge, StatCard,
  ConfirmDialog, DatePicker,
  toast,
} from '@ledgr/ui';
import {
  Plus, IndianRupee, FileText, RefreshCw, Zap, ToggleLeft, ToggleRight, Trash2,
  TrendingUp, Send, CheckCircle2, Clock, ArrowUpDown, Search,
  Calendar, AlertCircle, CircleDollarSign, ReceiptText, Repeat, Eye,
  MoreHorizontal, CreditCard, Ban, Download,
} from 'lucide-react';
import { api } from '@/api/client';
import { INVOICE_STATUS_OPTIONS, BILLING_FREQ_OPTIONS } from '@/lib/selectIcons';
import type { Invoice, Client, Firm, RecurringBilling } from '@/types';
import { InvoiceReceipt } from './InvoiceReceipt';

/* ── Constants ──────────────────────────────────────────────────────── */

type SortField = 'date' | 'amount' | 'status' | 'client';
type SortDir = 'asc' | 'desc';

const STATUS_TONE: Record<string, 'neutral' | 'info' | 'success' | 'destructive'> = {
  draft: 'neutral', sent: 'info', paid: 'success', overdue: 'destructive',
};

const STATUS_ICONS: Record<string, React.ElementType> = {
  draft: FileText, sent: Send, paid: CheckCircle2, overdue: AlertCircle,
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

const StatGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: ${({ theme }) => theme.spacing[3]};

  @media (min-width: ${({ theme }) => theme.breakpoint.lg}) {
    grid-template-columns: repeat(5, 1fr);
  }
`;

const Toolbar = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[3]};
  flex-wrap: wrap;
`;

const SearchWrap = styled.div`
  position: relative;
  flex: 1;
  max-width: 20rem;
`;

const SearchIcon = styled(Search)`
  position: absolute;
  left: 10px;
  top: 50%;
  transform: translateY(-50%);
  width: 14px;
  height: 14px;
  color: ${({ theme }) => theme.color.mutedForeground};
  pointer-events: none;
`;

const TableHeader = styled.div<{ $cols: string }>`
  display: grid;
  grid-template-columns: ${({ $cols }) => $cols};
  gap: ${({ theme }) => theme.spacing[3]};
  padding: ${({ theme }) => `${theme.spacing[3]} ${theme.spacing[4]}`};
  background: ${({ theme }) => theme.color.card};
  border-bottom: 1px solid ${({ theme }) => theme.color.border};
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
  letter-spacing: 0.02em;
  color: ${({ theme }) => theme.color.mutedForeground};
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

const StatusIconBox = styled.div<{ $tone: 'neutral' | 'info' | 'success' | 'destructive' }>`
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
  }[$tone])};
  color: ${({ theme, $tone }) => ({
    neutral:     theme.color.mutedForeground,
    info:        theme.color.info,
    success:     theme.color.success,
    destructive: theme.color.destructive,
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

const ProgressBar = styled.div`
  flex: 1;
  height: 6px;
  background: ${({ theme }) => theme.color.muted};
  border-radius: ${({ theme }) => theme.radii.full};
  overflow: hidden;
`;

const ProgressFill = styled.div<{ $width: number }>`
  height: 100%;
  width: ${({ $width }) => $width}%;
  background: ${({ theme }) => theme.color.success};
  border-radius: ${({ theme }) => theme.radii.full};
  transition: width ${({ theme }) => theme.motion.duration.slow} ${({ theme }) => theme.motion.easing.standard};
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
  const [statusFilter, setStatusFilter] = useState('all');
  const [receiptInv, setReceiptInv] = useState<Invoice | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [showCreateRecurring, setShowCreateRecurring] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortField, setSortField] = useState<SortField>('date');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const queryClient = useQueryClient();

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

  const updateStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) => api.patch(`/invoices/${id}`, { status }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['invoices'] }),
  });

  const totalBilled = invoices.reduce((s, i) => s + i.total, 0);
  const totalPaid = invoices.filter(i => i.status === 'paid').reduce((s, i) => s + i.total, 0);
  const totalOutstanding = invoices.filter(i => ['sent', 'overdue'].includes(i.status)).reduce((s, i) => s + i.total, 0);
  const recurringMonthly = recurringBillings
    .filter(r => r.is_active && r.frequency === 'monthly')
    .reduce((s, r) => s + r.amount, 0);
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
        eyebrow="Revenue Management"
        title="Billing & Invoices"
        subtitle={`${invoices.length} invoices · ${recurringBillings.filter(r => r.is_active).length} recurring`}
        actions={
          <Stack direction="row" gap={2}>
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
            <StatGrid>
              <StatCard label="Total Billed"     value={<><IndianRupee size={20} />{totalBilled.toLocaleString()}</>}  icon={<CircleDollarSign />} />
              <StatCard label="Collected"        value={<><IndianRupee size={20} />{totalPaid.toLocaleString()}</>}    icon={<CheckCircle2 />}     tone="success" />
              <StatCard label="Outstanding"      value={<><IndianRupee size={20} />{totalOutstanding.toLocaleString()}</>} icon={<Clock />}            tone="warning" />
              <StatCard label="Recurring/Month"  value={<><IndianRupee size={20} />{recurringMonthly.toLocaleString()}</>} icon={<Repeat />}           tone="primary" />
              <StatCard
                label="Collection Rate"
                value={
                  <Stack direction="row" align="center" gap={3}>
                    <span>{collectionRate}%</span>
                    <ProgressBar><ProgressFill $width={collectionRate} /></ProgressBar>
                  </Stack>
                }
                icon={<TrendingUp />}
                tone="success"
              />
            </StatGrid>
            <Toolbar>
              <SearchWrap>
                <SearchIcon aria-hidden="true" />
                <Input
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder="Search invoices..."
                  style={{ paddingLeft: 32 }}
                  aria-label="Search invoices"
                />
              </SearchWrap>
              <div style={{ width: 144 }}>
                <Select
                  value={statusFilter}
                  onChange={setStatusFilter}
                  options={INVOICE_STATUS_OPTIONS}
                  aria-label="Invoice status filter"
                />
              </div>
              <Stack direction="row" gap={1} style={{ marginLeft: 'auto' }}>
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
              </Stack>
            </Toolbar>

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
                      <TableRow key={inv.id} $cols={InvoiceCols}>
                        <Stack direction="row" align="center" gap={3}>
                          <StatusIconBox $tone={tone}><StatusIcon /></StatusIconBox>
                          <div>
                            <InvoiceNumber>{inv.number}</InvoiceNumber>
                            <Badge tone={tone} size="sm">{inv.status}</Badge>
                          </div>
                        </Stack>
                        <Cell>
                          <CellTitle>{inv.client_name}</CellTitle>
                          <CellSub>{inv.line_items.length} item{inv.line_items.length !== 1 ? 's' : ''}</CellSub>
                        </Cell>
                        <Cell>
                          <CellTitle style={{ fontWeight: 400 }}>{inv.issued_on || 'Not issued'}</CellTitle>
                        </Cell>
                        <Cell $align="right">
                          <Amount>₹{inv.total.toLocaleString()}</Amount>
                          {inv.gst_amount > 0 && <TinyHint>incl. GST ₹{inv.gst_amount.toLocaleString()}</TinyHint>}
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
                              {inv.status === 'draft' && (
                                <DropdownMenuItem onSelect={() => updateStatus.mutate({ id: inv.id, status: 'sent' })}>
                                  <Send />Mark as Sent
                                </DropdownMenuItem>
                              )}
                              {(inv.status === 'sent' || inv.status === 'overdue') && (
                                <DropdownMenuItem onSelect={() => updateStatus.mutate({ id: inv.id, status: 'paid' })}>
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
                              <DropdownMenuItem onSelect={() => setReceiptInv(inv)}>
                                <Download />View / Print
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </ActionsCell>
                      </TableRow>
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
          <ByClientView invoices={invoices} clients={clients} isLoading={isLoading} onViewInvoice={setReceiptInv} />
        </TabsContent>
      </Tabs>

      <CreateInvoiceDialog open={showCreate} onClose={() => setShowCreate(false)} />
      <CreateRecurringDialog open={showCreateRecurring} onClose={() => setShowCreateRecurring(false)} />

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

  const isDue = new Date(rb.next_billing_date) <= new Date();

  return (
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
    </TableRow>
  );
}

/* ── Create Invoice Dialog ──────────────────────────────────────────── */

function CreateInvoiceDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const queryClient = useQueryClient();
  const { data: clients = [] } = useQuery<Client[]>({ queryKey: ['clients'], queryFn: () => api.get('/clients') });
  const [form, setForm] = useState({ client_id: '', number: '', description: '', quantity: 1, rate: 0, gst_rate: 18 });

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
      toast.success('Invoice created');
      onClose();
    },
    onError: (err: unknown) => toast.error('Could not create invoice', { description: err instanceof Error ? err.message : undefined }),
  });

  return (
    <Dialog open={open} onOpenChange={onClose} title="Create Invoice" size="md">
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
            <Button type="submit" loading={mutation.isPending} disabled={!form.client_id}>Create Invoice</Button>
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

/* ── By-Client Consolidated View ────────────────────────────────────── */

const ClientCard = styled.div`
  background: ${({ theme }) => theme.color.card};
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radii.lg};
  overflow: hidden;
`;

const ClientCardHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: ${({ theme }) => `${theme.spacing[3]} ${theme.spacing[4]}`};
  background: ${({ theme }) => theme.color.muted + '40'};
  border-bottom: 1px solid ${({ theme }) => theme.color.border};
  gap: ${({ theme }) => theme.spacing[3]};
  flex-wrap: wrap;
`;

const ClientCardName = styled.p`
  margin: 0;
  font-size: ${({ theme }) => theme.typography.fontSize.base};
  font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
`;

const ClientKpiRow = styled.div`
  display: flex;
  gap: ${({ theme }) => theme.spacing[4]};
  flex-wrap: wrap;
`;

const ClientKpi = styled.div<{ $tone?: 'success' | 'warning' | 'destructive' }>`
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 80px;
`;

const KpiVal = styled.span<{ $tone?: 'success' | 'warning' | 'destructive' }>`
  font-size: ${({ theme }) => theme.typography.fontSize.sm};
  font-weight: ${({ theme }) => theme.typography.fontWeight.bold};
  font-variant-numeric: tabular-nums;
  color: ${({ theme, $tone }) =>
    $tone === 'success' ? theme.color.success :
    $tone === 'warning' ? theme.color.warning :
    $tone === 'destructive' ? theme.color.destructive :
    theme.color.foreground};
`;

const KpiLbl = styled.span`
  font-size: 10px;
  color: ${({ theme }) => theme.color.mutedForeground};
  text-transform: uppercase;
  letter-spacing: 0.06em;
`;

const ClientProgress = styled.div`
  height: 3px;
  background: ${({ theme }) => theme.color.muted};
  border-radius: ${({ theme }) => theme.radii.full};
  overflow: hidden;
  width: 80px;
`;

const ClientProgressFill = styled.div<{ $pct: number }>`
  height: 100%;
  width: ${({ $pct }) => Math.min($pct, 100)}%;
  background: ${({ theme, $pct }) => $pct === 100 ? theme.color.success : theme.color.primary};
  border-radius: ${({ theme }) => theme.radii.full};
`;

const ClientInvoiceRow = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr auto auto 80px;
  gap: ${({ theme }) => theme.spacing[3]};
  align-items: center;
  padding: ${({ theme }) => `${theme.spacing[2]} ${theme.spacing[4]}`};
  border-top: 1px solid ${({ theme }) => theme.color.border};
  font-size: ${({ theme }) => theme.typography.fontSize.sm};

  &:hover { background: ${({ theme }) => theme.color.muted + '40'}; }
`;

function ByClientView({
  invoices,
  clients,
  isLoading,
  onViewInvoice,
}: {
  invoices: Invoice[];
  clients: Client[];
  isLoading: boolean;
  onViewInvoice: (inv: Invoice) => void;
}) {
  const queryClient = useQueryClient();

  const updateStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      api.patch(`/invoices/${id}`, { status, ...(status === 'paid' ? { paid_on: new Date().toISOString().split('T')[0] } : {}) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });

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
    const mobile = (client?.mobile || client?.phone || '').replace(/[^0-9]/g, '');
    if (mobile) {
      window.open(`https://wa.me/${mobile.startsWith('91') ? mobile : '91' + mobile}?text=${encodeURIComponent(msg)}`, '_blank');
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

  return (
    <Stack gap={4} style={{ paddingTop: 8 }}>
      <p style={{ margin: 0, fontSize: 13, color: 'var(--ledgr-muted-foreground)' }}>
        {byClient.length} clients · sorted by outstanding amount
      </p>
      {byClient.map(({ clientId, name, invoices: clientInvs }) => {
        const total = clientInvs.reduce((s, i) => s + i.total, 0);
        const paid = clientInvs.filter(i => i.status === 'paid').reduce((s, i) => s + i.total, 0);
        const outstanding = clientInvs.filter(i => ['sent', 'overdue'].includes(i.status)).reduce((s, i) => s + i.total, 0);
        const overdueCount = clientInvs.filter(i => i.status === 'overdue').length;
        const collPct = total > 0 ? Math.round((paid / total) * 100) : 0;

        return (
          <ClientCard key={clientId}>
            <ClientCardHeader>
              <div>
                <ClientCardName>{name}</ClientCardName>
                <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--ledgr-muted-foreground)' }}>
                  {clientInvs.length} invoice{clientInvs.length !== 1 ? 's' : ''}
                </p>
              </div>

              <ClientKpiRow>
                <ClientKpi>
                  <KpiVal>₹{total.toLocaleString('en-IN')}</KpiVal>
                  <KpiLbl>Total Billed</KpiLbl>
                </ClientKpi>
                <ClientKpi>
                  <KpiVal $tone="success">₹{paid.toLocaleString('en-IN')}</KpiVal>
                  <KpiLbl>Collected</KpiLbl>
                </ClientKpi>
                <ClientKpi>
                  <KpiVal $tone={outstanding > 0 ? 'warning' : 'success'}>
                    ₹{outstanding.toLocaleString('en-IN')}
                  </KpiVal>
                  <KpiLbl>Outstanding</KpiLbl>
                </ClientKpi>
                {overdueCount > 0 && (
                  <ClientKpi>
                    <KpiVal $tone="destructive">{overdueCount}</KpiVal>
                    <KpiLbl>Overdue</KpiLbl>
                  </ClientKpi>
                )}
                <ClientKpi>
                  <Stack direction="row" align="center" gap={1}>
                    <KpiVal>{collPct}%</KpiVal>
                  </Stack>
                  <ClientProgress><ClientProgressFill $pct={collPct} /></ClientProgress>
                  <KpiLbl>Collected</KpiLbl>
                </ClientKpi>
              </ClientKpiRow>

              {outstanding > 0 && (
                <Button
                  size="sm"
                  variant="outline"
                  startIcon={<Send style={{ width: 13, height: 13 }} />}
                  onClick={() => sendPaymentReminder(clientId, name, clientInvs, outstanding)}
                >
                  Send Reminder
                </Button>
              )}
            </ClientCardHeader>

            {/* Invoice rows */}
            {clientInvs.sort((a, b) => (b.issued_on || '') > (a.issued_on || '') ? 1 : -1).map(inv => {
              const tone = STATUS_TONE[inv.status] || 'neutral';
              const StatusIcon = STATUS_ICONS[inv.status] || FileText;
              return (
                <ClientInvoiceRow key={inv.id}>
                  <Stack direction="row" align="center" gap={2}>
                    <StatusIconBox $tone={tone} style={{ width: 24, height: 24 }}>
                      <StatusIcon style={{ width: 12, height: 12 }} />
                    </StatusIconBox>
                    <span style={{ fontFamily: 'var(--ledgr-font-mono)', fontSize: 12 }}>{inv.number}</span>
                  </Stack>
                  <span style={{ color: 'var(--ledgr-muted-foreground)', fontSize: 12 }}>{inv.issued_on || '—'}</span>
                  <Badge tone={tone} size="sm">{inv.status}</Badge>
                  <span style={{ fontWeight: 600, textAlign: 'right' }}>₹{inv.total.toLocaleString('en-IN')}</span>
                  <Stack direction="row" gap={1} justify="end">
                    <Tooltip content="View invoice">
                      <IconBtn type="button" onClick={() => onViewInvoice(inv)} style={{ padding: 4 }}>
                        <Eye style={{ width: 13, height: 13 }} />
                      </IconBtn>
                    </Tooltip>
                    {inv.status !== 'paid' && (
                      <Tooltip content="Mark as Paid (cash/manual)">
                        <IconBtn
                          type="button"
                          onClick={() => updateStatus.mutate({ id: inv.id, status: 'paid' })}
                          style={{ padding: 4, color: 'var(--ledgr-success)' }}
                        >
                          <CheckCircle2 style={{ width: 13, height: 13 }} />
                        </IconBtn>
                      </Tooltip>
                    )}
                  </Stack>
                </ClientInvoiceRow>
              );
            })}
          </ClientCard>
        );
      })}
    </Stack>
  );
}

