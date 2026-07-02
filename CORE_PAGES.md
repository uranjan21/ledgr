# Core Application Pages

This document briefly explains the purpose and functionality of the core workflow pages in the application.

## 1. Documents Page (`DocumentsPage.tsx` & `DocumentWorkspace.tsx`)
**Purpose:** The central repository for tracking and managing client documents required for compliance services.
**Key Features:**
- **Checklist Tracking:** Displays a "Required documents" checklist tailored to the compliance services (e.g., GST, TDS) activated for a specific client.
- **Status Management:** Tracks each document as Pending, Reminded, Received, or N/A.
- **Upload & Mapping:** Provides an "Uploaded files" section where documents uploaded by the CA or client (or received via WhatsApp) are stored. These can be manually or automatically mapped to the required checklist items.
- **Reminders:** Allows the CA to quickly send reminders for pending documents with a single click.

## 2. WhatsApp Page (`WhatsAppPage.tsx`)
**Purpose:** An inbox-style interface for managing firm-client communication directly over WhatsApp.
**Key Features:**
- **Message Inbox:** Displays conversations with clients, allowing the CA to read and respond to WhatsApp messages without leaving the platform.
- **Document Ingestion:** Automatically captures documents sent by clients over WhatsApp. These attachments are highlighted in the chat and can be seamlessly accepted/mapped into the client's `DocumentWorkspace`.
- **AI Integration:** Uses AI to suggest categories for incoming documents based on their content, streamlining the classification process.

## 3. Compliance/Deadline Page (`CompliancePage.tsx`)
**Purpose:** A unified calendar and list view tracking statutory deadlines to ensure the firm never misses a filing date.
**Key Features:**
- **Firm-Wide Overview:** Aggregates upcoming deadlines across all clients and all active services (e.g., GST Returns, Income Tax Returns).
- **Status Tracking:** Highlights overdue filings, due today, and upcoming deadlines in the near future.
- **Actionable Insights:** Links directly to the Filing Hub for tasks that are approaching their deadline, enabling a smooth transition from "knowing what is due" to "executing the work."

## 4. Filing Hub Page (`FilingHubPage.tsx`)
**Purpose:** The operational control center where the CA manages the actual execution of compliance filings.
**Key Features:**
- **Workflow Engine:** Tracks a specific filing period (e.g., May 2026 GSTR-1) through its entire lifecycle: `Pending Data` -> `Data Requested` -> `Data Received` -> `Data Verified` -> `Filing In Progress` -> `Filed`.
- **Readiness Check:** Integrates with the Documents page to instantly show if all required documents for a filing have been received.
- **Government Portal Sync:** Connects to external government portals to push data or sync final filing statuses, acting as the bridge between internal preparation and external submission.

## 5. Dashboard Page (`DashboardPage.tsx`)
**Purpose:** The high-level landing page providing a quick overview of the firm's daily health.
**Key Features:**
- **Daily Brief:** An AI-generated summary highlighting urgent priorities for the day.
- **Metrics at a Glance:** Shows immediate metrics like open tasks, unread messages, and overdue filings.
- **Quick Access:** Surfaces the most critical tasks (e.g., filings due today, unmapped documents) so the user knows exactly where to start their day.

## 6. Clients Page (`ClientsPage.tsx` & `ClientDetailPage.tsx`)
**Purpose:** The CRM (Customer Relationship Management) module of the platform.
**Key Features:**
- **Directory:** Lists all active and prospect clients with high-level health scores or status indicators.
- **Client Profiles:** Detailed views managing a client's entity type, contact details, connected portals, and assigned compliance services (which drives the Checklists and Deadlines).
- **Activity Log:** A chronological timeline of all actions, document uploads, and filings related to that specific client.

## 7. Tasks Page (`TasksPage.tsx`)
**Purpose:** A dedicated workspace for managing ad-hoc or custom firm tasks that fall outside standard statutory compliance workflows.
**Key Features:**
- **Task Management:** Create, assign, and track standard to-dos (e.g., "Call client regarding audit," "Prepare generic report").
- **Prioritization:** Assign deadlines and priority levels to ensure internal work isn't overshadowed by external filings.

## 8. Billing Page (`BillingPage.tsx`)
**Purpose:** Handles the financial relationship between the CA firm and the client.
**Key Features:**
- **Invoice Generation:** Draft and send invoices directly to clients (often tied to completed filings).
- **Payment Tracking:** Monitor which invoices are paid, pending, or overdue.

## 9. Reports Page (`ReportsPage.tsx`)
**Purpose:** The analytics center for the firm's management.
**Key Features:**
- **Firm Performance:** Visualizations (charts/graphs) showing metrics like task completion rates, client growth, and filing bottlenecks.
- **Health Scores:** Identifies which clients are highly compliant vs. those who chronically delay sending documents.

## 10. Settings Page (`SettingsPage.tsx`)
**Purpose:** Global configuration for the application and the firm.
**Key Features:**
- **Firm Profile:** Set up branding, tax information, and firm-wide defaults.
- **Integrations:** Configure connections to WhatsApp Business APIs, Email, and Government Portals.
- **Team Management:** Invite staff, assign roles, and manage permissions.
