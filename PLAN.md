# CA-Desk Feature Plan

> Tracking file — updated as each task completes. Last updated: 2026-05-22

---

## Status Legend
- [ ] TODO
- [~] IN PROGRESS
- [x] DONE
- [!] DEFERRED

---

## Phase 0 — Critical Bug Fixes ✅ COMPLETE
| # | Task | Status |
|---|------|--------|
| 0.1 | Data leak on user switch — `queryClient.clear()` + localStorage wipe on logout | [x] |
| 0.2 | Firm not synced on re-register — schema updated, each registration creates own firm | [x] |
| 0.3 | JWT token carries old firm_id after switching | [x] |

---

## Phase 1 — 3-Tier Role System ✅ COMPLETE
| # | Task | Status |
|---|------|--------|
| 1.1 | Expand roles: `owner`, `maintainer`, `staff` | [x] |
| 1.2 | Role-guard helpers: `require_owner`, `require_maintainer_plus` | [x] |
| 1.3 | Role chip shown in sidebar + header | [x] |

---

## Phase 2 — Layout Overhaul ✅ COMPLETE
| # | Task | Status |
|---|------|--------|
| 2.1 | Collapsible sidebar (icon-only mode, toggle, localStorage persisted) | [x] |
| 2.2 | Header bar — page title, search, user avatar + dropdown | [x] |
| 2.3 | Floating AI chat button — fixed bottom-right FAB | [x] |
| 2.4 | Responsive — mobile Sheet sidebar, hamburger menu | [x] |

---

## Phase 3 — Documents Overhaul ✅ COMPLETE
| # | Task | Status |
|---|------|--------|
| 3.1 | Document file serve endpoint (GET /documents/{id}/file) | [x] |
| 3.2 | Update extracted_fields — PATCH /documents/{id}/fields | [x] |
| 3.3 | Delete document — role-gated (owner/maintainer only) | [x] |
| 3.4 | Accept all file types (pdf, image, xlsx, docx, txt, etc.) | [x] |
| 3.5 | Document preview panel — PDF iframe, image viewer, fallback download | [x] |
| 3.6 | AI data toggle — JSON view / Table view | [x] |
| 3.7 | Edit AI-extracted fields inline | [x] |
| 3.8 | Role-based delete button (owner/maintainer see it; staff don't) | [x] |
| 3.9 | Document database table view with search + filter | [x] |
| 3.10 | Auto-trigger AI extraction after upload | [x] |

---

## Phase 4 — Tasks Overhaul ✅ COMPLETE
| # | Task | Status |
|---|------|--------|
| 4.1 | Projects model + API (CRUD) | [x] |
| 4.2 | Multi-assignee support (assignee_ids JSON array) | [x] |
| 4.3 | New task properties: project_id, tags, start_date, assignee_ids, position | [x] |
| 4.4 | Table view — sortable columns, status/priority inline | [x] |
| 4.5 | Kanban view with drag-and-drop (@dnd-kit) | [x] |
| 4.6 | Multi-select assignees in task form + detail panel | [x] |
| 4.7 | Project assignment + project filter | [x] |
| 4.8 | Notion-like task detail side panel | [x] |
| 4.9 | Checklist editing from task detail panel | [x] |
| 4.10 | Board / Table / Backlog view toggle | [x] |

---

## Phase 5 — Admin Page ✅ COMPLETE
| # | Task | Status |
|---|------|--------|
| 5.1 | Route /admin — owner-only | [x] |
| 5.2 | Team management — list, add, edit role, delete | [x] |
| 5.3 | Employee profile page /admin/staff/:id | [x] |
| 5.4 | Payment tracker — per-client billed/paid/outstanding + collection rate | [x] |
| 5.5 | Backend admin endpoints (CRUD staff, stats, payments) | [x] |

---

## Phase 6 — Role-Based Dashboards [~] IN PROGRESS
| # | Task | Status |
|---|------|--------|
| 6.1 | Owner/Admin dashboard (current full dashboard) | [x] — existing |
| 6.2 | Maintainer dashboard | [ ] |
| 6.3 | Staff/Employee dashboard | [ ] |
| 6.4 | Dashboard router by role | [ ] |

---

## Phase 7 — AI Assistant Improvements ✅ COMPLETE
| # | Task | Status |
|---|------|--------|
| 7.1 | Markdown rendering (react-markdown + remark-gfm) | [x] |
| 7.2 | Role-aware system prompt (owner/maintainer/staff context) | [x] |
| 7.3 | Legal/regulatory knowledge base in system prompt | [x] |
| 7.4 | Upload doc from chat + suggest client | [x] |
| 7.5 | Suggestion chips on first open | [x] |
| 7.6 | Typing indicator (animated dots) | [x] |
| 7.7 | Chat history passed to each message | [x] |

---

## Phase 8 — Settings / Teams Tab [~]
| # | Task | Status |
|---|------|--------|
| 8.1 | Settings > Teams clickable rows → employee page | [ ] |
| 8.2 | Role badge colour-coded in teams tab | [ ] |

---

## Phase 9 — Responsive Design ✅ COMPLETE
| # | Task | Status |
|---|------|--------|
| 9.1 | Mobile sidebar as Sheet drawer | [x] |
| 9.2 | Header responsive (search collapses to icon on mobile) | [x] |
| 9.3 | Tasks kanban 2-col on tablet, 1-col on mobile | [x] |
| 9.4 | Floating chat button visible on all screen sizes | [x] |

---

## SQLite Migration Applied
| Column | Table | Status |
|--------|-------|--------|
| project_id, tags, assignee_ids, start_date, position | tasks | [x] |
| ai_analyzed_at, last_edited_by, last_edited_at | documents | [x] |
| avatar_url | users | [x] |
| projects table | new | [x] |

---

## Progress Summary
- **Phases complete:** 0, 1, 2, 3, 4, 5, 7, 9 = **8 / 9 phases done**
- **Tasks complete:** 43 / 47
- **Remaining:** Phase 6 role dashboards (4 tasks) + Phase 8 settings teams (2 tasks)

