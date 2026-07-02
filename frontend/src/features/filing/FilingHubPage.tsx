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
import React, { useState, useMemo, useRef, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import styled, { keyframes, css } from 'styled-components';
import {
  Button, Input, Label, Textarea,
  Select, Dialog, Tooltip, Checkbox,
  EmptyState, Skeleton, Stack, Badge,
  PageHeader, Tabs, TabsList, TabsTrigger, TabsContent,
  toast,
} from '@ledgr/ui';
import {
  FileText, MessageSquare, ExternalLink, Search,
  CheckCircle2, AlertCircle, AlertTriangle, Send as SendIcon,
  ShieldCheck, Loader2, XCircle, Lock, RefreshCw,
  Zap, BarChart3, Plus, Send, Clock, IndianRupee, Mail, CreditCard, Percent, Building2, Calculator,
  ChevronDown, Calendar, Check, Info, FileCheck, GitCompare,
} from 'lucide-react';
import { format as formatDate, parseISO, differenceInCalendarDays } from 'date-fns';
import { api } from '@/api/client';
import { openWhatsApp, daysOverdue } from '@/lib/format';
import { TemplatePicker } from '@/components/TemplatePicker';
import { CollapsibleMobileCard, CardField, CardActions, hideBelowSm } from '@/components/MobileCard';
import { SmartRemindersDialog } from '@/features/agents/SmartRemindersDialog';
import { FilingReadyDialog } from '@/features/agents/FilingReadyDialog';
import { RiskWatchdogDialog } from '@/features/agents/RiskWatchdogDialog';
import { ReconciliationDialog } from '@/features/agents/ReconciliationDialog';
import type { GSTFilingCycle, FilingSummary, ComplianceEvent, DocumentChecklistItem } from '@/types';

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
  services: string[];   // DocumentChecklist.service_type values feeding this tab's doc chip
  portalLabel: string;
  eyebrow: string;
  description: string;
}> = {
  tds: {
    label: 'TDS',
    kinds: 'tds_payment,tds_return',
    services: ['tds'],
    portalLabel: 'Open TRACES / ITD',
    eyebrow: 'TDS Compliance',
    description: 'Track TDS payments and quarterly return filing (24Q/26Q) for all clients.',
  },
  roc: {
    label: 'ROC / MCA',
    kinds: 'roc_aoc4,roc_mgt7,roc_form11,roc_form8',
    services: ['roc'],
    portalLabel: 'Open MCA21',
    eyebrow: 'ROC / MCA Compliance',
    description: 'Track annual ROC filings — AOC-4, MGT-7 for Pvt Ltd; Form 8, Form 11 for LLPs.',
  },
  itr: {
    label: 'ITR / Tax',
    kinds: 'itr,tax_audit,advance_tax',
    services: ['itr', 'audit'],
    portalLabel: 'Open ITD Portal',
    eyebrow: 'Income Tax Compliance',
    description: 'Track ITR filing, tax audit reports (3CA/3CB), and advance tax payments.',
  },
};

/* ── Shared status config ───────────────────────────────────────────── */

type FilingStatusTone = 'neutral' | 'warning' | 'info' | 'primary' | 'accent' | 'success';

/* ── Filing status = the FILING pipeline only ─────────────────────────
 * Document collection is owned by the Documents page (its checklist). The
 * Filing page therefore only manages what happens AFTER the docs are in:
 *   Ready to File → Filing on Portal → Filed
 * Until the client's checklist is complete, the status cell shows a derived,
 * non-editable "Awaiting documents". Legacy collection statuses on existing
 * rows (pending_data / data_requested / data_received) still display, but are
 * never offered as choices.
 */
const STATUS_CONFIG: Record<string, { label: string; tone: FilingStatusTone }> = {
  pending_data:       { label: 'Not Started',      tone: 'neutral' },
  data_requested:     { label: 'Docs Requested',   tone: 'warning' },
  data_received:      { label: 'Docs Received',    tone: 'info' },
  data_verified:      { label: 'Ready to File',    tone: 'primary' },
  filing_in_progress: { label: 'Filing on Portal', tone: 'accent' },
  filed:              { label: 'Filed',            tone: 'success' },
};

const FILING_PIPELINE = ['data_verified', 'filing_in_progress', 'filed'];

/** Next pipeline stage — anything pre-pipeline advances to Ready to File. */
const NEXT_STATUS: Record<string, string> = {
  pending_data:       'data_verified',
  data_requested:     'data_verified',
  data_received:      'data_verified',
  data_verified:      'filing_in_progress',
  filing_in_progress: 'filed',
  filed:              'filed',
};

/** Chip tone vocabulary shared by the govt-portal sync chip. */
type ReasonTone = 'neutral' | 'warning' | 'destructive' | 'info' | 'success';

/** Normalize ComplianceEvent statuses to our 6-state workflow */
function normalizeStatus(s: string): string {
  if (['upcoming', 'due', 'overdue'].includes(s)) return 'pending_data';
  if (s === 'na') return 'pending_data';
  return s; // already a workflow status
}

/* Read-only doc-state chip — document status is OWNED by the Documents page
   checklist; the Filing Hub only reads it as the gate for the filing pipeline
   and links across for any change. */
const DOC_CHIP: Record<string, { label: string; tone: ReasonTone; Icon: typeof Clock }> = {
  not_received:       { label: 'Not received', tone: 'warning', Icon: XCircle },
  partially_received: { label: 'Partial',      tone: 'info',    Icon: AlertCircle },
  received:           { label: 'Received',     tone: 'success', Icon: CheckCircle2 },
  none:               { label: 'No checklist', tone: 'neutral', Icon: FileText },
};

type DocState = keyof typeof DOC_CHIP;

/** Same rule as backend `checklist_doc_state`, applied to the same
 *  `/document-checklist` rows the Documents page renders — so the chip here
 *  and the checklist there can never disagree. */
function checklistDocState(items: DocumentChecklistItem[]): DocState {
  if (items.length === 0) return 'none';
  const applicable = items.filter(i => i.status !== 'not_applicable');
  if (applicable.length === 0) return 'received';
  const received = applicable.filter(i => i.status === 'received').length;
  if (received === applicable.length) return 'received';
  if (received > 0) return 'partially_received';
  return 'not_received';
}

/** Per-client doc state for one Filing tab's document services. */
function docStatesByClient(checklist: DocumentChecklistItem[], services: string[]): Map<string, DocState> {
  const byClient = new Map<string, DocumentChecklistItem[]>();
  for (const it of checklist) {
    if (!services.includes(it.service_type || '')) continue;
    const arr = byClient.get(it.client_id) ?? [];
    arr.push(it);
    byClient.set(it.client_id, arr);
  }
  const out = new Map<string, DocState>();
  byClient.forEach((items, cid) => out.set(cid, checklistDocState(items)));
  return out;
}

/** Docs never block filing when complete — or when nothing is tracked. */
function docsReady(state: DocState): boolean {
  return state === 'received' || state === 'none';
}

const AWAITING_DOCS_HINT = 'Filing starts once this client’s documents are received — document status is managed on the Documents page.';

const PRIORITY_TONE: Record<string, 'destructive' | 'warning' | 'success'> = {
  high: 'destructive', medium: 'warning', low: 'success',
};

/* ── Status option icons ────────────────────────────────────────────── */

const SZ = { width: 12, height: 12,  } as const;

/** Lucide icon per filing status value */
const STATUS_ICON: Record<string, React.ReactElement> = {
  pending_data:       <Clock      {...SZ} style={{ flexShrink: 0, color: 'var(--ledgr-muted-foreground)' }} />,
  data_requested:     <SendIcon   {...SZ} style={{ flexShrink: 0, color: 'var(--ledgr-warning)' }} />,
  data_received:      <FileText   {...SZ} style={{ flexShrink: 0, color: 'var(--ledgr-info)' }} />,
  data_verified:      <ShieldCheck {...SZ} style={{ flexShrink: 0, color: 'var(--ledgr-primary)' }} />,
  filing_in_progress: <Loader2    {...SZ} style={{ flexShrink: 0, color: 'var(--ledgr-accent)' }} />,
  filed:              <CheckCircle2 {...SZ} style={{ flexShrink: 0, color: 'var(--ledgr-success)' }} />,
};

/** Status options with leading icon — use everywhere instead of inline maps */
const STATUS_OPTIONS = Object.entries(STATUS_CONFIG).map(([k, v]) => ({
  value: k,
  label: v.label,
  icon: STATUS_ICON[k],
}));

/** Selectable filing statuses: the pipeline + the row's current value, with
 *  "Filed" reserved for the portal sync unless the sync has failed. */
function pipelineOptions(current: string, manualAllowed: boolean) {
  return STATUS_OPTIONS.filter(o =>
    (FILING_PIPELINE.includes(o.value) || o.value === current) &&
    (manualAllowed || o.value === current || o.value !== 'filed'));
}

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

/* ── Due-date helpers ───────────────────────────────────────────────── */

/**
 * Indicative GST due date derived from period + frequency, mirroring the
 * backend deadline engine's rules (GSTR-1 → 11th and GSTR-3B → 20th of the
 * following month; QRMP quarterly → 22nd after quarter end; GSTR-9 → 31 Dec
 * after FY end). Indicative only — the government revises/extends dates.
 */
function gstDueDate(cycle: { period: string; frequency: string; return_type: string | null }): Date | null {
  if (cycle.frequency === 'monthly') {
    const m = cycle.period.match(/^(\d{4})-(\d{1,2})$/);
    if (!m) return null;
    const y = +m[1]; const mo = +m[2];
    if (mo < 1 || mo > 12) return null;
    const day = (cycle.return_type || '').toUpperCase().includes('GSTR-1') ? 11 : 20;
    return new Date(mo === 12 ? y + 1 : y, mo % 12, day);
  }
  if (cycle.frequency === 'quarterly') {
    const m = cycle.period.match(/^(\d{4})-Q([1-4])$/i);
    if (!m) return null;
    const y = +m[1]; const endMonth = +m[2] * 3;
    return new Date(endMonth === 12 ? y + 1 : y, endMonth % 12, 22);
  }
  // annually — FY period like '2025-26' → GSTR-9 due 31 Dec of FY-end year
  const m = cycle.period.match(/^(\d{4})-(\d{2})$/);
  if (!m) return null;
  return new Date(+m[1] + 1, 11, 31);
}

/** Compact due-date label + relative hint (same treatment as the Deadlines page). */
function duePartsFromDate(due: Date, done: boolean): { main: string; rel: string; relTone: 'destructive' | 'warning' | 'muted' } {
  const main = formatDate(due, 'd MMM');
  if (done) return { main, rel: 'Filed', relTone: 'muted' };
  const days = differenceInCalendarDays(due, new Date());
  if (days < 0)  return { main, rel: `${Math.abs(days)}d ago`, relTone: 'destructive' };
  if (days === 0) return { main, rel: 'Today', relTone: 'warning' };
  return { main, rel: `in ${days}d`, relTone: days <= 7 ? 'warning' : 'muted' };
}

/* ── Govt-portal sync state (shared by GST + TDS/ROC/ITR tabs) ──────────
 * The portal is authoritative about *filed*: while auto-sync is healthy,
 * "Filed" can only arrive via sync, and manual status edits are limited to
 * the internal doc-collection workflow. Only when sync fails (error / not
 * configured / never ran) does the CA get full manual control, with the
 * sync error surfaced inline on the row.
 */

type PortalState = 'filed' | 'pending' | 'error' | 'not_configured' | 'never';

const PORTAL_STATE_CONFIG: Record<PortalState, { label: string; tone: ReasonTone; Icon: typeof Clock }> = {
  filed:          { label: 'Filed on portal', tone: 'success',     Icon: CheckCircle2 },
  pending:        { label: 'Portal: pending', tone: 'info',        Icon: Clock },
  error:          { label: 'Sync failed',     tone: 'destructive', Icon: AlertCircle },
  not_configured: { label: 'Not connected',   tone: 'warning',     Icon: AlertTriangle },
  never:          { label: 'Never synced',    tone: 'neutral',     Icon: RefreshCw },
};

function gstPortalState(c: { status: string; last_sync_status: string | null }): PortalState {
  if (c.last_sync_status === 'ok') return c.status === 'filed' ? 'filed' : 'pending';
  if (c.last_sync_status === 'error') return 'error';
  if (c.last_sync_status === 'not_configured') return 'not_configured';
  return 'never';
}

function eventPortalState(e: { govt_sync_status: string | null }): PortalState {
  switch ((e.govt_sync_status || '').toUpperCase()) {
    case 'FILED':          return 'filed';
    case 'PENDING':        return 'pending';
    case 'ERROR':          return 'error';
    case 'NOT_CONFIGURED': return 'not_configured';
    default:               return 'never';
  }
}

/** Manual "Filed" is allowed only when auto-sync isn't authoritative. */
function portalManualAllowed(state: PortalState): boolean {
  return state === 'error' || state === 'not_configured' || state === 'never';
}

const MANUAL_LOCK_HINT = '"Filed" is set automatically by the government-portal sync. Manual filing is enabled only if the sync fails.';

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

/* ── KPI Cards ──────────────────────────────────────────────────────── */

type KpiTone = 'success' | 'warning' | 'info' | 'primary';

const KPI_TONE_COLOR: Record<KpiTone, string> = {
  success: 'var(--ledgr-success)',
  warning: 'var(--ledgr-warning)',
  info:    'var(--ledgr-info)',
  primary: 'var(--ledgr-primary)',
};

/** Joined KPI strip — single card, cells split by hairline borders (matches dashboard WorkStrip) */
const KpiGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  background: ${({ theme }) => theme.color.card};
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radii.lg};
  box-shadow: ${({ theme }) => theme.shadow.xs};
  overflow: hidden;

  @media (max-width: ${({ theme }) => theme.breakpoint.sm}) {
    grid-template-columns: repeat(2, 1fr);
  }
`;

const KpiCard = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[3]};
  padding: ${({ theme }) => `${theme.spacing[3]} ${theme.spacing[4]}`};
  border-right: 1px solid ${({ theme }) => theme.color.border};
  &:last-child { border-right: none; }

  @media (max-width: ${({ theme }) => theme.breakpoint.sm}) {
    &:nth-child(2n) { border-right: none; }
    &:nth-child(-n + 2) { border-bottom: 1px solid ${({ theme }) => theme.color.border}; }
  }
`;

const KpiIconTile = styled.div<{ $tone: KpiTone }>`
  display: flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  flex-shrink: 0;
  border-radius: ${({ theme }) => theme.radii.md};
  background: ${({ $tone }) => KPI_TONE_COLOR[$tone] + '18'};
  color: ${({ $tone }) => KPI_TONE_COLOR[$tone]};
  & svg { width: 18px; height: 18px; }
`;

const KpiBody = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  flex: 1;
`;

const KpiValueRow = styled.div`
  display: flex;
  align-items: baseline;
  gap: 4px;
`;

const KpiValue = styled.span<{ $tone: KpiTone }>`
  font-size: ${({ theme }) => theme.typography.fontSize.xl};
  font-family: ${({ theme }) => theme.typography.fontFamily.serif};
  font-weight: ${({ theme }) => theme.typography.fontWeight.bold};
  font-variant-numeric: tabular-nums;
  line-height: 1;
  color: ${({ $tone }) => KPI_TONE_COLOR[$tone]};
`;

const KpiTotal = styled.span`
  font-size: ${({ theme }) => theme.typography.fontSize.sm};
  font-weight: ${({ theme }) => theme.typography.fontWeight.medium};
  color: ${({ theme }) => theme.color.mutedForeground};
  font-variant-numeric: tabular-nums;
`;

const KpiLabel = styled.span`
  font-size: 11px;
  color: ${({ theme }) => theme.color.mutedForeground};
`;

const KpiProgressBar = styled.div`
  height: 4px;
  width: 100%;
  margin-top: 3px;
  background: ${({ theme }) => theme.color.muted};
  border-radius: 9999px;
  overflow: hidden;
`;

const KpiProgressFill = styled.div<{ $pct: number }>`
  height: 100%;
  width: ${({ $pct }) => Math.min(Math.max($pct, 0), 100)}%;
  background: ${({ theme }) => theme.color.success};
  border-radius: 9999px;
  transition: width 0.4s ${({ theme }) => theme.motion.easing.standard};
`;

/* ── Smart Command Bar ──────────────────────────────────────────────── */

/** Single-row toolbar: Search │ filter pills │ [spacer] │ Period pill │ CTA */
const CmdBar = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[2]};
  flex-wrap: wrap;
  padding: ${({ theme }) => theme.spacing[2]};
  background: ${({ theme }) => theme.color.card};
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radii.lg};

  @media (min-width: ${({ theme }) => theme.breakpoint.sm}) {
    flex-wrap: nowrap;
  }
`;

const SearchWrap = styled.div`
  position: relative;
  flex: 1 1 160px;
  min-width: 140px;
  max-width: 340px;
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

/* ── Filter dropdown pill (Status ▾ / Priority ▾) ───────────────────── */

const FilterMenuWrap = styled.div`
  position: relative;
  flex-shrink: 0;
`;

const FilterMenuBtn = styled.button<{ $open: boolean; $active: boolean }>`
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: ${({ theme }) => `${theme.spacing[2]} ${theme.spacing[3]}`};
  border-radius: ${({ theme }) => theme.radii.md};
  border: 1px solid ${({ theme, $open, $active }) =>
    $open || $active ? theme.color.primary : theme.color.border};
  background: ${({ theme, $open, $active }) =>
    $open ? theme.color.primary + '08' : $active ? theme.color.primary + '0D' : theme.color.card};
  font-size: ${({ theme }) => theme.typography.fontSize.sm};
  font-family: ${({ theme }) => theme.typography.fontFamily.sans};
  cursor: pointer;
  white-space: nowrap;
  transition: all ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};
  &:hover { border-color: ${({ theme }) => theme.color.primary}; }
  &:focus-visible { outline: 2px solid ${({ theme }) => theme.color.ring}; outline-offset: 2px; }

  & .lbl { color: ${({ theme }) => theme.color.mutedForeground}; font-weight: ${({ theme }) => theme.typography.fontWeight.medium}; }
  & .val {
    font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
    color: ${({ theme, $active }) => $active ? theme.color.primary : theme.color.foreground};
  }
  & .chev { width: 13px; height: 13px; color: ${({ theme }) => theme.color.mutedForeground}; transition: transform 150ms ease; }
  & .chev.open { transform: rotate(180deg); }
`;

const FilterMenuPanel = styled.div<{ $open: boolean }>`
  position: absolute;
  top: calc(100% + ${({ theme }) => theme.spacing[2]});
  left: 0;
  z-index: 50;
  min-width: 200px;
  background: ${({ theme }) => theme.color.card};
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radii.lg};
  box-shadow: ${({ theme }) => theme.shadow.md};
  padding: ${({ theme }) => theme.spacing[1]};
  display: flex;
  flex-direction: column;
  gap: 1px;
  opacity: ${({ $open }) => ($open ? 1 : 0)};
  pointer-events: ${({ $open }) => ($open ? 'auto' : 'none')};
  transform: ${({ $open }) => ($open ? 'translateY(0)' : 'translateY(-6px)')};
  transition: opacity ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard},
              transform ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};
`;

const MenuOption = styled.button<{ $selected: boolean }>`
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: ${({ theme }) => `${theme.spacing[2]} ${theme.spacing[2]}`};
  border: none;
  border-radius: ${({ theme }) => theme.radii.sm};
  background: ${({ theme, $selected }) => $selected ? theme.color.primary + '0F' : 'transparent'};
  color: ${({ theme, $selected }) => $selected ? theme.color.primary : theme.color.foreground};
  font-size: ${({ theme }) => theme.typography.fontSize.sm};
  font-family: ${({ theme }) => theme.typography.fontFamily.sans};
  font-weight: ${({ theme, $selected }) => $selected ? theme.typography.fontWeight.medium : theme.typography.fontWeight.regular};
  cursor: pointer;
  text-align: left;
  transition: background-color ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};
  &:hover { background: ${({ theme, $selected }) => $selected ? theme.color.primary + '15' : theme.color.muted}; }
  &:focus-visible { outline: 2px solid ${({ theme }) => theme.color.ring}; outline-offset: -2px; }
  & > svg:first-child { width: 14px; height: 14px; flex-shrink: 0; }
  & .chk { margin-left: auto; width: 14px; height: 14px; flex-shrink: 0; }
`;

const ToolbarSpacer = styled.div`
  display: none;
  @media (min-width: ${({ theme }) => theme.breakpoint.sm}) {
    display: block;
    flex: 1;
  }
`;

const SelectedBar = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[2]};
`;

/* ── Period Picker Pill ──────────────────────────────────────────────── */

const PeriodDropdownWrap = styled.div`
  position: relative;
  flex-shrink: 0;
`;

const PeriodPillBtn = styled.button<{ $open: boolean }>`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: ${({ theme }) => `${theme.spacing[2]} ${theme.spacing[3]}`};
  border-radius: ${({ theme }) => theme.radii.md};
  border: 1px solid ${({ theme, $open }) => $open ? theme.color.primary : theme.color.border};
  background: ${({ theme, $open }) => $open ? theme.color.primary + '08' : theme.color.card};
  color: ${({ theme }) => theme.color.foreground};
  font-size: ${({ theme }) => theme.typography.fontSize.sm};
  font-weight: ${({ theme }) => theme.typography.fontWeight.medium};
  font-family: ${({ theme }) => theme.typography.fontFamily.sans};
  cursor: pointer;
  white-space: nowrap;
  transition: all ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};
  &:hover { border-color: ${({ theme }) => theme.color.primary}; }
  &:focus-visible { outline: 2px solid ${({ theme }) => theme.color.ring}; outline-offset: 2px; }
`;

const PeriodDot = styled.span`
  color: ${({ theme }) => theme.color.mutedForeground};
  font-weight: 300;
  opacity: 0.6;
`;

const PeriodPanel = styled.div<{ $open: boolean }>`
  position: absolute;
  top: calc(100% + ${({ theme }) => theme.spacing[2]});
  right: 0;
  z-index: 50;
  background: ${({ theme }) => theme.color.card};
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radii.lg};
  box-shadow: ${({ theme }) => theme.shadow.md};
  padding: ${({ theme }) => theme.spacing[3]};
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing[3]};
  min-width: 264px;
  opacity: ${({ $open }) => ($open ? 1 : 0)};
  pointer-events: ${({ $open }) => ($open ? 'auto' : 'none')};
  transform: ${({ $open }) => ($open ? 'translateY(0)' : 'translateY(-6px)')};
  transition: opacity ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard},
              transform ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};
`;

const FreqTabGroup = styled.div`
  display: flex;
  gap: 2px;
  padding: 3px;
  background: ${({ theme }) => theme.color.muted};
  border-radius: ${({ theme }) => theme.radii.md};
`;

const FreqTabBtn = styled.button<{ $active: boolean }>`
  flex: 1;
  padding: ${({ theme }) => `${theme.spacing[1]} ${theme.spacing[2]}`};
  border-radius: calc(${({ theme }) => theme.radii.md} - 2px);
  border: none;
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  font-weight: ${({ theme }) => theme.typography.fontWeight.medium};
  font-family: ${({ theme }) => theme.typography.fontFamily.sans};
  cursor: pointer;
  transition: all ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};
  background: ${({ theme, $active }) => $active ? theme.color.card : 'transparent'};
  color: ${({ theme, $active }) => $active ? theme.color.foreground : theme.color.mutedForeground};
  box-shadow: ${({ theme, $active }) => $active ? theme.shadow.xs : 'none'};
  &:focus-visible { outline: 2px solid ${({ theme }) => theme.color.ring}; outline-offset: 2px; }
`;

const PeriodInputWrap = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing[1]};
`;

const PeriodHint = styled.p`
  margin: 0;
  font-size: 10px;
  color: ${({ theme }) => theme.color.mutedForeground};
`;

const TableShell = styled.div`
  background: ${({ theme }) => theme.color.card};
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radii.lg};
  overflow: clip;
`;

const TableScroll = styled.div`
  overflow-x: auto;
  width: 100%;
  -webkit-overflow-scrolling: touch;
`;

/* Sync-centric columns — checkbox | client | due | (doc) | filing status | govt portal | actions.
   Priority + reminder count fold into a caption under the client name; the govt-portal
   column carries the sync badge, inline error message and the sync action.
   The flexible client column uses minmax(0, …) on BOTH tables so it collapses identically across tabs. */
const GST_COLS  = '28px minmax(0, 1.5fr) 104px 118px 146px minmax(0, 1.35fr) 112px';
const COMP_COLS = '28px minmax(0, 1.2fr) minmax(0, 1fr) 104px 118px 146px minmax(0, 1.2fr) 88px';
/* Explicit min-widths (no brittle string comparison) so edits to the column
   templates can't silently break the layout. */
const GST_MIN  = '1040px';
const COMP_MIN = '1090px';

/* Clean cell reset (matches Billing's airy table — hairline row separators,
   no vertical column rules). Cells centre their content vertically. */
const cellReset = css`
  & > * { display: flex; align-items: center; min-width: 0; }
`;

/* Shared table-header treatment (kept identical to Billing):
   subtle muted band + uppercase micro-label, matching the app's eyebrow style. */
const TableHeader = styled.div<{ $cols: string; $minWidth: string }>`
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
  min-width: ${({ $minWidth }) => $minWidth};
  position: sticky;
  top: 0;
  z-index: 1;

  ${cellReset}
  ${hideBelowSm}
`;

const TableRow = styled.div<{ $selected: boolean; $cols: string; $minWidth: string }>`
  display: grid;
  grid-template-columns: ${({ $cols }) => $cols};
  gap: ${({ theme }) => theme.spacing[3]};
  padding: ${({ theme }) => `${theme.spacing[3]} ${theme.spacing[4]}`};
  align-items: center;
  border-top: 1px solid ${({ theme }) => theme.color.border};
  background: ${({ theme, $selected }) => $selected ? theme.color.primary + '0A' : 'transparent'};
  min-width: ${({ $minWidth }) => $minWidth};
  transition: background-color ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};

  ${cellReset}
  ${hideBelowSm}

  &:hover { background: ${({ theme, $selected }) => $selected ? theme.color.primary + '12' : theme.color.muted + '55'}; }
`;

const ClientName = styled.p`
  margin: 0;
  font-size: ${({ theme }) => theme.typography.fontSize.sm};
  font-weight: ${({ theme }) => theme.typography.fontWeight.medium};
  line-height: 1.25;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

/* ── Client cell: avatar + text ─────────────────────────────────────── */

const ClientCell = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[2]};
  min-width: 0;
`;

/** 6 deterministic avatar palettes — picked by name hash */
const AVATAR_PALETTE = [
  { bg: 'var(--ledgr-primary)',     fg: 'var(--ledgr-primary-foreground)' },
  { bg: 'var(--ledgr-info)',        fg: '#fff' },
  { bg: 'var(--ledgr-warning)',     fg: '#fff' },
  { bg: 'var(--ledgr-accent)',      fg: '#fff' },
  { bg: 'var(--ledgr-success)',     fg: 'var(--ledgr-success-foreground)' },
  { bg: 'var(--ledgr-destructive)', fg: '#fff' },
] as const;

function avatarFor(name: string) {
  const initials = (name || '?')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map(w => w[0]?.toUpperCase() ?? '')
    .join('') || '?';
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return { initials, palette: AVATAR_PALETTE[h % AVATAR_PALETTE.length] };
}

const Avatar = styled.div<{ $bg: string; $fg: string }>`
  display: flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  flex-shrink: 0;
  border-radius: 9999px;
  background: ${({ $bg }) => $bg};
  color: ${({ $fg }) => $fg};
  font-size: 10px;
  font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.02em;
  user-select: none;
`;



/* Tonal status chip — used by the govt-portal sync cell, single line */
const WhyChip = styled.span<{ $tone: ReasonTone }>`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  border-radius: ${({ theme }) => theme.radii.full};
  font-size: 11px;
  font-weight: ${({ theme }) => theme.typography.fontWeight.medium};
  line-height: 1.4;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 100%;
  ${({ theme, $tone }) => {
    const c = {
      neutral:     theme.color.mutedForeground,
      info:        theme.color.info,
      warning:     theme.color.warning,
      destructive: theme.color.destructive,
      success:     theme.color.success,
    }[$tone];
    return css`background: ${c + '14'}; color: ${c};`;
  }}
  & svg { width: 11px; height: 11px; flex-shrink: 0; }
`;

/* Due cell — date + relative hint (mirrors the Deadlines page treatment). */
const DueMainText = styled.span`
  font-size: ${({ theme }) => theme.typography.fontSize.sm};
  font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
  font-variant-numeric: tabular-nums;
  color: ${({ theme }) => theme.color.foreground};
  white-space: nowrap;
`;

const DueRelText = styled.span<{ $tone: 'destructive' | 'warning' | 'muted' }>`
  font-size: 11px;
  font-weight: ${({ theme }) => theme.typography.fontWeight.medium};
  white-space: nowrap;
  color: ${({ theme, $tone }) => ($tone === 'muted' ? theme.color.mutedForeground : theme.color[$tone])};
`;

/** Renders "20 Jul · in 3d" for a due date, or an em-dash when unknown. */
function DueCellContent({ due, done }: { due: Date | null; done: boolean }) {
  if (!due) return <span style={{ fontSize: 12, color: 'var(--ledgr-muted-foreground)' }}>—</span>;
  const p = duePartsFromDate(due, done);
  return (
    <span style={{ display: 'inline-flex', alignItems: 'baseline', gap: 6, minWidth: 0 }}>
      <DueMainText>{p.main}</DueMainText>
      <DueRelText $tone={p.relTone}>{p.rel}</DueRelText>
    </span>
  );
}

/* Caption line under the client name — priority dot + reminder count. */
const ClientMetaRow = styled.p`
  margin: 2px 0 0;
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 11px;
  color: ${({ theme }) => theme.color.mutedForeground};
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  text-transform: capitalize;
`;

const PriorityDot = styled.span<{ $tone: 'destructive' | 'warning' | 'success' }>`
  width: 6px;
  height: 6px;
  border-radius: 50%;
  flex-shrink: 0;
  background: ${({ theme, $tone }) => theme.color[$tone]};
`;

const ActionsCell = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
`;

const ActionBtn = styled.button<{ $tone: 'primary' | 'success' | 'warning' | 'destructive' }>`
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
    destructive: css`&:hover { color: ${theme.color.destructive}; background: ${theme.color.destructive + '15'}; }`,
  }[$tone])}
  &:focus-visible { outline: 2px solid ${({ theme }) => theme.color.ring}; outline-offset: 2px; }
  & svg { width: 16px; height: 16px; }
  &:disabled { opacity: 0.5; cursor: not-allowed; }
  /* Comfortable touch target on phones/tablets. */
  @media (pointer: coarse) { min-width: 40px; min-height: 40px; }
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

/* ── Govt Portal cell ───────────────────────────────────────────────── */

const SyncCellRow = styled.div`
  display: flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
  max-width: 100%;
`;

const SpinningLoader = styled(Loader2)`
  animation: ${spin} 0.9s linear infinite;
`;

/**
 * One compact cell answering "what does the government portal say?" —
 * sync badge + the sync-now action. The error/details message is never
 * printed in the table; it sits behind an info icon (hover/focus to read),
 * so the row stays calm unless the user asks for the message.
 */
function PortalSyncCell({
  state, message, lastSyncedAt, onSync, syncing,
}: {
  state: PortalState;
  message?: string | null;
  lastSyncedAt?: string | null;
  onSync?: () => void;
  syncing?: boolean;
}) {
  const cfg = PORTAL_STATE_CONFIG[state];
  const failed = state === 'error' || state === 'not_configured';
  const Icon = cfg.Icon;
  const chip = <WhyChip $tone={cfg.tone}><Icon />{cfg.label}</WhyChip>;
  return (
    <SyncCellRow>
      {lastSyncedAt
        ? <Tooltip content={`Last synced ${new Date(lastSyncedAt).toLocaleString('en-IN')}`}>{chip}</Tooltip>
        : chip}
      {failed && message && (
        <Tooltip content={message}>
          <ActionBtn
            $tone="destructive"
            type="button"
            aria-label="Show sync message"
            style={{ padding: 3, color: 'var(--ledgr-destructive)' }}
          >
            <Info style={{ width: 13, height: 13 }} />
          </ActionBtn>
        </Tooltip>
      )}
      {onSync && (
        <Tooltip content={lastSyncedAt
          ? `Last synced ${new Date(lastSyncedAt).toLocaleString('en-IN')} — sync now`
          : 'Check filing status on the government portal'}>
          <ActionBtn
            $tone={failed ? 'destructive' : 'primary'}
            onClick={onSync}
            disabled={syncing}
            aria-label="Sync with government portal"
            style={{ padding: 4 }}
          >
            {syncing ? <SpinningLoader /> : <RefreshCw />}
          </ActionBtn>
        </Tooltip>
      )}
    </SyncCellRow>
  );
}

/* ── Main Page ──────────────────────────────────────────────────────── */

const FILING_TABS = ['gst', 'tds', 'roc', 'itr'];

export function FilingHubPage() {
  const [params, setParams] = useSearchParams();
  const tab = FILING_TABS.includes(params.get('tab') || '') ? params.get('tab')! : 'gst';
  const setTab = (next: string) => setParams(next === 'gst' ? {} : { tab: next }, { replace: true });
  const [agentOpen, setAgentOpen] = useState(false);
  const [readyOpen, setReadyOpen] = useState(false);
  const [riskOpen, setRiskOpen] = useState(false);
  const [reconcileOpen, setReconcileOpen] = useState(false);

  const { data: readyData } = useQuery<{ count: number }>({
    queryKey: ['agent-filing-ready-count'],
    queryFn: () => api.get('/agents/filing-ready'),
  });
  const readyCount = readyData?.count ?? 0;

  const { data: riskData } = useQuery<{ counts: { total: number } }>({
    queryKey: ['agent-risk-count'],
    queryFn: () => api.get('/agents/risk-flags'),
  });
  const riskCount = riskData?.counts?.total ?? 0;

  const { data: reconData } = useQuery<{ counts: { flagged_periods: number } }>({
    queryKey: ['agent-recon-count'],
    queryFn: () => api.get('/agents/reconciliation'),
  });
  const reconFlagged = reconData?.counts?.flagged_periods ?? 0;

  return (
    <Shell>
      <PageHeader
        icon={<BarChart3 />}
        eyebrow="Returns"
        title="Filing"
        subtitle="GST, TDS, ROC and ITR — every filing workflow in one place."
        actions={
          <Stack direction="row" gap={2} wrap>
            <Button variant="outline" startIcon={<AlertTriangle style={{ width: 15, height: 15 }} />} onClick={() => setRiskOpen(true)}>
              Risk Watch{riskCount > 0 ? ` (${riskCount})` : ''}
            </Button>
            <Button variant="outline" startIcon={<GitCompare style={{ width: 15, height: 15 }} />} onClick={() => setReconcileOpen(true)}>
              Reconcile{reconFlagged > 0 ? ` (${reconFlagged})` : ''}
            </Button>
            <Button variant="outline" startIcon={<FileCheck style={{ width: 15, height: 15 }} />} onClick={() => setReadyOpen(true)}>
              Ready to File{readyCount > 0 ? ` (${readyCount})` : ''}
            </Button>
            <Button variant="outline" startIcon={<Zap style={{ width: 15, height: 15 }} />} onClick={() => setAgentOpen(true)}>
              Smart Reminders
            </Button>
          </Stack>
        }
      />
      <SmartRemindersDialog open={agentOpen} onClose={() => setAgentOpen(false)} />
      <FilingReadyDialog open={readyOpen} onClose={() => setReadyOpen(false)} />
      <RiskWatchdogDialog open={riskOpen} onClose={() => setRiskOpen(false)} />
      <ReconciliationDialog open={reconcileOpen} onClose={() => setReconcileOpen(false)} />

      <Tabs value={tab} onValueChange={setTab} variant="underline">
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
  cycleId: string;
  clientName: string;
  clientMobile: string | null;
  period: string;
  invoiceId: string;
  invoiceNumber: string;
  invoiceTotal: number;
  existingArn: string | null;
}

function FiledSuccessDialog({
  data, onClose,
}: {
  data: FiledSuccessData | null;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [paid, setPaid] = useState(false);
  const [arn, setArn] = useState(data?.existingArn || '');
  const [arnSaved, setArnSaved] = useState(false);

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

  const saveArn = useMutation({
    mutationFn: () => api.patch(`/gst-filing/${data!.cycleId}`, { acknowledgement_number: arn }),
    onSuccess: () => {
      setArnSaved(true);
      queryClient.invalidateQueries({ queryKey: ['gst-filing'] });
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
    openWhatsApp(data.clientMobile, waMessage);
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

        {/* ARN capture */}
        <Stack gap={1}>
          <Label style={{ fontSize: 12 }}>Acknowledgement Number (ARN)</Label>
          <Stack direction="row" gap={2}>
            <Input
              value={arn}
              onChange={e => { setArn(e.target.value); setArnSaved(false); }}
              placeholder="e.g. AA2604260123456"
              style={{ fontFamily: 'monospace', fontSize: 13 }}
            />
            <Button
              size="sm"
              variant={arnSaved ? 'ghost' : 'outline'}
              onClick={() => arn && saveArn.mutate()}
              disabled={!arn || saveArn.isPending || arnSaved}
              startIcon={arnSaved ? <CheckCircle2 style={{ width: 14, height: 14 }} /> : undefined}
            >
              {arnSaved ? 'Saved' : saveArn.isPending ? 'Saving…' : 'Save ARN'}
            </Button>
          </Stack>
        </Stack>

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

/* ── KPI Cards Component ────────────────────────────────────────────── */

interface ProgressData {
  total: number;
  pending_data: number;
  data_requested: number;
  data_received: number;
  data_verified: number;
  filing_in_progress: number;
  filed: number;
}

/**
 * Derived 4-KPI rollup from the 6-state workflow counts:
 *   Filed       — done (with % progress bar)
 *   Pending     — awaiting client data (pending_data + data_requested)
 *   In Progress — docs in, being worked (data_received + filing_in_progress)
 *   Ready       — verified, ready to file on portal (data_verified)
 */
function FilingKpiCards({ data }: { data: ProgressData }) {
  const pct      = data.total > 0 ? Math.round((data.filed / data.total) * 100) : 0;
  const pending  = data.pending_data + data.data_requested;
  const inProg   = data.data_received + data.filing_in_progress;
  const ready    = data.data_verified;

  return (
    <KpiGrid>
      <KpiCard>
        <KpiIconTile $tone="success"><ShieldCheck /></KpiIconTile>
        <KpiBody>
          <KpiValueRow>
            <KpiValue $tone="success">{data.filed}</KpiValue>
            <KpiTotal>/ {data.total}</KpiTotal>
          </KpiValueRow>
          <KpiLabel>Filed · {pct}%</KpiLabel>
          <KpiProgressBar><KpiProgressFill $pct={pct} /></KpiProgressBar>
        </KpiBody>
      </KpiCard>

      <KpiCard>
        <KpiIconTile $tone="warning"><Clock /></KpiIconTile>
        <KpiBody>
          <KpiValue $tone="warning">{pending}</KpiValue>
          <KpiLabel>Awaiting documents</KpiLabel>
        </KpiBody>
      </KpiCard>

      <KpiCard>
        <KpiIconTile $tone="info"><FileText /></KpiIconTile>
        <KpiBody>
          <KpiValue $tone="info">{inProg}</KpiValue>
          <KpiLabel>In Progress</KpiLabel>
        </KpiBody>
      </KpiCard>

      <KpiCard>
        <KpiIconTile $tone="primary"><Zap /></KpiIconTile>
        <KpiBody>
          <KpiValue $tone="primary">{ready}</KpiValue>
          <KpiLabel>Ready to file</KpiLabel>
        </KpiBody>
      </KpiCard>
    </KpiGrid>
  );
}

/* ── Filter dropdown menu ───────────────────────────────────────────── */

interface FilterOption { value: string; label: string; icon?: React.ReactElement }

/** A compact toolbar dropdown: shows "Label: Value ▾", opens a radio-style menu. */
function FilterMenu({
  label, value, options, onChange,
}: {
  label: string;
  value: string;
  options: FilterOption[];
  onChange: (v: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  const current = options.find(o => o.value === value) ?? options[0];
  const active = value !== 'all';

  return (
    <FilterMenuWrap ref={ref}>
      <FilterMenuBtn type="button" $open={open} $active={active} onClick={() => setOpen(v => !v)} aria-expanded={open}>
        <span className="lbl">{label}</span>
        <span className="val">{current?.label}</span>
        <ChevronDown className={open ? 'chev open' : 'chev'} />
      </FilterMenuBtn>
      <FilterMenuPanel $open={open} role="listbox">
        {options.map(opt => (
          <MenuOption
            key={opt.value}
            type="button"
            role="option"
            aria-selected={opt.value === value}
            $selected={opt.value === value}
            onClick={() => { onChange(opt.value); setOpen(false); }}
          >
            {opt.icon ?? <span style={{ width: 14, height: 14,  }} />}
            {opt.label}
            {opt.value === value && <Check className="chk" />}
          </MenuOption>
        ))}
      </FilterMenuPanel>
    </FilterMenuWrap>
  );
}

const PRIORITY_FILTER_OPTIONS: FilterOption[] = [
  { value: 'all',    label: 'All priority' },
  { value: 'high',   label: '↑ High' },
  { value: 'medium', label: '↑ Medium' },
  { value: 'low',    label: '↓ Low' },
];

const STATUS_FILTER_OPTIONS: FilterOption[] = [
  { value: 'all', label: 'All statuses' },
  ...STATUS_OPTIONS,
];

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
  const [periodOpen, setPeriodOpen]   = useState(false);
  // Document reminder dialog state
  const [reminderClientId, setReminderClientId] = useState<string | null>(null);
  const [reminderMessage, setReminderMessage] = useState('');
  const [reminderPreviewLoading, setReminderPreviewLoading] = useState(false);
  const periodRef = useRef<HTMLDivElement>(null);

  // Close period dropdown on outside click
  useEffect(() => {
    if (!periodOpen) return;
    const onDown = (e: MouseEvent) => {
      if (periodRef.current && !periodRef.current.contains(e.target as Node)) {
        setPeriodOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [periodOpen]);

  const periodDisplay = useMemo(() => {
    if (activeFreq === 'monthly') {
      const [y, m] = period.split('-');
      if (y && m) {
        const d = new Date(parseInt(y), parseInt(m) - 1, 1);
        return d.toLocaleString('en-IN', { month: 'short', year: 'numeric' });
      }
    }
    return period;
  }, [activeFreq, period]);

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

  // Same query (and cache entry) the Documents page uses — the doc chip is
  // computed from the identical rows, so the two pages cannot disagree.
  const { data: checklist = [] } = useQuery<DocumentChecklistItem[]>({
    queryKey: ['document-checklist-all'],
    queryFn: () => api.get('/document-checklist'),
  });
  const docStates = useMemo(() => docStatesByClient(checklist, ['gst']), [checklist]);

  const filtered = useMemo(() => cycles.filter(c => {
    if (search && !c.client_name?.toLowerCase().includes(search.toLowerCase())) return false;
    if (statusFilter !== 'all' && c.status !== statusFilter) return false;
    if (priorityFilter !== 'all' && c.client_priority !== priorityFilter) return false;
    return true;
  }), [cycles, search, statusFilter, priorityFilter]);

  const updateCycle = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      api.patch<GSTFilingCycle>(`/gst-filing/${id}`, { status }),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['gst-filing'] });
      queryClient.invalidateQueries({ queryKey: ['gst-filing-summary'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      // Show success dialog if filing just completed + invoice was auto-created
      if (data.status === 'filed' && data.auto_invoice_number && data.auto_invoice_id) {
        setFiledSuccess({
          cycleId: data.id,
          clientName: data.client_name || 'Client',
          clientMobile: data.client_mobile,
          period: data.period,
          invoiceId: data.auto_invoice_id,
          invoiceNumber: data.auto_invoice_number,
          invoiceTotal: data.auto_invoice_total || 0,
          existingArn: data.acknowledgement_number,
        });
      }
    },
  });

  // Document reminder preview + confirm
  const handleOpenReminder = async (clientId: string) => {
    setReminderClientId(clientId);
    setReminderPreviewLoading(true);
    try {
      const res = await api.post<{ message: string }>('/document-checklist/send-reminder', { client_id: clientId });
      setReminderMessage(res.message);
    } catch {
      toast.error('Failed to generate reminder');
      setReminderClientId(null);
    } finally {
      setReminderPreviewLoading(false);
    }
  };

  const confirmReminder = useMutation({
    mutationFn: ({ clientId, message }: { clientId: string; message: string }) =>
      api.post('/document-checklist/confirm-reminder', { client_id: clientId, message, channel: 'whatsapp' }),
    onSuccess: (_data, vars) => {
      queryClient.invalidateQueries({ queryKey: ['gst-filing'] });
      queryClient.invalidateQueries({ queryKey: ['document-checklist-all'] });
      // Open WhatsApp with the message
      const cycle = cycles.find(c => c.client_id === vars.clientId);
      if (cycle?.client_mobile) {
        openWhatsApp(cycle.client_mobile, vars.message);
      }
      toast.success('Reminder sent & tracked');
      setReminderClientId(null);
      setReminderMessage('');
    },
  });

  const openPortal = useMutation({
    mutationFn: (cycleId: string) => api.post(`/gst-filing/${cycleId}/open-portal`, {}),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['gst-filing'] });
      window.open(PORTAL_URLS.gst, '_blank');
    },
  });

  const syncCycle = useMutation({
    mutationFn: (cycleId: string) => api.post<GSTFilingCycle>(`/gst-filing/${cycleId}/sync`, {}),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['gst-filing'] });
      if (data.last_sync_status === 'ok' && data.status === 'filed' && data.auto_invoice_number && data.auto_invoice_id) {
        queryClient.invalidateQueries({ queryKey: ['dashboard'] });
        setFiledSuccess({
          cycleId: data.id,
          clientName: data.client_name || 'Client',
          clientMobile: data.client_mobile,
          period: data.period,
          invoiceId: data.auto_invoice_id,
          invoiceNumber: data.auto_invoice_number,
          invoiceTotal: data.auto_invoice_total || 0,
          existingArn: data.acknowledgement_number,
        });
      } else if (data.last_sync_status === 'ok') {
        toast.success(`${data.client_name} — still ${data.status.replace('_', ' ')} on the portal.`);
      } else {
        toast.error(`Couldn't sync ${data.client_name}'s GST status`, { description: data.last_sync_error || undefined });
      }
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
          cycleId: data.id,
          clientName: data.client_name || 'Client',
          clientMobile: data.client_mobile,
          period: data.period,
          invoiceId: data.auto_invoice_id,
          invoiceNumber: data.auto_invoice_number,
          invoiceTotal: data.auto_invoice_total || 0,
          existingArn: data.acknowledgement_number,
        });
      }
    },
  });

  const allSelected = filtered.length > 0 && filtered.every(c => selected.has(c.id));
  const toggleAll  = () => allSelected ? setSelected(new Set()) : setSelected(new Set(filtered.map(c => c.id)));
  const toggleOne  = (id: string) => { const s = new Set(selected); if (s.has(id)) s.delete(id); else s.add(id); setSelected(s); };
  const selectedCycles = filtered.filter(c => selected.has(c.id));

  return (
    <Stack gap={4}>
      {summary && (
        <FilingKpiCards data={summary} />
      )}

      {/* Toolbar — search + dropdown filter pills + period + CTA */}
      <CmdBar>
        <SearchWrap>
          <SearchIcon aria-hidden="true" />
          <Input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search client by name, GSTIN…"
            style={{ paddingLeft: 36 }}
          />
        </SearchWrap>

        <FilterMenu label="Status" value={statusFilter} onChange={setStatusFilter} options={STATUS_FILTER_OPTIONS} />
        <FilterMenu label="Priority" value={priorityFilter} onChange={setPriorityFilter} options={PRIORITY_FILTER_OPTIONS} />

        <ToolbarSpacer />

        {selected.size > 0 && (
          <SelectedBar>
            <span style={{ fontSize: 12, color: 'var(--ledgr-muted-foreground)' }}>{selected.size} selected</span>
            <Button size="sm" variant="outline" startIcon={<Send />} onClick={() => setShowBulkReminder(true)}>
              Bulk Reminder
            </Button>
          </SelectedBar>
        )}

        {/* Compact period picker pill */}
        <PeriodDropdownWrap ref={periodRef}>
          <PeriodPillBtn
            $open={periodOpen}
            onClick={() => setPeriodOpen(v => !v)}
            aria-expanded={periodOpen}
          >
            <Calendar style={{ width: 13, height: 13, color: 'var(--ledgr-muted-foreground)' }} />
            <span>{activeFreq.charAt(0).toUpperCase() + activeFreq.slice(1)}</span>
            <PeriodDot>·</PeriodDot>
            <span>{periodDisplay}</span>
            <ChevronDown style={{
              width: 12, height: 12,
              color: 'var(--ledgr-muted-foreground)',
              transition: 'transform 150ms ease',
              ...(periodOpen ? { transform: 'rotate(180deg)' } : {}),
            }} />
          </PeriodPillBtn>

          <PeriodPanel $open={periodOpen}>
            <FreqTabGroup>
              {(['monthly', 'quarterly', 'annually'] as const).map(f => (
                <FreqTabBtn key={f} $active={activeFreq === f} onClick={() => switchFreq(f)}>
                  {f.charAt(0).toUpperCase() + f.slice(1)}
                </FreqTabBtn>
              ))}
            </FreqTabGroup>
            <PeriodInputWrap>
              <PeriodHint>
                {activeFreq === 'monthly' ? 'e.g. 2026-05' : activeFreq === 'quarterly' ? 'e.g. 2026-Q2' : 'e.g. 25-26'}
              </PeriodHint>
              <Input
                value={period}
                onChange={e => setPeriod(e.target.value)}
                placeholder={activeFreq === 'monthly' ? '2026-05' : activeFreq === 'quarterly' ? '2026-Q2' : '25-26'}
              />
            </PeriodInputWrap>
            <Button size="sm" onClick={() => setPeriodOpen(false)}>Apply</Button>
          </PeriodPanel>
        </PeriodDropdownWrap>

        <Button startIcon={<Plus />} onClick={() => setShowGenerate(true)}>
          Generate Cycles
        </Button>
      </CmdBar>

      <TableShell>
        <TableScroll>
          <TableHeader $cols={GST_COLS} $minWidth={GST_MIN}>
            <Checkbox checked={allSelected} onChange={toggleAll} size="sm" aria-label="Select all" />
            <div>Client</div>
            <div>Due</div>
            <div>Documents</div>
            <div>Filing Status</div>
            <div>Govt Portal</div>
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
                  docState={docStates.get(cycle.client_id) ?? 'none'}
                  selected={selected.has(cycle.id)}
                  onToggle={() => toggleOne(cycle.id)}
                  onStatusChange={status => updateCycle.mutate({ id: cycle.id, status })}
                  onOpenPortal={() => openPortal.mutate(cycle.id)}
                  onConfirmEmail={() => confirmEmail.mutate(cycle.id)}
                  onSync={() => syncCycle.mutate(cycle.id)}
                  syncing={syncCycle.isPending && syncCycle.variables === cycle.id}
                  onOpenReminder={handleOpenReminder}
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

      <FiledSuccessDialog data={filedSuccess} onClose={() => setFiledSuccess(null)} />

      {/* Document Reminder Dialog */}
      <Dialog
        open={!!reminderClientId}
        onOpenChange={(o) => { if (!o) { setReminderClientId(null); setReminderMessage(''); } }}
        title="Send Document Reminder"
        size="md"
      >
        <Stack gap={4}>
          <p style={{ margin: 0, fontSize: 13, color: 'var(--ledgr-muted-foreground)' }}>
            This message lists each pending document with its purpose. Review, edit if needed, then send.
          </p>
          {reminderPreviewLoading ? (
            <Skeleton height={200} />
          ) : (
            <Textarea
              value={reminderMessage}
              onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setReminderMessage(e.target.value)}
              rows={14}
              style={{ fontFamily: 'monospace', fontSize: 12, lineHeight: 1.5 }}
            />
          )}
          <Stack direction="row" justify="end" gap={2}>
            <Button variant="outline" size="sm" onClick={() => { setReminderClientId(null); setReminderMessage(''); }}>
              Cancel
            </Button>
            <Button
              size="sm"
              startIcon={<SendIcon />}
              loading={confirmReminder.isPending}
              disabled={!reminderMessage.trim() || reminderPreviewLoading}
              onClick={() => reminderClientId && confirmReminder.mutate({ clientId: reminderClientId, message: reminderMessage })}
              style={{ background: 'var(--ledgr-success)', borderColor: 'var(--ledgr-success)' }}
            >
              Send via WhatsApp
            </Button>
          </Stack>
        </Stack>
      </Dialog>
    </Stack>
  );
}

/* ── GST Cycle Row ──────────────────────────────────────────────────── */

function GSTCycleRow({
  cycle, docState, selected, onToggle, onStatusChange, onOpenPortal, onConfirmEmail, onSync, syncing, onOpenReminder,
}: {
  cycle: GSTFilingCycle; docState: DocState; selected: boolean; onToggle: () => void;
  onStatusChange: (s: string) => void;
  onOpenPortal: () => void; onConfirmEmail: () => void;
  onSync: () => void; syncing: boolean;
  onOpenReminder: (clientId: string) => void;
}) {
  // Two gates on the filing pipeline:
  //  1. Documents (owned by the Documents page): until the checklist is
  //     complete, the status cell is a derived "Awaiting documents".
  //  2. Govt portal: while sync is healthy the portal owns "filed".
  const ready = docsReady(docState);
  const portalState = gstPortalState(cycle);
  const manualAllowed = portalManualAllowed(portalState);
  const selectOptions = pipelineOptions(cycle.status, manualAllowed);

  const nextStatus = NEXT_STATUS[cycle.status];
  const advanceBlocked = cycle.status !== 'filed' && !manualAllowed && nextStatus === 'filed';
  const confirmBlocked = !manualAllowed;

  const dueDate = gstDueDate(cycle);

  return (
    <>
    <TableRow $selected={selected} $cols={GST_COLS} $minWidth={GST_MIN}>
      <div><Checkbox checked={selected} onChange={onToggle} size="sm" aria-label={`Select ${cycle.client_name}`} /></div>

      {/* Client — avatar + name, with priority + reminder caption underneath */}
      <ClientCell>
        {(() => {
          const av = avatarFor(cycle.client_name || '?');
          return <Avatar $bg={av.palette.bg} $fg={av.palette.fg}>{av.initials}</Avatar>;
        })()}
        <div style={{ minWidth: 0 }}>
          <ClientName>{cycle.client_name}</ClientName>
          <ClientMetaRow>
            <PriorityDot $tone={PRIORITY_TONE[cycle.client_priority] ?? 'success'} />
            {cycle.client_priority}
            {cycle.reminder_count > 0 && (
              <span style={cycle.reminder_count >= 2 ? { color: 'var(--ledgr-destructive)' } : undefined}>
                · {cycle.reminder_count}× reminded
              </span>
            )}
          </ClientMetaRow>
        </div>
      </ClientCell>

      {/* Due date — indicative, derived from period + frequency */}
      <div style={{ minWidth: 0 }}>
        <DueCellContent due={dueDate} done={cycle.status === 'filed'} />
      </div>

      {/* Documents — read-only, computed from the SAME checklist rows the
          Documents page renders. The chip deep-links to that workspace. */}
      <div style={{ minWidth: 0 }}>
        {(() => {
          const dc = DOC_CHIP[docState];
          const hasChecklist = cycle.docs_required_count > 0;
          const progressLabel = hasChecklist
            ? `${cycle.docs_received_count}/${cycle.docs_required_count} received`
            : dc.label;
          return (
            <Tooltip content="Document status is managed on the Documents page — click to open this client's documents.">
              <WhyChip
                as={Link}
                to={`/documents?client=${cycle.client_id}`}
                $tone={dc.tone}
                style={{ textDecoration: 'none', cursor: 'pointer' }}
              >
                <dc.Icon />{progressLabel}
              </WhyChip>
            </Tooltip>
          );
        })()}
      </div>

      {/* Filing pipeline — derived "Awaiting documents" until the checklist is
          complete; then Ready to File → Filing on Portal → Filed ("Filed" is
          the portal sync's unless the sync has failed). */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
        {cycle.status === 'filed' || ready ? (
          <>
            <Select
              value={cycle.status}
              onChange={onStatusChange}
              options={selectOptions}
              size="sm" fullWidth={false}
              disabled={cycle.status === 'filed'}
            />
            {advanceBlocked && (
              <Tooltip content={MANUAL_LOCK_HINT}>
                <Lock style={{ width: 11, height: 11, color: 'var(--ledgr-warning)', cursor: 'help' }} />
              </Tooltip>
            )}
          </>
        ) : (
          <Tooltip content={AWAITING_DOCS_HINT}>
            <WhyChip $tone="warning"><Clock />Awaiting documents</WhyChip>
          </Tooltip>
        )}
      </div>

      {/* Govt portal — sync badge + inline error + sync-now */}
      <div style={{ minWidth: 0 }}>
        <PortalSyncCell
          state={portalState}
          message={cycle.last_sync_error}
          lastSyncedAt={cycle.last_synced_at}
          onSync={cycle.status !== 'filed' ? onSync : undefined}
          syncing={syncing}
        />
      </div>

      <ActionsCell>
        {/* Advance-status button — only once docs are in (the filing pipeline);
            locked when the portal sync owns the next step ("filed"). */}
        {ready && cycle.status !== 'filed' && (
          <Tooltip content={
            advanceBlocked
              ? `🔒 ${MANUAL_LOCK_HINT}`
              : `→ ${STATUS_CONFIG[nextStatus]?.label}`
          }>
            <ActionBtn
              $tone="primary"
              onClick={advanceBlocked ? undefined : () => onStatusChange(nextStatus)}
              aria-label={advanceBlocked ? 'Advance blocked — portal sync owns "filed"' : 'Advance filing status'}
              style={advanceBlocked ? { opacity: 0.4, cursor: 'not-allowed' } : undefined}
            >
              {advanceBlocked ? <Lock /> : <CheckCircle2 />}
            </ActionBtn>
          </Tooltip>
        )}

        {/* Confirm portal email → filed (manual path — locked while auto-sync owns "filed") */}
        {cycle.status === 'filing_in_progress' && (
          <Tooltip content={
            confirmBlocked
              ? `🔒 ${MANUAL_LOCK_HINT}`
              : 'Confirm portal email received → mark filed'
          }>
            <ActionBtn
              $tone="success"
              onClick={confirmBlocked ? undefined : onConfirmEmail}
              aria-label="Confirm email received"
              style={confirmBlocked ? { opacity: 0.4, cursor: 'not-allowed' } : undefined}
            >
              <Mail />
            </ActionBtn>
          </Tooltip>
        )}

        {/* Document reminder (smart template) */}
        {cycle.status !== 'filed' && (
          <Tooltip content="Send document reminder with detailed template">
            <ActionBtn
              $tone="success"
              onClick={() => onOpenReminder(cycle.client_id)}
            >
              <MessageSquare />
            </ActionBtn>
          </Tooltip>
        )}

        {/* Open GST portal — only meaningful in the filing pipeline stages */}
        {['data_verified', 'filing_in_progress'].includes(cycle.status) && (
          <Tooltip content="Open GST Portal">
            <ActionBtn $tone="warning" onClick={onOpenPortal}>
              <ExternalLink />
            </ActionBtn>
          </Tooltip>
        )}

        {cycle.status === 'filed' && <DoneIndicator><CheckCircle2 />Done</DoneIndicator>}
      </ActionsCell>
    </TableRow>

    {/* ── Mobile card (shown < sm) — same data + controls, stacked ── */}
    <CollapsibleMobileCard
      leading={(() => {
        const av = avatarFor(cycle.client_name || '?');
        return <Avatar $bg={av.palette.bg} $fg={av.palette.fg}>{av.initials}</Avatar>;
      })()}
      title={cycle.client_name}
      subtitle={`${cycle.return_type || 'GST'} · ${cycle.period}`}
      trailing={<Badge tone={PRIORITY_TONE[cycle.client_priority] ?? 'neutral'} size="sm" dot>{cycle.client_priority}</Badge>}
    >
      <CardField label="Due"><DueCellContent due={dueDate} done={cycle.status === 'filed'} /></CardField>
      <CardField label="Documents">
        {(() => {
          const dc = DOC_CHIP[docState];
          const hasChecklist = cycle.docs_required_count > 0;
          const progressLabel = hasChecklist
            ? `${cycle.docs_received_count}/${cycle.docs_required_count} received`
            : dc.label;
          return (
            <WhyChip
              as={Link}
              to={`/documents?client=${cycle.client_id}`}
              $tone={dc.tone}
              style={{ textDecoration: 'none', cursor: 'pointer' }}
            >
              <dc.Icon />{progressLabel}
            </WhyChip>
          );
        })()}
      </CardField>
      <CardField label="Filing" grow>
        {cycle.status === 'filed' || ready ? (
          <Select value={cycle.status} onChange={onStatusChange} options={selectOptions} size="sm" fullWidth disabled={cycle.status === 'filed'} />
        ) : (
          <WhyChip $tone="warning"><Clock />Awaiting documents</WhyChip>
        )}
      </CardField>
      <CardField label="Govt portal">
        <PortalSyncCell
          state={portalState}
          message={cycle.last_sync_error}
          lastSyncedAt={cycle.last_synced_at}
          onSync={cycle.status !== 'filed' ? onSync : undefined}
          syncing={syncing}
        />
      </CardField>
      {cycle.reminder_count > 0 && (
        <CardField label="Reminders">{cycle.reminder_count}× sent{cycle.reminder_count >= 2 ? ' ⚠️' : ''}</CardField>
      )}
      <CardActions>
        {ready && cycle.status !== 'filed' && (
          <ActionBtn $tone="primary" onClick={advanceBlocked ? undefined : () => onStatusChange(nextStatus)}
            aria-label="Advance filing status" style={advanceBlocked ? { opacity: 0.4, cursor: 'not-allowed' } : undefined}>
            {advanceBlocked ? <Lock /> : <CheckCircle2 />}
          </ActionBtn>
        )}
        {cycle.status === 'filing_in_progress' && (
          <ActionBtn $tone="success" onClick={confirmBlocked ? undefined : onConfirmEmail}
            aria-label="Confirm email received" style={confirmBlocked ? { opacity: 0.4, cursor: 'not-allowed' } : undefined}>
            <Mail />
          </ActionBtn>
        )}
        {cycle.status !== 'filed' && (
          <ActionBtn $tone="success" onClick={() => onOpenReminder(cycle.client_id)} aria-label="Send WhatsApp reminder">
            <MessageSquare />
          </ActionBtn>
        )}
        {['data_verified', 'filing_in_progress'].includes(cycle.status) && (
          <ActionBtn $tone="warning" onClick={onOpenPortal} aria-label="Open GST portal">
            <ExternalLink />
          </ActionBtn>
        )}
        {cycle.status === 'filed' && <DoneIndicator><CheckCircle2 />Done</DoneIndicator>}
      </CardActions>
    </CollapsibleMobileCard>
    </>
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

  // Same query (and cache entry) the Documents page uses — the doc chip is
  // computed from the identical rows, so the two pages cannot disagree.
  const { data: checklist = [] } = useQuery<DocumentChecklistItem[]>({
    queryKey: ['document-checklist-all'],
    queryFn: () => api.get('/document-checklist'),
  });
  const docStates = useMemo(() => docStatesByClient(checklist, config.services), [checklist, config.services]);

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

  const syncEvent = useMutation({
    mutationFn: (id: string) => api.post<ComplianceEvent>(`/compliance/events/${id}/sync`),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['compliance-events-filing', filingType] });
      queryClient.invalidateQueries({ queryKey: ['compliance-events'] });
      const s = (data.govt_sync_status || '').toUpperCase();
      if (s === 'ERROR' || s === 'NOT_CONFIGURED') {
        toast.error(`Couldn't sync ${data.client_name || 'client'} with the portal`, { description: data.govt_sync_message || undefined });
      } else {
        toast.success(`${data.client_name || 'Client'} — portal says ${s === 'FILED' ? 'filed' : 'pending'}.`);
      }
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
  const toggleOne  = (id: string) => { const s = new Set(selected); if (s.has(id)) s.delete(id); else s.add(id); setSelected(s); };
  const selectedEvents = filtered.filter(e => selected.has(e.id));

  return (
    <Stack gap={4}>
      {events.length > 0 && (
        <FilingKpiCards data={{
          total: events.length,
          pending_data: summary.pending_data || 0,
          data_requested: summary.data_requested || 0,
          data_received: summary.data_received || 0,
          data_verified: summary.data_verified || 0,
          filing_in_progress: summary.filing_in_progress || 0,
          filed: summary.filed || 0,
        }} />
      )}

      {/* Toolbar — search + status dropdown pill */}
      <CmdBar>
        <SearchWrap>
          <SearchIcon aria-hidden="true" />
          <Input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search client or filing…"
            style={{ paddingLeft: 36 }}
          />
        </SearchWrap>

        <FilterMenu label="Status" value={statusFilter} onChange={setStatusFilter} options={STATUS_FILTER_OPTIONS} />

        <ToolbarSpacer />

        {selected.size > 0 && (
          <SelectedBar>
            <span style={{ fontSize: 12, color: 'var(--ledgr-muted-foreground)' }}>{selected.size} selected</span>
            <Button size="sm" variant="outline" startIcon={<Send />} onClick={() => setShowBulkReminder(true)}>Bulk Reminder</Button>
          </SelectedBar>
        )}
      </CmdBar>

      <TableShell>
        <TableScroll>
          <TableHeader $cols={COMP_COLS} $minWidth={COMP_MIN}>
            <Checkbox checked={allSelected} onChange={toggleAll} size="sm" aria-label="Select all" />
            <div>Client</div>
            <div>Filing</div>
            <div>Due</div>
            <div>Documents</div>
            <div>Filing Status</div>
            <div>Govt Portal</div>
            <div>Actions</div>
          </TableHeader>
          {isLoading ? (
            <Stack gap={2} style={{ padding: 16 }}>{[1,2,3,4,5].map(i => <Skeleton key={i} height={48} />)}</Stack>
          ) : filtered.length === 0 ? (
            <EmptyState
              icon={<FileText />}
              title={events.length === 0 ? `No ${config.label} deadlines found` : 'No matches'}
              description={events.length === 0
                ? `Generate ${config.label} deadlines from the Compliance page first, then track filing here.`
                : 'Adjust search or filters.'}
              action={events.length === 0 ? (
                <Button as={Link} to="/compliance" variant="outline" size="sm" startIcon={<ExternalLink style={{ width: 14, height: 14 }} />}>
                  Go to Compliance
                </Button>
              ) : undefined}
            />
          ) : (
            <div>
              {filtered.map(event => (
                <ComplianceRow
                  key={event.id}
                  event={event}
                  docState={docStates.get(event.client_id) ?? 'none'}
                  selected={selected.has(event.id)}
                  onToggle={() => toggleOne(event.id)}
                  onStatusChange={status => updateEvent.mutate({ id: event.id, status })}
                  onSync={() => syncEvent.mutate(event.id)}
                  syncing={syncEvent.isPending && syncEvent.variables === event.id}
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
  event, docState, selected, onToggle, onStatusChange, onSync, syncing, portalUrl, portalLabel,
}: {
  event: ComplianceEvent; docState: DocState; selected: boolean; onToggle: () => void;
  onStatusChange: (s: string) => void; onSync: () => void; syncing: boolean;
  portalUrl: string; portalLabel: string;
}) {
  const displayStatus = normalizeStatus(event.status);

  // Same two gates as GST: documents (owned by the Documents page) open the
  // filing pipeline; the govt portal owns "filed" unless its sync failed.
  const ready = docsReady(docState);
  const portalState = eventPortalState(event);
  const manualAllowed = portalManualAllowed(portalState);
  const statusOptions = pipelineOptions(displayStatus, manualAllowed);
  const advanceLocked = !manualAllowed && NEXT_STATUS[displayStatus] === 'filed';

  const statusCell = (fullWidth: boolean) =>
    displayStatus === 'filed' || ready ? (
      <Select
        value={displayStatus}
        onChange={onStatusChange}
        options={statusOptions}
        size="sm" fullWidth={fullWidth}
        disabled={displayStatus === 'filed'}
      />
    ) : (
      <Tooltip content={AWAITING_DOCS_HINT}>
        <WhyChip $tone="warning"><Clock />Awaiting documents</WhyChip>
      </Tooltip>
    );

  const docChip = (
    <Tooltip content="Document status is managed on the Documents page — click to open this client's documents.">
      <WhyChip
        as={Link}
        to={`/documents?client=${event.client_id}`}
        $tone={DOC_CHIP[docState].tone}
        style={{ textDecoration: 'none', cursor: 'pointer' }}
      >
        {(() => { const I = DOC_CHIP[docState].Icon; return <I />; })()}
        {DOC_CHIP[docState].label}
      </WhyChip>
    </Tooltip>
  );

  const portalCell = (
    <PortalSyncCell
      state={portalState}
      message={event.govt_sync_message}
      lastSyncedAt={event.last_synced_at}
      onSync={displayStatus !== 'filed' ? onSync : undefined}
      syncing={syncing}
    />
  );

  return (
    <>
    <TableRow $selected={selected} $cols={COMP_COLS} $minWidth={COMP_MIN}>
      <div><Checkbox checked={selected} onChange={onToggle} size="sm" aria-label={`Select ${event.client_name}`} /></div>
      <ClientCell>
        {(() => {
          const av = avatarFor(event.client_name || '?');
          return <Avatar $bg={av.palette.bg} $fg={av.palette.fg}>{av.initials}</Avatar>;
        })()}
        <div style={{ minWidth: 0 }}>
          <ClientName>{event.client_name}</ClientName>
        </div>
      </ClientCell>
      {/* Filing type — own column */}
      <div style={{ minWidth: 0, fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        {event.title}
      </div>
      {/* Due date + relative hint */}
      <div style={{ minWidth: 0 }}>
        <DueCellContent due={parseISO(event.due_date)} done={displayStatus === 'filed'} />
      </div>
      {/* Documents — read-only chip from the Documents page's checklist */}
      <div style={{ minWidth: 0 }}>{docChip}</div>
      {/* Filing pipeline — awaiting docs until the checklist is complete */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
        {statusCell(false)}
        {ready && advanceLocked && (
          <Tooltip content={MANUAL_LOCK_HINT}>
            <Lock style={{ width: 11, height: 11, color: 'var(--ledgr-warning)', cursor: 'help' }} />
          </Tooltip>
        )}
      </div>
      {/* Govt portal — sync badge + on-demand message + sync-now */}
      <div style={{ minWidth: 0 }}>{portalCell}</div>
      <ActionsCell>
        {ready && displayStatus !== 'filed' && (
          <Tooltip content={advanceLocked ? `🔒 ${MANUAL_LOCK_HINT}` : `→ ${STATUS_CONFIG[NEXT_STATUS[displayStatus]]?.label}`}>
            <ActionBtn
              $tone="primary"
              onClick={advanceLocked ? undefined : () => onStatusChange(NEXT_STATUS[displayStatus])}
              aria-label={advanceLocked ? 'Advance blocked — portal sync owns "filed"' : 'Advance filing status'}
              style={advanceLocked ? { opacity: 0.4, cursor: 'not-allowed' } : undefined}
            >
              {advanceLocked ? <Lock /> : <CheckCircle2 />}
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

    {/* ── Mobile card (shown < sm) ── */}
    <CollapsibleMobileCard
      leading={(() => {
        const av = avatarFor(event.client_name || '?');
        return <Avatar $bg={av.palette.bg} $fg={av.palette.fg}>{av.initials}</Avatar>;
      })()}
      title={event.title}
      subtitle={event.client_name}
      trailing={daysOverdue(event.due_date) > 0 && event.status !== 'filed'
        ? <Badge tone="destructive" size="sm">Overdue</Badge> : undefined}
    >
      <CardField label="Due">
        <DueCellContent due={parseISO(event.due_date)} done={displayStatus === 'filed'} />
      </CardField>
      <CardField label="Documents">{docChip}</CardField>
      <CardField label="Status" grow>{statusCell(true)}</CardField>
      <CardField label="Govt portal">{portalCell}</CardField>
      <CardActions>
        {ready && displayStatus !== 'filed' && (
          <ActionBtn
            $tone="primary"
            onClick={advanceLocked ? undefined : () => onStatusChange(NEXT_STATUS[displayStatus])}
            aria-label="Advance status"
            style={advanceLocked ? { opacity: 0.4, cursor: 'not-allowed' } : undefined}
          >
            {advanceLocked ? <Lock /> : <CheckCircle2 />}
          </ActionBtn>
        )}
        {['data_verified', 'filing_in_progress'].includes(displayStatus) && (
          <ActionBtn as="a" $tone="warning" href={portalUrl} target="_blank" rel="noopener noreferrer"
            onClick={() => onStatusChange('filing_in_progress')} aria-label={portalLabel}>
            <ExternalLink />
          </ActionBtn>
        )}
        {displayStatus === 'filed' && <DoneIndicator><CheckCircle2 />Done</DoneIndicator>}
      </CardActions>
    </CollapsibleMobileCard>
    </>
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
                    <WhatsAppBtn onClick={() => { openWhatsApp(c.mobile, c.message); setOpenedCount(n => n + 1); }}>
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
            <Stack direction="row" justify="between" align="center">
              <Label>Message Template</Label>
              <div style={{ minWidth: 240 }}>
                <TemplatePicker onPick={setTemplate} placeholder="Insert a saved template…" />
              </div>
            </Stack>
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
