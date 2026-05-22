# Ledgr — Feature Plan & Progress Tracker

> Last updated: 2026-05-23 · Repo: github.com/uranjan21/ca-desk

---

## Status Legend
- [x] DONE
- [~] IN PROGRESS
- [ ] TODO
- [!] DEFERRED / OUT OF SCOPE (MVP)

---

## ✅ Phase 0 — Critical Bug Fixes (COMPLETE)
| # | Task | Status |
|---|------|--------|
| 0.1 | Data leak on user switch — `queryClient.clear()` + full localStorage wipe | [x] |
| 0.2 | Firm sync on duplicate registration | [x] |
| 0.3 | JWT token carrying stale firm_id after browser session switch | [x] |

---

## ✅ Phase 1 — 3-Tier Role System (COMPLETE)
| # | Task | Status |
|---|------|--------|
| 1.1 | Roles: `owner` / `maintainer` / `staff` with hierarchy | [x] |
| 1.2 | `require_owner`, `require_maintainer_plus` route guards in `deps.py` | [x] |
| 1.3 | Role chip visible in sidebar, header dropdown, settings teams | [x] |

---

## ✅ Phase 2 — Layout Overhaul (COMPLETE)
| # | Task | Status |
|---|------|--------|
| 2.1 | Collapsible sidebar (icon-only mode, toggle button, localStorage persist) | [x] |
| 2.2 | Header bar — page title, search bar, user avatar + role + dropdown | [x] |
| 2.3 | Floating AI chat FAB — bottom-right corner, always visible | [x] |
| 2.4 | Mobile responsive — Sheet drawer sidebar, hamburger on ≤768px | [x] |

---

## ✅ Phase 3 — Documents Overhaul (COMPLETE)
| # | Task | Status |
|---|------|--------|
| 3.1 | Document file-serve endpoint — `GET /documents/{id}/file` streams bytes | [x] |
| 3.2 | Edit AI-extracted fields — `PATCH /documents/{id}/fields` | [x] |
| 3.3 | Delete document (owner/maintainer only) with Supabase Storage cleanup | [x] |
| 3.4 | Accept any file format (PDF, image, xlsx, docx, txt, csv) | [x] |
| 3.5 | Notion-style database table as main view (Name/Client/Type/Size/Date/AI Status) | [x] |
| 3.6 | Click-to-open detail panel — Preview + AI Summary + Extracted Data sections | [x] |
| 3.7 | All sections collapsible with chevron toggle | [x] |
| 3.8 | AI data: Table view / JSON view toggle inside panel | [x] |
| 3.9 | Inline JSON editor for correcting AI-extracted fields | [x] |
| 3.10 | Auto-trigger AI extraction on upload | [x] |

---

## ✅ Phase 4 — Multi-Document Consolidated Analysis (COMPLETE)
| # | Task | Status |
|---|------|--------|
| 4.1 | Checkbox column in document table for multi-selection | [x] |
| 4.2 | Floating "Analyze Together" selection toolbar | [x] |
| 4.3 | Analysis workspace panel (right drawer) | [x] |
| 4.4 | Purpose input field (tells AI the filing goal) | [x] |
| 4.5 | Raw content extraction for unanalyzed docs (xlsx/pdf/docx/txt) | [x] |
| 4.6 | Warning banner for unanalyzed docs in selection | [x] |
| 4.7 | Report: Summary · Consolidated Table · Cross-doc Insights · Checklist · Actions · Warnings | [x] |
| 4.8 | Backend: `POST /ai/analyze-documents` with firm-scoped access | [x] |

---

## ✅ Phase 5 — Tasks Overhaul (Notion-like) (COMPLETE)
| # | Task | Status |
|---|------|--------|
| 5.1 | Projects model + CRUD API (`GET/POST /tasks/projects`) | [x] |
| 5.2 | Multi-assignee support — `assignee_ids` JSON array | [x] |
| 5.3 | New properties: `project_id`, `tags`, `start_date`, `position` | [x] |
| 5.4 | Kanban board view (Board) | [x] |
| 5.5 | Drag-and-drop via `@dnd-kit/sortable` | [x] |
| 5.6 | Table view (List) — sortable columns | [x] |
| 5.7 | Backlog view — overdue tasks + AI catch-up plan | [x] |
| 5.8 | Notion-like task detail side panel (status, priority, assignees, tags, checklist, dates) | [x] |
| 5.9 | "My Tasks" filter for staff view | [x] |

---

## ✅ Phase 6 — Admin Page (COMPLETE)
| # | Task | Status |
|---|------|--------|
| 6.1 | `/admin` route — owner-only access | [x] |
| 6.2 | Team management — add, edit role, delete (with confirmation) | [x] |
| 6.3 | Employee profile page `/admin/staff/:id` — tasks done/pending, activity feed | [x] |
| 6.4 | Payment tracker — billed / paid / outstanding per client + collection rate bar | [x] |
| 6.5 | Backend admin endpoints (CRUD + stats + payments) | [x] |

---

## ✅ Phase 7 — Role-Based Dashboards (COMPLETE)
| # | Task | Status |
|---|------|--------|
| 7.1 | Owner dashboard — firm-wide stats, AI daily brief, deadlines, overdue, at-risk | [x] |
| 7.2 | Maintainer dashboard — my tasks, firm overdue, AI focus line | [x] |
| 7.3 | Staff dashboard — my tasks only, done/pending/overdue counters | [x] |
| 7.4 | Dashboard router — renders correct variant by `role` | [x] |

---

## ✅ Phase 8 — AI Assistant Improvements (COMPLETE)
| # | Task | Status |
|---|------|--------|
| 8.1 | Markdown rendering via `react-markdown` + `remark-gfm` | [x] |
| 8.2 | Role-aware system prompt (owner/maintainer/staff context injected) | [x] |
| 8.3 | Indian CA law knowledge base (GST Act, IT Act, Companies Act, ICAI) | [x] |
| 8.4 | FAQ answers (late fees, TDS consequences, advance tax, audit thresholds) | [x] |
| 8.5 | Document upload from chat (Paperclip button, AI suggests client) | [x] |
| 8.6 | Suggestion chips on fresh chat open | [x] |
| 8.7 | Typing indicator (animated dots) | [x] |
| 8.8 | **Resizable panel** — drag left edge to resize 320–720px, persisted in localStorage | [x] |
| 8.9 | Chat history passed to each message turn | [x] |

---

## ✅ Phase 9 — Client Communication System (COMPLETE)
| # | Task | Status |
|---|------|--------|
| 9.1 | `ClientMessage` model + `client_messages` table | [x] |
| 9.2 | `POST /messages/draft` — AI drafts based on trigger + context | [x] |
| 9.3 | Compose dialog with channel (email/WhatsApp/SMS), trigger, context, body | [x] |
| 9.4 | **Live preview panel** — WhatsApp green bubble, Email blue, SMS grey | [x] |
| 9.5 | "Mark Sent" to log communication in client timeline | [x] |
| 9.6 | Copy button on each message draft | [x] |
| 9.7 | Messages tab in ClientDetailPage | [x] |
| 9.8 | Robust JSON parsing in `message_drafter.py` (strips markdown fences) | [x] |

---

## ✅ Phase 10 — Auth & Legal (COMPLETE)
| # | Task | Status |
|---|------|--------|
| 10.1 | Enterprise login page — split panel (branding left, form right) | [x] |
| 10.2 | Password strength meter with 4 real-time checks | [x] |
| 10.3 | Social login buttons (Google, Apple, Phone) — **disabled, "Soon" badge** | [x] |
| 10.4 | Form validation with plain useState + custom rules (no Zod compat issues) | [x] |
| 10.5 | Privacy Policy page (`/privacy`) — DPDP Act 2023, IT Act, data retention | [x] |
| 10.6 | Support page (`/support`) — ticket system (localStorage), FAQ accordion | [x] |
| 10.7 | Copyright footer on login + privacy pages | [x] |

---

## ✅ Phase 11 — Settings & Data Management (COMPLETE)
| # | Task | Status |
|---|------|--------|
| 11.1 | Firm profile edit (name, CA name, GSTIN, membership no., address) | [x] |
| 11.2 | Settings > Teams — colour-coded role badges, clickable rows (owner only) → employee page | [x] |
| 11.3 | Export client data (JSON download) | [x] |
| 11.4 | Archive client (soft delete, recoverable) | [x] |
| 11.5 | Hard delete client — two-step (type name + confirm modal) + cascade + AuditLog | [x] |
| 11.6 | Audit log view (owner only) | [x] |

---

## ✅ Phase 12 — Loading States (COMPLETE)
| # | Task | Status |
|---|------|--------|
| 12.1 | `LoadingScreen` global component with animated Ledgr logo | [x] |
| 12.2 | `PageLoader`, `SkeletonRow`, `SkeletonCard`, `TableSkeleton` components | [x] |
| 12.3 | `EmployeePage` skeleton loading state | [x] |
| 12.4 | Documents page loading state | [x] |

---

## ✅ Phase 13 — Invoice Receipt (COMPLETE)
| # | Task | Status |
|---|------|--------|
| 13.1 | `InvoiceReceipt.tsx` — formatted digital receipt (not plain text) | [x] |
| 13.2 | Bill From/To sections with firm + client details | [x] |
| 13.3 | Line items table with CGST/SGST breakdown | [x] |
| 13.4 | Paid/Unpaid status badge + payment date | [x] |
| 13.5 | Browser print/save as PDF via `window.print()` | [x] |

---

## ✅ Phase 14 — Rebrand (COMPLETE)
| # | Task | Status |
|---|------|--------|
| 14.1 | Renamed from CA-Desk → **Ledgr** across all frontend + backend files | [x] |
| 14.2 | Logo mark updated to "L" monogram | [x] |
| 14.3 | Domain: `ledgr.io` (targeted, not yet registered) | [x] |

---

## [~] Phase 15 — Deployment (IN PROGRESS)
| # | Task | Status |
|---|------|--------|
| 15.1 | Frontend deployed to **Vercel** ✅ | [x] |
| 15.2 | GitHub repo pushed, `main` branch live | [x] |
| 15.3 | GitHub Actions CI (TypeScript check + build) | [x] |
| 15.4 | GitHub Actions auto-deploy workflows (frontend + backend) | [x] |
| 15.5 | `vercel.json` (SPA rewrites + security headers) | [x] |
| 15.6 | `render.yaml` service definition | [x] |
| 15.7 | Dockerfile (multi-stage, non-root user) | [x] |
| 15.8 | Backend deployed to Render | [~] Build failing — requirements compilation issue being resolved |
| 15.9 | Supabase PostgreSQL wired up | [ ] |

---

## [ ] Phase 16 — Render Backend Fix (NEXT UP)
| # | Task | Status | Notes |
|---|------|--------|-------|
| 16.1 | Identify root cause of Render build failure | [x] | Compilation deps: uvloop, httptools, pydantic-core, cryptography all need Rust/C |
| 16.2 | Minimal pure-Python requirements.txt (16 packages, no Rust/C) | [x] | Done — using PyJWT, plain uvicorn, no asyncpg |
| 16.3 | Use Docker deployment on Render (bypasses buildpack entirely) | [ ] | Need Docker installed locally to build + push to Docker Hub |
| 16.4 | OR: Use Render's native GitHub integration (requires browser OAuth) | [ ] | Install Render GitHub App in dashboard |
| 16.5 | Post-deploy: seed demo data on Render | [ ] | `curl -X POST https://BACKEND_URL/api/seed` |
| 16.6 | Supabase project setup + DATABASE_URL configured | [ ] | |

---

## [ ] Phase 17 — Future Roadmap
| Feature | Priority | Notes |
|---|---|---|
| Supabase Storage integration | High | Currently uses local `storage/` dir |
| Direct e-filing / GST portal integration | Medium | Requires DSC handling |
| Client-facing portal with document upload | Medium | Separate auth scope |
| WhatsApp / Email auto-send | Medium | Currently draft-only |
| Native mobile app | Low | React Native — backend API is mobile-ready |
| Payment gateway | Low | Razorpay / Stripe |
| India data residency (DPDP Act) | Low | Self-hosted PostgreSQL |
| Multi-language UI (Hindi/Marathi/Tamil) | Low | i18n infrastructure needed |
| Celery + Redis (replace APScheduler) | Low | Scale to 100+ firms |
| E-signature / DSC handling | Low | Complex, regulatory |

---

## Summary Stats

| Category | Count |
|---|---|
| **Frontend pages** | 17 |
| **Backend API routes (files)** | 17 |
| **Database models** | 15 |
| **AI agents** | 7 |
| **Features complete** | 14 phases / ~130 tasks |
| **Deployed** | Frontend ✅ · Backend 🔄 · DB ⏳ |
| **GitHub** | github.com/uranjan21/ca-desk |
| **Frontend live** | https://ledgr-app-mu.vercel.app |
