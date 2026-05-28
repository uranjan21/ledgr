/**
 * Unified Filing Hub — GST + TDS + ROC/MCA + ITR
 * All @ledgr/ui. No Tailwind, no shadcn.
 *
 * Tab structure:
 *   GST    → GSTFilingCycle API (full workflow, same as before)
 *   TDS    → ComplianceEvent API (kinds: tds_payment, tds_return)
 *   ROC    → ComplianceEvent API (kinds: roc_aoc4, roc_mgt7, roc_form11, roc_form8)
 *   ITR    → ComplianceEvent API (kinds: itr, tax_audit, advance_tax)
 *
 * Post-filing: when status → 'filed', auto-invoice + success message are
 * created server-side. The UI surfaces a success dialog with WhatsApp compose.
 */
import React, { useState, useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import styled, { keyframes, css } from 'styled-components';
import {
  Button, Input, Label, Textarea,
  Select, Dialog, Tooltip, Checkbox,
  SegmentedControl, EmptyState, Skeleton, Stack, Badge,
  PageHeader, Tabs, TabsList, TabsTrigger, TabsContent,
} from '@ledgr/ui';
import {
  FileText, Phone, MessageSquare, ExternalLink, Search,
  CheckCircle2, AlertCircle, Circle, Send as SendIcon,
  ShieldCheck, Loader2, XCircle,
  Zap, BarChart3, Plus, Send, Clock, IndianRupee, X,
  Upload, Mail, CreditCard, Percent, Building2, Calculator,
} from 'lucide-react';
import { api } from '@/api/client';
import type { GSTFilingCycle, FilingSummary, ComplianceEvent } from '@/types';

/* ── Portal URLs ────────────────────────────────────────────────────── */

const PORTAL_URLS: Record<string, string> = {
  gst: 'https://www.gst.gov.in/',
  tds: 'https://efiling.incometax.gov.in/',
  roc: 'https://www.mca.gov.in/mcafoportal/showLoginPage.do',
  itr: 'https://www.incometax.gov.in/iec/foportal',
};

const FILING_TYPE_CONFIG: Record<string, {
  label: string;
  kinds: string;
  portalLabel: string;
  eyebrow: string;
  description: string;
}> = {
  tds: {
    label: 'TDS',
    kinds: 'tds_payment,tds_return',
    portalLabel: 'Open TRACES / ITD',
    eyebrow: 'TDS Compliance',
    description: 'Track TDS payments and quarterly return filing (24Q/26Q) for all clients.',
  },
  roc: {
    label: 'ROC / MCA',
    kinds: 'roc_aoc4,roc_mgt7,roc_form11,roc_form8',
    portalLabel: 'Open MCA21',
    eyebrow: 'ROC / MCA Compliance',
    description: 'Track annual ROC filings — AOC-4, MGT-7 for Pvt Ltd; Form 8, Form 11 for LLPs.',
  },
  itr: {
    label: 'ITR / Tax',
    kinds: 'itr,tax_audit,advance_tax',
    portalLabel: 'Open ITD Portal',
    eyebrow: 'Income Tax Compliance',
    description: 'Track ITR filing, tax audit reports (3CA/3CB), and advance tax payments.',
  },
};

/* ── Shared status config ───────────────────────────────────────────── */

type FilingStatusTone = 'neutral' | 'warning' | 'info' | 'primary' | 'accent' | 'success';

const STATUS_CONFIG: Record<string, { label: string; tone: FilingStatusTone }> = {
  pending_data:       { label: 'Pending Data',  tone: 'neutral' },
  data_requested:     { label: 'Requested',     tone: 'warning' },
  data_received:      { label: 'Data Received', tone: 'info' },
  data_verified:      { label: 'Verified',      tone: 'primary' },
  filing_in_progress: { label: 'Filing…',       tone: 'accent' },
  filed:              { label: 'Filed',          tone: 'success' },
};

const NEXT_STATUS: Record<string, string> = {
  pending_data:       'data_requested',
  data_requested:     'data_received',
  data_received:      'data_verified',
  data_verified:      'filing_in_progress',
  filing_in_progress: 'filed',
  filed:              'filed',
};

/** Normalize ComplianceEvent statuses to our 6-state workflow */
function normalizeStatus(s: string): string {
  if (['upcoming', 'due', 'overdue'].includes(s)) return 'pending_data';
  if (s === 'na') return 'pending_data';
  return s; // already a workflow status
}

const DOC_STATUS_CONFIG: Record<string, { label: string }> = {
  not_received:       { label: 'Not Received' },
  partially_received: { label: 'Partial' },
  received:           { label: 'Received' },
};

const PRIORITY_TONE: Record<string, 'destructive' | 'warning' | 'success'> = {
  high: 'destructive', medium: 'warning', low: 'success',
};

/* ── Status option icons ────────────────────────────────────────────── */

const SZ = { width: 12, height: 12, flexShrink: 0 } as const;

/** Lucide icon per filing status value */
const STATUS_ICON: Record<string, React.ReactElement> = {
  pending_data:       <Clock      {...SZ} style={{ color: 'var(--ledgr-muted-foreground)' }} />,
  data_requested:     <SendIcon   {...SZ} style={{ color: 'var(--ledgr-warning)' }} />,
  data_received:      <FileText   {...SZ} style={{ color: 'var(--ledgr-info)' }} />,
  data_verified:      <ShieldCheck {...SZ} style={{ color: 'var(--ledgr-primary)' }} />,
  filing_in_progress: <Loader2    {...SZ} style={{ color: 'var(--ledgr-accent)' }} />,
  filed:              <CheckCircle2 {...SZ} style={{ color: 'var(--ledgr-success)' }} />,
};

/** Lucide icon per doc status value */
const DOC_STATUS_ICON: Record<string, React.ReactElement> = {
  not_received:       <XCircle    {...SZ} style={{ color: 'var(--ledgr-destructive)' }} />,
  partially_received: <AlertCircle {...SZ} style={{ color: 'var(--ledgr-warning)' }} />,
  received:           <CheckCircle2 {...SZ} style={{ color: 'var(--ledgr-success)' }} />,
};

/** Status options with leading icon — use everywhere instead of inline maps */
const STATUS_OPTIONS = Object.entries(STATUS_CONFIG).map(([k, v]) => ({
  value: k,
  label: v.label,
  icon: STATUS_ICON[k],
}));

/** All-statuses filter options (includes 'all' sentinel with no icon) */
const STATUS_FILTER_OPTIONS = [
  { value: 'all', label: 'All statuses' },
  ...STATUS_OPTIONS,
];

/** Doc status options with leading icon */
const DOC_STATUS_OPTIONS = Object.entries(DOC_STATUS_CONFIG).map(([k, v]) => ({
  value: k,
  label: v.label,
  icon: DOC_STATUS_ICON[k],
}));

/* ── Period helpers ─────────────────────────────────────────────────── */

function currentMonthPeriod() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
function currentQuarterPeriod() {
  const m = new Date().getMonth();
  return `${new Date().getFullYear()}-Q${Math.floor(m / 3) + 1}`;
}
function currentFYPeriod() {
  const y = new Date().getFullYear();
  const m = new Date().getMonth();
  return m >= 3 ? `${y}-${(y + 1) % 100}` : `${y - 1}-${y % 100}`;
}

/* ── Styled atoms ───────────────────────────────────────────────────── */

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

/* ── Filing Progress Strip ──────────────────────────────────────────── */

const ProgressStrip = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[4]};
  background: ${({ theme }) => theme.color.card};
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radii.lg};
  padding: ${({ theme }) => `${theme.spacing[3]} ${theme.spacing[4]}`};
  flex-wrap: wrap;
  min-height: 52px;
`;

const FiledKPI = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 64px;
`;

const FiledCount = styled.span`
  font-size: ${({ theme }) => theme.typography.fontSize.xl};
  font-family: ${({ theme }) => theme.typography.fontFamily.serif};
  font-weight: ${({ theme }) => theme.typography.fontWeight.bold};
  font-variant-numeric: tabular-nums;
  color: ${({ theme }) => theme.color.success};
  line-height: 1;
`;

const FiledSub = styled.span`
  font-size: 10px;
  font-weight: ${({ theme }) => theme.typography.fontWeight.medium};
  color: ${({ theme }) => theme.color.mutedForeground};
  text-transform: uppercase;
  letter-spacing: 0.06em;
`;

const ProgressTrack = styled.div`
  flex: 1;
  min-width: 80px;
  max-width: 180px;
  display: flex;
  flex-direction: column;
  gap: 4px;
`;

const ProgressBar = styled.div`
  height: 6px;
  background: ${({ theme }) => theme.color.muted};
  border-radius: 9999px;
  overflow: hidden;
`;

const ProgressFill = styled.div<{ $pct: number }>`
  height: 100%;
  width: ${({ $pct }) => Math.min($pct, 100)}%;
  background: ${({ theme }) => theme.color.success};
  border-radius: 9999px;
  transition: width 0.3s ease;
`;

const ProgressPct = styled.span`
  font-size: 10px;
  color: ${({ theme }) => theme.color.mutedForeground};
  font-variant-numeric: tabular-nums;
`;

const StripDivider = styled.div`
  width: 1px;
  height: 24px;
  background: ${({ theme }) => theme.color.border};
  flex-shrink: 0;
`;

const StripStat = styled.div`
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  white-space: nowrap;
`;

const StripDot = styled.span<{ $c: string }>`
  width: 7px; height: 7px;
  border-radius: 50%;
  background: ${({ $c }) => $c};
  flex-shrink: 0;
`;

const StripNum = styled.span`
  font-variant-numeric: tabular-nums;
  font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
  color: ${({ theme }) => theme.color.foreground};
`;

const StripLbl = styled.span`
  color: ${({ theme }) => theme.color.mutedForeground};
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
  min-width: 12rem;
`;

const SearchIcon = styled(Search)`
  position: absolute;
  left: 12px;
  top: 50%;
  transform: translateY(-50%);
  width: 14px;
  height: 14px;
  color: ${({ theme }) => theme.color.mutedForeground};
  pointer-events: none;
`;

const SelectedBar = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[2]};
  margin-left: auto;
`;

const TableShell = styled.div`
  background: ${({ theme }) => theme.color.card};
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radii.lg};
  overflow: hidden;
`;

const TableScroll = styled.div`
  overflow-x: auto;
`;

const GST_COLS  = '32px 2fr 80px 140px 160px 110px 180px';
const COMP_COLS = '32px 2fr 120px 160px 180px';

const TableHeader = styled.div<{ $cols: string }>`
  display: grid;
  grid-template-columns: ${({ $cols }) => $cols};
  gap: ${({ theme }) => theme.spacing[2]};
  padding: ${({ theme }) => `${theme.spacing[2]} ${theme.spacing[4]}`};
  background: ${({ theme }) => theme.color.muted + '80'};
  border-bottom: 1px solid ${({ theme }) => theme.color.border};
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
  text-transform: uppercase;
  letter-spacing: ${({ theme }) => theme.typography.letterSpacing.wide};
  color: ${({ theme }) => theme.color.mutedForeground};
  min-width: 700px;
`;

const TableRow = styled.div<{ $selected: boolean; $cols: string }>`
  display: grid;
  grid-template-columns: ${({ $cols }) => $cols};
  gap: ${({ theme }) => theme.spacing[2]};
  padding: ${({ theme }) => `${theme.spacing[3]} ${theme.spacing[4]}`};
  align-items: center;
  border-top: 1px solid ${({ theme }) => theme.color.border};
  background: ${({ theme, $selected }) => $selected ? theme.color.primary + '0A' : 'transparent'};
  min-width: 700px;
  transition: background-color ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};
  &:hover { background: ${({ theme, $selected }) => $selected ? theme.color.primary + '15' : theme.color.muted + '40'}; }
`;

const ClientName = styled.p`
  margin: 0;
  font-size: ${({ theme }) => theme.typography.fontSize.base};
  font-weight: ${({ theme }) => theme.typography.fontWeight.medium};
  line-height: 1.2;
`;

const Mobile = styled.p`
  margin: 2px 0 0;
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  color: ${({ theme }) => theme.color.mutedForeground};
  display: inline-flex;
  align-items: center;
  gap: 4px;
  & svg { width: 12px; height: 12px; }
`;

const SubTitle = styled.p`
  margin: 2px 0 0;
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  color: ${({ theme }) => theme.color.mutedForeground};
`;

const DueDate = styled.span<{ $overdue: boolean }>`
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  font-variant-numeric: tabular-nums;
  color: ${({ theme, $overdue }) => $overdue ? theme.color.destructive : theme.color.mutedForeground};
  font-weight: ${({ $overdue }) => $overdue ? 600 : 400};
`;

const ActionsCell = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
`;

const ActionBtn = styled.button<{ $tone: 'primary' | 'success' | 'warning' }>`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 6px;
  border-radius: ${({ theme }) => theme.radii.sm};
  color: ${({ theme }) => theme.color.mutedForeground};
  background: transparent;
  border: none;
  cursor: pointer;
  transition: all ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};
  ${({ theme, $tone }) => ({
    primary: css`&:hover { color: ${theme.color.primary}; background: ${theme.color.primary + '15'}; }`,
    success: css`&:hover { color: ${theme.color.success}; background: ${theme.color.success + '15'}; }`,
    warning: css`&:hover { color: ${theme.color.warning}; background: ${theme.color.warning + '15'}; }`,
  }[$tone])}
  &:focus-visible { outline: 2px solid ${({ theme }) => theme.color.ring}; outline-offset: 2px; }
  & svg { width: 16px; height: 16px; }
`;

const DoneIndicator = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 11px;
  font-weight: ${({ theme }) => theme.typography.fontWeight.medium};
  color: ${({ theme }) => theme.color.success};
  & svg { width: 14px; height: 14px; }
`;

const FooterRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: ${({ theme }) => `${theme.spacing[2]} ${theme.spacing[4]}`};
  border-top: 1px solid ${({ theme }) => theme.color.border};
  background: ${({ theme }) => theme.color.muted + '60'};
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  color: ${({ theme }) => theme.color.mutedForeground};
  & .pct { color: ${({ theme }) => theme.color.success}; font-weight: ${({ theme }) => theme.typography.fontWeight.medium}; }
`;

const InfoNote = styled.div`
  background: ${({ theme }) => theme.color.info + '0F'};
  border: 1px solid ${({ theme }) => theme.color.info + '33'};
  border-radius: ${({ theme }) => theme.radii.lg};
  padding: ${({ theme }) => theme.spacing[3]};
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  color: ${({ theme }) => theme.color.info};
`;

const SuccessBanner = styled.div`
  border-radius: ${({ theme }) => theme.radii.lg};
  background: ${({ theme }) => theme.color.success + '15'};
  border: 1px solid ${({ theme }) => theme.color.success + '40'};
  padding: ${({ theme }) => theme.spacing[4]};
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  & svg { width: 32px; height: 32px; color: ${({ theme }) => theme.color.success}; }
  & strong { color: ${({ theme }) => theme.color.success}; }
  & p { margin: 0; font-size: ${({ theme }) => theme.typography.fontSize.xs}; color: ${({ theme }) => theme.color.success}; }
`;

const SelectedClientsBox = styled.div`
  background: ${({ theme }) => theme.color.success + '08'};
  border: 1px solid ${({ theme }) => theme.color.success + '40'};
  border-radius: ${({ theme }) => theme.radii.lg};
  padding: ${({ theme }) => theme.spacing[3]};
  display: flex;
  flex-direction: column;
  gap: 6px;
`;

const ChipList = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  max-height: 5rem;
  overflow-y: auto;
`;

const ContactCard = styled.div`
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radii.lg};
  padding: ${({ theme }) => theme.spacing[3]};
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing[2]};
`;

const MsgPreview = styled.pre`
  margin: 0;
  font-family: ${({ theme }) => theme.typography.fontFamily.sans};
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  color: ${({ theme }) => theme.color.mutedForeground};
  white-space: pre-wrap;
  background: ${({ theme }) => theme.color.muted + '60'};
  border-radius: ${({ theme }) => theme.radii.md};
  padding: ${({ theme }) => theme.spacing[2]};
  max-height: 7rem;
  overflow-y: auto;
`;

const WhatsAppBtn = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  background: ${({ theme }) => theme.color.success};
  color: ${({ theme }) => theme.color.successForeground};
  padding: ${({ theme }) => `${theme.spacing[1]} ${theme.spacing[3]}`};
  border-radius: ${({ theme }) => theme.radii.md};
  border: none;
  cursor: pointer;
  & svg { width: 14px; height: 14px; }
  &:hover { filter: brightness(0.95); }
`;

const InvoiceBox = styled.div`
  background: ${({ theme }) => theme.color.muted + '60'};
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radii.md};
  padding: ${({ theme }) => theme.spacing[3]};
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[3]};
  & svg { color: ${({ theme }) => theme.color.success}; }
`;

const spin = keyframes`from { transform: rotate(0deg); } to { transform: rotate(360deg); }`;
const Spinner = styled.span`
  display: inline-block; width: 14px; height: 14px;
  border: 2px solid currentColor; border-right-color: transparent;
  border-radius: 50%; animation: ${spin} 0.6s linear infinite;
`;

/* ── Main Page ──────────────────────────────────────────────────────── */

export function FilingHubPage() {
  return (
    <Shell>
      <PageHeader
        icon={<BarChart3 />}
        eyebrow="Compliance"
        title="Filing Hub"
        subtitle="GST, TDS, ROC, and ITR — all filing workflows in one place."
      />

      <Tabs defaultValue="gst" variant="underline">
        <TabsList>
          <TabsTrigger value="gst">
            <FileText style={{ width: 14, height: 14 }} />GST
          </TabsTrigger>
          <TabsTrigger value="tds">
            <Percent style={{ width: 14, height: 14 }} />TDS
          </TabsTrigger>
          <TabsTrigger value="roc">
            <Building2 style={{ width: 14, height: 14 }} />ROC / MCA
          </TabsTrigger>
          <TabsTrigger value="itr">
            <Calculator style={{ width: 14, height: 14 }} />ITR / Tax
          </TabsTrigger>
        </TabsList>

        <TabsContent value="gst"><GSTHub /></TabsContent>
        <TabsContent value="tds">
          <ComplianceFilingHub filingType="tds" config={FILING_TYPE_CONFIG.tds} portalUrl={PORTAL_URLS.tds} />
        </TabsContent>
        <TabsContent value="roc">
          <ComplianceFilingHub filingType="roc" config={FILING_TYPE_CONFIG.roc} portalUrl={PORTAL_URLS.roc} />
        </TabsContent>
        <TabsContent value="itr">
          <ComplianceFilingHub filingType="itr" config={FILING_TYPE_CONFIG.itr} portalUrl={PORTAL_URLS.itr} />
        </TabsContent>
      </Tabs>
    </Shell>
  );
}

/* ── Filed Success Dialog ───────────────────────────────────────────── */

interface FiledSuccessData {
  clientName: string;
  clientMobile: string | null;
  period: string;
  invoiceId: string;
  invoiceNumber: string;
  invoiceTotal: number;
}

function FiledSuccessDialog({
  data, onClose,
}: {
  data: FiledSuccessData | null;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [paid, setPaid] = useState(false);

  const markPaid = useMutation({
    mutationFn: () => api.patch(`/invoices/${data!.invoiceId}`, {
      status: 'paid',
      paid_on: new Date().toISOString().split('T')[0],
    }),
    onSuccess: () => {
      setPaid(true);
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });

  if (!data) return null;

  const waMessage =
    `Dear ${data.clientName},\n\n` +
    `Your GST return for ${data.period} has been filed successfully. ` +
    `Invoice ${data.invoiceNumber} for ₹${data.invoiceTotal.toLocaleString('en-IN')} has been raised.\n\n` +
    `Please arrange payment at your earliest convenience. Thank you!`;

  const openWA = () => {
    if (!data.clientMobile) return;
    const clean = data.clientMobile.replace(/[^0-9]/g, '');
    window.open(`https://wa.me/${clean}?text=${encodeURIComponent(waMessage)}`, '_blank');
  };

  return (
    <Dialog open={!!data} onOpenChange={onClose} title="Filing Complete 🎉" size="sm">
      <Stack gap={4}>
        <SuccessBanner>
          <CheckCircle2 />
          <strong>{data.clientName} — {data.period} filed!</strong>
          <p>Auto-invoice created and success message drafted.</p>
        </SuccessBanner>

        <InvoiceBox>
          <IndianRupee style={{ width: 20, height: 20 }} />
          <div>
            <p style={{ margin: 0, fontWeight: 600, fontSize: 14 }}>Invoice {data.invoiceNumber}</p>
            <p style={{ margin: 0, fontSize: 12, color: paid ? 'var(--ledgr-success)' : 'var(--ledgr-muted-foreground)' }}>
              ₹{data.invoiceTotal.toLocaleString('en-IN')} · {paid ? '✓ Paid' : 'Draft — awaiting payment'}
            </p>
          </div>
          <Stack direction="row" gap={2} style={{ marginLeft: 'auto' }}>
            {!paid && (
              <Button
                size="sm"
                variant="outline"
                startIcon={markPaid.isPending ? <Spinner /> : <CreditCard style={{ width: 14, height: 14 }} />}
                onClick={() => markPaid.mutate()}
                disabled={markPaid.isPending}
              >
                Mark Paid
              </Button>
            )}
            <Button as="a" href="/billing" size="sm" variant="ghost">View</Button>
          </Stack>
        </InvoiceBox>

        {data.clientMobile ? (
          <Stack gap={1}>
            <p style={{ margin: 0, fontSize: 12, color: 'var(--ledgr-muted-foreground)' }}>
              Send success message to client:
            </p>
            <MsgPreview>{waMessage}</MsgPreview>
            <WhatsAppBtn onClick={openWA}>
              <MessageSquare /> Send via WhatsApp to {data.clientName}
            </WhatsAppBtn>
          </Stack>
        ) : (
          <p style={{ margin: 0, fontSize: 12, color: 'var(--ledgr-warning)' }}>
            No mobile number — visit Billing to send invoice manually.
          </p>
        )}

        <Stack direction="row" justify="end">
          <Button variant="outline" onClick={onClose}>Done</Button>
        </Stack>
      </Stack>
    </Dialog>
  );
}

/* ── Filing Progress Strip Component ───────────────────────────────── */

interface ProgressData {
  total: number;
  pending_data: number;
  data_requested: number;
  data_received: number;
  data_verified: number;
  filing_in_progress: number;
  filed: number;
}

function FilingProgressStrip({ data }: { data: ProgressData }) {
  const pct = data.total > 0 ? Math.round((data.filed / data.total) * 100) : 0;
  return (
    <ProgressStrip>
      <FiledKPI>
        <FiledCount>
          {data.filed}
          <span style={{ fontSize: 13, fontWeight: 400, opacity: 0.6 }}>/{data.total}</span>
        </FiledCount>
        <FiledSub>Filed</FiledSub>
      </FiledKPI>

      <ProgressTrack>
        <ProgressBar><ProgressFill $pct={pct} /></ProgressBar>
        <ProgressPct>{pct}% complete</ProgressPct>
      </ProgressTrack>

      <StripDivider />

      {data.pending_data > 0 && (
        <StripStat>
          <StripDot $c="var(--ledgr-muted-foreground)" />
          <StripNum>{data.pending_data}</StripNum>
          <StripLbl>Pending</StripLbl>
        </StripStat>
      )}
      {data.data_requested > 0 && (
        <StripStat>
          <StripDot $c="var(--ledgr-warning)" />
          <StripNum>{data.data_requested}</StripNum>
          <StripLbl>Requested</StripLbl>
        </StripStat>
      )}
      {data.data_received > 0 && (
        <StripStat>
          <StripDot $c="var(--ledgr-info)" />
          <StripNum>{data.data_received}</StripNum>
          <StripLbl>Received</StripLbl>
        </StripStat>
      )}
      {data.data_verified > 0 && (
        <StripStat>
          <StripDot $c="var(--ledgr-primary)" />
          <StripNum>{data.data_verified}</StripNum>
          <StripLbl>Verified</StripLbl>
        </StripStat>
      )}
      {data.filing_in_progress > 0 && (
        <StripStat>
          <StripDot $c="var(--ledgr-accent)" />
          <StripNum>{data.filing_in_progress}</StripNum>
          <StripLbl>In Progress</StripLbl>
        </StripStat>
      )}
    </ProgressStrip>
  );
}

/* ── GST Hub ────────────────────────────────────────────────────────── */

function GSTHub() {
  const queryClient = useQueryClient();

  const [activeFreq, setActiveFreq] = useState<'monthly' | 'quarterly' | 'annually'>('monthly');
  const [period, setPeriod] = useState(currentMonthPeriod());
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [showGenerate, setShowGenerate] = useState(false);
  const [showBulkReminder, setShowBulkReminder] = useState(false);
  const [filedSuccess, setFiledSuccess] = useState<FiledSuccessData | null>(null);
  const [uploadCycle, setUploadCycle] = useState<GSTFilingCycle | null>(null);

  const switchFreq = (f: 'monthly' | 'quarterly' | 'annually') => {
    setActiveFreq(f);
    setSelected(new Set());
    if (f === 'monthly') setPeriod(currentMonthPeriod());
    else if (f === 'quarterly') setPeriod(currentQuarterPeriod());
    else setPeriod(currentFYPeriod());
  };

  const { data: cycles = [], isLoading } = useQuery<GSTFilingCycle[]>({
    queryKey: ['gst-filing', period, activeFreq],
    queryFn: () => api.get(`/gst-filing?period=${period}&frequency=${activeFreq}`),
  });

  const { data: summary } = useQuery<FilingSummary>({
    queryKey: ['gst-filing-summary', period],
    queryFn: () => api.get(`/gst-filing/summary?period=${period}`),
  });

  const filtered = useMemo(() => cycles.filter(c => {
    if (search && !c.client_name?.toLowerCase().includes(search.toLowerCase())) return false;
    if (statusFilter !== 'all' && c.status !== statusFilter) return false;
    if (priorityFilter !== 'all' && c.client_priority !== priorityFilter) return false;
    return true;
  }), [cycles, search, statusFilter, priorityFilter]);

  const updateCycle = useMutation({
    mutationFn: ({ id, status, doc_status }: { id: string; status?: string; doc_status?: string }) =>
      api.patch<GSTFilingCycle>(`/gst-filing/${id}`, { status, doc_status }),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['gst-filing'] });
      queryClient.invalidateQueries({ queryKey: ['gst-filing-summary'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      // Show success dialog if filing just completed + invoice was auto-created
      if (data.status === 'filed' && data.auto_invoice_number && data.auto_invoice_id) {
        setFiledSuccess({
          clientName: data.client_name || 'Client',
          clientMobile: data.client_mobile,
          period: data.period,
          invoiceId: data.auto_invoice_id,
          invoiceNumber: data.auto_invoice_number,
          invoiceTotal: data.auto_invoice_total || 0,
        });
      }
    },
  });

  const openPortal = useMutation({
    mutationFn: (cycleId: string) => api.post(`/gst-filing/${cycleId}/open-portal`, {}),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['gst-filing'] });
      window.open(PORTAL_URLS.gst, '_blank');
    },
  });

  const confirmEmail = useMutation({
    mutationFn: (cycleId: string) => api.post<GSTFilingCycle>(`/gst-filing/${cycleId}/confirm-email`, {
      confirmation_email_received_at: new Date().toISOString(),
    }),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['gst-filing'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      if (data.auto_invoice_number && data.auto_invoice_id) {
        setFiledSuccess({
          clientName: data.client_name || 'Client',
          clientMobile: data.client_mobile,
          period: data.period,
          invoiceId: data.auto_invoice_id,
          invoiceNumber: data.auto_invoice_number,
          invoiceTotal: data.auto_invoice_total || 0,
        });
      }
    },
  });

  const allSelected = filtered.length > 0 && filtered.every(c => selected.has(c.id));
  const toggleAll  = () => allSelected ? setSelected(new Set()) : setSelected(new Set(filtered.map(c => c.id)));
  const toggleOne  = (id: string) => { const s = new Set(selected); s.has(id) ? s.delete(id) : s.add(id); setSelected(s); };
  const selectedCycles = filtered.filter(c => selected.has(c.id));

  return (
    <Stack gap={5}>
      {summary && (
        <FilingProgressStrip data={summary} />
      )}

      <Toolbar>
        <SearchWrap>
          <SearchIcon aria-hidden="true" />
          <Input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search client…"
            style={{ paddingLeft: 36 }}
          />
        </SearchWrap>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginLeft: 'auto', flexWrap: 'wrap' }}>
          <SegmentedControl
            value={activeFreq}
            onChange={(v) => switchFreq(v as typeof activeFreq)}
            aria-label="Filing frequency"
            options={[
              { value: 'monthly',   label: 'Monthly' },
              { value: 'quarterly', label: 'Quarterly' },
              { value: 'annually',  label: 'Annually' },
            ]}
          />
          <div style={{ width: 124 }}>
            <Input value={period} onChange={e => setPeriod(e.target.value)} placeholder="2026-01" />
          </div>
          <div style={{ width: 156 }}>
            <Select
              value={statusFilter}
              onChange={setStatusFilter}
              options={STATUS_FILTER_OPTIONS}
            />
          </div>
          <div style={{ width: 140 }}>
            <Select
              value={priorityFilter}
              onChange={setPriorityFilter}
              options={[{ value: 'all', label: 'All priority' }, { value: 'high', label: 'High' }, { value: 'medium', label: 'Medium' }, { value: 'low', label: 'Low' }]}
            />
          </div>
          {selected.size > 0 && (
            <SelectedBar>
              <span style={{ fontSize: 12, color: 'var(--ledgr-muted)' }}>{selected.size} selected</span>
              <Button size="sm" variant="outline" startIcon={<Send />} onClick={() => setShowBulkReminder(true)}>
                Bulk Reminder
              </Button>
            </SelectedBar>
          )}
          <Button startIcon={<Plus />} onClick={() => setShowGenerate(true)} style={{ flexShrink: 0 }}>
            Generate Cycles
          </Button>
        </div>
      </Toolbar>

      <TableShell>
        <TableScroll>
          <TableHeader $cols={GST_COLS}>
            <Checkbox checked={allSelected} onChange={toggleAll} size="sm" aria-label="Select all" />
            <div>Client</div>
            <div>Priority</div>
            <div>Doc Status</div>
            <div>Filing Status</div>
            <div>Reminders</div>
            <div>Actions</div>
          </TableHeader>
          {isLoading ? (
            <Stack gap={2} style={{ padding: 16 }}>{[1,2,3,4,5].map(i => <Skeleton key={i} height={48} />)}</Stack>
          ) : filtered.length === 0 ? (
            <EmptyState
              icon={<FileText />}
              title={cycles.length === 0 ? `No cycles for ${period}` : 'No matches'}
              description={cycles.length === 0
                ? 'Click "Generate Cycles" to create filing cycles for this period.'
                : 'Adjust search or filters.'}
              action={cycles.length === 0 ? <Button startIcon={<Plus />} onClick={() => setShowGenerate(true)}>Generate Cycles</Button> : undefined}
            />
          ) : (
            <div>
              {filtered.map(cycle => (
                <GSTCycleRow
                  key={cycle.id}
                  cycle={cycle}
                  selected={selected.has(cycle.id)}
                  onToggle={() => toggleOne(cycle.id)}
                  onStatusChange={status => updateCycle.mutate({ id: cycle.id, status })}
                  onDocStatusChange={doc_status => updateCycle.mutate({ id: cycle.id, doc_status })}
                  onOpenPortal={() => openPortal.mutate(cycle.id)}
                  onConfirmEmail={() => confirmEmail.mutate(cycle.id)}
                  onUploadDoc={() => setUploadCycle(cycle)}
                />
              ))}
            </div>
          )}
        </TableScroll>
        {filtered.length > 0 && (
          <FooterRow>
            <span>{filtered.length} clients · {filtered.filter(c => c.status === 'filed').length} filed</span>
            <span className="pct">
              {Math.round((filtered.filter(c => c.status === 'filed').length / Math.max(filtered.length, 1)) * 100)}% complete
            </span>
          </FooterRow>
        )}
      </TableShell>

      <GenerateCyclesDialog
        open={showGenerate}
        defaultFreq={activeFreq}
        defaultPeriod={period}
        onClose={() => setShowGenerate(false)}
        onGenerated={() => {
          queryClient.invalidateQueries({ queryKey: ['gst-filing'] });
          queryClient.invalidateQueries({ queryKey: ['gst-filing-summary'] });
          setShowGenerate(false);
        }}
      />

      <BulkReminderDialog
        open={showBulkReminder}
        items={selectedCycles.map(c => ({ id: c.id, client_name: c.client_name || '', mobile: c.client_mobile || '', period: c.period, return_type: c.return_type || 'GST return', frequency: c.frequency }))}
        onClose={() => setShowBulkReminder(false)}
        onSent={() => {
          queryClient.invalidateQueries({ queryKey: ['gst-filing'] });
          setShowBulkReminder(false);
          setSelected(new Set());
        }}
        apiEndpoint="/gst-filing/bulk-reminder"
        templateVars={['{client_name}', '{period}', '{return_type}', '{frequency}']}
        defaultTemplate={GST_DEFAULT_TEMPLATE}
      />

      <DocUploadDialog
        cycle={uploadCycle}
        onClose={() => setUploadCycle(null)}
        onUploaded={() => {
          queryClient.invalidateQueries({ queryKey: ['gst-filing'] });
          setUploadCycle(null);
        }}
      />

      <FiledSuccessDialog data={filedSuccess} onClose={() => setFiledSuccess(null)} />
    </Stack>
  );
}

/* ── GST Cycle Row ──────────────────────────────────────────────────── */

function GSTCycleRow({
  cycle, selected, onToggle, onStatusChange, onDocStatusChange, onOpenPortal, onConfirmEmail, onUploadDoc,
}: {
  cycle: GSTFilingCycle; selected: boolean; onToggle: () => void;
  onStatusChange: (s: string) => void; onDocStatusChange: (s: string) => void;
  onOpenPortal: () => void; onConfirmEmail: () => void; onUploadDoc: () => void;
}) {
  return (
    <TableRow $selected={selected} $cols={GST_COLS}>
      <Checkbox checked={selected} onChange={onToggle} size="sm" aria-label={`Select ${cycle.client_name}`} />
      <div style={{ minWidth: 0 }}>
        <ClientName>{cycle.client_name}</ClientName>
        {cycle.client_mobile && <Mobile><Phone />{cycle.client_mobile}</Mobile>}
      </div>
      <div>
        <Badge tone={PRIORITY_TONE[cycle.client_priority] ?? 'neutral'} size="sm" dot>
          {cycle.client_priority}
        </Badge>
      </div>
      <div>
        <Select
          value={cycle.doc_status}
          onChange={onDocStatusChange}
          options={DOC_STATUS_OPTIONS}
          size="sm" fullWidth={false}
        />
      </div>
      <div>
        <Select
          value={cycle.status}
          onChange={onStatusChange}
          options={STATUS_OPTIONS}
          size="sm" fullWidth={false}
        />
      </div>
      <div style={{ fontSize: 12, color: cycle.reminder_count >= 2 ? 'var(--ledgr-destructive)' : 'var(--ledgr-muted)', display: 'flex', alignItems: 'center', gap: 4 }}>
        {cycle.reminder_count > 0 ? <><MessageSquare style={{ width: 12, height: 12 }} />{cycle.reminder_count}×{cycle.reminder_count >= 2 && <AlertCircle style={{ width: 12, height: 12 }} />}</> : '—'}
      </div>
      <ActionsCell>
        {cycle.status !== 'filed' && (
          <Tooltip content={`→ ${STATUS_CONFIG[NEXT_STATUS[cycle.status]]?.label}`}>
            <ActionBtn $tone="primary" onClick={() => onStatusChange(NEXT_STATUS[cycle.status])} aria-label="Advance status">
              <CheckCircle2 />
            </ActionBtn>
          </Tooltip>
        )}
        {cycle.status === 'filing_in_progress' && (
          <Tooltip content="Confirm portal email received → mark filed">
            <ActionBtn $tone="success" onClick={onConfirmEmail} aria-label="Confirm email received">
              <Mail />
            </ActionBtn>
          </Tooltip>
        )}
        {cycle.client_mobile && cycle.status !== 'filed' && (
          <Tooltip content="Send WhatsApp reminder">
            <ActionBtn
              as="a"
              $tone="success"
              href={`https://wa.me/${cycle.client_mobile.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(`Dear ${cycle.client_name || 'Client'}, please share your GST documents for ${cycle.period}.`)}`}
              target="_blank" rel="noopener noreferrer"
            >
              <MessageSquare />
            </ActionBtn>
          </Tooltip>
        )}
        <Tooltip content="Upload document for this cycle">
          <ActionBtn $tone="primary" onClick={onUploadDoc} aria-label="Upload document">
            <Upload />
          </ActionBtn>
        </Tooltip>
        {['data_verified', 'filing_in_progress'].includes(cycle.status) && (
          <Tooltip content="Open GST Portal">
            <ActionBtn $tone="warning" onClick={onOpenPortal}><ExternalLink /></ActionBtn>
          </Tooltip>
        )}
        {cycle.status === 'filed' && <DoneIndicator><CheckCircle2 />Done</DoneIndicator>}
      </ActionsCell>
    </TableRow>
  );
}

/* ── Compliance Filing Hub (TDS / ROC / ITR) ────────────────────────── */

function ComplianceFilingHub({
  filingType, config, portalUrl,
}: {
  filingType: string;
  config: typeof FILING_TYPE_CONFIG[string];
  portalUrl: string;
}) {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [showBulkReminder, setShowBulkReminder] = useState(false);

  const { data: events = [], isLoading } = useQuery<ComplianceEvent[]>({
    queryKey: ['compliance-events-filing', filingType],
    queryFn: () => api.get(`/compliance/events?kinds=${config.kinds}`),
  });

  const filtered = useMemo(() => events.filter(e => {
    if (search && !e.client_name?.toLowerCase().includes(search.toLowerCase()) && !e.title.toLowerCase().includes(search.toLowerCase())) return false;
    if (statusFilter !== 'all' && normalizeStatus(e.status) !== statusFilter) return false;
    return true;
  }), [events, search, statusFilter]);

  const updateEvent = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      api.patch(`/compliance/events/${id}`, { status, ...(status === 'filed' ? { filed_on: new Date().toISOString().split('T')[0] } : {}) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['compliance-events-filing', filingType] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });

  const summary = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const e of events) {
      const s = normalizeStatus(e.status);
      counts[s] = (counts[s] || 0) + 1;
    }
    return counts;
  }, [events]);

  const allSelected = filtered.length > 0 && filtered.every(e => selected.has(e.id));
  const toggleAll  = () => allSelected ? setSelected(new Set()) : setSelected(new Set(filtered.map(e => e.id)));
  const toggleOne  = (id: string) => { const s = new Set(selected); s.has(id) ? s.delete(id) : s.add(id); setSelected(s); };
  const selectedEvents = filtered.filter(e => selected.has(e.id));

  return (
    <Stack gap={5}>
      {events.length > 0 && (
        <FilingProgressStrip data={{
          total: events.length,
          pending_data: summary.pending_data || 0,
          data_requested: summary.data_requested || 0,
          data_received: summary.data_received || 0,
          data_verified: summary.data_verified || 0,
          filing_in_progress: summary.filing_in_progress || 0,
          filed: summary.filed || 0,
        }} />
      )}

      <Toolbar>
        <SearchWrap>
          <SearchIcon aria-hidden="true" />
          <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search client or filing…" style={{ paddingLeft: 36 }} />
        </SearchWrap>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginLeft: 'auto', flexWrap: 'wrap' }}>
          <div style={{ width: 160 }}>
            <Select
              value={statusFilter}
              onChange={setStatusFilter}
              options={STATUS_FILTER_OPTIONS}
            />
          </div>
          {selected.size > 0 && (
            <SelectedBar>
              <span style={{ fontSize: 12, color: 'var(--ledgr-muted)' }}>{selected.size} selected</span>
              <Button size="sm" variant="outline" startIcon={<Send />} onClick={() => setShowBulkReminder(true)}>Bulk Reminder</Button>
            </SelectedBar>
          )}
        </div>
      </Toolbar>

      <TableShell>
        <TableScroll>
          <TableHeader $cols={COMP_COLS}>
            <Checkbox checked={allSelected} onChange={toggleAll} size="sm" aria-label="Select all" />
            <div>Client / Filing</div>
            <div>Due Date</div>
            <div>Filing Status</div>
            <div>Actions</div>
          </TableHeader>
          {isLoading ? (
            <Stack gap={2} style={{ padding: 16 }}>{[1,2,3,4,5].map(i => <Skeleton key={i} height={48} />)}</Stack>
          ) : filtered.length === 0 ? (
            <EmptyState
              icon={<FileText />}
              title={events.length === 0 ? `No ${config.label} deadlines found` : 'No matches'}
              description={events.length === 0
                ? `Generate ${config.label} deadlines first from the client's Compliance tab, then come back here to track filing.`
                : 'Adjust search or filters.'}
            />
          ) : (
            <div>
              {filtered.map(event => (
                <ComplianceRow
                  key={event.id}
                  event={event}
                  selected={selected.has(event.id)}
                  onToggle={() => toggleOne(event.id)}
                  onStatusChange={status => updateEvent.mutate({ id: event.id, status })}
                  portalUrl={portalUrl}
                  portalLabel={config.portalLabel}
                />
              ))}
            </div>
          )}
        </TableScroll>
        {filtered.length > 0 && (
          <FooterRow>
            <span>{filtered.length} filings · {filtered.filter(e => e.status === 'filed').length} filed</span>
            <span className="pct">
              {Math.round((filtered.filter(e => e.status === 'filed').length / Math.max(filtered.length, 1)) * 100)}% complete
            </span>
          </FooterRow>
        )}
      </TableShell>

      <BulkReminderDialog
        open={showBulkReminder}
        items={selectedEvents.map(e => ({
          id: e.id,
          client_name: e.client_name || '',
          mobile: '',
          period: e.period_label || '',
          return_type: e.title,
          frequency: '',
        }))}
        onClose={() => setShowBulkReminder(false)}
        onSent={() => {
          queryClient.invalidateQueries({ queryKey: ['compliance-events-filing', filingType] });
          setShowBulkReminder(false);
          setSelected(new Set());
        }}
        apiEndpoint="/gst-filing/bulk-reminder"
        templateVars={['{client_name}', '{period}', '{return_type}']}
        defaultTemplate={COMP_DEFAULT_TEMPLATE}
      />
    </Stack>
  );
}

/* ── Compliance Row ─────────────────────────────────────────────────── */

function ComplianceRow({
  event, selected, onToggle, onStatusChange, portalUrl, portalLabel,
}: {
  event: ComplianceEvent; selected: boolean; onToggle: () => void;
  onStatusChange: (s: string) => void; portalUrl: string; portalLabel: string;
}) {
  const displayStatus = normalizeStatus(event.status);
  const isOverdue = new Date(event.due_date) < new Date() && event.status !== 'filed';

  return (
    <TableRow $selected={selected} $cols={COMP_COLS}>
      <Checkbox checked={selected} onChange={onToggle} size="sm" />
      <div style={{ minWidth: 0 }}>
        <ClientName>{event.client_name}</ClientName>
        <SubTitle>{event.title}</SubTitle>
      </div>
      <div>
        <DueDate $overdue={isOverdue}>{event.due_date}</DueDate>
        {isOverdue && <div style={{ fontSize: 10, color: 'var(--ledgr-destructive)', fontWeight: 600 }}>OVERDUE</div>}
      </div>
      <div>
        <Select
          value={displayStatus}
          onChange={onStatusChange}
          options={STATUS_OPTIONS}
          size="sm" fullWidth={false}
        />
      </div>
      <ActionsCell>
        {displayStatus !== 'filed' && (
          <Tooltip content={`→ ${STATUS_CONFIG[NEXT_STATUS[displayStatus]]?.label}`}>
            <ActionBtn $tone="primary" onClick={() => onStatusChange(NEXT_STATUS[displayStatus])}>
              <CheckCircle2 />
            </ActionBtn>
          </Tooltip>
        )}
        {['data_verified', 'filing_in_progress'].includes(displayStatus) && (
          <Tooltip content={portalLabel}>
            <ActionBtn
              as="a"
              $tone="warning"
              href={portalUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => onStatusChange('filing_in_progress')}
            >
              <ExternalLink />
            </ActionBtn>
          </Tooltip>
        )}
        {displayStatus === 'filed' && <DoneIndicator><CheckCircle2 />Done</DoneIndicator>}
      </ActionsCell>
    </TableRow>
  );
}

/* ── Doc Upload Dialog ──────────────────────────────────────────────── */

function DocUploadDialog({
  cycle, onClose, onUploaded,
}: {
  cycle: GSTFilingCycle | null;
  onClose: () => void;
  onUploaded: () => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [docClass, setDocClass] = useState('gst_document');
  const [notes, setNotes] = useState('');
  const [done, setDone] = useState(false);

  const upload = useMutation({
    mutationFn: async () => {
      if (!file || !cycle) throw new Error('No file');
      const fd = new FormData();
      fd.append('file', file);
      fd.append('client_id', cycle.client_id);
      fd.append('doc_class', docClass);
      const doc = await api.upload<{ id: string }>('/documents', fd);
      await api.post(`/gst-filing/${cycle.id}/link-document`, {
        document_id: doc.id,
        is_relevant: true,
        notes: notes || null,
      });
      return doc;
    },
    onSuccess: () => setDone(true),
  });

  if (!cycle) return null;

  return (
    <Dialog open={!!cycle} onOpenChange={onClose} title={<Stack direction="row" align="center" gap={2}><Upload style={{ width: 18, height: 18 }} />Upload Document — {cycle.client_name}</Stack>} size="sm">
      {done ? (
        <Stack gap={4}>
          <SuccessBanner>
            <CheckCircle2 />
            <strong>Document uploaded and linked to this cycle.</strong>
          </SuccessBanner>
          <Stack direction="row" justify="end" gap={2}>
            <Button variant="outline" onClick={onClose}>Close</Button>
            <Button onClick={() => { setFile(null); setDone(false); }}>Upload Another</Button>
          </Stack>
        </Stack>
      ) : (
        <Stack gap={4}>
          <p style={{ margin: 0, fontSize: 13, color: 'var(--ledgr-muted-foreground)' }}>
            Uploading for <strong>{cycle.client_name}</strong> · Period: {cycle.period}
          </p>
          <Stack gap={1}>
            <Label>File</Label>
            <input
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,.xlsx,.xls,.csv,.docx"
              onChange={e => setFile(e.target.files?.[0] ?? null)}
              style={{ fontSize: 13 }}
            />
          </Stack>
          <Stack gap={1}>
            <Label>Document Type</Label>
            <Select
              value={docClass}
              onChange={setDocClass}
              options={[
                { value: 'gst_document', label: 'GST Document' },
                { value: 'invoice', label: 'Sales Invoice' },
                { value: 'purchase_bill', label: 'Purchase Bill' },
                { value: 'bank_statement', label: 'Bank Statement' },
                { value: 'other', label: 'Other' },
              ]}
            />
          </Stack>
          <Stack gap={1}>
            <Label>Notes (optional)</Label>
            <Input value={notes} onChange={e => setNotes(e.target.value)} placeholder="e.g. Sales register for April 2026" />
          </Stack>
          {upload.isError && (
            <p style={{ margin: 0, fontSize: 12, color: 'var(--ledgr-destructive)' }}>
              Upload failed. Please try again.
            </p>
          )}
          <Stack direction="row" justify="end" gap={2}>
            <Button variant="outline" onClick={onClose}>Cancel</Button>
            <Button
              loading={upload.isPending}
              startIcon={upload.isPending ? undefined : <Upload style={{ width: 14, height: 14 }} />}
              onClick={() => upload.mutate()}
              disabled={!file || upload.isPending}
            >
              Upload & Link
            </Button>
          </Stack>
        </Stack>
      )}
    </Dialog>
  );
}

/* ── Generate Cycles Dialog (GST) ───────────────────────────────────── */

function GenerateCyclesDialog({
  open, defaultFreq, defaultPeriod, onClose, onGenerated,
}: {
  open: boolean; defaultFreq: string; defaultPeriod: string;
  onClose: () => void; onGenerated: () => void;
}) {
  const [form, setForm] = useState({ period: defaultPeriod, frequency: defaultFreq, return_type: '' });
  const [result, setResult] = useState<{ count: number } | null>(null);

  const generate = useMutation({
    mutationFn: () => api.post<GSTFilingCycle[]>('/gst-filing/generate', {
      period: form.period, frequency: form.frequency, return_type: form.return_type || null,
    }),
    onSuccess: (data) => setResult({ count: data.length }),
  });

  return (
    <Dialog open={open} onOpenChange={onClose} title={<Stack direction="row" align="center" gap={2}><Zap style={{ width: 18, height: 18, color: 'var(--ledgr-primary)' }} />Generate GST Cycles</Stack>} size="sm">
      {result ? (
        <Stack gap={4}>
          <SuccessBanner>
            <CheckCircle2 /><strong>{result.count} cycles created / verified</strong>
            <p>Existing cycles were skipped.</p>
          </SuccessBanner>
          <Stack direction="row" justify="end" gap={2}>
            <Button variant="outline" onClick={onClose}>Close</Button>
            <Button onClick={onGenerated}>View Cycles</Button>
          </Stack>
        </Stack>
      ) : (
        <form onSubmit={e => { e.preventDefault(); generate.mutate(); }}>
          <Stack gap={4}>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--ledgr-muted)' }}>
              Creates one cycle per client whose <strong>GST Frequency</strong> matches. Idempotent.
            </p>
            <Stack gap={1}>
              <Label>Frequency</Label>
              <Select value={form.frequency} onChange={(v) => setForm({ ...form, frequency: v })} options={[{ value: 'monthly', label: 'Monthly' }, { value: 'quarterly', label: 'Quarterly' }, { value: 'annually', label: 'Annually' }]} />
            </Stack>
            <Stack gap={1}>
              <Label>Period</Label>
              <Input value={form.period} onChange={e => setForm({ ...form, period: e.target.value })} placeholder="2026-01 / 2026-Q2 / 2025-26" />
            </Stack>
            <Stack gap={1}>
              <Label>Return Type (optional)</Label>
              <Input value={form.return_type} onChange={e => setForm({ ...form, return_type: e.target.value })} placeholder="GSTR-3B, GSTR-1, GSTR-9…" />
            </Stack>
            <Stack direction="row" justify="end" gap={2}>
              <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
              <Button type="submit" loading={generate.isPending} startIcon={generate.isPending ? <Spinner /> : undefined}>Generate</Button>
            </Stack>
          </Stack>
        </form>
      )}
    </Dialog>
  );
}

/* ── Bulk Reminder Dialog (shared) ──────────────────────────────────── */

interface ReminderItem {
  id: string; client_name: string; mobile: string;
  period: string; return_type: string; frequency: string;
}

const GST_DEFAULT_TEMPLATE = `Dear {client_name},

This is a reminder to please share your GST documents for {period} so we can file your {return_type} on time.

Kindly send the following:
• Sales invoices / purchase bills
• Bank statements
• Any other relevant documents

Thank you,
Your CA Team`;

const COMP_DEFAULT_TEMPLATE = `Dear {client_name},

This is a reminder regarding your {return_type} due for the period {period}.

Please share the required documents at your earliest convenience so we can ensure timely compliance.

Thank you,
Your CA Team`;

function BulkReminderDialog({
  open, items, onClose, onSent, apiEndpoint, templateVars, defaultTemplate,
}: {
  open: boolean;
  items: ReminderItem[];
  onClose: () => void;
  onSent: () => void;
  apiEndpoint: string;
  templateVars: string[];
  defaultTemplate: string;
}) {
  const [template, setTemplate] = useState(defaultTemplate);
  const [sentContacts, setSentContacts] = useState<{ client_name: string; mobile: string; message: string }[] | null>(null);
  const [openedCount, setOpenedCount] = useState(0);

  const sendMutation = useMutation({
    mutationFn: () => api.post<{ updated: number; contacts: { client_name: string; mobile: string; message: string }[] }>(
      apiEndpoint, { cycle_ids: items.map(i => i.id), channel: 'whatsapp', message_template: template },
    ),
    onSuccess: (data) => setSentContacts(data.contacts),
  });

  if (!open) return null;

  return (
    <Dialog open={open} onOpenChange={onClose} title={<Stack direction="row" align="center" gap={2}><MessageSquare style={{ width: 18, height: 18, color: 'var(--ledgr-success)' }} />Bulk WhatsApp Reminder — {items.length} selected</Stack>} size="lg">
      {sentContacts ? (
        <Stack gap={4}>
          <Stack direction="row" justify="between" align="center">
            <p style={{ margin: 0, fontSize: 13, color: 'var(--ledgr-muted)' }}>
              ({openedCount}/{sentContacts.length} opened)
            </p>
            <Button size="sm" variant="outline" onClick={onSent}>Done</Button>
          </Stack>
          <Stack gap={2} style={{ maxHeight: 400, overflowY: 'auto' }}>
            {sentContacts.map((c, i) => (
              <ContactCard key={i}>
                <Stack direction="row" justify="between" align="center">
                  <div>
                    <strong style={{ fontSize: 14 }}>{c.client_name}</strong>
                    <p style={{ margin: 0, fontSize: 12, color: 'var(--ledgr-muted)' }}>{c.mobile || 'No mobile'}</p>
                  </div>
                  {c.mobile ? (
                    <WhatsAppBtn onClick={() => { window.open(`https://wa.me/${c.mobile.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(c.message)}`, '_blank'); setOpenedCount(n => n + 1); }}>
                      <MessageSquare />Open WhatsApp
                    </WhatsAppBtn>
                  ) : (
                    <span style={{ fontSize: 12, color: 'var(--ledgr-destructive)' }}>No mobile</span>
                  )}
                </Stack>
                <MsgPreview>{c.message}</MsgPreview>
              </ContactCard>
            ))}
          </Stack>
        </Stack>
      ) : (
        <Stack gap={4}>
          <InfoNote><strong>Variables:</strong> {templateVars.join(' · ')}</InfoNote>
          <SelectedClientsBox>
            <p style={{ margin: 0, fontSize: 12, fontWeight: 600, color: 'var(--ledgr-success)', display: 'flex', alignItems: 'center', gap: 4 }}>
              <Clock style={{ width: 12, height: 12 }} />Selected ({items.length})
            </p>
            <ChipList>{items.map(i => <Badge key={i.id} tone="success" size="sm">{i.client_name}</Badge>)}</ChipList>
          </SelectedClientsBox>
          <Stack gap={1}>
            <Label>Message Template</Label>
            <Textarea value={template} onChange={e => setTemplate(e.target.value)} rows={10} style={{ fontFamily: 'monospace', resize: 'none' }} />
          </Stack>
          <Stack direction="row" justify="end" gap={2}>
            <Button variant="outline" onClick={onClose}>Cancel</Button>
            <Button loading={sendMutation.isPending} startIcon={sendMutation.isPending ? undefined : <Send />} onClick={() => sendMutation.mutate()}>
              Generate Messages
            </Button>
          </Stack>
        </Stack>
      )}
    </Dialog>
  );
}
