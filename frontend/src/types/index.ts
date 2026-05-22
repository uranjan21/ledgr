export interface Firm {
  id: string;
  name: string;
  ca_name: string;
  membership_no: string | null;
  gstin: string | null;
  address: string | null;
  logo_url: string | null;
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
  address: string | null;
  status: string;
  tags: string[];
  onboarded_on: string | null;
  assigned_user_id: string | null;
  is_archived: boolean;
  created_at: string;
  updated_at: string;
  compliance_profile: ComplianceProfile | null;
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
}

export interface DashboardResponse {
  stats: DashboardStats;
  deadlines_today: ComplianceEvent[];
  overdue_deadlines: ComplianceEvent[];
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
