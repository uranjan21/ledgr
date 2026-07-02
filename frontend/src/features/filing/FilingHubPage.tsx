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
  Zap, BarChart3, Plus, Send, Clock, IndianRupee, Upload, Mail, CreditCard, Percent, Building2, Calculator,
  ChevronDown, Calendar, Check, Info, FileCheck, GitCompare,
} from 'lucide-react';
import { api } from '@/api/client';
import { openWhatsApp, toWaNumber, daysOverdue } from '@/lib/format';
import { TemplatePicker } from '@/components/TemplatePicker';
import { CollapsibleMobileCard, CardField, CardActions, hideBelowSm } from '@/components/MobileCard';
import { SmartRemindersDialog } from '@/features/agents/SmartRemindersDialog';
import { FilingReadyDialog } from '@/features/agents/FilingReadyDialog';
import { RiskWatchdogDialog } from '@/features/agents/RiskWatchdogDialog';
import { ReconciliationDialog } from '@/features/agents/ReconciliationDialog';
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
  data_verified:      { label: 'Ready to File', tone: 'primary' },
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

/* ── Doc-status ↔ filing-status dependency (mirrors backend logic) ──── */

const DOC_STATUS_RANK: Record<string, number> = {
  not_received:       0,
  partially_received: 1,
  received:           2,
};

/** Minimum doc_status rank required before each filing status can be set */
const FILING_STATUS_MIN_DOC_RANK: Record<string, number> = {
  pending_data:       0,
  data_requested:     0,
  data_received:      1,   // need at least partially_received
  data_verified:      2,   // need fully received
  filing_in_progress: 2,
  filed:              2,
};

function isStatusReachable(filingStatus: string, docStatus: string): boolean {
  const minRank  = FILING_STATUS_MIN_DOC_RANK[filingStatus] ?? 0;
  const haveRank = DOC_STATUS_RANK[docStatus] ?? 0;
  return haveRank >= minRank;
}

function docGateReason(filingStatus: string, docStatus: string): string | null {
  if (isStatusReachable(filingStatus, docStatus)) return null;
  const minRank = FILING_STATUS_MIN_DOC_RANK[filingStatus] ?? 0;
  return minRank === 1
    ? 'Documents must be at least partially received'
    : 'Documents must be fully received';
}

/* ── Phase-aware filing-status sets ──────────────────────────────────────
 * The min-rank gate above stops a filing from running *ahead* of the docs.
 * This set stops the reverse nonsense: offering document-collection statuses
 * (Pending Data / Requested / Data Received) once the documents are fully in.
 * Once docs are received, the only sensible path is Ready to File → Filing →
 * Filed — the collection statuses are hidden because they contradict reality.
 */
const ALLOWED_FILING_BY_DOC: Record<string, string[]> = {
  not_received:       ['pending_data', 'data_requested'],
  partially_received: ['pending_data', 'data_requested', 'data_received'],
  received:           ['data_verified', 'filing_in_progress', 'filed'],
};

/** Filing statuses selectable for a given doc status (always keeps the current
 *  value so an existing cycle is never stranded with a blank select). */
function allowedFilingStatuses(docStatus: string, currentStatus: string): string[] {
  const base = ALLOWED_FILING_BY_DOC[docStatus] ?? ['pending_data', 'data_requested'];
  return base.includes(currentStatus) ? base : [currentStatus, ...base];
}

/** When doc status changes, snap filing status to a consistent value:
 *   → received           : jump to Ready to File (docs in, ready to verify+file)
 *   → partially_received : Data Received (something arrived)
 *   → not_received       : back to Requested (awaiting docs again)
 *  'filed' is terminal and never auto-changed. */
function reconcileFilingStatus(newDoc: string, currentStatus: string): string {
  if (currentStatus === 'filed') return 'filed';
  const allowed = ALLOWED_FILING_BY_DOC[newDoc] ?? [];
  if (allowed.includes(currentStatus)) return currentStatus;
  if (newDoc === 'received') return 'data_verified';
  if (newDoc === 'partially_received') return 'data_received';
  return 'data_requested';
}

/**
 * Synthesizes the single most useful "why is this pending / what's next" label
 * for a GST cycle — answers the CA's at-a-glance question without reading three
 * separate columns. Returns null when the filing is complete.
 */
type ReasonTone = 'neutral' | 'warning' | 'destructive' | 'info' | 'success';
function pendingReason(cycle: { status: string; doc_status: string; reminder_count: number }): { label: string; tone: ReasonTone } | null {
  if (cycle.status === 'filed') return null;
  if (cycle.status === 'filing_in_progress') return { label: 'Filing on portal', tone: 'info' };
  if (cycle.status === 'data_verified') return { label: 'Ready to file', tone: 'success' };

  if (cycle.doc_status === 'not_received') {
    if (cycle.reminder_count >= 2) return { label: `Reminded ${cycle.reminder_count}× — escalate`, tone: 'destructive' };
    if (cycle.reminder_count >= 1) return { label: 'Reminder sent — awaiting docs', tone: 'warning' };
    return { label: 'Awaiting documents', tone: 'warning' };
  }
  if (cycle.doc_status === 'partially_received') return { label: 'Docs partial — chase remaining', tone: 'warning' };
  if (cycle.doc_status === 'received') {
    return cycle.status === 'data_received'
      ? { label: 'Docs in — verify next', tone: 'info' }
      : { label: 'Docs received', tone: 'info' };
  }
  return null;
}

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

/** Lucide icon per doc status value */
const DOC_STATUS_ICON: Record<string, React.ReactElement> = {
  not_received:       <XCircle    {...SZ} style={{ flexShrink: 0, color: 'var(--ledgr-destructive)' }} />,
  partially_received: <AlertCircle {...SZ} style={{ flexShrink: 0, color: 'var(--ledgr-warning)' }} />,
  received:           <CheckCircle2 {...SZ} style={{ flexShrink: 0, color: 'var(--ledgr-success)' }} />,
};

/** Status options with leading icon — use everywhere instead of inline maps */
const STATUS_OPTIONS = Object.entries(STATUS_CONFIG).map(([k, v]) => ({
  value: k,
  label: v.label,
  icon: STATUS_ICON[k],
}));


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
  overflow: hidden;
`;

const TableScroll = styled.div`
  overflow-x: auto;
  width: 100%;
  -webkit-overflow-scrolling: touch;
`;

/* Flattened columns — priority + "why pending" pulled out of the client cell into their own columns.
   The flexible client column uses minmax(0, …) on BOTH tables so it collapses identically across tabs. */
const GST_COLS  = '28px minmax(0, 1.7fr) 84px 128px 140px 150px 76px 132px';
const COMP_COLS = '28px minmax(0, 1.7fr) 150px 120px 150px 150px';
/* Explicit min-widths (no brittle string comparison) so edits to the column
   templates can't silently break the layout. */
const GST_MIN  = '1020px';
const COMP_MIN = '860px';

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



/* "Why pending" chip — now its own column, single line */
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
          <KpiLabel>Pending — awaiting data</KpiLabel>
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
  const [uploadCycle, setUploadCycle] = useState<GSTFilingCycle | null>(null);
  const [periodOpen, setPeriodOpen]   = useState(false);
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
            <div>Priority</div>
            <div>Doc Status</div>
            <div>Filing Status</div>
            <div>Why Pending</div>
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
                  onDocStatusChange={doc_status => {
                    // Keep filing status consistent with the new doc status.
                    const status = reconcileFilingStatus(doc_status, cycle.status);
                    updateCycle.mutate({ id: cycle.id, doc_status, ...(status !== cycle.status ? { status } : {}) });
                  }}
                  onOpenPortal={() => openPortal.mutate(cycle.id)}
                  onConfirmEmail={() => confirmEmail.mutate(cycle.id)}
                  onUploadDoc={() => setUploadCycle(cycle)}
                  onSync={() => syncCycle.mutate(cycle.id)}
                  syncing={syncCycle.isPending && syncCycle.variables === cycle.id}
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
          // Invalidate both the filing cycle list and the global documents list
          // so ClientDetail's "Documents" tab reflects the new upload immediately.
          // Do NOT close the dialog here — the dialog shows a success state with
          // "Upload Another" / "Close" buttons; onClose() is called when user dismisses.
          queryClient.invalidateQueries({ queryKey: ['gst-filing'] });
          queryClient.invalidateQueries({ queryKey: ['gst-filing-summary'] });
          queryClient.invalidateQueries({ queryKey: ['documents'] });
        }}
      />

      <FiledSuccessDialog data={filedSuccess} onClose={() => setFiledSuccess(null)} />
    </Stack>
  );
}

/* ── GST Cycle Row ──────────────────────────────────────────────────── */

function GSTCycleRow({
  cycle, selected, onToggle, onStatusChange, onDocStatusChange, onOpenPortal, onConfirmEmail, onUploadDoc, onSync, syncing,
}: {
  cycle: GSTFilingCycle; selected: boolean; onToggle: () => void;
  onStatusChange: (s: string) => void; onDocStatusChange: (s: string) => void;
  onOpenPortal: () => void; onConfirmEmail: () => void; onUploadDoc: () => void;
  onSync: () => void; syncing: boolean;
}) {
  // Filing statuses are both lower-bounded (can't run ahead of docs) and
  // upper-bounded (collection statuses disappear once docs are fully received).
  const allowed = allowedFilingStatuses(cycle.doc_status, cycle.status);
  const reachableStatusOptions = STATUS_OPTIONS.filter(opt => allowed.includes(opt.value));

  const nextStatus = NEXT_STATUS[cycle.status];
  const advanceBlocked = cycle.status !== 'filed' && !isStatusReachable(nextStatus, cycle.doc_status);
  const advanceBlockReason = advanceBlocked ? docGateReason(nextStatus, cycle.doc_status) : null;

  // Portal/confirm-email also gated
  const portalBlocked  = !isStatusReachable('filing_in_progress', cycle.doc_status);
  const confirmBlocked = !isStatusReachable('filed', cycle.doc_status);

  const reason = pendingReason(cycle);

  return (
    <>
    <TableRow $selected={selected} $cols={GST_COLS} $minWidth={GST_MIN}>
      <div><Checkbox checked={selected} onChange={onToggle} size="sm" aria-label={`Select ${cycle.client_name}`} /></div>

      {/* Client — avatar + name (consistent with TDS/ROC/ITR tabs) */}
      <ClientCell>
        {(() => {
          const av = avatarFor(cycle.client_name || '?');
          return <Avatar $bg={av.palette.bg} $fg={av.palette.fg}>{av.initials}</Avatar>;
        })()}
        <div style={{ minWidth: 0 }}>
          <ClientName>{cycle.client_name}</ClientName>
        </div>
      </ClientCell>

      {/* Priority — own column */}
      <div>
        <Badge tone={PRIORITY_TONE[cycle.client_priority] ?? 'neutral'} size="sm" dot>
          {cycle.client_priority}
        </Badge>
      </div>

      {/* Doc status — the gate controller. Auto-derived from accepted documents
          (Documents page is the source of truth for per-file review); CA can override. */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
        <Select
          value={cycle.doc_status}
          onChange={onDocStatusChange}
          options={DOC_STATUS_OPTIONS}
          size="sm" fullWidth={false}
        />
        <Tooltip content="Auto-updates from documents accepted on the Documents page. You can override it here if needed.">
          <Info style={{ width: 11, height: 11, color: 'var(--ledgr-muted-foreground)', cursor: 'help' }} />
        </Tooltip>
      </div>

      {/* Filing status — gated by doc_status */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
        <Select
          value={cycle.status}
          onChange={onStatusChange}
          options={reachableStatusOptions}
          size="sm" fullWidth={false}
        />
        {advanceBlocked && (
          <Tooltip content={advanceBlockReason ?? 'Update document status to advance'}>
            <Lock style={{ width: 11, height: 11, color: 'var(--ledgr-warning)', cursor: 'help' }} />
          </Tooltip>
        )}
      </div>

      {/* Why pending — own column, single line */}
      <div style={{ minWidth: 0 }}>
        {(() => {
          const reason = pendingReason(cycle);
          return reason ? (
            <WhyChip $tone={reason.tone}>
              {reason.tone === 'destructive' ? <AlertCircle /> : reason.tone === 'success' ? <CheckCircle2 /> : <Clock />}
              {reason.label}
            </WhyChip>
          ) : <span style={{ flexShrink: 0, color: 'var(--ledgr-muted-foreground)', fontSize: 12 }}>—</span>;
        })()}
      </div>

      {/* Reminders */}
      <div style={{ fontSize: 12, color: cycle.reminder_count >= 2 ? 'var(--ledgr-destructive)' : 'var(--ledgr-muted-foreground)', display: 'flex', alignItems: 'center', gap: 4 }}>
        {cycle.reminder_count > 0
          ? <><MessageSquare style={{ width: 12, height: 12 }} />{cycle.reminder_count}×{cycle.reminder_count >= 2 && <AlertCircle style={{ width: 12, height: 12 }} />}</>
          : '—'}
      </div>

      <ActionsCell>
        {/* Advance-status button — locked when doc gate blocks next step */}
        {cycle.status !== 'filed' && (
          <Tooltip content={
            advanceBlocked
              ? `🔒 ${advanceBlockReason}`
              : `→ ${STATUS_CONFIG[nextStatus]?.label}`
          }>
            <ActionBtn
              $tone="primary"
              onClick={advanceBlocked ? undefined : () => onStatusChange(nextStatus)}
              aria-label={advanceBlocked ? 'Advance blocked — update document status first' : 'Advance filing status'}
              style={advanceBlocked ? { opacity: 0.4, cursor: 'not-allowed' } : undefined}
            >
              {advanceBlocked ? <Lock /> : <CheckCircle2 />}
            </ActionBtn>
          </Tooltip>
        )}

        {/* Confirm portal email → filed */}
        {cycle.status === 'filing_in_progress' && (
          <Tooltip content={confirmBlocked ? '🔒 Documents must be received to mark filed' : 'Confirm portal email received → mark filed'}>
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

        {/* WhatsApp reminder */}
        {cycle.client_mobile && cycle.status !== 'filed' && (
          <Tooltip content="Send WhatsApp reminder">
            <ActionBtn
              as="a"
              $tone="success"
              href={`https://wa.me/${toWaNumber(cycle.client_mobile)}?text=${encodeURIComponent(`Dear ${cycle.client_name || 'Client'}, please share your GST documents for ${cycle.period}.`)}`}
              target="_blank" rel="noopener noreferrer"
            >
              <MessageSquare />
            </ActionBtn>
          </Tooltip>
        )}

        {/* Upload document */}
        <Tooltip content="Upload document for this cycle">
          <ActionBtn $tone="primary" onClick={onUploadDoc} aria-label="Upload document">
            <Upload />
          </ActionBtn>
        </Tooltip>

        {/* Open GST portal — gated */}
        {['data_verified', 'filing_in_progress'].includes(cycle.status) && (
          <Tooltip content={portalBlocked ? '🔒 Documents must be received before filing on portal' : 'Open GST Portal'}>
            <ActionBtn
              $tone="warning"
              onClick={portalBlocked ? undefined : onOpenPortal}
              style={portalBlocked ? { opacity: 0.4, cursor: 'not-allowed' } : undefined}
            >
              <ExternalLink />
            </ActionBtn>
          </Tooltip>
        )}

        {/* GSP sync — check filing status on the government portal */}
        {cycle.status !== 'filed' && (
          <Tooltip content={
            cycle.last_sync_status === 'error' || cycle.last_sync_status === 'not_configured'
              ? `Sync failed: ${cycle.last_sync_error || 'unknown error'}`
              : cycle.last_synced_at
                ? `Last synced ${new Date(cycle.last_synced_at).toLocaleString('en-IN')} — Sync now`
                : 'Sync filing status from the government portal'
          }>
            <ActionBtn
              $tone={cycle.last_sync_status === 'error' || cycle.last_sync_status === 'not_configured' ? 'destructive' : 'primary'}
              onClick={onSync}
              disabled={syncing}
              aria-label="Sync GST filing status"
            >
              {syncing ? <Loader2 /> : <RefreshCw />}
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
      <CardField label="Doc status" grow><Select value={cycle.doc_status} onChange={onDocStatusChange} options={DOC_STATUS_OPTIONS} size="sm" fullWidth /></CardField>
      <CardField label="Filing" grow><Select value={cycle.status} onChange={onStatusChange} options={reachableStatusOptions} size="sm" fullWidth /></CardField>
      {reason && (
        <CardField label="Why pending">
          <WhyChip $tone={reason.tone}>
            {reason.tone === 'destructive' ? <AlertCircle /> : reason.tone === 'success' ? <CheckCircle2 /> : <Clock />}
            {reason.label}
          </WhyChip>
        </CardField>
      )}
      {cycle.reminder_count > 0 && (
        <CardField label="Reminders">{cycle.reminder_count}× sent{cycle.reminder_count >= 2 ? ' ⚠️' : ''}</CardField>
      )}
      <CardActions>
        {cycle.status !== 'filed' && (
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
        {cycle.client_mobile && cycle.status !== 'filed' && (
          <ActionBtn as="a" $tone="success"
            href={`https://wa.me/${toWaNumber(cycle.client_mobile)}?text=${encodeURIComponent(`Dear ${cycle.client_name || 'Client'}, please share your GST documents for ${cycle.period}.`)}`}
            target="_blank" rel="noopener noreferrer" aria-label="Send WhatsApp reminder">
            <MessageSquare />
          </ActionBtn>
        )}
        <ActionBtn $tone="primary" onClick={onUploadDoc} aria-label="Upload document"><Upload /></ActionBtn>
        {['data_verified', 'filing_in_progress'].includes(cycle.status) && (
          <ActionBtn $tone="warning" onClick={portalBlocked ? undefined : onOpenPortal}
            aria-label="Open GST portal" style={portalBlocked ? { opacity: 0.4, cursor: 'not-allowed' } : undefined}>
            <ExternalLink />
          </ActionBtn>
        )}
        {cycle.status !== 'filed' && (
          <ActionBtn
            $tone={cycle.last_sync_status === 'error' || cycle.last_sync_status === 'not_configured' ? 'destructive' : 'primary'}
            onClick={onSync}
            disabled={syncing}
            aria-label="Sync GST filing status"
          >
            {syncing ? <Loader2 /> : <RefreshCw />}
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
  // Local-midnight day diff (not raw Date compare) so a deadline due *today*
  // doesn't read as overdue all morning in IST.
  const isOverdue = daysOverdue(event.due_date) > 0 && event.status !== 'filed';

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
      <div>
        {/* single flex child so the cell aligns identically to the GST table's cells */}
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
          <DueDate $overdue={isOverdue}>{event.due_date}</DueDate>
          {isOverdue && <span style={{ fontSize: 10, color: 'var(--ledgr-destructive)', fontWeight: 600 }}>OVERDUE</span>}
        </span>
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

    {/* ── Mobile card (shown < sm) ── */}
    <CollapsibleMobileCard
      leading={(() => {
        const av = avatarFor(event.client_name || '?');
        return <Avatar $bg={av.palette.bg} $fg={av.palette.fg}>{av.initials}</Avatar>;
      })()}
      title={event.title}
      subtitle={event.client_name}
      trailing={isOverdue ? <Badge tone="destructive" size="sm">Overdue</Badge> : undefined}
    >
      <CardField label="Due">
        <DueDate $overdue={isOverdue}>{event.due_date}</DueDate>
        {isOverdue && <span style={{ fontSize: 10, color: 'var(--ledgr-destructive)', fontWeight: 600, marginLeft: 4 }}>ago</span>}
      </CardField>
      <CardField label="Status" grow><Select value={displayStatus} onChange={onStatusChange} options={STATUS_OPTIONS} size="sm" fullWidth /></CardField>
      <CardActions>
        {displayStatus !== 'filed' && (
          <ActionBtn $tone="primary" onClick={() => onStatusChange(NEXT_STATUS[displayStatus])} aria-label="Advance status">
            <CheckCircle2 />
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
    onSuccess: () => {
      setDone(true);
      onUploaded(); // invalidate queries in parent; dialog stays open for "Upload Another" / "Close" UX
    },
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
