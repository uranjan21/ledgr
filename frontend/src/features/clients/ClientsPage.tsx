/**
 * ClientsPage — fully migrated to @ledgr/ui. No Tailwind, no shadcn.
 * Includes 5-step onboarding wizard.
 */
import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import styled from 'styled-components';
import {
  Card, Button, Input, Label, Select,
  Dialog, PageHeader, EmptyState, Skeleton, Stack, Badge,
  AreaToolbar, Separator,
} from '@ledgr/ui';
import {
  Plus, Building2, User as UserIcon, Phone, Mail, CheckCircle2,
  ChevronRight, ChevronLeft, Info, FileCheck, Receipt, BarChart2, FileText,
  ShieldCheck, Users, AlertCircle, Trash2, ClipboardList,
} from 'lucide-react';
import { Textarea } from '@ledgr/ui';
import { api } from '@/api/client';
import type { Client, ClientGroup } from '@/types';
import { useAuth } from '@/lib/auth';
import { SearchField, FilterMenu } from '@/components/Toolbar';
import {
  CLIENT_STATUS_OPTIONS,
  PRIORITY_FILTER_OPTIONS,
  GST_FREQ_FILTER_OPTIONS,
  GST_FREQ_EDIT_OPTIONS,
} from '@/lib/selectIcons';

/* ── Constants ──────────────────────────────────────────────────────── */

const CLIENT_TYPES: Record<string, string> = {
  individual: 'Individual', proprietorship: 'Proprietorship', partnership: 'Partnership',
  llp: 'LLP', pvt_ltd: 'Pvt Ltd', trust: 'Trust',
};

const FREQ_LABEL: Record<string, string> = { monthly: 'Monthly', quarterly: 'Quarterly', annually: 'Annual' };

export const ITR_CATEGORY_LABEL: Record<string, string> = {
  audited: 'Audited', non_audited: 'Non-Audited', salaried: 'Salaried',
};
const ITR_CATEGORY_OPTIONS = [
  { value: 'audited',     label: 'Audited — subject to tax audit (business/company)' },
  { value: 'non_audited', label: 'Non-Audited — business/professional, no audit' },
  { value: 'salaried',    label: 'Salaried — salary/single house property income' },
];

const PRIORITY_TONE: Record<string, 'destructive' | 'warning' | 'success'> = {
  high: 'destructive', medium: 'warning', low: 'success',
};

const WIZARD_STEPS = [
  { id: 1, title: 'Basic Info',  desc: 'Name, type & priority' },
  { id: 2, title: 'Tax IDs',     desc: 'PAN, GSTIN, CIN' },
  { id: 3, title: 'Contact',     desc: 'Email, phone, address' },
  { id: 4, title: 'Compliance',  desc: 'GST, TDS, ROC, ITR' },
  { id: 5, title: 'Documents',   desc: 'Required docs per service' },
  { id: 6, title: 'Portals',     desc: 'Credentials (Optional)' },
  { id: 7, title: 'Billing',     desc: 'Fees & review' },
];

/* ── Document requirement templates (mirrors backend service_doc_templates.py) ── */

type DocTpl = { doc_type: string; label: string; required: boolean; description: string };
type ServiceTpl = { label: string; icon: React.ElementType; serviceType: string; frequency: string; docs: DocTpl[] };

const GST_DOCS_MONTHLY: DocTpl[] = [
  { doc_type: 'sales_register',     label: 'Sales Register',           required: true,  description: 'Month-wise outward supply register (GSTR-1 source)' },
  { doc_type: 'purchase_register',  label: 'Purchase Register',        required: true,  description: 'Month-wise inward supply register (ITC source)' },
  { doc_type: 'bank_statement',     label: 'Bank Statement',           required: true,  description: 'All operative bank accounts for the month' },
  { doc_type: 'gstr2a_2b',          label: 'GSTR-2A / 2B',            required: true,  description: 'Auto-drafted ITC statement from GST portal' },
  { doc_type: 'eway_bills',         label: 'E-way Bills',              required: false, description: 'If goods movement above ₹50,000' },
  { doc_type: 'credit_debit_notes', label: 'Credit / Debit Notes',     required: false, description: 'If any CDNs issued or received' },
  { doc_type: 'cash_book',          label: 'Cash Book',                required: false, description: 'If significant cash transactions exist' },
];
const GST_DOCS_QUARTERLY: DocTpl[] = [
  { doc_type: 'sales_register',     label: 'Sales Register',           required: true,  description: 'Quarter-wise outward supply register' },
  { doc_type: 'purchase_register',  label: 'Purchase Register',        required: true,  description: 'Quarter-wise inward supply register' },
  { doc_type: 'bank_statement',     label: 'Bank Statement (3 months)', required: true, description: 'All bank accounts for all 3 months' },
  { doc_type: 'gstr2a_2b',          label: 'GSTR-2A / 2B (Quarterly)', required: true, description: 'Quarterly ITC statement from GST portal' },
  { doc_type: 'eway_bills',         label: 'E-way Bills',              required: false, description: 'If goods movement above threshold' },
  { doc_type: 'credit_debit_notes', label: 'Credit / Debit Notes',     required: false, description: 'All CDNs for the quarter' },
];
const TDS_DOCS: DocTpl[] = [
  { doc_type: 'salary_details_24q',    label: 'Salary Details (Form 24Q)',            required: true,  description: 'Salary, allowances, deductions for each employee' },
  { doc_type: 'vendor_payments_26q',   label: 'Vendor / Non-salary Payments (26Q)',   required: true,  description: 'Payments to contractors, professionals, rent, etc.' },
  { doc_type: 'tds_challans',          label: 'TDS Payment Challans (OLTAS)',         required: true,  description: 'Bank challans for TDS deposited' },
  { doc_type: 'bank_statement',        label: 'Bank Statement',                       required: true,  description: 'For cross-verification of TDS payments' },
  { doc_type: 'rent_details_194i',     label: 'Rent Payment Details (194-I)',         required: false, description: 'If rent paid above threshold' },
  { doc_type: 'professional_fees_194j',label: 'Professional Fees (194J)',             required: false, description: 'Payments to professionals / technical services' },
];
const ITR_DOCS: DocTpl[] = [
  { doc_type: 'form_26as_ais',      label: 'Form 26AS / AIS / TIS',               required: true,  description: 'Tax credit statement from income tax portal' },
  { doc_type: 'pan_card',           label: 'PAN Card Copy',                        required: true,  description: 'Self-attested PAN card copy' },
  { doc_type: 'aadhaar_card',       label: 'Aadhaar Card Copy',                   required: true,  description: 'Self-attested Aadhaar copy' },
  { doc_type: 'bank_statement',     label: 'Bank Statement (all accounts)',        required: true,  description: 'All operative accounts for the full financial year' },
  { doc_type: 'form_16',            label: 'Form 16 / Salary Certificate',         required: false, description: 'For salaried individuals — issued by employer' },
  { doc_type: 'profit_loss',        label: 'Profit & Loss Statement',              required: false, description: 'For business / professional income' },
  { doc_type: 'balance_sheet',      label: 'Balance Sheet',                        required: false, description: 'For business income' },
  { doc_type: 'capital_gains_stmt', label: 'Capital Gains Statement',              required: false, description: 'For shares, MFs, property sales' },
  { doc_type: 'investment_proof_80c',label: 'Investment / Deduction Proofs (80C/80D)', required: false, description: 'LIC, PPF, ELSS, mediclaim, donations' },
  { doc_type: 'home_loan_certificate',label: 'Home Loan Interest Certificate',     required: false, description: 'Issued by lender — for 24(b) deduction' },
];
const ROC_DOCS: DocTpl[] = [
  { doc_type: 'board_minutes',      label: 'Board Meeting Minutes',                required: true,  description: 'All board meeting resolutions for the year' },
  { doc_type: 'agm_minutes',        label: 'AGM / EGM Minutes',                   required: true,  description: 'Annual General Meeting minutes' },
  { doc_type: 'audited_financials', label: 'Audited Financial Statements',         required: true,  description: 'P&L, Balance Sheet, Cash Flow — signed by auditor' },
  { doc_type: 'directors_report',   label: "Directors' Report",                   required: true,  description: "Board's report as required under Companies Act" },
  { doc_type: 'din_dsc_directors',  label: 'DIN / DSC Details of All Directors',  required: true,  description: 'Valid DIN and DSC for each signing director' },
  { doc_type: 'statutory_registers',label: 'Statutory Registers',                 required: true,  description: 'MGT-1 (members), MBP-1 (directors\' interests)' },
];
const AUDIT_DOCS: DocTpl[] = [
  { doc_type: 'profit_loss',            label: 'Profit & Loss Statement',          required: true,  description: 'Audited / draft P&L for the year' },
  { doc_type: 'balance_sheet',          label: 'Balance Sheet',                    required: true,  description: 'Audited / draft Balance Sheet' },
  { doc_type: 'bank_statement',         label: 'Bank Statement (all accounts)',    required: true,  description: 'All bank accounts — full year' },
  { doc_type: 'cash_book',              label: 'Cash Book',                        required: true,  description: 'Day-wise cash inflow / outflow register' },
  { doc_type: 'sales_register',         label: 'Sales Register',                   required: true,  description: 'Full year outward supply / sales register' },
  { doc_type: 'purchase_register',      label: 'Purchase Register',                required: true,  description: 'Full year purchase / expense register' },
  { doc_type: 'debtors_creditors_list', label: 'Debtors / Creditors List',        required: true,  description: 'Year-end outstanding debtors and creditors' },
  { doc_type: 'fixed_asset_register',   label: 'Fixed Asset Register',             required: true,  description: 'Block-wise asset schedule with depreciation' },
  { doc_type: 'form_3ca_3cb_workings',  label: 'Form 3CA / 3CB Working Papers',   required: true,  description: 'Audit working papers for tax audit report' },
  { doc_type: 'loan_details',           label: 'Loan Details (all lenders)',       required: false, description: 'Loan agreements and outstanding balances' },
];

function getApplicableServices(form: typeof EMPTY_FORM): ServiceTpl[] {
  const services: ServiceTpl[] = [];
  if (form.gst_applicable || !!form.gstin) {
    const isQ = form.gst_frequency === 'quarterly';
    services.push({ label: `GST Filing (${isQ ? 'Quarterly' : 'Monthly'})`, icon: BarChart2, serviceType: 'gst', frequency: isQ ? 'quarterly' : 'monthly', docs: isQ ? GST_DOCS_QUARTERLY : GST_DOCS_MONTHLY });
  }
  if (form.tds_applicable)  services.push({ label: 'TDS / TCS Returns', icon: ShieldCheck, serviceType: 'tds', frequency: 'quarterly', docs: TDS_DOCS });
  if (form.itr_type)        services.push({ label: 'Income Tax Return', icon: FileCheck,   serviceType: 'itr', frequency: 'annually',  docs: ITR_DOCS });
  if (form.roc_applicable)  services.push({ label: 'ROC / MCA Filings', icon: Building2,   serviceType: 'roc', frequency: 'annually',  docs: ROC_DOCS });
  if (form.audit_applicable)services.push({ label: 'Tax Audit',          icon: Receipt,     serviceType: 'audit', frequency: 'annually', docs: AUDIT_DOCS });
  return services;
}

/* ── Validation helpers ─────────────────────────────────────────────── */
const PAN_RE    = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
const GSTIN_RE  = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const CIN_RE    = /^[UL][0-9]{5}[A-Z]{2}[0-9]{4}[A-Z]{3}[0-9]{6}$/;
const MOBILE_RE = /^[6-9][0-9]{9}$/;

function validateStep(step: number, form: typeof EMPTY_FORM): string {
  if (step === 1) {
    if (!form.name.trim()) return 'Client name is required.';
  }
  if (step === 2) {
    if (form.pan    && !PAN_RE.test(form.pan))    return 'PAN must be 10 characters: 5 letters, 4 digits, 1 letter (e.g. ABCDE1234F).';
    if (form.gstin  && !GSTIN_RE.test(form.gstin)) return 'GSTIN must be a valid 15-character GST number.';
    if (form.cin    && !CIN_RE.test(form.cin))    return 'CIN must be 21 characters in the format U74999MH2020PTC123456.';
  }
  if (step === 3) {
    const mob = form.mobile.replace(/\s+/g, '').replace(/^\+91/, '');
    if (form.mobile && !MOBILE_RE.test(mob)) return 'Enter a valid 10-digit Indian mobile number.';
    if (form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) return 'Enter a valid email address.';
  }
  return '';
}

const EMPTY_FORM = {
  name: '', client_type: 'individual', priority: 'medium', group_id: '',
  pan: '', gstin: '', cin: '',
  email: '', phone: '', mobile: '', address: '',
  gst_applicable: false, gst_frequency: '',
  tds_applicable: false, roc_applicable: false,
  audit_applicable: false, itr_type: '',
  billing_amount: '', billing_frequency: '', service_description: '',
  portal_credentials: [] as { portal: string; username: string; password_cleartext: string }[],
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

const PendingBanner = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: ${({ theme }) => theme.spacing[3]};
  padding: ${({ theme }) => theme.spacing[3]} ${({ theme }) => theme.spacing[4]};
  background: ${({ theme }) => theme.color.warning + '15'};
  border: 1px solid ${({ theme }) => theme.color.warning + '4D'};
  border-radius: ${({ theme }) => theme.radii.lg};
  font-size: ${({ theme }) => theme.typography.fontSize.sm};

  & svg { width: 16px; height: 16px; color: ${({ theme }) => theme.color.warning}; }
`;

const ClientGrid = styled.div`
  display: grid;
  grid-template-columns: 1fr;
  gap: ${({ theme }) => theme.spacing[4]};

  @media (min-width: ${({ theme }) => theme.breakpoint.md}) {
    grid-template-columns: 1fr 1fr;
  }
  @media (min-width: ${({ theme }) => theme.breakpoint.lg}) {
    grid-template-columns: repeat(3, 1fr);
  }
`;

const CardLink = styled(Link)`
  text-decoration: none;
  color: inherit;
  display: block;
  height: 100%;
`;

const ClientHead = styled.div`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  margin-bottom: ${({ theme }) => theme.spacing[3]};
  gap: ${({ theme }) => theme.spacing[2]};
`;

const ClientIcon = styled.div`
  width: 40px;
  height: 40px;
  border-radius: ${({ theme }) => theme.radii.md};
  background: ${({ theme }) => theme.color.primary + '15'};
  color: ${({ theme }) => theme.color.primary};
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  & svg { width: 20px; height: 20px; }
`;

const ClientName = styled.p`
  margin: 0;
  font-size: ${({ theme }) => theme.typography.fontSize.base};
  font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
  line-height: 1.2;
`;

const ClientSub = styled.p`
  margin: 0;
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  color: ${({ theme }) => theme.color.mutedForeground};
`;

const ContactList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  color: ${({ theme }) => theme.color.mutedForeground};
  margin-bottom: ${({ theme }) => theme.spacing[3]};

  & > div { display: flex; align-items: center; gap: 6px; overflow: hidden; }
  & svg { width: 12px; height: 12px; flex-shrink: 0; }
  & .mono { font-family: ${({ theme }) => theme.typography.fontFamily.mono}; }
`;

const TagRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: auto;
`;

/* ── Wizard chrome ──────────────────────────────────────────────────── */

const WizardHeader = styled.div`
  padding: ${({ theme }) => `${theme.spacing[6]} ${theme.spacing[6]} 0`};
`;

const WizardDesc = styled.p`
  margin: 2px 0 ${({ theme }) => theme.spacing[5]};
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  color: ${({ theme }) => theme.color.mutedForeground};
`;

const WizardBody = styled.div`
  padding: 0 ${({ theme }) => theme.spacing[6]};
  overflow-y: auto;
  min-height: 300px;
  max-height: calc(80vh - 220px);
`;

const WizardFooter = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: ${({ theme }) => `${theme.spacing[4]} ${theme.spacing[6]}`};
  border-top: 1px solid ${({ theme }) => theme.color.border};
  background: ${({ theme }) => theme.color.muted + '40'};
`;

const StepRow = styled.div`
  display: flex;
  align-items: flex-start;
  width: 100%;
  margin-bottom: ${({ theme }) => theme.spacing[7]};
`;

const StepCol = styled.div`
  display: flex;
  align-items: flex-start;
  flex: 1;
  min-width: 0;
`;

const StepInner = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  flex-shrink: 0;
`;

const StepCircle = styled.div<{ $state: 'past' | 'current' | 'future' }>`
  width: 32px;
  height: 32px;
  border-radius: ${({ theme }) => theme.radii.full};
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  font-weight: ${({ theme }) => theme.typography.fontWeight.bold};
  user-select: none;
  transition: all ${({ theme }) => theme.motion.duration.normal} ${({ theme }) => theme.motion.easing.standard};

  background: ${({ theme, $state }) =>
    $state === 'future' ? theme.color.muted : theme.color.primary};
  color: ${({ theme, $state }) =>
    $state === 'future' ? theme.color.mutedForeground : theme.color.primaryForeground};
  ${({ theme, $state }) => $state === 'current' && `
    box-shadow: 0 0 0 3px ${theme.color.primary + '4D'}, 0 0 0 4px ${theme.color.background};
  `}
  & svg { width: 14px; height: 14px; }
`;

const StepLabel = styled.span<{ $state: 'past' | 'current' | 'future' }>`
  font-size: 10px;
  font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
  text-align: center;
  line-height: 1.2;
  max-width: 52px;
  margin-top: 6px;
  color: ${({ theme, $state }) =>
    $state === 'current' ? theme.color.primary :
    $state === 'past'    ? theme.color.foreground + 'B3' :
                           theme.color.mutedForeground};
  transition: color ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};
`;

const StepConnector = styled.div<{ $past: boolean }>`
  flex: 1;
  height: 1px;
  margin: 16px 6px 0;
  background: ${({ theme, $past }) => $past ? theme.color.primary : theme.color.border};
  transition: background ${({ theme }) => theme.motion.duration.slow} ${({ theme }) => theme.motion.easing.standard};
`;

const Tip = styled.div`
  display: flex;
  align-items: flex-start;
  gap: ${({ theme }) => theme.spacing[2]};
  padding: ${({ theme }) => `${theme.spacing[2]} ${theme.spacing[3]}`};
  background: ${({ theme }) => theme.color.muted + '50'};
  border: 1px solid ${({ theme }) => theme.color.border + '99'};
  border-radius: ${({ theme }) => theme.radii.md};

  & svg { width: 14px; height: 14px; color: ${({ theme }) => theme.color.mutedForeground}; margin-top: 2px; flex-shrink: 0; }
  & p { margin: 0; font-size: ${({ theme }) => theme.typography.fontSize.xs}; color: ${({ theme }) => theme.color.mutedForeground}; line-height: 1.6; }
`;

const ComplianceRow = styled.div<{ $active: boolean }>`
  border-radius: ${({ theme }) => theme.radii.lg};
  padding: 14px;
  cursor: pointer;
  user-select: none;
  transition: all ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};
  border: 1px solid ${({ theme, $active }) =>
    $active ? theme.color.primary : theme.color.border};
  background: ${({ theme, $active }) =>
    $active ? theme.color.primary + '0F' : theme.color.card};
  box-shadow: ${({ theme, $active }) => ($active ? theme.shadow.xs : 'none')};

  &:hover {
    border-color: ${({ theme, $active }) => $active ? theme.color.primary : theme.color.primary + '66'};
    background: ${({ theme, $active }) => $active ? theme.color.primary + '0F' : theme.color.muted + '30'};
  }
  &:active { transform: scale(0.99); }
  &:focus-visible { outline: 2px solid ${({ theme }) => theme.color.ring}; outline-offset: 2px; }
`;

const ComplianceHead = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[3]};
`;

const CheckBox = styled.div<{ $active: boolean }>`
  width: 20px;
  height: 20px;
  border-radius: ${({ theme }) => theme.radii.sm};
  border: 2px solid ${({ theme, $active }) => $active ? theme.color.primary : theme.color.mutedForeground + '66'};
  background: ${({ theme, $active }) => $active ? theme.color.primary : theme.color.background};
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  transition: all ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};
  & svg { width: 12px; height: 12px; color: white; stroke-width: 3; }
`;

const ComplianceIcon = styled.div<{ $active: boolean }>`
  width: 28px;
  height: 28px;
  border-radius: ${({ theme }) => theme.radii.md};
  background: ${({ theme, $active }) => $active ? theme.color.primary + '26' : theme.color.muted};
  color: ${({ theme, $active }) => $active ? theme.color.primary : theme.color.mutedForeground};
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  & svg { width: 14px; height: 14px; }
`;

const ComplianceNested = styled.div`
  margin-top: ${({ theme }) => theme.spacing[3]};
  margin-left: 56px;
`;

const Summary = styled.div`
  border-radius: ${({ theme }) => theme.radii.lg};
  border: 1px solid ${({ theme }) => theme.color.primary + '33'};
  background: ${({ theme }) => theme.color.primary + '0A'};
  padding: ${({ theme }) => theme.spacing[4]};
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing[3]};
`;

const SummaryEyebrow = styled.p`
  margin: 0;
  font-size: 11px;
  font-weight: ${({ theme }) => theme.typography.fontWeight.bold};
  text-transform: uppercase;
  letter-spacing: ${({ theme }) => theme.typography.letterSpacing.wider};
  color: ${({ theme }) => theme.color.primary};
`;

const SummaryGrid = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  column-gap: 24px;
  row-gap: 6px;
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
`;

const DotProgress = styled.div`
  display: flex;
  align-items: center;
  gap: 4px;
`;

const Dot = styled.span<{ $state: 'past' | 'current' | 'future' }>`
  height: 6px;
  width: ${({ $state }) => $state === 'current' ? '16px' : '6px'};
  border-radius: ${({ theme }) => theme.radii.full};
  background: ${({ theme, $state }) =>
    $state === 'current' ? theme.color.primary :
    $state === 'past'    ? theme.color.primary + '66' :
                           theme.color.border};
  transition: all ${({ theme }) => theme.motion.duration.normal} ${({ theme }) => theme.motion.easing.standard};
`;

const StepErrorBanner = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[2]};
  padding: ${({ theme }) => `${theme.spacing[2]} ${theme.spacing[3]}`};
  background: ${({ theme }) => theme.color.destructive + '12'};
  border: 1px solid ${({ theme }) => theme.color.destructive + '33'};
  border-radius: ${({ theme }) => theme.radii.md};
  color: ${({ theme }) => theme.color.destructive};
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  margin-bottom: ${({ theme }) => theme.spacing[3]};
  & svg { width: 14px; height: 14px; flex-shrink: 0; }
`;

const DocServiceBlock = styled.div`
  border: 1px solid ${({ theme }) => theme.color.border};
  border-radius: ${({ theme }) => theme.radii.lg};
  overflow: hidden;
`;

const DocServiceHead = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[2]};
  padding: ${({ theme }) => `10px ${theme.spacing[3]}`};
  background: ${({ theme }) => theme.color.muted + '60'};
  border-bottom: 1px solid ${({ theme }) => theme.color.border};
  font-size: ${({ theme }) => theme.typography.fontSize.sm};
  font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
  & svg { width: 14px; height: 14px; color: ${({ theme }) => theme.color.primary}; }
`;

const DocRow = styled.label`
  display: flex;
  align-items: flex-start;
  gap: ${({ theme }) => theme.spacing[3]};
  padding: ${({ theme }) => `8px ${theme.spacing[3]}`};
  cursor: pointer;
  border-bottom: 1px solid ${({ theme }) => theme.color.border + '66'};
  transition: background ${({ theme }) => theme.motion.duration.fast} ${({ theme }) => theme.motion.easing.standard};
  &:last-child { border-bottom: none; }
  &:hover { background: ${({ theme }) => theme.color.muted + '30'}; }
`;

const DocCheckInput = styled.input`
  margin-top: 2px;
  width: 15px;
  height: 15px;
  cursor: pointer;
  accent-color: ${({ theme }) => theme.color.primary};
  flex-shrink: 0;
`;

const DocLabel = styled.div`
  flex: 1;
  min-width: 0;
`;

const DocLabelText = styled.span<{ $faded?: boolean }>`
  font-size: ${({ theme }) => theme.typography.fontSize.sm};
  font-weight: ${({ theme }) => theme.typography.fontWeight.medium};
  color: ${({ theme, $faded }) => $faded ? theme.color.mutedForeground : theme.color.foreground};
  text-decoration: ${({ $faded }) => $faded ? 'line-through' : 'none'};
`;

const DocDesc = styled.p`
  margin: 2px 0 0;
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  color: ${({ theme }) => theme.color.mutedForeground};
`;

const CustomDocRow = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[2]};
  padding: ${({ theme }) => `6px ${theme.spacing[3]}`};
  border-bottom: 1px solid ${({ theme }) => theme.color.border + '66'};
  background: ${({ theme }) => theme.color.primary + '06'};
`;

const AddDocRow = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing[2]};
  padding: ${({ theme }) => `8px ${theme.spacing[3]}`};
  background: ${({ theme }) => theme.color.muted + '30'};
`;

const RequiredTag = styled.span`
  font-size: 10px;
  font-weight: ${({ theme }) => theme.typography.fontWeight.semibold};
  color: ${({ theme }) => theme.color.primary};
  background: ${({ theme }) => theme.color.primary + '15'};
  border: 1px solid ${({ theme }) => theme.color.primary + '33'};
  border-radius: ${({ theme }) => theme.radii.sm};
  padding: 0 5px;
  line-height: 16px;
  flex-shrink: 0;
`;

/* ── Page ───────────────────────────────────────────────────────────── */

export function ClientsPage() {
  const [search, setSearch] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [freqFilter, setFreqFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('active');
  const [groupFilter, setGroupFilter] = useState('all');
  const [showCreate, setShowCreate] = useState(false);
  const [showPending, setShowPending] = useState(false);
  const { role } = useAuth();

  const { data: clients = [], isLoading, isError, refetch } = useQuery<Client[]>({
    queryKey: ['clients', search],
    queryFn: () => api.get(`/clients?search=${encodeURIComponent(search)}`),
  });

  const { data: pendingClients = [] } = useQuery<Client[]>({
    queryKey: ['clients', 'pending_approval'],
    queryFn: () => api.get('/clients?onboarding_status=pending_approval'),
    enabled: role === 'owner',
  });

  const { data: groups = [] } = useQuery<ClientGroup[]>({
    queryKey: ['client-groups'],
    queryFn: () => api.get('/client-groups'),
  });
  const groupById = Object.fromEntries(groups.map(g => [g.id, g.name]));
  const groupFilterOptions = [
    { value: 'all', label: 'All groups' },
    ...groups.map(g => ({ value: g.id, label: `${g.name} (${g.client_count})` })),
  ];

  const filtered = clients.filter(c => {
    if (statusFilter !== 'all' && c.status !== statusFilter) return false;
    if (priorityFilter !== 'all' && c.priority !== priorityFilter) return false;
    if (freqFilter !== 'all' && c.gst_frequency !== freqFilter) return false;
    if (groupFilter !== 'all' && c.group_id !== groupFilter) return false;
    return true;
  });

  return (
    <Shell>
      <PageHeader
        icon={<Building2 />}
        eyebrow="Client Management"
        title="Clients"
        subtitle={`${filtered.length} of ${clients.length} clients`}
        actions={<Button startIcon={<Plus />} onClick={() => setShowCreate(true)}>Add Client</Button>}
      />
      <Separator />

      {role === 'owner' && pendingClients.length > 0 && (
        <PendingBanner>
          <Stack direction="row" align="center" gap={2}>
            <ClipboardList />
            <span>{pendingClients.length} client{pendingClients.length !== 1 ? 's' : ''} awaiting your approval</span>
          </Stack>
          <Button size="sm" onClick={() => setShowPending(true)}>Review</Button>
        </PendingBanner>
      )}

      <AreaToolbar left={<SearchField value={search} onChange={setSearch} placeholder="Search clients…" />}>
        <FilterMenu label="Status" value={statusFilter} onChange={setStatusFilter} options={CLIENT_STATUS_OPTIONS} />
        <FilterMenu label="Priority" value={priorityFilter} onChange={setPriorityFilter} options={PRIORITY_FILTER_OPTIONS} />
        <FilterMenu label="GST" value={freqFilter} onChange={setFreqFilter} options={GST_FREQ_FILTER_OPTIONS} />
        {groups.length > 0 && <FilterMenu label="Group" value={groupFilter} onChange={setGroupFilter} options={groupFilterOptions} />}
      </AreaToolbar>

      {isLoading ? (
        <Stack gap={3}>{[1, 2, 3, 4].map(i => <Skeleton key={i} height={120} />)}</Stack>
      ) : isError ? (
        <EmptyState
          icon={<AlertCircle />}
          title="Couldn't load clients"
          description="Check your connection and try again."
          action={<Button onClick={() => refetch()}>Retry</Button>}
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Users />}
          title={clients.length === 0 ? 'No clients yet' : 'No matches'}
          description={clients.length === 0
            ? 'Add your first client to begin tracking compliance, tasks, and billing.'
            : 'Try adjusting your search or filters.'}
          action={clients.length === 0
            ? <Button startIcon={<Plus />} onClick={() => setShowCreate(true)}>Add Client</Button>
            : undefined}
        />
      ) : (
        <ClientGrid>
          {filtered.map(client => (
            <CardLink key={client.id} to={`/clients/${client.id}`}>
              <Card interactive style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
                <ClientHead>
                  <Stack direction="row" align="center" gap={3} style={{ minWidth: 0, flex: 1 }}>
                    <ClientIcon>
                      {client.client_type === 'individual' ? <UserIcon /> : <Building2 />}
                    </ClientIcon>
                    <div style={{ minWidth: 0 }}>
                      <ClientName>{client.name}</ClientName>
                      <ClientSub>
                        {CLIENT_TYPES[client.client_type]}
                        {client.group_id && groupById[client.group_id] && ` · ${groupById[client.group_id]}`}
                      </ClientSub>
                    </div>
                  </Stack>
                  <Stack direction="row" gap={1} align="center">
                    <Badge tone={client.status === 'active' ? 'success' : 'neutral'} size="sm">
                      {client.status.charAt(0).toUpperCase() + client.status.slice(1)}
                    </Badge>
                    {client.priority && PRIORITY_TONE[client.priority] && (
                      <Badge tone={PRIORITY_TONE[client.priority]} size="sm" dot>
                        {client.priority.charAt(0).toUpperCase() + client.priority.slice(1)}
                      </Badge>
                    )}
                  </Stack>
                </ClientHead>

                <ContactList>
                  {(client.mobile || client.phone) && <div><Phone />{client.mobile || client.phone}</div>}
                  {client.email && <div><Mail /><span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{client.email}</span></div>}
                  {client.pan && <div>PAN: <span className="mono">{client.pan}</span></div>}
                  {client.gstin && <div>GSTIN: <span className="mono">{client.gstin}</span></div>}
                </ContactList>

                <TagRow>
                  {client.gst_frequency && <Badge tone="primary" size="sm">GST {FREQ_LABEL[client.gst_frequency]}</Badge>}
                  {client.billing_amount && (
                    <Badge tone="success" size="sm">
                      ₹{client.billing_amount.toLocaleString()}/{client.billing_frequency?.[0] ?? 'm'}
                    </Badge>
                  )}
                  {client.compliance_profile?.gst_applicable && !client.gst_frequency && <Badge tone="neutral" outline size="sm">GST</Badge>}
                  {client.compliance_profile?.tds_applicable && <Badge tone="neutral" outline size="sm">TDS</Badge>}
                  {client.compliance_profile?.roc_applicable && <Badge tone="neutral" outline size="sm">ROC</Badge>}
                </TagRow>
              </Card>
            </CardLink>
          ))}
        </ClientGrid>
      )}

      <CreateClientDialog open={showCreate} onClose={() => setShowCreate(false)} />
      <PendingApprovalDialog open={showPending} onClose={() => setShowPending(false)} clients={pendingClients} />
    </Shell>
  );
}

/* ── Step indicator ─────────────────────────────────────────────────── */

function StepIndicator({ current }: { current: number }) {
  return (
    <StepRow>
      {WIZARD_STEPS.map((step, idx) => {
        const state = current > step.id ? 'past' : current === step.id ? 'current' : 'future';
        return (
          <StepCol key={step.id}>
            <StepInner>
              <StepCircle $state={state}>
                {state === 'past' ? <CheckCircle2 /> : <span>{step.id}</span>}
              </StepCircle>
              <StepLabel $state={state}>{step.title}</StepLabel>
            </StepInner>
            {idx < WIZARD_STEPS.length - 1 && <StepConnector $past={current > step.id} />}
          </StepCol>
        );
      })}
    </StepRow>
  );
}

/* ── Compliance toggle card ─────────────────────────────────────────── */

function ComplianceCard({
  active, onClick, icon: Icon, title, subtitle, badge, children,
}: {
  active: boolean; onClick: () => void;
  icon: React.ElementType; title: string; subtitle?: string;
  badge?: React.ReactNode; children?: React.ReactNode;
}) {
  return (
    <ComplianceRow
      role="button"
      tabIndex={0}
      aria-pressed={active}
      $active={active}
      onClick={onClick}
      onKeyDown={e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); onClick(); } }}
    >
      <ComplianceHead>
        <CheckBox $active={active}>{active && <CheckCircle2 />}</CheckBox>
        <ComplianceIcon $active={active}><Icon /></ComplianceIcon>
        <div style={{ flex: 1, minWidth: 0 }}>
          <Stack direction="row" align="center" gap={2}>
            <span style={{ fontSize: 14, fontWeight: 600 }}>{title}</span>
            {badge}
          </Stack>
          {subtitle && <ClientSub style={{ marginTop: 2 }}>{subtitle}</ClientSub>}
        </div>
      </ComplianceHead>
      {children && <ComplianceNested onClick={e => e.stopPropagation()}>{children}</ComplianceNested>}
    </ComplianceRow>
  );
}

/* ── Group picker (select existing or create inline) ────────────────── */

export function GroupPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const queryClient = useQueryClient();
  const { data: groups = [] } = useQuery<ClientGroup[]>({
    queryKey: ['client-groups'],
    queryFn: () => api.get('/client-groups'),
  });
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');

  const createGroup = useMutation({
    mutationFn: (name: string) => api.post<ClientGroup>('/client-groups', { name }),
    onSuccess: (group) => {
      queryClient.invalidateQueries({ queryKey: ['client-groups'] });
      onChange(group.id);
      setCreating(false);
      setNewName('');
    },
  });

  if (creating) {
    return (
      <Stack direction="row" gap={2}>
        <Input
          autoFocus
          value={newName}
          onChange={e => setNewName(e.target.value)}
          placeholder="e.g. JP Group"
          size="lg"
        />
        <Button
          type="button"
          disabled={!newName.trim() || createGroup.isPending}
          loading={createGroup.isPending}
          onClick={() => createGroup.mutate(newName.trim())}
        >
          Create
        </Button>
        <Button type="button" variant="outline" onClick={() => { setCreating(false); setNewName(''); }}>Cancel</Button>
      </Stack>
    );
  }

  return (
    <Select
      value={value}
      onChange={v => (v === '__new__' ? setCreating(true) : onChange(v))}
      options={[
        { value: '', label: 'No group' },
        ...groups.map(g => ({ value: g.id, label: g.name })),
        { value: '__new__', label: '+ Create new group' },
      ]}
      placeholder="No group"
      size="lg"
    />
  );
}

/* ── Pending Approval (Admin review queue) ──────────────────────────── */

function PendingApprovalDialog({ open, onClose, clients }: { open: boolean; onClose: () => void; clients: Client[] }) {
  const queryClient = useQueryClient();
  const [reviewing, setReviewing] = useState<Client | null>(null);
  const [billing, setBilling] = useState({ billing_amount: '', billing_frequency: 'monthly' });

  const approve = useMutation({
    mutationFn: (client: Client) => api.post(`/clients/${client.id}/approve`, {
      billing_amount: billing.billing_amount ? parseFloat(billing.billing_amount) : null,
      billing_frequency: billing.billing_amount ? billing.billing_frequency : null,
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['clients'] });
      setReviewing(null);
      setBilling({ billing_amount: '', billing_frequency: 'monthly' });
    },
  });

  const reject = useMutation({
    mutationFn: (client: Client) => api.post(`/clients/${client.id}/reject`, {}),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['clients'] }),
  });

  return (
    <Dialog open={open} onOpenChange={onClose} title="Clients Awaiting Approval" size="md">
      {clients.length === 0 ? (
        <EmptyState icon={<CheckCircle2 />} title="All caught up" description="No clients waiting for approval." />
      ) : (
        <Stack gap={3}>
          {clients.map(c => (
            <Card
              key={c.id}
              size="sm"
              title={c.name}
              subtitle={CLIENT_TYPES[c.client_type]}
              action={reviewing?.id !== c.id && (
                <Stack direction="row" gap={2}>
                  <Button size="sm" variant="outline" onClick={() => reject.mutate(c)} loading={reject.isPending}>Reject</Button>
                  <Button size="sm" onClick={() => setReviewing(c)}>Approve</Button>
                </Stack>
              )}
            >
              {reviewing?.id === c.id && (
                <Stack gap={3}>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                    <Stack gap={1}>
                      <Label>Recurring Fee (₹)</Label>
                      <Input type="number" min="0" value={billing.billing_amount} onChange={e => setBilling({ ...billing, billing_amount: e.target.value })} placeholder="e.g. 2000" />
                    </Stack>
                    <Stack gap={1}>
                      <Label>Frequency</Label>
                      <Select
                        value={billing.billing_frequency}
                        onChange={v => setBilling({ ...billing, billing_frequency: v })}
                        options={[
                          { value: 'monthly', label: 'Monthly' },
                          { value: 'quarterly', label: 'Quarterly' },
                          { value: 'annually', label: 'Annually' },
                        ]}
                      />
                    </Stack>
                  </div>
                  <Stack direction="row" justify="end" gap={2}>
                    <Button size="sm" variant="outline" onClick={() => setReviewing(null)}>Cancel</Button>
                    <Button size="sm" loading={approve.isPending} onClick={() => approve.mutate(c)}>Confirm Approval</Button>
                  </Stack>
                </Stack>
              )}
            </Card>
          ))}
        </Stack>
      )}
    </Dialog>
  );
}

/* ── Wizard dialog ──────────────────────────────────────────────────── */

function CreateClientDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const queryClient = useQueryClient();
  const { role } = useAuth();
  const isOwner = role === 'owner';
  const [step, setStep] = useState(1);
  const [form, setForm] = useState(EMPTY_FORM);
  const [stepError, setStepError] = useState('');
  // doc_type key → included (true) or excluded (false)
  const [docSelections, setDocSelections] = useState<Record<string, boolean>>({});
  const [customDocs, setCustomDocs] = useState<{ doc_type: string; label: string; service_type: string; frequency: string }[]>([]);
  const [customInputs, setCustomInputs] = useState<Record<string, string>>({});

  // Generic over the key so each field gets its own value type — `string | boolean`
  // forced every portal_credentials update through an `as any` cast, which
  // silently disabled type-checking on encrypted-credential handling.
  const set = <K extends keyof typeof EMPTY_FORM>(k: K, v: (typeof EMPTY_FORM)[K]) => {
    setForm(f => ({ ...f, [k]: v }));
    setStepError('');
  };

  const handleClose = () => {
    onClose();
    setStep(1);
    setForm(EMPTY_FORM);
    setStepError('');
    setDocSelections({});
    setCustomDocs([]);
    setCustomInputs({});
  };

  const handleNext = () => {
    const err = validateStep(step, form);
    if (err) { setStepError(err); return; }

    // When moving to Documents step, initialise all docs as selected
    if (step === 4) {
      const services = getApplicableServices(form);
      const init: Record<string, boolean> = {};
      services.forEach(s => s.docs.forEach(d => { init[`${s.serviceType}:${d.doc_type}`] = true; }));
      setDocSelections(init);
    }
    setStepError('');
    setStep(s => s + 1);
  };

  const toggleDoc = (serviceType: string, docType: string) => {
    const key = `${serviceType}:${docType}`;
    setDocSelections(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const addCustomDoc = (serviceType: string, frequency: string) => {
    const label = (customInputs[serviceType] ?? '').trim();
    if (!label) return;
    setCustomDocs(prev => [...prev, {
      doc_type: `custom_${Date.now()}`,
      label,
      service_type: serviceType,
      frequency,
    }]);
    setCustomInputs(prev => ({ ...prev, [serviceType]: '' }));
  };

  const removeCustomDoc = (docType: string) => {
    setCustomDocs(prev => prev.filter(d => d.doc_type !== docType));
  };

  const buildPayload = () => {
    const services = getApplicableServices(form);

    // Build doc_checklist from selections
    const doc_checklist: object[] = [];
    services.forEach(s => {
      s.docs.forEach(d => {
        if (docSelections[`${s.serviceType}:${d.doc_type}`] !== false) {
          doc_checklist.push({ doc_type: d.doc_type, label: d.label, service_type: s.serviceType, frequency: s.frequency, required: d.required, is_custom: false });
        }
      });
      customDocs.filter(c => c.service_type === s.serviceType).forEach(c => {
        doc_checklist.push({ ...c, required: false, is_custom: true });
      });
    });

    const billingAmount = form.billing_amount ? parseFloat(form.billing_amount) : null;

    return {
      name: form.name.trim(),
      client_type: form.client_type,
      priority: form.priority,
      group_id: form.group_id || null,
      pan: form.pan || null,
      gstin: form.gstin || null,
      cin: form.cin || null,
      email: form.email || null,
      phone: form.phone || null,
      mobile: form.mobile || null,
      address: form.address || null,
      gst_frequency: form.gst_frequency || null,
      billing_amount: billingAmount && !isNaN(billingAmount) && billingAmount > 0 ? billingAmount : null,
      billing_frequency: form.billing_frequency || null,
      compliance_profile: {
        gst_applicable: form.gst_applicable || !!form.gstin,
        gst_scheme: null,
        tds_applicable: form.tds_applicable,
        roc_applicable: form.roc_applicable,
        audit_applicable: form.audit_applicable,
        itr_type: form.itr_type || null,
        notes: form.service_description || null,
      },
      doc_checklist,
      portal_credentials: form.portal_credentials,
    };
  };

  const mutation = useMutation({
    mutationFn: () => api.post('/clients', buildPayload()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['clients'] });
      handleClose();
    },
  });

  const complianceTags = [
    (form.gst_applicable || !!form.gstin) && { label: 'GST',        tone: 'info'        as const },
    form.tds_applicable                   && { label: 'TDS',        tone: 'primary'     as const },
    form.roc_applicable                   && { label: 'ROC',        tone: 'warning'     as const },
    form.itr_type                         && { label: ITR_CATEGORY_LABEL[form.itr_type] ?? form.itr_type, tone: 'success' as const },
    form.audit_applicable                 && { label: 'Audit',      tone: 'destructive' as const },
  ].filter(Boolean) as { label: string; tone: 'info' | 'primary' | 'warning' | 'success' | 'destructive' }[];

  const applicableServices = getApplicableServices(form);
  const totalDocs = applicableServices.reduce((n, s) => n + s.docs.length, 0)
    + customDocs.length;
  const selectedDocs = applicableServices.reduce((n, s) => {
    return n + s.docs.filter(d => docSelections[`${s.serviceType}:${d.doc_type}`] !== false).length;
  }, 0) + customDocs.length;

  const isCompanyType = ['pvt_ltd', 'llp', 'partnership', 'trust'].includes(form.client_type);

  return (
    <Dialog open={open} onOpenChange={handleClose} size="lg" hideCloseButton>
      <div>
        <WizardHeader>
          <strong style={{ fontSize: 16 }}>New Client</strong>
          <WizardDesc>{WIZARD_STEPS[step - 1].desc}</WizardDesc>
          <StepIndicator current={step} />
        </WizardHeader>

        <WizardBody>
          {stepError && (
            <StepErrorBanner><AlertCircle />{stepError}</StepErrorBanner>
          )}
          {mutation.isError && (
            <StepErrorBanner><AlertCircle />{(mutation.error as Error)?.message || 'Failed to create client. Please try again.'}</StepErrorBanner>
          )}

          {/* ── Step 1: Basic Info ── */}
          {step === 1 && (
            <Stack gap={4}>
              <Stack gap={1}>
                <Label required>Client / Business Name</Label>
                <Input
                  autoFocus
                  value={form.name}
                  onChange={e => set('name', e.target.value)}
                  placeholder="e.g. Ramesh Kumar or Acme Pvt Ltd"
                  size="lg"
                />
              </Stack>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                <Stack gap={1}>
                  <Label required>Entity Type</Label>
                  <Select
                    value={form.client_type}
                    onChange={v => set('client_type', v)}
                    options={Object.entries(CLIENT_TYPES).map(([k, v]) => ({ value: k, label: v }))}
                    size="lg"
                  />
                </Stack>
                <Stack gap={1}>
                  <Label required>Priority</Label>
                  <Select
                    value={form.priority}
                    onChange={v => set('priority', v)}
                    options={(['high', 'medium', 'low'] as const).map(p => ({ value: p, label: p.charAt(0).toUpperCase() + p.slice(1) }))}
                    size="lg"
                  />
                </Stack>
              </div>
              <Stack gap={1}>
                <Label>Group <ClientSub as="span">optional</ClientSub></Label>
                <GroupPicker value={form.group_id} onChange={v => set('group_id', v)} />
              </Stack>
              <Tip>
                <Info />
                <p>Priority determines reminder urgency and dashboard visibility. Set <strong>High</strong> for large or complex clients.</p>
              </Tip>
            </Stack>
          )}

          {/* ── Step 2: Tax IDs ── */}
          {step === 2 && (
            <Stack gap={4}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                <Stack gap={1}>
                  <Label>PAN <ClientSub as="span">optional</ClientSub></Label>
                  <Input value={form.pan} onChange={e => set('pan', e.target.value.toUpperCase())} maxLength={10} placeholder="ABCDE1234F" size="lg" style={{ fontFamily: 'monospace', letterSpacing: '0.05em' }} />
                  <ClientSub>10 chars: 5 letters · 4 digits · 1 letter</ClientSub>
                </Stack>
                <Stack gap={1}>
                  <Label>Primary GSTIN <ClientSub as="span">optional</ClientSub></Label>
                  <Input value={form.gstin} onChange={e => { set('gstin', e.target.value.toUpperCase()); if (e.target.value && !form.gst_frequency) set('gst_frequency', 'monthly'); }} maxLength={15} placeholder="22ABCDE1234F1Z5" size="lg" style={{ fontFamily: 'monospace', letterSpacing: '0.05em' }} />
                  <ClientSub>15-character GST number — auto-enables GST</ClientSub>
                </Stack>
              </div>
              <Stack gap={1}>
                <Label>CIN <ClientSub as="span">companies &amp; LLPs only</ClientSub></Label>
                <Input value={form.cin} onChange={e => set('cin', e.target.value.toUpperCase())} maxLength={21} placeholder="U74999MH2020PTC123456" size="lg" style={{ fontFamily: 'monospace', letterSpacing: '0.05em' }} />
              </Stack>
              <Tip>
                <Info />
                <p>Additional GSTINs (multi-state) can be added from the client profile after creation.</p>
              </Tip>
            </Stack>
          )}

          {/* ── Step 3: Contact ── */}
          {step === 3 && (
            <Stack gap={4}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                <Stack gap={1}>
                  <Label>Email <ClientSub as="span">optional</ClientSub></Label>
                  <Input type="email" value={form.email} onChange={e => set('email', e.target.value)} placeholder="client@example.com" size="lg" />
                </Stack>
                <Stack gap={1}>
                  <Stack direction="row" align="center" gap={2}>
                    <Label>Mobile <ClientSub as="span">optional</ClientSub></Label>
                    <Badge tone="success" size="sm">WhatsApp</Badge>
                  </Stack>
                  <Input value={form.mobile} onChange={e => set('mobile', e.target.value)} placeholder="9876543210" size="lg" />
                  <ClientSub>10-digit Indian mobile number</ClientSub>
                </Stack>
              </div>
              <Stack gap={1}>
                <Label>Alternate Phone <ClientSub as="span">optional</ClientSub></Label>
                <Input value={form.phone} onChange={e => set('phone', e.target.value)} placeholder="Landline or alternate number" size="lg" />
              </Stack>
              <Stack gap={1}>
                <Label>Address <ClientSub as="span">optional</ClientSub></Label>
                <Textarea
                  value={form.address}
                  onChange={e => set('address', e.target.value)}
                  placeholder="Office / residential address"
                  rows={3}
                />
              </Stack>
            </Stack>
          )}

          {/* ── Step 4: Compliance ── */}
          {step === 4 && (
            <Stack gap={2}>
              <ClientSub>Select applicable compliance obligations — these drive automatic deadline generation and document tracking.</ClientSub>

              <ComplianceCard
                active={form.gst_applicable || !!form.gstin}
                onClick={() => { if (!form.gstin) { const next = !(form.gst_applicable); set('gst_applicable', next); if (next && !form.gst_frequency) set('gst_frequency', 'monthly'); } }}
                icon={BarChart2}
                title="GST Filing"
                subtitle={!(form.gst_applicable || !!form.gstin) ? 'GSTR-1, GSTR-3B, GSTR-9' : undefined}
                badge={form.gstin ? <Badge tone="neutral" outline size="sm">GSTIN detected</Badge> : undefined}
              >
                {(form.gst_applicable || !!form.gstin) && (
                  <Stack gap={1}>
                    <Label style={{ fontSize: 11, color: 'var(--ledgr-muted)' }}>Filing Frequency <span style={{ color: 'var(--ledgr-destructive)' }}>*</span></Label>
                    <Select
                      value={form.gst_frequency}
                      onChange={v => set('gst_frequency', v)}
                      options={GST_FREQ_EDIT_OPTIONS}
                      placeholder="Select frequency"
                      size="sm"
                    />
                  </Stack>
                )}
              </ComplianceCard>

              <ComplianceCard active={form.tds_applicable} onClick={() => set('tds_applicable', !form.tds_applicable)} icon={ShieldCheck} title="TDS / TCS Returns" subtitle="24Q, 26Q quarterly deduction filings" />

              <ComplianceCard
                active={form.roc_applicable}
                onClick={() => set('roc_applicable', !form.roc_applicable)}
                icon={FileCheck}
                title="ROC / MCA Filings"
                subtitle={isCompanyType ? 'MGT-7, AOC-4 annual company returns' : 'Applicable for Companies, LLPs & Partnerships'}
                badge={!isCompanyType ? <Badge tone="warning" size="sm">Not typical for {CLIENT_TYPES[form.client_type]}</Badge> : undefined}
              />

              <ComplianceCard
                active={!!form.itr_type}
                onClick={() => set('itr_type', form.itr_type ? '' : 'non_audited')}
                icon={FileText}
                title="Income Tax Return"
                subtitle={!form.itr_type ? 'Annual ITR filing' : undefined}
              >
                {form.itr_type && (
                  <Stack gap={1}>
                    <Label style={{ fontSize: 11, color: 'var(--ledgr-muted)' }}>ITR Category</Label>
                    <Select
                      value={form.itr_type}
                      onChange={v => set('itr_type', v)}
                      options={ITR_CATEGORY_OPTIONS}
                      size="sm"
                    />
                  </Stack>
                )}
              </ComplianceCard>

              <ComplianceCard active={form.audit_applicable} onClick={() => set('audit_applicable', !form.audit_applicable)} icon={Receipt} title="Tax Audit" subtitle="Form 3CA / 3CB / 3CD statutory audit" />
            </Stack>
          )}

          {/* ── Step 5: Document Requirements ── */}
          {step === 5 && (
            <Stack gap={3}>
              {applicableServices.length === 0 ? (
                <Tip>
                  <Info />
                  <p>No compliance services selected. Go back to Step 4 and enable at least one service to configure document requirements.</p>
                </Tip>
              ) : (
                <>
                  <Stack direction="row" align="center" justify="between">
                    <ClientSub>Review and customise required documents. All checked items will be tracked in Collection Tracker.</ClientSub>
                    <Badge tone="primary" size="sm">{selectedDocs} / {totalDocs} selected</Badge>
                  </Stack>

                  {applicableServices.map(service => {
                    const ServiceIcon = service.icon;
                    const serviceDocs = service.docs;
                    const serviceCustomDocs = customDocs.filter(c => c.service_type === service.serviceType);
                    const allSelected = serviceDocs.every(d => docSelections[`${service.serviceType}:${d.doc_type}`] !== false);

                    return (
                      <DocServiceBlock key={service.serviceType}>
                        <DocServiceHead>
                          <ServiceIcon />
                          <span style={{ flex: 1 }}>{service.label}</span>
                          <Badge tone="neutral" size="sm">
                            {serviceDocs.filter(d => docSelections[`${service.serviceType}:${d.doc_type}`] !== false).length + serviceCustomDocs.length} docs
                          </Badge>
                          <button
                            type="button"
                            style={{ fontSize: 11, background: 'none', border: 'none', color: 'var(--ledgr-primary)', cursor: 'pointer', padding: '0 4px' }}
                            onClick={() => {
                              const next: Record<string, boolean> = { ...docSelections };
                              serviceDocs.forEach(d => { next[`${service.serviceType}:${d.doc_type}`] = !allSelected; });
                              setDocSelections(next);
                            }}
                          >
                            {allSelected ? 'Deselect all' : 'Select all'}
                          </button>
                        </DocServiceHead>

                        {serviceDocs.map(doc => {
                          const key = `${service.serviceType}:${doc.doc_type}`;
                          const checked = docSelections[key] !== false;
                          return (
                            <DocRow key={doc.doc_type} htmlFor={key}>
                              <DocCheckInput
                                type="checkbox"
                                id={key}
                                checked={checked}
                                onChange={() => toggleDoc(service.serviceType, doc.doc_type)}
                              />
                              <DocLabel>
                                <Stack direction="row" align="center" gap={2}>
                                  <DocLabelText $faded={!checked}>{doc.label}</DocLabelText>
                                  {doc.required && <RequiredTag>Required</RequiredTag>}
                                </Stack>
                                {doc.description && <DocDesc>{doc.description}</DocDesc>}
                              </DocLabel>
                            </DocRow>
                          );
                        })}

                        {serviceCustomDocs.map(doc => (
                          <CustomDocRow key={doc.doc_type}>
                            <DocCheckInput type="checkbox" checked readOnly />
                            <span style={{ flex: 1, fontSize: 13, fontWeight: 500 }}>{doc.label}</span>
                            <Badge tone="accent" size="sm">Custom</Badge>
                            <button type="button" aria-label={`Remove ${doc.doc_type}`} title="Remove document" style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--ledgr-destructive)', padding: 4 }} onClick={() => removeCustomDoc(doc.doc_type)}>
                              <Trash2 style={{ width: 12, height: 12 }} />
                            </button>
                          </CustomDocRow>
                        ))}

                        <AddDocRow>
                          <ClipboardList style={{ width: 13, height: 13, color: 'var(--ledgr-muted-foreground)', flexShrink: 0 }} />
                          <input
                            type="text"
                            value={customInputs[service.serviceType] ?? ''}
                            onChange={e => setCustomInputs(prev => ({ ...prev, [service.serviceType]: e.target.value }))}
                            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addCustomDoc(service.serviceType, service.frequency); } }}
                            placeholder="Add custom document…"
                            style={{ flex: 1, border: 'none', background: 'transparent', fontSize: 12, outline: 'none', color: 'inherit' }}
                          />
                          <button
                            type="button"
                            onClick={() => addCustomDoc(service.serviceType, service.frequency)}
                            style={{ fontSize: 11, background: 'var(--ledgr-primary)', color: 'white', border: 'none', borderRadius: 8, padding: '2px 8px', cursor: 'pointer' }}
                          >
                            Add
                          </button>
                        </AddDocRow>
                      </DocServiceBlock>
                    );
                  })}
                </>
              )}
            </Stack>
          )}

          {/* ── Step 6: Portals (Credentials) ── */}
          {step === 6 && (
            <Stack gap={4}>
              <ClientSub>
                Securely store client portal credentials for your team. This is completely optional and can be managed later from the client's profile.
              </ClientSub>
              
              {form.portal_credentials.map((cred, idx) => (
                <div key={idx} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr auto', gap: 12, alignItems: 'end' }}>
                  <Stack gap={1}>
                    <Label>Portal</Label>
                    <Select
                      value={cred.portal}
                      onChange={v => {
                        const newCreds = [...form.portal_credentials];
                        newCreds[idx].portal = v;
                        set('portal_credentials', newCreds);
                      }}
                      options={[
                        { value: 'GST', label: 'GST Portal' },
                        { value: 'Income Tax', label: 'Income Tax' },
                        { value: 'MCA', label: 'MCA (ROC)' },
                        { value: 'EPFO', label: 'EPFO' },
                        { value: 'TRACES', label: 'TRACES' },
                      ]}
                      size="sm"
                    />
                  </Stack>
                  <Stack gap={1}>
                    <Label>Username / ID</Label>
                    <Input 
                      value={cred.username} 
                      onChange={e => {
                        const newCreds = [...form.portal_credentials];
                        newCreds[idx].username = e.target.value;
                        set('portal_credentials', newCreds);
                      }} 
                      placeholder="Username" 
                      size="sm" 
                    />
                  </Stack>
                  <Stack gap={1}>
                    <Label>Password</Label>
                    <Input 
                      type="password"
                      value={cred.password_cleartext} 
                      onChange={e => {
                        const newCreds = [...form.portal_credentials];
                        newCreds[idx].password_cleartext = e.target.value;
                        set('portal_credentials', newCreds);
                      }} 
                      placeholder="Password" 
                      size="sm" 
                    />
                  </Stack>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      const newCreds = [...form.portal_credentials];
                      newCreds.splice(idx, 1);
                      set('portal_credentials', newCreds);
                    }}
                    style={{ color: 'var(--ledgr-destructive)', padding: '0 8px' }}
                  >
                    <Trash2 style={{ width: 14, height: 14 }} />
                  </Button>
                </div>
              ))}

              <Button
                type="button"
                variant="outline"
                size="sm"
                startIcon={<Plus style={{ width: 14, height: 14 }} />}
                onClick={() => {
                  set('portal_credentials', [
                    ...form.portal_credentials,
                    { portal: 'GST', username: '', password_cleartext: '' }
                  ]);
                }}
                style={{ alignSelf: 'flex-start' }}
              >
                Add Credential
              </Button>
            </Stack>
          )}

          {/* ── Step 7: Billing + Review ── */}
          {step === 7 && (
            <Stack gap={4}>
              {isOwner ? (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                  <Stack gap={1}>
                    <Label>Recurring Fee (₹) <ClientSub as="span">optional</ClientSub></Label>
                    <Input type="number" min="0" value={form.billing_amount} onChange={e => set('billing_amount', e.target.value)} placeholder="e.g. 2000" size="lg" />
                  </Stack>
                  <Stack gap={1}>
                    <Label>Billing Frequency</Label>
                    <Select
                      value={form.billing_frequency}
                      onChange={v => set('billing_frequency', v)}
                      options={[
                        { value: 'monthly',   label: 'Monthly' },
                        { value: 'quarterly', label: 'Quarterly' },
                        { value: 'annually',  label: 'Annually' },
                      ]}
                      placeholder="Select frequency"
                      size="lg"
                    />
                  </Stack>
                </div>
              ) : (
                <Tip>
                  <Info />
                  <p>Billing is configured by your Admin CA. This client will be onboarded and sent for approval — your Admin will set the retainer and confirm it before it goes live.</p>
                </Tip>
              )}
              <Stack gap={1}>
                <Label>Services Description <ClientSub as="span">invoice line item</ClientSub></Label>
                <Input value={form.service_description} onChange={e => set('service_description', e.target.value)} placeholder="e.g. GST Filing, Book-keeping, ITR" size="lg" />
              </Stack>

              <Summary>
                <SummaryEyebrow>Review Summary</SummaryEyebrow>
                <Stack direction="row" justify="between" align="start" gap={4}>
                  <div>
                    <strong style={{ fontSize: 14 }}>{form.name || '—'}</strong>
                    <ClientSub style={{ marginTop: 2 }}>{CLIENT_TYPES[form.client_type]}</ClientSub>
                  </div>
                  {form.priority && (
                    <Badge tone={PRIORITY_TONE[form.priority] ?? 'neutral'} dot size="sm">
                      {form.priority.charAt(0).toUpperCase() + form.priority.slice(1)}
                    </Badge>
                  )}
                </Stack>
                <SummaryGrid>
                  <div><ClientSub>PAN</ClientSub><strong style={{ fontFamily: 'monospace' }}>{form.pan || '—'}</strong></div>
                  <div><ClientSub>GSTIN</ClientSub><strong style={{ fontFamily: 'monospace' }}>{form.gstin || '—'}</strong></div>
                  {form.mobile && <div><ClientSub>Mobile</ClientSub><strong>{form.mobile}</strong></div>}
                  {form.billing_amount && !isNaN(parseFloat(form.billing_amount)) && (
                    <div>
                      <ClientSub>Retainer</ClientSub>
                      <strong style={{ color: 'var(--ledgr-primary)' }}>
                        ₹{parseFloat(form.billing_amount).toLocaleString()}{form.billing_frequency && `/${form.billing_frequency[0]}`}
                      </strong>
                    </div>
                  )}
                </SummaryGrid>
                {complianceTags.length > 0 && (
                  <div>
                    <ClientSub style={{ marginBottom: 6 }}>Compliance</ClientSub>
                    <Stack direction="row" gap={1} wrap>
                      {complianceTags.map(t => <Badge key={t.label} tone={t.tone} size="sm">{t.label}</Badge>)}
                    </Stack>
                  </div>
                )}
                {selectedDocs > 0 && (
                  <div>
                    <ClientSub style={{ marginBottom: 6 }}>Document checklist</ClientSub>
                    <Badge tone="primary" size="sm"><ClipboardList style={{ width: 10, height: 10 }} /> {selectedDocs} documents will be tracked</Badge>
                  </div>
                )}
              </Summary>
            </Stack>
          )}
        </WizardBody>

        <WizardFooter>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            startIcon={step === 1 ? undefined : <ChevronLeft />}
            onClick={step === 1 ? handleClose : () => { setStepError(''); setStep(s => s - 1); }}
          >
            {step === 1 ? 'Cancel' : 'Back'}
          </Button>

          <Stack direction="row" align="center" gap={3}>
            <DotProgress>
              {WIZARD_STEPS.map(s => {
                const state = s.id === step ? 'current' : s.id < step ? 'past' : 'future';
                return <Dot key={s.id} $state={state} />;
              })}
            </DotProgress>

            {step < WIZARD_STEPS.length ? (
              <Button type="button" size="sm" endIcon={<ChevronRight />} onClick={handleNext}>
                Continue
              </Button>
            ) : (
              <Button
                type="button"
                size="sm"
                startIcon={!mutation.isPending ? <CheckCircle2 /> : undefined}
                loading={mutation.isPending}
                onClick={() => mutation.mutate()}
                disabled={!form.name.trim() || mutation.isPending}
              >
                {mutation.isPending ? 'Creating…' : 'Create Client'}
              </Button>
            )}
          </Stack>
        </WizardFooter>
      </div>
    </Dialog>
  );
}
