# Ledgr Features

A catalogue of what the application does. Keep it current when features land —
the README links here for the full list.

> **Two sections below are switched off in this release:** the AI capabilities
> (§2) and government portal sync. They are built, presented in the app as
> "coming soon", and listed with the remaining work in
> [DEVELOPMENT_LOG.md](DEVELOPMENT_LOG.md). Email and SMS delivery is not
> implemented and not planned — WhatsApp is the delivery channel. Nothing else
> on this page depends on any of them.

## 1. Core Modules

| Module | Description |
| :--- | :--- |
| **Dashboard** | Role-specific daily view. Owners and Maintainers see firm-wide stats; Staff see only their assigned tasks, with firm financials withheld by the API as well as the UI. |
| **Clients** | Permanent client records including PAN/GSTIN/CIN, compliance profile, and history timeline. |
| **Compliance** | Auto-generated deadline calendar for GST, TDS, ITR, ROC with both list and calendar views. |
| **Tasks** | Notion-style Kanban board and Table view, supporting drag-and-drop, multi-assignee, projects, and tags. |
| **Documents** | Per-client workspace with a required-document checklist and uploaded files; received files auto-tick the onboarding checklist. AI classification and field extraction is part of §2 and currently off. |
| **WhatsApp** | Inbound documents land in a "to review" state (accept/reject with auto-reply). Includes by-client and global views, with per-firm Cloud API connection setup. |
| **Billing** | Invoice creation, editing, and deletion with formatted digital receipts (PDF-ready). Features By-Client collections tracker, WhatsApp send + UPI link, and payment tracking. |
| **Admin** | Team management (add/edit/delete members, assign roles), employee profiles, payment tracker, and firm-wide Activity Log (audit trail). Owner-only. |
| **Reports** | Firm-wide analytics: compliance-by-type breakdown, client status/priority/type distribution, task pipeline, billing/collections, and per-client health scores. |
| **Credential Manager** | Secure vault for client portal passwords (GST, MCA, Income Tax). Passwords are encrypted at rest using AES-128-CBC + HMAC (Fernet). |
| **Assistant** | Resizable chat panel with markdown rendering. Answers from a built-in Indian CA statutory FAQ and from deterministic queries over the firm's own data — no AI, no API key, no cost. The Claude copilot behind it, for anything neither covers, is part of §2 and currently off. |

## 2. AI Capabilities & Agents — switched off

**None of this is live in this release.** `AI_ENABLED=false`: every route below
answers 503 with a coming-soon message and the interface hides its controls. The
code is complete and its failure paths are tested, but it has never run against a
real API key, so no answer has ever been judged — and for a product that reads
GST notices, a confidently wrong figure is worse than no figure. The remaining
work, in order, is in [DEVELOPMENT_LOG.md](DEVELOPMENT_LOG.md).

| Agent / Feature | Purpose | Underlying Model |
| :--- | :--- | :--- |
| **Daily Brief** | Morning summary of deadlines, overdue items, and risks. | Claude Haiku |
| **Document Extraction** | Classifies document types, extracts structured fields, and auto-creates tasks for notices. | Claude Haiku → Sonnet |
| **DB Copilot** | Read-only tool-calling agent that answers questions about real firm data. | Claude Sonnet |
| **Backlog Planner** | Ranks overdue work by penalty-risk (₹/day) and estimates effort. | Claude Sonnet |
| **Message Drafter** | Drafts WhatsApp reminders for clients (requires CA review before sending). | Claude Sonnet |
| **Multi-Document Analysis** | Reads multiple selected documents to provide an executive summary, consolidated data table, cross-document insights, information checklist, prioritized action items, and warnings/red flags. Its endpoint exists; no screen in the app currently opens it. | Claude Sonnet |

### Client Management
- **Centralized Client Registry**: A unified hub to manage all clients and their details.
- **Role-Based Access Control (RBAC)**: Ensure client data is accessed only by authorized personnel with owner/staff isolation.
- **Client Archiving & GDPR Compliance**: "Right to be Forgotten" via soft-delete (`DELETE /clients/{id}`) to securely archive clients and lock their records, safeguarding PII while maintaining audit trails.
- **Dynamic Data Models**: Supports scalable data structures allowing customized inputs per client type.

## 3. Role-Based Access Control (RBAC)

The system features a 3-tier role system to ensure proper data access and security:

- **Owner**: Full access across all pages, Admin panel, hard-delete permissions, and salary management.
- **Maintainer**: Senior staff who can modify/delete documents, manage clients, and see the firm-wide backlog.
- **Staff**: Standard employee view restricted to their assigned tasks only — enforced in the API, not just the interface: the dashboard withholds firm money and client retainer fees are redacted on read. Can view documents and update extracted fields.

## 4. Client Communication System

- Composes messages triggered by events like Work Done, Payment Reminder,
  Document Request, or Custom actions.
- The CA writes or edits the message, then marks it "Sent".
- Provides a live preview of the message (e.g. green WhatsApp bubble, blue email).
- Logs every message in the client's historical timeline.

**Delivery:** WhatsApp only. The Email and SMS channels record and log a message
but **do not send it** — there is no mail or SMS provider in the backend, and
adding one is not planned. See [DEVELOPMENT_LOG.md](DEVELOPMENT_LOG.md) → Not
planned, which also covers the WhatsApp message-template work that a
reminder-by-WhatsApp flow needs.

Having the AI draft the first version is part of §2 and currently off.

## 5. Indian Compliance Deadline Engine

Auto-generates recurring statutory deadlines based on the client's compliance profile. Supports tracking for:
- **GST Returns**: GSTR-1, GSTR-3B, GSTR-9 Annual.
- **TDS**: TDS Payments and TDS Returns (24Q/26Q).
- **Income Tax**: Advance Tax, ITR (non-audit and audit), Tax Audit (3CA/3CB-3CD).
- **Corporate/LLP**: ROC AOC-4, ROC MGT-7, LLP Form 11, LLP Form 8.
- **Live Portal Sync**: A single pluggable adapter (`app/services/gsp/`) checks government-portal filing status across every kind — GST syncs onto its Filing Hub workflow (`GSTFilingCycle`) and mirrors onto the read-only calendar, while TDS/ITR/ROC/notices sync directly onto the calendar (`ComplianceEvent`), since they have no separate workflow table. No GSP/tax-API partner is finalized yet, so the default adapter deterministically reports "not configured" — swap in a real provider (e.g. Sandbox.co.in) at the single `get_adapter()` swap point without touching callers.

## 6. Security Features

- **Tenant Isolation**: Every API query is scoped to a `firm_id` via JWT, preventing cross-firm data access.
- **Role Enforcement**: Strict route-level enforcement for Owner > Maintainer > Staff.
- **Credential Protection**: Passwords are bcrypt-hashed. Client portal credentials (GST, MCA) are stored in a secure vault using Fernet (AES-128-CBC + HMAC) encryption. DSC PINs, bank credentials, and card numbers are **never stored**.
- **Audit Trails**: Destructive actions require two-step verification (typing the client name + modal confirm) and are logged in the AuditLog.

---

*(End of features list)*
