export interface Firm {
  id: string;
  name: string;
  ca_name: string;
  membership_no: string | null;
  gstin: string | null;
  address: string | null;
  logo_url: string | null;
  upi_id: string | null;
  phone: string | null;
  ai_escalation_mode?: 'auto' | 'ask';
}

export type UserRole = 'owner' | 'maintainer' | 'staff';

export interface User {
  user_id: string;
  firm_id: string;
  name: string;
  email: string;
  role: UserRole;
  avatar_url: string | null;
  firm_name: string | null;
}

export interface ComplianceProfile {
  id: string;
  client_id: string;
  gst_applicable: boolean;
  gst_scheme: string | null;
  tds_applicable: boolean;
  itr_type: string | null;
  roc_applicable: boolean;
  audit_applicable: boolean;
  notes: string | null;
}

export interface ClientGroup {
  id: string;
  firm_id: string;
  name: string;
  client_count: number;
}

export interface Client {
  id: string;
  firm_id: string;
  name: string;
  client_type: string;
  pan: string | null;
  gstin: string | null;
  cin: string | null;
  email: string | null;
  phone: string | null;
  mobile: string | null;
  address: string | null;
  status: string;
  tags: string[];
  group_id: string | null;
  onboarding_status: 'pending_approval' | 'approved' | 'rejected';
  onboarded_on: string | null;
  assigned_user_id: string | null;
  is_archived: boolean;
  priority: string;
  gst_frequency: string | null;
  billing_amount: number | null;
  billing_frequency: string | null;
  preferred_communication_channel: string;
  communication_notes: string | null;
  created_at: string;
  updated_at: string;
  compliance_profile: ComplianceProfile | null;
}

export interface ClientCredential {
  id: string;
  client_id: string;
  label: string;
  username: string | null;
  has_password: boolean;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface ComplianceEvent {
  id: string;
  firm_id: string;
  client_id: string;
  kind: string;
  title: string;
  period_label: string | null;
  due_date: string;
  status: string;
  filed_on: string | null;
  proof_document_id: string | null;
  govt_sync_status: string | null;
  govt_sync_message: string | null;
  last_synced_at: string | null;
  created_at: string;
  client_name: string | null;
}

export interface Task {
  id: string;
  firm_id: string;
  client_id: string | null;
  project_id: string | null;
  compliance_event_id: string | null;
  title: string;
  description: string | null;
  status: string;
  priority: string;
  tags: string[];
  assignee_id: string | null;
  assignee_ids: string[];
  start_date: string | null;
  due_date: string | null;
  checklist: Array<{ text: string; done: boolean }>;
  is_billable: boolean;
  billed_invoice_id: string | null;
  position: number;
  created_at: string;
  updated_at: string;
  client_name: string | null;
  project_name: string | null;
}

export interface Document {
  id: string;
  firm_id: string;
  client_id: string;
  filename: string;
  storage_path: string;
  mime_type: string | null;
  size: number | null;
  doc_class: string | null;
  ai_summary: string | null;
  extracted_fields: Record<string, unknown> | null;
  ai_analyzed_at: string | null;
  uploaded_by: string | null;
  last_edited_by: string | null;
  last_edited_at: string | null;
  created_at: string;
}

export interface Invoice {
  id: string;
  firm_id: string;
  client_id: string;
  number: string;
  line_items: Array<{ description: string; quantity: number; rate: number; amount: number }>;
  subtotal: number;
  gst_amount: number;
  total: number;
  status: string;
  issued_on: string | null;
  due_on: string | null;
  paid_on: string | null;
  adjustment_amount: number;
  adjustment_type: 'pre_payment_discount' | 'cash_discount' | 'write_off' | null;
  adjustment_reason: string | null;
  adjustment_at: string | null;
  created_at: string;
  client_name: string | null;
}

export interface Note {
  id: string;
  firm_id: string;
  client_id: string;
  body: string;
  created_by: string | null;
  created_at: string;
}

export interface TimelineEntry {
  id: string;
  firm_id: string;
  client_id: string;
  entry_type: string;
  ref_id: string | null;
  summary: string;
  created_at: string;
}

export interface DashboardStats {
  active_clients: number;
  tasks_done_this_week: number;
  revenue_billed_this_month: number;
  documents_pending_review: number;
  filings_done_this_month: number;
  filings_total_this_month: number;
  unpaid_invoices_amount: number;
  unpaid_invoices_count: number;
  total_billed: number;
  total_collected: number;
  filings_by_type: Record<string, { total: number; filed: number; pending: number }>;
}

export interface DashboardResponse {
  stats: DashboardStats;
  deadlines_today: ComplianceEvent[];
  overdue_deadlines: ComplianceEvent[];
  upcoming_deadlines: ComplianceEvent[];
  at_risk_clients: Array<{ client_id: string; client_name: string; pending_count: number }>;
  overdue_tasks_count: number;
  oldest_pending_task: Task | null;
  ai_brief: {
    headline: string;
    focus_items: string[];
    risks: string[];
    suggestions: string[];
  } | null;
}

export interface AuditLogEntry {
  id: string;
  action: string;
  target_type: string;
  target_id: string | null;
  detail: Record<string, unknown> | null;
  created_at: string;
  actor_user_id: string;
}

// ── GST Filing Hub ────────────────────────────────────────────────────────────

export type GSTFilingStatus =
  | 'pending_data'
  | 'data_requested'
  | 'data_received'
  | 'data_verified'
  | 'filing_in_progress'
  | 'filed';

export interface GSTFilingCycle {
  id: string;
  firm_id: string;
  client_id: string;
  client_name: string | null;
  client_mobile: string | null;
  client_priority: string;
  period: string;
  frequency: string;
  return_type: string | null;
  status: GSTFilingStatus;
  doc_status: string;
  docs_received_count: number;
  docs_required_count: number;
  doc_notes: string | null;
  reminder_count: number;
  last_reminder_at: string | null;
  assigned_to: string | null;
  portal_opened_at: string | null;
  filed_at: string | null;
  acknowledgement_number: string | null;
  last_synced_at: string | null;
  last_sync_status: 'ok' | 'error' | 'not_configured' | null;
  last_sync_error: string | null;
  created_at: string;
  updated_at: string;
  // Populated on just-filed responses
  auto_invoice_id: string | null;
  auto_invoice_number: string | null;
  auto_invoice_total: number | null;
}

export interface FilingSummary {
  total: number;
  pending_data: number;
  data_requested: number;
  data_received: number;
  data_verified: number;
  filing_in_progress: number;
  filed: number;
}

export interface ConsolidatedSummary {
  period: string;
  frequency: string;
  total: number;
  pending_data: number;
  data_requested: number;
  data_received: number;
  data_verified: number;
  filing_in_progress: number;
  filed: number;
}

// ── Recurring Billing ─────────────────────────────────────────────────────────

export interface RecurringBilling {
  id: string;
  firm_id: string;
  client_id: string;
  client_name: string | null;
  service_name: string;
  amount: number;
  frequency: string;
  next_billing_date: string;
  last_billed_date: string | null;
  last_invoice_date: string | null;
  invoice_auto_enabled: boolean;
  is_active: boolean;
  created_at: string;
}

// ── Communication & Reminders ──────────────────────────────────────────────────

export interface CommunicationLog {
  id: string;
  firm_id: string;
  cycle_id: string;
  client_id: string;
  channel: string;
  message_body: string;
  sent_at: string;
  sent_by: string | null;
  response_received: boolean;
  response_date: string | null;
  response_content: string | null;
  is_escalated: boolean;
  created_at: string;
  updated_at: string;
}

export interface ReminderTemplate {
  id: string;
  firm_id: string;
  name: string;
  channel: string;
  body_template: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface CycleDocumentLink {
  id: string;
  firm_id: string;
  cycle_id: string;
  document_id: string;
  is_relevant: boolean;
  notes: string | null;
  uploaded_at: string;
  created_at: string;
}

export interface DocumentChecklistItem {
  id: string;
  firm_id: string;
  client_id: string;
  doc_type: string;
  label: string;
  service_type: string | null;
  frequency: string | null;
  required: boolean;
  is_custom: boolean;
  status: 'pending' | 'received' | 'reminded' | 'not_applicable';
  period: string | null;
  notes: string | null;
  received_date: string | null;
  document_id: string | null;
  last_reminded_at: string | null;
  created_at: string;
  updated_at: string;
  client_name: string | null;
  client_email: string | null;
}
