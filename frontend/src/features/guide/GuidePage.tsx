import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  LayoutDashboard, Users, Calendar, CheckSquare, FileText,
  Receipt, Shield, MessageSquare, Settings, Sparkles, Mail,
  ChevronRight, ExternalLink, BookOpen, Search,
  GripVertical, Lock, Bell, Table, BarChart3,
  Brain, UserCheck, IndianRupee, ArrowRight,
  CheckCircle2, AlertTriangle, Banknote, Repeat, Send,
} from 'lucide-react';

// ── Types ─────────────────────────────────────────────────────────────────────
interface Section {
  id: string;
  icon: React.ElementType;
  title: string;
  badge?: string;
  badgeColor?: string;
}

interface Step {
  num: number;
  title: string;
  desc: string;
}

interface TipBlock {
  type: 'tip' | 'warning' | 'info';
  text: string;
}

// ── Data ──────────────────────────────────────────────────────────────────────
const SECTIONS: Section[] = [
  { id: 'overview',      icon: BookOpen,        title: 'Overview' },
  { id: 'dashboard',     icon: LayoutDashboard, title: 'Dashboard' },
  { id: 'clients',       icon: Users,           title: 'Clients' },
  { id: 'compliance',    icon: Calendar,        title: 'Compliance' },
  { id: 'tasks',         icon: CheckSquare,     title: 'Tasks',         badge: 'Drag & Drop', badgeColor: 'bg-blue-100 text-blue-700' },
  { id: 'documents',     icon: FileText,        title: 'Documents',     badge: 'AI + Tracker', badgeColor: 'bg-primary/10 text-primary' },
  { id: 'billing',       icon: Receipt,         title: 'Billing',       badge: 'Recurring', badgeColor: 'bg-blue-100 text-blue-700' },
  { id: 'filing',        icon: BarChart3,       title: 'Filing Hub',    badge: 'New', badgeColor: 'bg-green-100 text-green-700' },
  { id: 'messages',      icon: Mail,            title: 'Client Messages', badge: 'AI', badgeColor: 'bg-primary/10 text-primary' },
  { id: 'assistant',     icon: Sparkles,        title: 'AI Assistant',  badge: 'AI', badgeColor: 'bg-primary/10 text-primary' },
  { id: 'admin',         icon: Shield,          title: 'Admin Panel',   badge: 'Owner only', badgeColor: 'bg-amber-100 text-amber-700' },
  { id: 'settings',      icon: Settings,        title: 'Settings' },
  { id: 'roles',         icon: UserCheck,       title: 'Roles & Permissions' },
];

// ── Sub-components ─────────────────────────────────────────────────────────────
function Tip({ type, text }: TipBlock) {
  const styles = {
    tip:     { bg: 'bg-green-50 border-green-200 text-green-800', icon: <CheckCircle2 className="h-4 w-4 text-green-600 shrink-0 mt-0.5" /> },
    warning: { bg: 'bg-amber-50 border-amber-200 text-amber-800',  icon: <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" /> },
    info:    { bg: 'bg-blue-50 border-blue-200 text-blue-800',     icon: <Sparkles className="h-4 w-4 text-blue-600 shrink-0 mt-0.5" /> },
  }[type];
  return (
    <div className={`flex items-start gap-2 rounded-xl border px-3 py-2.5 text-sm ${styles.bg}`}>
      {styles.icon} <span>{text}</span>
    </div>
  );
}

function Steps({ steps }: { steps: Step[] }) {
  return (
    <div className="space-y-3">
      {steps.map((s) => (
        <div key={s.num} className="flex items-start gap-3">
          <div className="h-6 w-6 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-xs font-bold shrink-0 mt-0.5">
            {s.num}
          </div>
          <div>
            <p className="text-sm font-semibold">{s.title}</p>
            <p className="text-sm text-muted-foreground">{s.desc}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

function SectionHeading({ icon: Icon, title, link, linkLabel }: { icon: React.ElementType; title: string; link?: string; linkLabel?: string }) {
  return (
    <div className="flex items-center justify-between mb-5">
      <div className="flex items-center gap-3">
        <div className="h-9 w-9 rounded-xl bg-primary/10 flex items-center justify-center">
          <Icon className="h-5 w-5 text-primary" />
        </div>
        <h2 className="text-xl font-bold">{title}</h2>
      </div>
      {link && (
        <Link to={link} className="flex items-center gap-1 text-sm text-primary hover:underline">
          {linkLabel ?? 'Open'} <ExternalLink className="h-3.5 w-3.5" />
        </Link>
      )}
    </div>
  );
}

// ── Section content ───────────────────────────────────────────────────────────
function OverviewSection() {
  return (
    <div className="space-y-6">
      <SectionHeading icon={BookOpen} title="Welcome to Ledgr" />
      <p className="text-muted-foreground leading-relaxed">
        Ledgr is a practice management workspace built exclusively for Chartered Accountants in India.
        It brings together your clients, compliance deadlines, documents, tasks, and billing into one
        place — and layers AI on top so the repetitive parts run themselves.
      </p>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {[
          { icon: Users,         title: 'Client Records',      desc: 'Permanent profiles with full history' },
          { icon: Calendar,      title: 'Compliance Calendar', desc: 'Auto-generated GST, TDS, ITR, ROC deadlines' },
          { icon: CheckSquare,   title: 'Task Board',          desc: 'Kanban + Table view with drag-and-drop' },
          { icon: FileText,      title: 'Document Database',   desc: 'AI classifies and extracts data from any file' },
          { icon: Receipt,       title: 'Billing',             desc: 'Invoices with formatted digital receipts' },
          { icon: Sparkles,      title: 'AI Assistant',        desc: 'Grounded in your firm\'s real data + CA law' },
        ].map(({ icon: Icon, title, desc }) => (
          <div key={title} className="flex items-start gap-3 rounded-xl border border-border p-3">
            <div className="h-8 w-8 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
              <Icon className="h-4 w-4 text-primary" />
            </div>
            <div>
              <p className="text-sm font-semibold">{title}</p>
              <p className="text-xs text-muted-foreground">{desc}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="rounded-2xl bg-[#0c372e] p-5 space-y-3">
        <p className="text-[#e0c781] text-xs font-bold uppercase tracking-widest">Quick start</p>
        <p className="text-white font-semibold">New to Ledgr? Do these 4 things first:</p>
        <div className="space-y-2">
          {[
            'Go to Clients → Add Client and create your first client',
            'Go to Compliance → Generate Deadlines to populate the calendar',
            'Upload a document to the Documents page and click Analyze',
            'Open the AI Assistant (bottom-right button) and ask a question',
          ].map((step, i) => (
            <div key={i} className="flex items-start gap-2.5">
              <span className="h-5 w-5 rounded-full bg-[#e0c781] text-[#3a2c08] text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">{i + 1}</span>
              <p className="text-sm text-[#c5d3cd]">{step}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function DashboardSection() {
  return (
    <div className="space-y-6">
      <SectionHeading icon={LayoutDashboard} title="Dashboard" link="/" linkLabel="Go to Dashboard" />
      <p className="text-muted-foreground text-sm leading-relaxed">
        Your dashboard shows a different view depending on your role. It refreshes automatically and is the first screen you see after logging in.
      </p>
      <div className="space-y-4">
        {[
          {
            role: 'Owner / CA Admin',
            color: 'border-[#e0c781] bg-[#e0c781]/5',
            badge: 'bg-[#e0c781] text-[#3a2c08]',
            items: [
              'Firm-wide stats: active clients, tasks done this week, monthly revenue, docs pending review',
              'AI Daily Brief — 4–6 line summary of what to focus on today, generated on demand',
              'Today\'s compliance deadlines and a list of overdue filings',
              'At-risk clients chip (deadlines within 3 days with no progress)',
            ],
          },
          {
            role: 'Maintainer',
            color: 'border-blue-200 bg-blue-50/50',
            badge: 'bg-blue-100 text-blue-800',
            items: [
              'My open/done/overdue task counts',
              'AI focus line (one-liner from the daily brief)',
              'My assigned tasks list',
              'Firm-wide overdue filings',
            ],
          },
          {
            role: 'Staff / Employee',
            color: 'border-gray-200 bg-gray-50/50',
            badge: 'bg-gray-100 text-gray-700',
            items: [
              'Personal task counters: Open, Done, Overdue',
              'My Tasks list — only tasks assigned to me',
              'Filing deadlines due today (firm-wide)',
            ],
          },
        ].map(({ role, color, badge, items }) => (
          <div key={role} className={`rounded-xl border p-4 space-y-2 ${color}`}>
            <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${badge}`}>{role}</span>
            <ul className="space-y-1">
              {items.map((item) => (
                <li key={item} className="flex items-start gap-2 text-sm text-muted-foreground">
                  <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/50 mt-0.5 shrink-0" />
                  {item}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <Tip type="info" text="The AI Daily Brief is generated fresh each time you click it. It reads your actual deadlines and tasks from the database — it doesn't hallucinate." />
    </div>
  );
}

function ClientsSection() {
  return (
    <div className="space-y-6">
      <SectionHeading icon={Users} title="Clients" link="/clients" linkLabel="Go to Clients" />
      <p className="text-sm text-muted-foreground leading-relaxed">
        Each client gets a permanent record that builds history over time — every filing, task, document, invoice, and note is stored here and never lost.
      </p>
      <Steps steps={[
        { num: 1, title: 'Add a client', desc: 'Click "Add Client" → fill in name, type (Individual/Pvt Ltd/LLP/…), PAN, GSTIN, email, phone.' },
        { num: 2, title: 'Set their compliance profile', desc: 'Tick which obligations apply — GST, TDS, ITR type, ROC, audit. This drives auto-generated deadlines.' },
        { num: 3, title: 'Generate deadlines', desc: 'Go to Compliance → "Generate Deadlines" (or click the button per-client). The calendar fills in automatically.' },
        { num: 4, title: 'Use the 6 tabs', desc: 'Click any client to open: History · Deadlines · Tasks · Documents · Notes · Messages.' },
      ]} />
      <div className="rounded-xl border border-border overflow-hidden">
        <div className="px-4 py-2.5 bg-muted/60 text-xs font-semibold text-muted-foreground uppercase tracking-wide">Client detail tabs</div>
        {[
          { icon: Clock2, name: 'History', desc: 'Append-only timeline of every action (filings, tasks, documents, invoices, notes)' },
          { icon: Calendar, name: 'Deadlines', desc: 'All compliance events for this client with status chips and mark-as-filed button' },
          { icon: CheckSquare, name: 'Tasks', desc: 'All tasks linked to this client' },
          { icon: FileText, name: 'Documents', desc: 'All uploaded files with AI summaries' },
          { icon: NotepadText, name: 'Notes', desc: 'Running free-text notes, timestamped' },
          { icon: Mail, name: 'Messages', desc: 'Draft, review, and log client communications' },
        ].map(({ icon: Icon, name, desc }) => (
          <div key={name} className="flex items-start gap-3 px-4 py-2.5 border-t border-border hover:bg-accent/30 transition-colors">
            <Icon className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
            <div>
              <span className="text-sm font-semibold">{name}</span>
              <span className="text-sm text-muted-foreground"> — {desc}</span>
            </div>
          </div>
        ))}
      </div>
      <Tip type="tip" text="Tags on clients (e.g. 'priority', 'new', 'audit') are searchable. Use them to quickly filter large client lists." />
    </div>
  );
}

function ComplianceSection() {
  return (
    <div className="space-y-6">
      <SectionHeading icon={Calendar} title="Compliance Calendar" link="/compliance" linkLabel="Go to Compliance" />
      <p className="text-sm text-muted-foreground leading-relaxed">
        The deadline engine auto-generates every statutory filing date for the current financial year based on each client's compliance profile. No manual entry needed.
      </p>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
        {['GSTR-1 (11th)', 'GSTR-3B (20th)', 'TDS Payment (7th)', 'TDS Returns (Quarterly)', 'Advance Tax (4 dates)', 'ITR (31 Jul / 31 Oct)', 'Tax Audit (30 Sep)', 'ROC AOC-4 / MGT-7', 'LLP Form 11 / 8', 'GSTR-9 Annual'].map((r) => (
          <div key={r} className="text-xs bg-muted/60 rounded-lg px-2.5 py-1.5 text-muted-foreground font-medium">{r}</div>
        ))}
      </div>
      <Steps steps={[
        { num: 1, title: 'Generate deadlines', desc: 'Click "Generate Deadlines" at the top of the Compliance page. This runs for all clients at once.' },
        { num: 2, title: 'Switch views', desc: '"List" shows all events sortable by date/status. "Calendar" shows a month grid with colour-coded days.' },
        { num: 3, title: 'Filter by status', desc: 'Use the status dropdown: Upcoming / Due Today / Overdue / Filed.' },
        { num: 4, title: 'Mark as filed', desc: 'Click the ✓ checkmark on any event → it turns green and logs to the client timeline. You can attach a proof document.' },
        { num: 5, title: 'Edit a date', desc: 'Click any event title to edit the due date (useful when the government extends deadlines).' },
      ]} />
      <Tip type="warning" text="Due dates are indicative. The government frequently extends deadlines via notifications. Always verify against gst.gov.in, incometax.gov.in, and mca.gov.in before advising clients." />
    </div>
  );
}

function TasksSection() {
  return (
    <div className="space-y-6">
      <SectionHeading icon={CheckSquare} title="Tasks" link="/tasks" linkLabel="Go to Tasks" />
      <p className="text-sm text-muted-foreground leading-relaxed">
        A Notion-style task manager with three views. Tasks can be linked to clients, projects, and multiple team members.
      </p>
      <div className="space-y-3">
        {[
          { icon: GripVertical, title: 'Board (Kanban)', desc: 'Drag cards between columns: To Do → In Progress → Waiting on Client → Done. Drag the grip handle on the left of each card.' },
          { icon: Table, title: 'Table (List)', desc: 'All tasks in a sortable table. Click any row to open the detail panel. Good for a quick status sweep.' },
          { icon: AlertTriangle, title: 'Backlog', desc: 'All overdue tasks sorted by risk. Click "AI Catch-up Plan" to get a penalty-ranked prioritised order.' },
        ].map(({ icon: Icon, title, desc }) => (
          <div key={title} className="flex items-start gap-3 rounded-xl border border-border p-3">
            <div className="h-7 w-7 rounded-lg bg-primary/10 flex items-center justify-center shrink-0 mt-0.5">
              <Icon className="h-3.5 w-3.5 text-primary" />
            </div>
            <div>
              <p className="text-sm font-semibold">{title}</p>
              <p className="text-sm text-muted-foreground">{desc}</p>
            </div>
          </div>
        ))}
      </div>
      <div>
        <p className="text-sm font-semibold mb-2">Task properties (click any task to open its detail panel)</p>
        <div className="grid grid-cols-2 gap-1.5">
          {[
            ['Status', 'To Do / In Progress / Waiting on Client / Done'],
            ['Priority', 'Low / Medium / High / Urgent (colour-coded)'],
            ['Assignees', 'Multi-select — assign to multiple team members'],
            ['Project', 'Group tasks under a project for filtered views'],
            ['Tags', 'Comma-separated; searchable'],
            ['Checklist', 'Sub-tasks inside a task with checkboxes'],
            ['Due Date', 'Calendar date picker'],
            ['Billable', 'Flag for invoice generation'],
          ].map(([prop, desc]) => (
            <div key={prop} className="rounded-lg bg-muted/40 px-2.5 py-2">
              <p className="text-xs font-semibold">{prop}</p>
              <p className="text-xs text-muted-foreground">{desc}</p>
            </div>
          ))}
        </div>
      </div>
      <Tip type="tip" text="Assigned tasks show up in the assignee's Staff Dashboard under 'My Tasks'. They see only their own work — not the full firm backlog." />
    </div>
  );
}

function DocumentsSection() {
  return (
    <div className="space-y-6">
      <SectionHeading icon={FileText} title="Documents" link="/documents" linkLabel="Go to Documents" />
      <p className="text-sm text-muted-foreground leading-relaxed">
        The Documents page is a complete database of all files across all clients. Upload any format — PDF, image, Excel, Word, CSV, text. AI classifies and extracts structured data automatically.
      </p>
      <Steps steps={[
        { num: 1, title: 'Select a client from the dropdown', desc: 'The upload button is only active when a client is selected.' },
        { num: 2, title: 'Upload the file', desc: 'Drag-drop or click Upload. Supports PDF, PNG/JPG, XLSX, DOCX, CSV, TXT and more.' },
        { num: 3, title: 'AI auto-extracts on upload', desc: 'The AI classifies the document type and extracts key fields (GSTIN, amounts, dates, etc.) automatically.' },
        { num: 4, title: 'Click any row to open the detail panel', desc: 'Shows: Preview → AI Summary → Extracted Data (toggle Table / JSON view).' },
        { num: 5, title: 'Edit extracted fields if needed', desc: 'Click Edit in the Extracted Data section to correct any AI mistakes. All roles can edit.' },
      ]} />
      <div className="rounded-xl border border-border overflow-hidden">
        <div className="px-4 py-2.5 bg-muted/60 text-xs font-semibold text-muted-foreground uppercase tracking-wide">Document types AI recognises</div>
        <div className="p-3 grid grid-cols-2 gap-1.5">
          {[
            ['GST Notice', 'Extracts GSTIN, notice type, reference no., reply deadline'],
            ['Form 16', 'Extracts PAN, TAN, gross salary, total TDS'],
            ['Invoice', 'Extracts vendor, GSTIN, amount, tax, date'],
            ['Bank Statement', 'Extracts account no. (last 4), period, balances'],
            ['ITR Acknowledgement', 'Extracts PAN, AY, return type, filing date'],
            ['Financial Statement', 'Extracts turnover, profit, key ratios'],
            ['PAN Card', 'Extracts PAN number, name, DOB'],
            ['TDS Certificate', 'Extracts deductor TAN, deductee PAN, amounts'],
          ].map(([type, fields]) => (
            <div key={type} className="rounded-lg bg-muted/40 px-2.5 py-2">
              <p className="text-xs font-semibold">{type}</p>
              <p className="text-[10px] text-muted-foreground leading-tight">{fields}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-3">
        <p className="text-sm font-semibold flex items-center gap-2">
          <Brain className="h-4 w-4 text-primary" />
          Multi-Document Consolidated Analysis
        </p>
        <p className="text-sm text-muted-foreground">Select multiple documents using the checkboxes, then click "Analyze Together".</p>
        <Steps steps={[
          { num: 1, title: 'Select documents', desc: 'Tick the checkboxes on multiple rows. A floating toolbar appears at the bottom.' },
          { num: 2, title: 'Click "Analyze Together"', desc: 'The analysis workspace opens on the right.' },
          { num: 3, title: 'Type your purpose', desc: 'E.g. "File GSTR-3B for April 2026" — this helps the AI focus its analysis.' },
          { num: 4, title: 'Generate Report', desc: 'The AI reads all documents together and returns: Summary · Consolidated Table · Checklist (available/missing fields) · Action Items · Warnings.' },
        ]} />
      </div>
      <div className="rounded-xl border border-border p-4 space-y-2">
        <p className="text-sm font-semibold flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-emerald-500" /> Collection Tracker <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-green-100 text-green-700 font-bold">NEW</span></p>
        <p className="text-xs text-muted-foreground leading-relaxed">
          Track which documents have been received from each client and which are still pending. Switch to the "Collection Tracker" tab on the Documents page.
        </p>
        <Steps steps={[
          { num: 1, title: 'Generate Checklist', desc: 'Click "Generate Checklist" to create a standard document requirement list for all active clients (Form 16, Bank Statement, PAN, etc.).' },
          { num: 2, title: 'Track status per client', desc: 'Each document shows Pending, Received, Reminded, or N/A. Click the status dropdown to update.' },
          { num: 3, title: 'Use Matrix View', desc: 'Switch to Matrix view for a bird\'s-eye overview — clients as rows, document types as columns. Click any icon to cycle its status.' },
          { num: 4, title: 'Bulk Remind', desc: 'Click "Bulk Remind" to send reminders to all clients with pending documents at once.' },
        ]} />
      </div>
      <Tip type="warning" text="AI-extracted data is advisory. Always verify figures against original documents before filing returns or advising clients." />
    </div>
  );
}

function BillingSection() {
  return (
    <div className="space-y-6">
      <SectionHeading icon={Receipt} title="Billing & Invoices" link="/billing" linkLabel="Go to Billing" />
      <p className="text-sm text-muted-foreground leading-relaxed">
        Create invoices, track payment status, and export a formatted digital receipt that looks like a real CA invoice — not a plain text document.
      </p>
      <Steps steps={[
        { num: 1, title: 'Create an invoice', desc: 'Click "New Invoice" → select client → add description, quantity, rate. GST % is calculated automatically.' },
        { num: 2, title: 'Review the total', desc: 'Subtotal, CGST (9%), SGST (9%) and grand total are shown live as you type.' },
        { num: 3, title: 'Save as Draft', desc: 'Draft invoices are saved but not sent. Review before changing status to Sent.' },
        { num: 4, title: 'Print / Save as PDF', desc: 'Open an invoice → click Print / Save PDF. The browser opens a formatted receipt ready to save or print.' },
        { num: 5, title: 'Mark as Paid', desc: 'Change status to Paid and enter the payment date. The Admin payment tracker updates automatically.' },
      ]} />
      <div className="rounded-xl border border-border p-4 space-y-2">
        <p className="text-sm font-semibold">Invoice receipt includes</p>
        <div className="grid grid-cols-2 gap-1 text-xs text-muted-foreground">
          {['Firm name, CA name, ICAI membership no.', 'Firm GSTIN + address', 'Client name + GSTIN', 'Invoice number + issue/due dates', 'Line items table', 'Subtotal, CGST 9%, SGST 9%, Total', 'Paid badge with payment date', 'Ledgr branding + legal note'].map(f => (
            <div key={f} className="flex items-center gap-1.5"><CheckCircle2 className="h-3 w-3 text-success shrink-0" />{f}</div>
          ))}
        </div>
      </div>
      <div className="rounded-xl border border-border p-4 space-y-2">
        <p className="text-sm font-semibold flex items-center gap-2"><Repeat className="h-4 w-4 text-blue-500" /> Recurring Billing</p>
        <p className="text-xs text-muted-foreground leading-relaxed">
          Set up automatic recurring charges for clients on monthly, quarterly, or annual billing cycles. When a billing is due, generate an invoice with one click. Pause or resume any time.
        </p>
      </div>
      <Tip type="tip" text="Set your firm's GSTIN and address in Settings → Firm Profile. These appear on every invoice automatically." />
    </div>
  );
}

function FilingHubSection() {
  return (
    <div className="space-y-6">
      <SectionHeading icon={BarChart3} title="GST Filing Hub" link="/filing" linkLabel="Go to Filing Hub" />
      <p className="text-sm text-muted-foreground leading-relaxed">
        The Filing Hub is your central command for GST filing cycles. Track document collection, filing status, send bulk reminders, and monitor escalations — all in one place.
      </p>
      <Steps steps={[
        { num: 1, title: 'Generate Cycles', desc: 'Click "Generate Cycles" to create filing entries for all GST clients for the current period. Cycles are created per client per frequency (monthly/quarterly/annual).' },
        { num: 2, title: 'Track Document Status', desc: 'For each client, mark documents as Not Received, Received, or Verified. Click the doc status to change it.' },
        { num: 3, title: 'Advance Filing Status', desc: 'Click the status badge to change it: Pending Data → Data Requested → Data Received → Data Verified → Filing in Progress → Filed.' },
        { num: 4, title: 'Send Bulk Reminders', desc: 'Select multiple clients with checkboxes, then click "Bulk Reminder" to send WhatsApp or email reminders to all of them at once.' },
        { num: 5, title: 'Monitor Escalations', desc: 'Clients with 2+ reminders without response are flagged for escalation. The reminder count shows in the Reminders column with a warning icon.' },
      ]} />
      <div className="rounded-xl border border-border p-4 space-y-2">
        <p className="text-sm font-semibold flex items-center gap-2"><Send className="h-4 w-4 text-green-500" /> Communication Tracking</p>
        <div className="grid grid-cols-2 gap-1 text-xs text-muted-foreground">
          {[
            'WhatsApp and Email channels',
            'Message history per filing cycle',
            'Response tracking & timestamps',
            'Auto-escalation after 2 reminders',
            'Reminder templates (customizable)',
            'Bulk messaging to all selected clients',
          ].map(f => (
            <div key={f} className="flex items-center gap-1.5"><CheckCircle2 className="h-3 w-3 text-success shrink-0" />{f}</div>
          ))}
        </div>
      </div>
      <Tip type="info" text="The Filing Hub tracks documents linked to each filing cycle. Upload documents from the Documents page and they auto-link to the relevant cycle." />
      <Tip type="tip" text="Use the priority filter to focus on high-priority clients first. Clients with overdue documents are highlighted automatically." />
    </div>
  );
}

function MessagesSection() {
  return (
    <div className="space-y-6">
      <SectionHeading icon={Mail} title="Client Messages" />
      <p className="text-sm text-muted-foreground leading-relaxed">
        Draft, review, and log communications to clients. The AI writes the first draft — you review and send it via your own email / WhatsApp. Every sent message is logged in the client's timeline.
      </p>
      <Steps steps={[
        { num: 1, title: 'Open a client → Messages tab', desc: 'Found in the client detail page alongside History, Tasks, Documents, etc.' },
        { num: 2, title: 'Click "New Message"', desc: 'Choose channel (Email / WhatsApp / SMS) and message type.' },
        { num: 3, title: 'Add context for the AI', desc: 'E.g. "GSTR-3B for April filed, tax ₹12,400 paid" or "Invoice #003 ₹17,700 due 15 Jun".' },
        { num: 4, title: 'Click "AI Draft"', desc: 'The AI writes a professional message tailored to the channel and trigger. Review and edit.' },
        { num: 5, title: 'See the live preview', desc: 'WhatsApp shows a green bubble. Email shows blue with subject. SMS shows char count / 160.' },
        { num: 6, title: 'Save Draft → Send manually → Mark as Sent', desc: 'Ledgr logs the communication. The AI never sends automatically.' },
      ]} />
      <div className="grid grid-cols-2 gap-2">
        {[
          { trigger: 'Work Completed', desc: 'Tell the client their filing is done' },
          { trigger: 'Payment Reminder', desc: 'Chase an outstanding invoice' },
          { trigger: 'Document Request', desc: 'Ask for documents needed for filing' },
          { trigger: 'Custom', desc: 'Write your own message with AI help' },
        ].map(({ trigger, desc }) => (
          <div key={trigger} className="rounded-xl border border-border p-3">
            <p className="text-sm font-semibold">{trigger}</p>
            <p className="text-xs text-muted-foreground">{desc}</p>
          </div>
        ))}
      </div>
      <Tip type="warning" text="Ledgr never sends messages automatically. It only drafts them. You must copy-paste to WhatsApp or send via your email client, then click 'Mark Sent' to log it." />
    </div>
  );
}

function AssistantSection() {
  return (
    <div className="space-y-6">
      <SectionHeading icon={Sparkles} title="AI Assistant" />
      <p className="text-sm text-muted-foreground leading-relaxed">
        The AI Assistant is grounded in your firm's real data — it queries your actual clients, deadlines, and tasks before answering. It also knows Indian CA law and can answer compliance FAQs.
      </p>
      <div>
        <p className="text-sm font-semibold mb-2">How to open it</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm text-muted-foreground">
          <div className="rounded-xl border border-border p-2.5 flex items-center gap-2">
            <MessageSquare className="h-4 w-4 text-primary shrink-0" />
            <span>Click the dark green circle button at the bottom-right of any page</span>
          </div>
          <div className="rounded-xl border border-border p-2.5 flex items-center gap-2">
            <MessageSquare className="h-4 w-4 text-primary shrink-0" />
            <span>Click "AI Assistant" in the sidebar bottom section</span>
          </div>
        </div>
      </div>

      <div>
        <p className="text-sm font-semibold mb-2">Try asking these questions</p>
        <div className="space-y-1.5">
          {[
            'Which clients have GST due in the next 7 days?',
            'Summarize everything pending for Sharma Traders',
            'What is the late fee for GSTR-3B under GST Act?',
            'What is Section 234E of Income Tax Act?',
            'Draft a reminder for clients who haven\'t sent documents',
            'What\'s my backlog risk this week?',
            'Which clients have outstanding invoices?',
            'What are the TDS deduction limits under Section 194C?',
          ].map((q) => (
            <div key={q} className="flex items-center gap-2 text-sm bg-muted/40 rounded-lg px-3 py-2 text-muted-foreground">
              <ChevronRight className="h-3.5 w-3.5 shrink-0" /> {q}
            </div>
          ))}
        </div>
      </div>

      <div>
        <p className="text-sm font-semibold mb-2">Resizing the panel</p>
        <p className="text-sm text-muted-foreground">Drag the thin left edge of the assistant panel to resize it from 320px to 720px. Width is saved automatically.</p>
      </div>

      <div>
        <p className="text-sm font-semibold mb-2">Upload a document from chat</p>
        <p className="text-sm text-muted-foreground">Click the paperclip icon in the chat footer to upload a file. The AI will suggest which client it belongs to. Then go to Documents to assign and analyze it properly.</p>
      </div>

      <Tip type="info" text="The AI copilot is read-only — it never creates, deletes, or modifies data from the chat window. All writes require you to confirm in the main UI." />
      <Tip type="warning" text="Always verify statutory rates, dates, and legal advice against official CBDT / GST / MCA portals before filing or advising clients. AI responses are advisory." />
    </div>
  );
}

function AdminSection() {
  return (
    <div className="space-y-6">
      <SectionHeading icon={Shield} title="Admin Panel" link="/admin" linkLabel="Go to Admin" />
      <p className="text-sm text-muted-foreground leading-relaxed">
        Accessible only to <strong>Owners</strong>. Manage your team, track employee performance, and get a real-time view of outstanding payments across all clients.
      </p>
      <div className="space-y-4">
        <div>
          <p className="text-sm font-semibold mb-2 flex items-center gap-2"><Users className="h-4 w-4" /> Team Management</p>
          <Steps steps={[
            { num: 1, title: 'Add a team member', desc: 'Click "Add Member" → enter name, email, password, role (Staff / Maintainer / Owner).' },
            { num: 2, title: 'Edit role or name', desc: 'Click the pencil icon on any team member card.' },
            { num: 3, title: 'View employee profile', desc: 'Click any card to open /admin/staff/:id — shows tasks done, tasks pending, and firm activity history.' },
            { num: 4, title: 'Remove a member', desc: 'Click the trash icon → confirm. Their data (tasks, documents) is preserved but they lose login access.' },
          ]} />
        </div>
        <div>
          <p className="text-sm font-semibold mb-2 flex items-center gap-2"><Banknote className="h-4 w-4" /> Salary Management</p>
          <p className="text-sm text-muted-foreground">The Salary tab lets you add salary records per employee per month. Track gross salary, deductions, net pay, and payment status (Pending / Paid / On Hold). Use the dropdown menu on each record to change status. Filter by month or status, and search by employee name.</p>
        </div>
        <div>
          <p className="text-sm font-semibold mb-2 flex items-center gap-2"><IndianRupee className="h-4 w-4" /> Payment Tracker</p>
          <p className="text-sm text-muted-foreground">The Payments tab shows every client with: total billed, total collected, outstanding amount, and collection rate (progress bar). Sorted by highest outstanding first.</p>
        </div>
      </div>
      <Tip type="tip" text="From Settings → Team, clicking any team member row (owner only) takes you to their employee profile — same as Admin → Team." />
    </div>
  );
}

function SettingsSection() {
  return (
    <div className="space-y-6">
      <SectionHeading icon={Settings} title="Settings" link="/settings" linkLabel="Go to Settings" />
      <div className="space-y-4">
        {[
          {
            tab: 'Firm Profile',
            items: ['Firm name, CA name, ICAI membership number', 'GSTIN (appears on all invoices)', 'Office address', 'These details print on every invoice receipt'],
          },
          {
            tab: 'Team',
            items: ['See all team members with colour-coded role badges', 'Owners can click any row to open the employee profile', '"Manage in Admin →" link takes you to full team management'],
          },
          {
            tab: 'Data Management',
            items: ['Select a client → Export Data (downloads JSON with all records)', 'Archive client (soft-delete — hidden from active views, recoverable)', 'Permanently Delete — two-step: type client name + confirm modal. Cascades all records, writes AuditLog.'],
          },
          {
            tab: 'Audit Log',
            items: ['Owner-only. Shows every destructive action (archive/delete) with actor, timestamp, and detail.'],
          },
        ].map(({ tab, items }) => (
          <div key={tab}>
            <p className="text-sm font-semibold mb-1.5">{tab} tab</p>
            <ul className="space-y-1">
              {items.map((item) => (
                <li key={item} className="flex items-start gap-2 text-sm text-muted-foreground">
                  <ChevronRight className="h-3.5 w-3.5 shrink-0 mt-0.5" /> {item}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <Tip type="warning" text="Permanent deletion is irreversible. Always use Export Data first to download a JSON backup of the client's records." />
    </div>
  );
}

function RolesSection() {
  return (
    <div className="space-y-6">
      <SectionHeading icon={UserCheck} title="Roles & Permissions" />
      <p className="text-sm text-muted-foreground leading-relaxed">
        Ledgr has a 3-tier role hierarchy. Your role is set by the firm Owner and shown in the header and sidebar.
      </p>
      <div className="space-y-3">
        {[
          {
            role: 'Owner',
            color: 'bg-[#e0c781] text-[#3a2c08]',
            border: 'border-[#e0c781]/40',
            can: [
              'All pages and features',
              'Admin panel (team management, payment tracker)',
              'Hard-delete clients with two-step confirmation',
              'View audit log',
              'Assign roles to team members',
            ],
            cannot: [],
          },
          {
            role: 'Maintainer',
            color: 'bg-blue-100 text-blue-800',
            border: 'border-blue-200',
            can: [
              'All client, compliance, task, document and billing pages',
              'Delete documents (not just view)',
              'Firm-wide backlog view on dashboard',
            ],
            cannot: [
              'Admin panel',
              'Hard-delete clients',
              'Audit log',
            ],
          },
          {
            role: 'Staff',
            color: 'bg-gray-100 text-gray-700',
            border: 'border-gray-200',
            can: [
              'View all clients, compliance, documents, billing',
              'Create and update tasks',
              'Edit AI-extracted document fields',
              'Staff-only dashboard (own tasks only)',
            ],
            cannot: [
              'Delete documents',
              'Admin panel',
              'Hard-delete clients',
              'Audit log',
            ],
          },
        ].map(({ role, color, border, can, cannot }) => (
          <div key={role} className={`rounded-xl border p-4 space-y-3 ${border}`}>
            <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${color}`}>{role}</span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {can.length > 0 && (
                <div>
                  <p className="text-xs font-semibold text-success mb-1">Can do</p>
                  <ul className="space-y-0.5">
                    {can.map((c) => <li key={c} className="flex items-start gap-1.5 text-xs text-muted-foreground"><CheckCircle2 className="h-3 w-3 text-success shrink-0 mt-0.5" />{c}</li>)}
                  </ul>
                </div>
              )}
              {cannot.length > 0 && (
                <div>
                  <p className="text-xs font-semibold text-destructive mb-1">Cannot do</p>
                  <ul className="space-y-0.5">
                    {cannot.map((c) => <li key={c} className="flex items-start gap-1.5 text-xs text-muted-foreground"><Lock className="h-3 w-3 text-destructive shrink-0 mt-0.5" />{c}</li>)}
                  </ul>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
      <Tip type="tip" text="Only the firm Owner can change roles. Go to Admin → Team → edit a member to reassign their role." />
    </div>
  );
}

// Placeholder imports for icons used but not imported above
const Clock2 = Clock2Placeholder;
const NotepadText = NotepadTextPlaceholder;
function Clock2Placeholder({ className }: { className?: string }) { return <CheckSquare className={className} />; }
function NotepadTextPlaceholder({ className }: { className?: string }) { return <FileText className={className} />; }

// ── Main page ─────────────────────────────────────────────────────────────────
export function GuidePage() {
  const [active, setActive] = useState('overview');
  const [search, setSearch] = useState('');

  const filtered = SECTIONS.filter(s =>
    !search || s.title.toLowerCase().includes(search.toLowerCase())
  );

  const CONTENT: Record<string, React.ReactNode> = {
    overview:   <OverviewSection />,
    dashboard:  <DashboardSection />,
    clients:    <ClientsSection />,
    compliance: <ComplianceSection />,
    tasks:      <TasksSection />,
    documents:  <DocumentsSection />,
    billing:    <BillingSection />,
    filing:     <FilingHubSection />,
    messages:   <MessagesSection />,
    assistant:  <AssistantSection />,
    admin:      <AdminSection />,
    settings:   <SettingsSection />,
    roles:      <RolesSection />,
  };

  return (
    <div className="flex h-full">
      {/* ── Left nav ── */}
      <aside className="w-56 shrink-0 border-r border-border bg-card/50 flex flex-col hidden md:flex">
        <div className="p-4 border-b border-border">
          <div className="flex items-center gap-2 mb-3">
            <BookOpen className="h-4 w-4 text-primary" />
            <span className="font-semibold text-sm">User Guide</span>
          </div>
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
            <input
              type="text"
              placeholder="Search…"
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="w-full h-7 pl-7 pr-2 text-xs rounded-lg border border-border bg-background text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-1 focus:ring-ring"
            />
          </div>
        </div>
        <nav className="flex-1 overflow-y-auto p-2 space-y-0.5">
          {filtered.map(({ id, icon: Icon, title, badge, badgeColor }) => (
            <button
              key={id}
              onClick={() => { setActive(id); setSearch(''); }}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-left text-sm transition-colors ${
                active === id
                  ? 'bg-primary text-primary-foreground font-semibold'
                  : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="flex-1 truncate">{title}</span>
              {badge && active !== id && (
                <span className={`text-[9px] font-bold px-1 py-0.5 rounded ${badgeColor}`}>{badge}</span>
              )}
            </button>
          ))}
        </nav>
        <div className="p-3 border-t border-border">
          <Link to="/support" className="flex items-center gap-2 text-xs text-muted-foreground hover:text-primary transition-colors">
            <Bell className="h-3.5 w-3.5" /> Raise a support ticket
          </Link>
        </div>
      </aside>

      {/* ── Content ── */}
      <main className="flex-1 overflow-y-auto">
        <div className="max-w-2xl mx-auto px-6 py-8">
          {/* Mobile section selector */}
          <div className="md:hidden mb-6">
            <select
              value={active}
              onChange={e => setActive(e.target.value)}
              className="w-full h-9 px-3 rounded-xl border border-border bg-card text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
            >
              {SECTIONS.map(s => <option key={s.id} value={s.id}>{s.title}</option>)}
            </select>
          </div>

          {CONTENT[active] ?? <p className="text-muted-foreground">Select a section from the menu.</p>}

          {/* Bottom navigation */}
          <div className="flex items-center justify-between mt-10 pt-6 border-t border-border">
            {(() => {
              const idx = SECTIONS.findIndex(s => s.id === active);
              const prev = SECTIONS[idx - 1];
              const next = SECTIONS[idx + 1];
              return (
                <>
                  {prev ? (
                    <button onClick={() => setActive(prev.id)} className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors">
                      ← {prev.title}
                    </button>
                  ) : <div />}
                  {next ? (
                    <button onClick={() => setActive(next.id)} className="flex items-center gap-1.5 text-sm text-primary hover:underline">
                      {next.title} <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  ) : (
                    <Link to="/support" className="flex items-center gap-1.5 text-sm text-primary hover:underline">
                      Get help <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  )}
                </>
              );
            })()}
          </div>
        </div>
      </main>
    </div>
  );
}
