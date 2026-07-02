/**
 * selectIcons — shared icon-decorated option arrays for <Select> dropdowns.
 *
 * Every semantic option type lives here so icons stay consistent across pages.
 * Import only what each page needs.
 *
 * Icon style: 12×12 Lucide SVG, inline CSS color token.
 */
import {
  CheckCircle2, Clock, XCircle, AlertCircle, Loader2,
  ArrowUp, ArrowRight, ArrowDown,
  CalendarDays, CalendarRange, CalendarCheck, Calendar,
  FileText, Receipt, Building2, Calculator, FileSearch, ShieldCheck,
  FilePen, Send, PauseCircle, MinusCircle,
  Bell, MessageSquare,
} from 'lucide-react';

export const SZ = { width: 12, height: 12,  } as const;

/* ────────────────────────────────────────────────────────────────────── *
 * Client status                                                          *
 * ────────────────────────────────────────────────────────────────────── */
export const CLIENT_STATUS_OPTIONS = [
  { value: 'all',        label: 'All statuses' },
  { value: 'active',     label: 'Active',      icon: <CheckCircle2 {...SZ} style={{ flexShrink: 0, color: 'var(--ledgr-success)' }} /> },
  { value: 'dormant',    label: 'Dormant',     icon: <Clock        {...SZ} style={{ flexShrink: 0, color: 'var(--ledgr-muted-foreground)' }} /> },
  { value: 'offboarded', label: 'Offboarded',  icon: <XCircle      {...SZ} style={{ flexShrink: 0, color: 'var(--ledgr-destructive)' }} /> },
];

/** Same values, no "all" sentinel — for edit-form selects */
export const CLIENT_STATUS_EDIT_OPTIONS = [
  { value: 'active',     label: 'Active',      icon: <CheckCircle2 {...SZ} style={{ flexShrink: 0, color: 'var(--ledgr-success)' }} /> },
  { value: 'dormant',    label: 'Dormant',     icon: <Clock        {...SZ} style={{ flexShrink: 0, color: 'var(--ledgr-muted-foreground)' }} /> },
  { value: 'offboarded', label: 'Offboarded',  icon: <XCircle      {...SZ} style={{ flexShrink: 0, color: 'var(--ledgr-destructive)' }} /> },
];

/* ────────────────────────────────────────────────────────────────────── *
 * Priority                                                               *
 * ────────────────────────────────────────────────────────────────────── */
export const PRIORITY_FILTER_OPTIONS = [
  { value: 'all',    label: 'All priority' },
  { value: 'high',   label: 'High',   icon: <ArrowUp    {...SZ} style={{ flexShrink: 0, color: 'var(--ledgr-destructive)' }} /> },
  { value: 'medium', label: 'Medium', icon: <ArrowRight {...SZ} style={{ flexShrink: 0, color: 'var(--ledgr-warning)' }} /> },
  { value: 'low',    label: 'Low',    icon: <ArrowDown  {...SZ} style={{ flexShrink: 0, color: 'var(--ledgr-success)' }} /> },
];

/** No "all" sentinel — for form/template selects */
export const PRIORITY_EDIT_OPTIONS = [
  { value: 'high',   label: 'High',   icon: <ArrowUp    {...SZ} style={{ flexShrink: 0, color: 'var(--ledgr-destructive)' }} /> },
  { value: 'medium', label: 'Medium', icon: <ArrowRight {...SZ} style={{ flexShrink: 0, color: 'var(--ledgr-warning)' }} /> },
  { value: 'low',    label: 'Low',    icon: <ArrowDown  {...SZ} style={{ flexShrink: 0, color: 'var(--ledgr-success)' }} /> },
];

/* ────────────────────────────────────────────────────────────────────── *
 * GST / billing frequency                                                *
 * ────────────────────────────────────────────────────────────────────── */
export const GST_FREQ_FILTER_OPTIONS = [
  { value: 'all',       label: 'All frequencies' },
  { value: 'monthly',   label: 'Monthly GST',   icon: <CalendarDays  {...SZ} style={{ flexShrink: 0, color: 'var(--ledgr-info)' }} /> },
  { value: 'quarterly', label: 'Quarterly GST', icon: <CalendarRange {...SZ} style={{ flexShrink: 0, color: 'var(--ledgr-primary)' }} /> },
  { value: 'annually',  label: 'Annual GST',    icon: <CalendarCheck {...SZ} style={{ flexShrink: 0, color: 'var(--ledgr-accent)' }} /> },
];

/** No "all" sentinel — for client onboarding / edit forms */
export const GST_FREQ_EDIT_OPTIONS = [
  { value: 'monthly',   label: 'Monthly — GSTR-3B + GSTR-1', icon: <CalendarDays  {...SZ} style={{ flexShrink: 0, color: 'var(--ledgr-info)' }} /> },
  { value: 'quarterly', label: 'Quarterly — QRMP scheme',    icon: <CalendarRange {...SZ} style={{ flexShrink: 0, color: 'var(--ledgr-primary)' }} /> },
  { value: 'annually',  label: 'Annually — GSTR-9 only',     icon: <CalendarCheck {...SZ} style={{ flexShrink: 0, color: 'var(--ledgr-accent)' }} /> },
];

/** Generic billing / recurrence frequency */
export const BILLING_FREQ_OPTIONS = [
  { value: 'monthly',   label: 'Monthly',   icon: <CalendarDays  {...SZ} style={{ flexShrink: 0, color: 'var(--ledgr-info)' }} /> },
  { value: 'quarterly', label: 'Quarterly', icon: <CalendarRange {...SZ} style={{ flexShrink: 0, color: 'var(--ledgr-primary)' }} /> },
  { value: 'annually',  label: 'Annually',  icon: <CalendarCheck {...SZ} style={{ flexShrink: 0, color: 'var(--ledgr-accent)' }} /> },
];

/** Recurrence periods for tasks */
export const RECURRENCE_OPTIONS = [
  { value: 'weekly',      label: 'Weekly',      icon: <CalendarDays  {...SZ} style={{ flexShrink: 0, color: 'var(--ledgr-muted-foreground)' }} /> },
  { value: 'monthly',     label: 'Monthly',     icon: <CalendarDays  {...SZ} style={{ flexShrink: 0, color: 'var(--ledgr-info)' }} /> },
  { value: 'quarterly',   label: 'Quarterly',   icon: <CalendarRange {...SZ} style={{ flexShrink: 0, color: 'var(--ledgr-primary)' }} /> },
  { value: 'half_yearly', label: 'Half-yearly', icon: <CalendarRange {...SZ} style={{ flexShrink: 0, color: 'var(--ledgr-accent)' }} /> },
  { value: 'yearly',      label: 'Yearly',      icon: <CalendarCheck {...SZ} style={{ flexShrink: 0, color: 'var(--ledgr-success)' }} /> },
];

/* ────────────────────────────────────────────────────────────────────── *
 * Invoice / billing status                                               *
 * ────────────────────────────────────────────────────────────────────── */
export const INVOICE_STATUS_OPTIONS = [
  { value: 'all',              label: 'All Statuses' },
  { value: 'draft',            label: 'Draft',            icon: <FilePen      {...SZ} style={{ flexShrink: 0, color: 'var(--ledgr-muted-foreground)' }} /> },
  { value: 'pending_approval', label: 'Pending Approval', icon: <Clock        {...SZ} style={{ flexShrink: 0, color: 'var(--ledgr-warning)' }} /> },
  { value: 'approved',         label: 'Approved',         icon: <ShieldCheck  {...SZ} style={{ flexShrink: 0, color: 'var(--ledgr-primary)' }} /> },
  { value: 'rejected',         label: 'Rejected',         icon: <XCircle      {...SZ} style={{ flexShrink: 0, color: 'var(--ledgr-destructive)' }} /> },
  { value: 'sent',             label: 'Sent',             icon: <Send         {...SZ} style={{ flexShrink: 0, color: 'var(--ledgr-info)' }} /> },
  { value: 'paid',             label: 'Paid',             icon: <CheckCircle2 {...SZ} style={{ flexShrink: 0, color: 'var(--ledgr-success)' }} /> },
  { value: 'overdue',          label: 'Overdue',          icon: <AlertCircle  {...SZ} style={{ flexShrink: 0, color: 'var(--ledgr-destructive)' }} /> },
];

/* ────────────────────────────────────────────────────────────────────── *
 * Compliance / filing event status                                       *
 * ────────────────────────────────────────────────────────────────────── */
export const COMPLIANCE_STATUS_FILTER_OPTIONS = [
  { value: 'all',      label: 'All Statuses' },
  { value: 'upcoming', label: 'Upcoming',  icon: <Calendar     {...SZ} style={{ flexShrink: 0, color: 'var(--ledgr-primary)' }} /> },
  { value: 'due',      label: 'Due Today', icon: <Clock        {...SZ} style={{ flexShrink: 0, color: 'var(--ledgr-warning)' }} /> },
  { value: 'overdue',  label: 'Overdue',   icon: <AlertCircle  {...SZ} style={{ flexShrink: 0, color: 'var(--ledgr-destructive)' }} /> },
  { value: 'filed',    label: 'Filed',     icon: <CheckCircle2 {...SZ} style={{ flexShrink: 0, color: 'var(--ledgr-success)' }} /> },
];

/** Inline row-level status select (no "all", includes na) */
export const COMPLIANCE_STATUS_ROW_OPTIONS = [
  { value: 'upcoming', label: 'Upcoming',  icon: <Calendar     {...SZ} style={{ flexShrink: 0, color: 'var(--ledgr-primary)' }} /> },
  { value: 'due',      label: 'Due Today', icon: <Clock        {...SZ} style={{ flexShrink: 0, color: 'var(--ledgr-warning)' }} /> },
  { value: 'overdue',  label: 'Overdue',   icon: <AlertCircle  {...SZ} style={{ flexShrink: 0, color: 'var(--ledgr-destructive)' }} /> },
  { value: 'filed',    label: 'Filed',     icon: <CheckCircle2 {...SZ} style={{ flexShrink: 0, color: 'var(--ledgr-success)' }} /> },
  { value: 'na',       label: 'N/A',       icon: <MinusCircle  {...SZ} style={{ flexShrink: 0, color: 'var(--ledgr-muted-foreground)' }} /> },
];

/* ────────────────────────────────────────────────────────────────────── *
 * Compliance types                                                       *
 * ────────────────────────────────────────────────────────────────────── */
export const COMPLIANCE_TYPE_OPTIONS = [
  { value: 'all',    label: 'All Types' },
  { value: 'gst',    label: 'GST',         icon: <Receipt    {...SZ} style={{ flexShrink: 0, color: 'var(--ledgr-warning)' }} /> },
  { value: 'tds',    label: 'TDS',         icon: <FileText   {...SZ} style={{ flexShrink: 0, color: 'var(--ledgr-info)' }} /> },
  { value: 'itr',    label: 'Income Tax',  icon: <Calculator {...SZ} style={{ flexShrink: 0, color: 'var(--ledgr-success)' }} /> },
  { value: 'roc',    label: 'ROC / MCA',  icon: <Building2  {...SZ} style={{ flexShrink: 0, color: 'var(--ledgr-primary)' }} /> },
  { value: 'audit',  label: 'Audit',       icon: <FileSearch {...SZ} style={{ flexShrink: 0, color: 'var(--ledgr-accent)' }} /> },
  { value: 'pf_esi', label: 'PF / ESI',   icon: <ShieldCheck {...SZ} style={{ flexShrink: 0, color: 'var(--ledgr-muted-foreground)' }} /> },
];

/* ────────────────────────────────────────────────────────────────────── *
 * Notice status                                                          *
 * ────────────────────────────────────────────────────────────────────── */
export const NOTICE_STATUS_OPTIONS = [
  { value: 'all',         label: 'All Notices' },
  { value: 'open',        label: 'Open',        icon: <AlertCircle   {...SZ} style={{ flexShrink: 0, color: 'var(--ledgr-destructive)' }} /> },
  { value: 'in_progress', label: 'In Progress', icon: <Loader2       {...SZ} style={{ flexShrink: 0, color: 'var(--ledgr-warning)' }} /> },
  { value: 'responded',   label: 'Responded',   icon: <MessageSquare {...SZ} style={{ flexShrink: 0, color: 'var(--ledgr-info)' }} /> },
  { value: 'closed',      label: 'Closed',      icon: <CheckCircle2  {...SZ} style={{ flexShrink: 0, color: 'var(--ledgr-success)' }} /> },
];

/* ────────────────────────────────────────────────────────────────────── *
 * Document collection status                                             *
 * ────────────────────────────────────────────────────────────────────── */
export const DOC_COLLECTION_STATUS_OPTIONS = [
  { value: 'all',            label: 'All Status' },
  { value: 'pending',        label: 'Pending',  icon: <Clock        {...SZ} style={{ flexShrink: 0, color: 'var(--ledgr-warning)' }} /> },
  { value: 'received',       label: 'Received', icon: <CheckCircle2 {...SZ} style={{ flexShrink: 0, color: 'var(--ledgr-success)' }} /> },
  { value: 'reminded',       label: 'Reminded', icon: <Bell         {...SZ} style={{ flexShrink: 0, color: 'var(--ledgr-info)' }} /> },
  { value: 'not_applicable', label: 'N/A',      icon: <MinusCircle  {...SZ} style={{ flexShrink: 0, color: 'var(--ledgr-muted-foreground)' }} /> },
];

/* ────────────────────────────────────────────────────────────────────── *
 * Staff / salary payment status                                          *
 * ────────────────────────────────────────────────────────────────────── */
export const STAFF_PAYMENT_STATUS_OPTIONS = [
  { value: 'all',     label: 'All Statuses' },
  { value: 'paid',    label: 'Paid',    icon: <CheckCircle2 {...SZ} style={{ flexShrink: 0, color: 'var(--ledgr-success)' }} /> },
  { value: 'pending', label: 'Pending', icon: <Clock        {...SZ} style={{ flexShrink: 0, color: 'var(--ledgr-warning)' }} /> },
  { value: 'on_hold', label: 'On Hold', icon: <PauseCircle  {...SZ} style={{ flexShrink: 0, color: 'var(--ledgr-muted-foreground)' }} /> },
];
