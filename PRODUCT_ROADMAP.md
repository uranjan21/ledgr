# Ledgr — Product Roadmap

> Last updated: 2026-05-28 · Version: 1.0 · Audience: Dev Team & Investors

---

## 🎯 Vision

Ledgr will become the operating system for Indian CA practices — the single platform where every filing deadline is tracked, every client document is managed, every communication is logged, and every rupee earned is accounted for. We are building the tool that every CA in India wishes existed: purpose-built for Indian compliance, intelligent by default, and delightful to use.

Within five years, Ledgr will serve 50,000+ CA practices across India — from solo practitioners in Tier-2 cities to large multi-partner firms in metro areas — and expand into adjacent markets including CS firms, CMA practices, and tax consultancies.

---

## 🧭 Delivery Philosophy

Ledgr is built phase by phase, with each phase shipping something a CA can actually use — not just infrastructure for future features. We follow three rules:

1. **Ship value, not features.** Every phase must complete at least one end-to-end workflow a CA can rely on in their daily practice.
2. **Core before complexity.** The filing workflow (clients → deadlines → documents → filing → confirmation) must be rock-solid before we layer on intelligence, billing, or integrations.
3. **Earn trust incrementally.** CAs are conservative professionals. We earn their trust by being reliable on the basics before asking them to depend on AI or automation for critical filings.

---

## 📦 Phase 1 — Core Filing Workflow

**Status: Current · Shipping Now**

**Goal:** A CA can onboard all their clients, see every compliance deadline that matters, request and receive documents, track filing progress, and confirm completion — all from a single tool.

This phase ships the complete core loop that defines what Ledgr is. Everything in Phase 2 onwards is built on top of this foundation.

---

### What's Included

#### Dashboard
| Feature | Status |
|---------|--------|
| Role-based dashboard views (Owner / Maintainer / Staff) | ✅ Built |
| Firm-wide compliance stats (filings done vs pending) | ✅ Built |
| AI daily brief — deadlines today, overdue alerts, at-risk clients | ✅ Built |
| Upcoming deadlines widget (next 7 / 30 days) | ✅ Built |
| Overdue count by filing type (GST / ITR / TDS / ROC) | ✅ Built |
| Staff view: My tasks only, personal counters | ✅ Built |

#### Clients
| Feature | Status |
|---------|--------|
| Add client — business type, filing types enrolled, GST frequency, tax IDs (PAN, GSTIN, TAN, CIN) | ✅ Built |
| Client list with search and filter | ✅ Built |
| Client detail page — profile, compliance summary, document list, message history | ✅ Built |
| Archive client (soft delete, recoverable) | ✅ Built |
| Hard delete with two-step confirmation and audit log | ✅ Built |
| Export client data as JSON | ✅ Built |

#### Compliance
| Feature | Status |
|---------|--------|
| Auto-generate compliance deadlines from client setup (GST returns, ITR, TDS, ROC) | ✅ Built |
| Deadline list with status tracking (Pending / In Progress / Filed / Overdue) | ✅ Built |
| Filter by filing type, status, due date | ✅ Built |
| Manual status update by CA | ✅ Built |
| Overdue highlighting and escalation indicators | ✅ Built |

#### Filing Hub
| Feature | Status |
|---------|--------|
| Filing status workflow: Pending → In Progress → Filed | ✅ Built |
| Portal acknowledgement recording (manual entry) | ✅ Built |
| Filing detail view per client per period | ✅ Built |
| Bulk status update for multiple clients | Planned |

#### Documents
| Feature | Status |
|---------|--------|
| Upload any file type (PDF, image, XLSX, DOCX, CSV, TXT) | ✅ Built |
| AI auto-extraction on upload (Form 16, bank statements, invoices, 26AS) | ✅ Built |
| Notion-style document table — Name / Client / Type / Size / Date / AI Status | ✅ Built |
| Click-to-open detail panel — Preview + AI Summary + Extracted Data | ✅ Built |
| Inline JSON editor for correcting AI-extracted fields | ✅ Built |
| Multi-document "Analyze Together" — cross-doc consolidated report | ✅ Built |
| Delete document with storage cleanup | ✅ Built |

#### Communication (Client Messaging)
| Feature | Status |
|---------|--------|
| AI-drafted messages — document request, filing confirmation, reminder | ✅ Built |
| Channel selection: WhatsApp / Email / SMS | ✅ Built |
| Live preview — WhatsApp green bubble, Email blue, SMS grey | ✅ Built |
| Mark as Sent — logs communication to client timeline | ✅ Built |
| Client message history tab on client detail page | ✅ Built |
| Copy-to-clipboard for manual sending | ✅ Built |

> Note: Messages are currently drafted and copied manually by the CA. Direct auto-send via WhatsApp Business API and email SMTP is scheduled for Phase 4.

#### Settings
| Feature | Status |
|---------|--------|
| Firm profile — name, CA name, GSTIN, ICAI membership no., address | ✅ Built |
| Team management — add members, assign roles (Owner / Maintainer / Staff) | ✅ Built |
| Role-based access enforcement across all routes | ✅ Built |
| Audit log view (owner-only) | ✅ Built |

#### Help & Support
| Feature | Status |
|---------|--------|
| Support ticket system | ✅ Built |
| FAQ accordion | ✅ Built |
| AI assistant (FAB) — Indian CA law knowledge base (GST, IT Act, Companies Act, ICAI) | ✅ Built |
| Document upload from AI chat | ✅ Built |
| Role-aware AI context | ✅ Built |

---

### Phase 1 Success Metrics

| Metric | Target (3 months post-launch) |
|--------|-------------------------------|
| CA firms onboarded | 50 |
| Clients managed on platform | 500 |
| Filings tracked | 2,000 |
| Documents processed | 5,000 |
| Daily active users (CA staff) | 100 |
| AI message drafts used | 500/month |
| NPS score | > 40 |
| Churn rate | < 5% monthly |

---

## 🔜 Phase 2 — Practice Operations

**Status: Next · Target Q3 2026**

**Goal:** Give the CA firm the internal operating tools it needs to run as a business — task management, client billing, practice analytics, and team administration. These features are built and partially functional but are **disabled in the current build** pending the Phase 1 core workflow stabilization.

---

### Tasks (Internal Workflow Management)
| Feature | Notes |
|---------|-------|
| Kanban board — drag-and-drop task cards across status columns | Built (hidden) |
| Table/list view — sortable columns, bulk actions | Built (hidden) |
| Task detail panel — status, priority, assignees, tags, checklist, dates | Built (hidden) |
| Multi-assignee support | Built (hidden) |
| Project grouping — group tasks under client or filing project | Built (hidden) |
| Backlog view — overdue tasks + AI catch-up plan | Built (hidden) |
| "My Tasks" filter for staff self-view | Built (hidden) |
| Recurring task templates (e.g., monthly GST checklist auto-created) | Planned |
| Task linking to compliance deadlines | Planned |
| Task time-tracking (for billing hours) | Planned |

### Billing & Invoicing
| Feature | Notes |
|---------|-------|
| Invoice creation — line items, CGST/SGST breakdown | Built (hidden) |
| Billed / Paid / Outstanding tracker per client | Built (hidden) |
| Invoice receipt — formatted digital receipt, print/PDF | Built (hidden) |
| Payment collection rate visualization | Built (hidden) |
| Bulk invoice generation for recurring retainer clients | Planned |
| Payment reminder automation (WhatsApp/Email) | Planned |
| Razorpay / PhonePe payment link generation | Planned |
| GST-compliant invoice format (GSTIN, HSN/SAC codes) | Planned |
| Retainer vs one-time billing modes | Planned |

### Analytics & Reports
| Feature | Notes |
|---------|-------|
| Filing completion rate by type and period | Planned |
| Client compliance health score | Planned |
| Revenue by client, by month, by service type | Planned |
| Team productivity — tasks completed, deadlines met | Planned |
| Practice P&L summary | Planned |
| Overdue trend chart (are we getting better or worse?) | Planned |
| Export reports as PDF or Excel | Planned |

### Team & Admin (Owner)
| Feature | Notes |
|---------|-------|
| Employee profile page — tasks done/pending, activity feed | Built (hidden) |
| Workload view — who has how many open filings/tasks | Planned |
| Leave/availability tracking | Planned |
| Onboarding checklist for new staff | Planned |

---

### Phase 2 Success Metrics

| Metric | Target |
|--------|--------|
| Invoices generated on platform | 500/month |
| Tasks managed on platform | 1,000 active |
| % of CA firms using billing | > 60% |
| Average invoices collected via Razorpay link | 30% |

---

## 🤖 Phase 3 — Intelligence & Automation

**Status: Planned · Target Q4 2026**

**Goal:** Make Ledgr proactively intelligent. The platform should anticipate problems, surface insights, and take routine actions autonomously — so the CA can focus on judgment-intensive work.

---

### Smart Reminders
| Feature | Description |
|---------|-------------|
| Automated document request scheduling | System auto-sends WhatsApp/email requests 14 days before deadline |
| Escalation logic | If no response in 5 days, send follow-up. If 2 days before deadline, escalate to phone call reminder |
| Client response tracking | Mark "documents received" when client replies with attachments |
| Reminder throttling | Respect CA-set quiet hours; avoid weekend reminders for certain client profiles |
| Custom reminder templates per client type | E.g., different tone for HNI clients vs. SME businesses |

### Advanced AI Document Extraction
| Feature | Description |
|---------|-------------|
| Form 16 Part A & B structured extraction | Employer name, TAN, salary breakup, deductions, TDS |
| 26AS reconciliation | Cross-check TDS credits against Form 16, flag mismatches |
| Bank statement categorization | Classify transactions as business income, rent, interest, loan repayment |
| GST invoice batch processing | Upload 50 invoices, get consolidated B2B/B2C summary |
| Challan matching | Match GST/TDS challans against liability |
| Anomaly flagging | Flag unusual transactions that may indicate missed income or excess deductions |

### Automated Reconciliation
| Feature | Description |
|---------|-------------|
| GSTR-2B vs purchase register auto-reconciliation | Highlight unmatched ITC claims |
| TDS reconciliation — Form 26AS vs books | Flag short deductions or late deposits |
| Advance tax tracking | Calculate liability, check payment dates, flag interest exposure under 234B/234C |

### Practice Intelligence
| Feature | Description |
|---------|-------------|
| Practice P&L — revenue vs workload | Time-adjusted profitability per client |
| Client profitability score | Which clients take the most time for the least revenue |
| Deadline risk scoring | Clients likely to submit documents late based on historical patterns |
| Workload forecasting | Predict peak periods and suggest hiring or load distribution |

---

## 🔌 Phase 4 — Integrations & Portals

**Status: Planned · Target Q1 2027**

**Goal:** Connect Ledgr to the Indian compliance ecosystem — GST portal, Income Tax portal, Tally, WhatsApp Business API — so the CA can file directly from Ledgr without tab-switching.

---

### GST & Income Tax Portal Integration
| Feature | Description |
|---------|-------------|
| Browser extension — auto-fill GSTR-1/3B from Ledgr data | One-click populate return on GST portal |
| GSTR-2B auto-fetch from GST portal | Pull reconciliation data directly |
| Income Tax portal integration — ITR form auto-fill | Pre-populate from Ledgr's extracted document data |
| Filing status auto-sync | Poll portal for acknowledgement, update Ledgr status automatically |
| Demand notice auto-detection | Scrape notices from portal, surface in dashboard |

### Tally Integration
| Feature | Description |
|---------|-------------|
| Import trial balance from Tally | Pull ledger data for ITR/GST reconciliation |
| Two-way sync for client invoices | Keep Tally and Ledgr billing in sync |
| Tally XML format support | Standard Tally Prime export format |

### WhatsApp Business API (Official)
| Feature | Description |
|---------|-------------|
| Send messages directly from Ledgr (no copy-paste) | Replace current "mark sent" flow with actual delivery |
| Message delivery status — Sent / Delivered / Read | Real-time tracking |
| Inbound message handling — client replies visible in Ledgr | Two-way communication log |
| Template message pre-approval management | Manage WhatsApp Business templates from settings |
| Document request with upload link | Send client a secure link to upload documents directly |

### E-Sign & DSC
| Feature | Description |
|---------|-------------|
| DSC-based digital signing of acknowledgements | Support class-2/3 DSC tokens |
| Aadhaar-based e-sign for low-risk documents | OTP-based signing via UIDAI |
| Signed document storage with audit trail | Tamper-evident storage with timestamp |
| E-sign workflow for engagement letters | Client signs onboarding agreement digitally |

### Email SMTP Integration
| Feature | Description |
|---------|-------------|
| Connect firm's Gmail or Outlook account | Send emails directly from Ledgr using firm's own email |
| Email delivery tracking — open/read status | Know if client has seen the communication |
| Email thread history in Ledgr | Full email log per client inside Ledgr |

---

## 👤 Phase 5 — Client Collaboration

**Status: Planned · Target Q2 2027**

**Goal:** Give clients a self-service portal so they can submit documents, check filing status, and pay invoices — without calling the CA. This reduces the CA's inbound interruption burden significantly.

---

### Client Self-Service Portal (Web)
| Feature | Description |
|---------|-------------|
| Secure client login (OTP-based) | No password needed — login via mobile OTP |
| Filing status view | Client sees current status of all their filings |
| Document upload portal | Client uploads Form 16, bank statements, invoices with guided prompts |
| Upload prompts customized by filing type | System tells the client exactly what to send |
| Invoice view & payment | Client sees outstanding invoices, pays via Razorpay link |
| Communication history | Client sees all messages exchanged with CA |
| Deadline calendar | Client sees their upcoming compliance due dates |

### Client Mobile App (Lite)
| Feature | Description |
|---------|-------------|
| Document upload via mobile camera | Scan and upload physical documents |
| Push notifications for document requests | "Your CA has requested Form 16 for ITR filing" |
| Filing status tracker | Simple status view per filing |
| Invoice payment | Pay directly from app |
| Secure sharing — watermarked downloads | Client cannot share documents without CA's consent |

### CA-Client Handshake Flow
| Feature | Description |
|---------|-------------|
| CA sends document request → client gets notification | End-to-end tracked |
| Client uploads → CA gets real-time alert | Immediate notification on upload |
| CA marks filing complete → client gets confirmation | Closes the loop automatically |

---

## 🧠 Phase 6 — AI-Native CA Assistant

**Status: Planned · Target H2 2027**

**Goal:** Transform the AI assistant from a chatbot into a practice intelligence layer — one that understands the CA's entire client base, monitors regulatory changes, and proactively surfaces risks and opportunities.

---

### Contextual Practice AI
| Feature | Description |
|---------|-------------|
| Full client context in AI — ask "what's pending for Sharma Traders?" | AI knows all deadlines, documents, filings for any client |
| Cross-client pattern recognition | "Which of your clients are at risk this quarter?" |
| AI-generated engagement summaries | "Here's what happened with this client in the last 6 months" |
| Document Q&A — ask questions about uploaded documents | "What's the net taxable salary in Ravi's Form 16?" |
| Draft legal notices, response letters, representation letters | AI writes, CA reviews and sends |

### Regulatory Monitoring
| Feature | Description |
|---------|-------------|
| CBIC circular auto-monitoring | New GST circulars fetched and summarized daily |
| CBDT notification alerts | Income tax notifications with impact analysis |
| MCA filing deadline updates | Companies Act compliance calendar auto-updated |
| "How does this affect my clients?" | CA asks about new circular; AI identifies impacted clients |
| Regulatory digest — weekly email summary | CA gets a curated weekly newsletter from Ledgr |

### Voice Interface
| Feature | Description |
|---------|-------------|
| Voice commands in AI assistant | "Show me all overdue GST clients" spoken aloud |
| Voice note transcription to task | Dictate a task, Ledgr creates it |
| Hands-free status update | "Mark Ramesh Pharma GSTR-3B as filed" |

### Predictive Compliance Risk
| Feature | Description |
|---------|-------------|
| Late filing risk score per client | Predict which clients will miss the deadline based on document history |
| ITC mismatch risk predictor | Flag clients where GSTR-2B vs books divergence pattern is growing |
| Tax demand probability score | Based on return patterns, flag clients with elevated scrutiny risk |
| Advance tax reminder intelligence | Calculate liability per quarter, auto-remind client 30 days in advance |

---

## 🌐 Phase 7 — Scale & Ecosystem

**Status: Vision · Target 2028**

**Goal:** Make Ledgr the platform of record for the CA profession in India — scalable to large firms, accessible in regional languages, extensible for the CA ecosystem.

---

### Multi-Firm & Enterprise
| Feature | Description |
|---------|-------------|
| Multi-firm management — single login, multiple firm entities | CA with multiple firm registrations |
| White-label for large CA firms | Custom branding, custom domain, no "Powered by Ledgr" |
| Sub-firm / branch office hierarchy | Large firms with multiple offices |
| Centralized compliance oversight | Partner can see across all offices |
| Role-based firm isolation | Staff at Branch A cannot see Branch B clients |

### Mobile Native App (iOS & Android)
| Feature | Description |
|---------|-------------|
| Full CA workflow on mobile | Not a lite version — complete feature parity |
| Offline mode — view cached data without internet | Works in low-connectivity environments |
| Biometric login | Face ID / fingerprint |
| Widget — today's deadlines on home screen | At-a-glance compliance status |

### Multi-Language Support
| Feature | Description |
|---------|-------------|
| Hindi UI | Full interface translation |
| Marathi UI | Maharashtra-focused CA segment |
| Tamil UI | Tamil Nadu + ICAI southern region |
| Client portal in regional language | Client-facing messages and portal in their language |
| AI assistant responses in regional language | Ask in Hindi, get answer in Hindi |

### Practice Benchmarking
| Feature | Description |
|---------|-------------|
| Anonymized practice analytics — compare to peers | "Your collection rate is 72%. Industry median: 85%" |
| Benchmark by city, firm size, specialization | Relevant peer comparison |
| Filing compliance rate vs. national average | Are your clients filing on time compared to industry? |
| Revenue per client benchmarking | Understand if you're pricing competitively |

### CA Marketplace
| Feature | Description |
|---------|-------------|
| Refer & earn — CAs refer clients to other CAs | Overflow or specialist referral network |
| Expert connect — CA-to-CA consultation | Find a transfer pricing expert or RERA specialist |
| Template marketplace — share filing checklists, letter templates | Community-contributed resources |
| CA profile page (public) | CAs can list their specializations, build reputation |

---

## ✨ What Makes Ledgr Unique

This section is honest about where Ledgr stands today and where it is going. We are not claiming features that aren't built; we are stating the strategic advantages that will define Ledgr's long-term position.

| Differentiator | How Ledgr is Different |
|----------------|------------------------|
| **Built for Indian compliance, not adapted from it** | ClearTax and Winman are primarily return-filing tools retrofitted with practice management. Ledgr is designed from day one around the Indian CA's workflow — GST/ITR/TDS/ROC compliance calendar, ICAI roles, Indian client onboarding with PAN/GSTIN/TAN/CIN. No configuration required to support Indian filing types. |
| **End-to-end workflow, not just a task list** | TaxDome offers task management. HostBooks offers accounting. Neither closes the loop from client onboarding → deadline generation → document request → AI extraction → filing status → client confirmation. Ledgr owns the entire loop. |
| **AI embedded in the filing workflow, not bolted on** | The AI assistant isn't a chatbot add-on — it is embedded in document extraction, message drafting, compliance risk scoring, and daily briefings. AI makes the CA faster at their actual job, not just a Q&A interface. |
| **Role-based for how CA firms actually work** | Owner / Maintainer / Staff hierarchy with route-level enforcement. Staff see only their tasks. Owners see everything. This mirrors how a real CA firm operates — not a generic "admin/member" binary. |
| **Client communication with live preview** | No other CA tool shows you a WhatsApp bubble preview before you send a client message. Ledgr's compose UI reduces the chance of unprofessional messages reaching clients — a real problem in the profession. |
| **Multi-document cross-analysis** | Upload 10 documents (Form 16, 26AS, bank statements, invoices) and ask Ledgr to generate a consolidated ITR preparation report. No manual cross-referencing. This is unique in the Indian CA software market. |
| **Modern UX in a market of legacy software** | Winman and many Tally-adjacent tools have UIs from 2005. Ledgr is built with a Notion-inspired interface — collapsible sidebar, skeleton loading states, drag-and-drop, inline editing. CAs use it on modern hardware and deserve modern software. |
| **Transparent, practice-grade audit log** | Every client delete, role change, and sensitive action is logged with actor, timestamp, and context. This matters for ICAI professional responsibility and internal firm governance. |
| **India data compliance built-in** | Privacy Policy written specifically for DPDP Act 2023 and IT Act. Data residency planning for Supabase → India region. This is not an afterthought. |
| **Designed to scale with the firm** | Starts as a solo CA tool. Grows into a multi-partner firm platform with white-label and multi-office support. The data model and role hierarchy support this from Phase 1 — it doesn't need a rewrite to scale. |

---

## 💡 Feature Backlog — Ideas for Future Consideration

These are innovative ideas that have not been committed to any phase yet. They represent the frontier of what Ledgr could become.

| # | Idea | Why It's Interesting |
|---|------|---------------------|
| 1 | **AI-generated financial health report for clients** | CA sends client a one-page "Your Business Health Report" generated by Ledgr — revenue trend, tax paid, profitability estimate. Transforms CA from compliance-only to trusted advisor. |
| 2 | **GST notice response AI** | CA pastes a GST demand notice, Ledgr generates a draft reply with supporting legal citations from CBIC circulars. Saves 3-5 hours of legal research per notice. |
| 3 | **Estimated tax liability calculator for clients** | Running estimate of advance tax and final tax liability updated in real-time as documents arrive throughout the year. Eliminates year-end surprises. |
| 4 | **CA practice health score** | Monthly score (0-100) based on filing on-time rate, collection rate, client churn, staff utilization. Like a credit score for the practice. |
| 5 | **Deadline crowdsource alerts** | If multiple Ledgr-connected CAs mark a deadline as having issues (portal down, form not available), surface a real-time alert to all users: "GST portal is slow today — 47 CAs reporting issues." |
| 6 | **Smart engagement letter generator** | Input client profile and services agreed upon; Ledgr generates a ICAI-compliant engagement letter ready for e-signature. |
| 7 | **Client risk profiling — fraud indicators** | Based on document patterns (large cash transactions, round-number entries, missing invoices for claimed deductions), flag clients with elevated risk profile for the CA's own protection. |
| 8 | **WhatsApp document intake bot** | Client WhatsApps documents to a Ledgr-provisioned number. Bot auto-classifies and attaches to correct client in Ledgr. CA wakes up to documents already organized. |
| 9 | **Integrated tax research assistant** | Ask "What is the penalty for late filing of GSTR-9 for FY 2024-25?" and get a cited answer from the actual GST Act / CBIC circular — not a generic LLM answer. Powered by a curated Indian tax law vector database. |
| 10 | **Practice succession planning tools** | For senior CAs planning to retire or transfer their practice — client transfer workflows, valuation estimates, transition checklists. A largely unserved need in the Indian CA market. |
| 11 | **Blockchain-anchored filing proofs** | Hash of every acknowledgement stored on-chain (Polygon/Ethereum L2). CA and client can independently verify filing was done at a specific time. Tamper-proof compliance proof. |
| 12 | **Automated MSME registration and compliance** | Many CA clients are MSME-registered or eligible. Auto-detect MSME eligibility from turnover data, generate filing checklist for MSME-specific compliances. |
| 13 | **CA learning hub — CPE credit tracking** | CAs need 20 CPE hours/year for ICAI membership renewal. Ledgr tracks CPE credits, surfaces relevant webinars, and sends renewal reminders. Turns Ledgr into a professional development tool. |
| 14 | **Integrated TRACES portal automation** | Auto-pull TDS certificates, Form 16A generation, TRACES reconciliation — without the CA logging into TRACES manually. |
| 15 | **Smart pricing calculator for CA services** | Based on client complexity (turnover, filing types, number of GST registrations), Ledgr suggests a fee range. Helps junior CAs price their services appropriately. |

---

## 📊 Roadmap Timeline Summary

| Phase | Theme | Target | Status |
|-------|-------|--------|--------|
| **Phase 1** | Core Filing Workflow | Now — Q2 2026 | Shipping |
| **Phase 2** | Practice Operations | Q3 2026 | In codebase, being enabled |
| **Phase 3** | Intelligence & Automation | Q4 2026 | Planned |
| **Phase 4** | Integrations & Portals | Q1 2027 | Planned |
| **Phase 5** | Client Collaboration | Q2 2027 | Planned |
| **Phase 6** | AI-Native CA Assistant | H2 2027 | Vision |
| **Phase 7** | Scale & Ecosystem | 2028 | Vision |

---

## 🏗️ Technical Foundation (Current State)

For investors and technical reviewers: the current technical build is production-grade on all shipped phases.

| Component | Stack | Status |
|-----------|-------|--------|
| Frontend | React + TypeScript + Vite + Tailwind + shadcn/ui | ✅ Live on Vercel |
| Backend | Python FastAPI + Supabase PostgreSQL | Backend deploying to Render |
| AI | Anthropic Claude API (document extraction, assistant, message drafting) | ✅ Live |
| Storage | Supabase Storage (files) | Wiring in progress |
| Auth | JWT + Supabase Auth | ✅ Live |
| CI/CD | GitHub Actions → Vercel (frontend) + Render (backend) | ✅ Configured |
| Frontend URL | https://ledgr-app-mu.vercel.app | ✅ Live |
| GitHub | github.com/uranjan21/ca-desk | ✅ Live |

**Scale estimates:**
- Current architecture supports 500+ CA firms without infrastructure changes
- Celery + Redis will be added at ~100 concurrent firms for background task scaling
- Supabase managed Postgres scales to millions of records without migration

---

*Ledgr is built by CAs, for CAs. Every feature in this roadmap has been informed by real CA workflows and real pain points in Indian tax practice. The goal is not to be the most feature-rich CA software — it's to be the most useful one.*

---

> Document maintained by the Ledgr core team. For questions: utsavranjan.sk@gmail.com
