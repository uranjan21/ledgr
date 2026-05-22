# Graph Report - ca-desk  (2026-05-22)

## Corpus Check
- 94 files · ~26,449 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 386 nodes · 871 edges · 25 communities (24 shown, 1 thin omitted)
- Extraction: 86% EXTRACTED · 14% INFERRED · 0% AMBIGUOUS · INFERRED: 124 edges (avg confidence: 0.66)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `bcced120`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- [[_COMMUNITY_Community 0|Community 0]]
- [[_COMMUNITY_Community 1|Community 1]]
- [[_COMMUNITY_Community 2|Community 2]]
- [[_COMMUNITY_Community 3|Community 3]]
- [[_COMMUNITY_Community 4|Community 4]]
- [[_COMMUNITY_Community 5|Community 5]]
- [[_COMMUNITY_Community 6|Community 6]]
- [[_COMMUNITY_Community 7|Community 7]]
- [[_COMMUNITY_Community 8|Community 8]]
- [[_COMMUNITY_Community 9|Community 9]]
- [[_COMMUNITY_Community 10|Community 10]]
- [[_COMMUNITY_Community 11|Community 11]]
- [[_COMMUNITY_Community 12|Community 12]]
- [[_COMMUNITY_Community 13|Community 13]]

## God Nodes (most connected - your core abstractions)
1. `cn()` - 81 edges
2. `Button()` - 14 edges
3. `FirmUpdate` - 13 edges
4. `StaffCreate` - 13 edges
5. `ArchiveClientRequest` - 13 edges
6. `DeleteClientRequest` - 13 edges
7. `useAuth` - 12 edges
8. `Card()` - 11 edges
9. `CardContent()` - 11 edges
10. `api` - 11 edges

## Surprising Connections (you probably didn't know these)
- `seed_demo_data()` --calls--> `hash_password()`  [INFERRED]
  backend/app/seed/demo_data.py → backend/app/core/security.py
- `ChatRequest` --uses--> `User`  [INFERRED]
  backend/app/api/ai.py → backend/app/models/user.py
- `ReminderRequest` --uses--> `User`  [INFERRED]
  backend/app/api/ai.py → backend/app/models/user.py
- `DocumentQARequest` --uses--> `User`  [INFERRED]
  backend/app/api/ai.py → backend/app/models/user.py
- `ChatRequest` --uses--> `Document`  [INFERRED]
  backend/app/api/ai.py → backend/app/models/document.py

## Communities (25 total, 1 thin omitted)

### Community 0 - "Community 0"
Cohesion: 0.09
Nodes (41): api, ApiError, Message, STATUS_COLORS, CLIENT_TYPES, CLIENT_TYPES, PRIORITY_COLORS, STATUS_COLUMNS (+33 more)

### Community 1 - "Community 1"
Cohesion: 0.05
Nodes (49): cn(), Avatar(), AvatarBadge(), AvatarFallback(), AvatarGroup(), AvatarGroupCount(), AvatarImage(), CardAction() (+41 more)

### Community 2 - "Community 2"
Cohesion: 0.06
Nodes (38): create_client(), get_client(), list_clients(), update_client(), upsert_compliance_profile(), create_event(), list_events(), update_event() (+30 more)

### Community 3 - "Community 3"
Cohesion: 0.15
Nodes (19): archive_client(), ArchiveClientRequest, _delete_storage_objects(), DeleteClientRequest, FirmUpdate, hard_delete_client(), StaffCreate, AuditLog (+11 more)

### Community 4 - "Community 4"
Cohesion: 0.11
Nodes (26): plan_backlog(), call_claude(), call_claude_with_tools(), get_claude_client(), execute_tool(), fallback_copilot_answer(), firm_copilot(), generate_daily_brief() (+18 more)

### Community 5 - "Community 5"
Cohesion: 0.11
Nodes (17): generate_all_deadlines(), generate_client_deadlines(), refresh_statuses(), lifespan(), seed(), init_db(), nightly_refresh(), start_scheduler() (+9 more)

### Community 6 - "Community 6"
Cohesion: 0.13
Nodes (17): AssistantPanel(), LoginPage(), BillingPage(), ClientDetailPage(), ClientsPage(), CompliancePage(), Layout(), navItems (+9 more)

### Community 7 - "Community 7"
Cohesion: 0.17
Nodes (9): login(), register_firm(), add_staff(), get_current_user(), create_access_token(), decode_access_token(), hash_password(), verify_password() (+1 more)

### Community 8 - "Community 8"
Cohesion: 0.18
Nodes (10): CA-Desk, code:bash (cd backend), code:bash (curl -X POST http://127.0.0.1:8000/api/seed), code:bash (cd frontend), Deployment, Local Setup, MVP Limitations / Roadmap, Required Environment (+2 more)

### Community 9 - "Community 9"
Cohesion: 0.39
Nodes (7): create_invoice(), export_invoice_pdf(), list_invoices(), _pdf_escape(), _simple_invoice_pdf(), update_invoice(), InvoiceRead

### Community 10 - "Community 10"
Cohesion: 0.25
Nodes (7): Sheet: Categories, Sheet: Credit Cards, Sheet: Daily Expenses, Sheet: Monthly Expenses, Sheet: Payment Modes, Sheet: Recurring Obligations, Sheet: Sub Categories

### Community 11 - "Community 11"
Cohesion: 0.53
Nodes (4): create_task(), _enrich_task(), list_tasks(), update_task()

### Community 12 - "Community 12"
Cohesion: 0.33
Nodes (5): code:js (export default defineConfig([), code:js (// eslint.config.js), Expanding the ESLint configuration, React Compiler, React + TypeScript + Vite

## Knowledge Gaps
- **29 isolated node(s):** `User`, `ComplianceProfile`, `DashboardStats`, `Message`, `CLIENT_TYPES` (+24 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **1 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `cn()` connect `Community 1` to `Community 0`?**
  _High betweenness centrality (0.096) - this node is a cross-community bridge._
- **Why does `AIInteraction` connect `Community 4` to `Community 3`?**
  _High betweenness centrality (0.025) - this node is a cross-community bridge._
- **Why does `extract_doc()` connect `Community 4` to `Community 2`?**
  _High betweenness centrality (0.014) - this node is a cross-community bridge._
- **Are the 11 inferred relationships involving `FirmUpdate` (e.g. with `AuditLog` and `Client`) actually correct?**
  _`FirmUpdate` has 11 INFERRED edges - model-reasoned connections that need verification._
- **What connects `User`, `ComplianceProfile`, `DashboardStats` to the rest of the system?**
  _29 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Community 0` be split into smaller, more focused modules?**
  _Cohesion score 0.09 - nodes in this community are weakly interconnected._
- **Should `Community 1` be split into smaller, more focused modules?**
  _Cohesion score 0.05 - nodes in this community are weakly interconnected._