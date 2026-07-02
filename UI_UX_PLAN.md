# UI/UX Redesign Plan — Batch 1: Documents & WhatsApp

Status: **DRAFT — awaiting approval before any React changes** (per `UI_REDESIGN_PROMPT.md`).
Scope of this doc: the first two pages only — Documents (`DocumentWorkspace.tsx`) and WhatsApp (`WhatsAppPage.tsx`).

---

## 0. Two decisions I need before coding (details + my recommendation)

### A. Theme language: claymorphism vs. glassmorphism
`UI_REDESIGN_PROMPT.md` says "think glassmorphism," but this app already ships a **production claymorphism design system** (`@ledgr/ui`: teal `#114b3f`, gold `#c8a449`, Archivo/Fraunces, soft clay shadows, 8–10px radii) and the same prompt demands "strict theme consistency." These two pull in opposite directions.
- **My recommendation:** stay claymorphism. Introduce "award-worthy" polish through *motion, whitespace, hierarchy, and micro-interactions* — not a material swap. A glass layer on top of clay would look incoherent and break the rest of the app. If you want a glass accent, the safe place is a single hero/summary surface, not the working tables.

### B. WhatsApp: is it a chat inbox or a document-review queue?
`CORE_PAGES.md` describes WhatsApp as a **two-way message inbox** ("read and respond to WhatsApp messages without leaving the platform"). The **current code is not that** — it's a document *review queue* (accept/reject files clients sent). That's a big scope fork:
- **Option 1 (polish):** keep it as a document-review workspace, redesign for clarity. Low risk, no backend.
- **Option 2 (build the inbox):** add the actual conversation thread / reply UI described in CORE_PAGES. Needs backend (message history, send-message endpoint, provider wiring) — much larger, and Batch-1 would then be WhatsApp-only.
- **My recommendation:** Option 1 for this batch (frontend-only, matches what the backend supports today); track the chat-inbox as its own later batch.

---

## 1. Documents page (`DocumentWorkspace.tsx`)

### What the CA actually needs here
"For this client, what am I still waiting on, and what have I already got?" — then act: remind, map an uploaded file to a checklist line, or hand off to Filing when complete.

### What's good today (keep)
- Master-detail: client list (sorted most-pending-first) → that client's docs. Right pattern; keep it.
- Checklist grouped by service (GST/TDS/ITR/ROC/Audit) with per-group progress + "File now" hand-off.
- Upload → auto AI-extract; file detail dialog with summary/fields/link-to-checklist.

### Problems to fix
1. **Nested scrollbars (regression vs. the scroll model just shipped).** The right panel has two `Card scrollable maxHeight="45vh"` — "Required documents" and "Uploaded files" each scroll independently *inside* the panel. This is exactly the nested-scroll pattern we just removed from MasterDetail. → Flatten both into the page-native scroll (sticky client header, one page scrollbar).
2. **Two stacked cards compete.** Required vs. Uploaded are shown as equal siblings, but 90% of the work is on the checklist. → Restructure using the multi-view/tabs approach (below) so each view has room to breathe.
3. **Row density & alignment.** Checklist rows use inline flex-wrap styles (same class of misalignment we just fixed on Deadlines). → Convert to an aligned grid: `[status dot] Document · caption | status toggle | actions`.
4. **Uploaded-but-unmapped files are the real triage pain** (a file sitting unlinked = invisible work) but they're buried in the second card. → Give them a first-class "To map" surface.

### Proposed structure — right panel becomes 3 tabs (per client)
- **Checklist** (default): service-grouped required docs, aligned grid rows, progress per service, remind + "File now". Page-native scroll.
- **Files**: all uploaded files for the client (mapped + unmapped), with AI-analyzed state, details, delete. This is today's "Uploaded files" but full-width and aligned.
- **To map** (badge = count): only unmapped uploaded files, each with a one-click "map to checklist item" — turns the biggest hidden-work source into a fast queue. (Reuses the accept/link mutation that already exists.)

Left list, stat pills, upload, reminder dialog, and Filing hand-off all stay. No backend changes.

---

## 2. WhatsApp page (`WhatsAppPage.tsx`)  — assuming Option 1 (review queue)

### What the CA actually needs here
"What did clients just send me that I haven't dealt with?" → accept (and map to the right checklist line) or reject with a reason. Speed of triage is everything.

### What's good today (keep)
- Two tabs already: **By client** (master-detail) and **All documents** (global table). Good multi-view baseline.
- Accept-with-categorization dialog (maps into the checklist SSOT); reject-with-reason auto-replies on WhatsApp.
- Sticky table header + `overflow: clip` already applied (from the scroll pass).

### Problems to fix
1. **"To review" is the whole job, but it's not the landing focus.** By-client opens on the most-pending client, but the firm-wide "N waiting across everyone" isn't a first-class triage view. → Add a **Review queue** as the default tab: a single, time-ordered list of *only* pending docs across all clients, big Accept/Reject, keyboard-friendly. "By client" and "All documents" remain as the other two tabs.
2. **Accept dialog can't preview the file.** CA must open the file in a new tab, then come back to map it. → Add an inline preview (image/PDF) inside the accept dialog so classify-and-map is one screen.
3. **AI category suggestion (promised in CORE_PAGES) isn't surfaced.** → If the doc has an AI class/suggestion, pre-select the matching checklist item in the accept dialog and show a "suggested" chip. (Frontend-only if the field already exists; otherwise flag as needing backend — TBD, see questions.)
4. **Global table row alignment / action crowding** on mid widths. → Tighten columns; collapse View/Accept/Reject into consistent controls.

### Proposed structure — 3 tabs
- **Review queue** (default, badge = pending count): flat, newest-first list of pending docs only. Accept / Reject / View per row.
- **By client**: current master-detail (kept, cleaned up).
- **All documents**: current global table (kept, alignment tightened).

No backend changes for Option 1, *except* possibly the AI-suggestion pre-select (item 3) — depends on whether the review-queue payload already carries a suggested class.

---

## 3. Cross-cutting (both pages)
- Page-native scroll only — no inner scroll containers (continues the model just shipped in `MasterDetail.tsx`).
- Claymorphism tokens only; polish via motion (120/200ms, existing easing), whitespace, and hierarchy. Respect `prefers-reduced-motion`.
- Keep every existing mutation/endpoint and the SSOT sync (checklist owns doc status). This is a presentation-layer redesign.

---

## 4. Clarifying questions (please answer before I touch React)
1. **Theme** — confirm claymorphism (recommended) vs. introduce glass accents?
2. **WhatsApp scope** — Option 1 (polish the review queue, frontend-only, recommended) or Option 2 (build the real chat inbox, needs backend, becomes its own batch)?
3. **Documents tabs** — is the 3-tab split (Checklist / Files / To map) the right cut, or do you prefer to keep Required + Uploaded as one scrolling view (just de-nested)?
4. **AI suggestion in WhatsApp accept** — do you want the accept dialog to pre-select a checklist item from an AI suggestion now (may need a backend field), or leave mapping fully manual for this batch?

---

## 5. LOCKED DECISIONS (user, 2026-07-02)
1. **Theme → Full glassmorphism.** Apply glass to Documents + WhatsApp this batch. Keep brand DNA (teal `#114b3f` / gold `#c8a449`, Fraunces headings, Archivo body) — surfaces become frosted glass over a subtle teal/gold aurora backdrop. Accepted trade-off: these two pages will visually diverge from the other 8 until they're redone too.
2. **WhatsApp → polish the review queue** (frontend-only). 3 tabs: **Review queue** (default, firm-wide pending) / **By client** / **All documents**. Add inline file preview in the accept dialog.
3. **Documents → 3 tabs** per client: **Checklist** / **Files** / **To map**. Removes the nested `Card scrollable maxHeight=45vh` scrollbars (page-native scroll).
4. **Accept dialog mapping → manual** (no AI pre-select this batch).

### Implementation approach
- New scoped glass kit at `src/components/glass.tsx` (backdrop + frosted surfaces + glass master-detail atoms). Used ONLY by these two pages — `MasterDetail.tsx` stays as-is so Billing/other pages are unaffected.
- Page-native scroll preserved (no inner scroll containers).
- All existing endpoints/mutations and the checklist-SSOT sync kept; presentation-layer only.

## 6. COURSE CORRECTION (user, 2026-07-02) — override decision #1
The first pass built a bespoke glass kit (`components/glass.tsx`) that **replaced the app's global components** — PageHeader → GlassHero, package Tabs → GlassSegmented, plus a parallel glass master-detail. The user liked the look but flagged the real problem: it broke consistency with the global header / page shell / tabs / borders that every other page (Filing, Compliance, Billing) uses.

**Revised rule:** use the **global package components only** (`PageHeader`, `Tabs variant="underline"`, standard bordered `Card`/`TableShell`, shared `MasterDetail`), matching Filing. Enhance *layout*, not the component system. Deleted `components/glass.tsx`.

**What was KEPT from the redesign (layout wins, now on global components):**
- Documents right panel = 3 underline sub-tabs **Checklist / Files / To map** (no more nested `Card scrollable` scrollbars; page-native scroll via MasterDetail).
- "To map" queue: per-file `Select` maps an uploaded file to a required checklist item — real link (`status: received` + `document_id`), not just a status flip.
- Aligned checklist rows (grid, themed borders); progress bar + "Remind"/"File now" per service.
- WhatsApp = 3 underline tabs **Review queue** (default, firm-wide pending, newest-first) / **By client** / **All documents**; inline file preview (image/PDF) in the accept dialog.
- All existing endpoints/mutations + checklist-SSOT sync unchanged.

Verified: tsc clean, vite build clean. Browser click-through still blocked (Chrome extension unreachable + preview port held by the running dev server).

## Progress log
- 2026-07-02: Plan drafted; questions answered; glass kit built (Documents + WhatsApp). User course-corrected: keep global components, enhance layout only. Reverted glass → global `PageHeader`/`Tabs`/`MasterDetail`; kept the 3-tab structure, To-map queue, Review-queue tab, and inline accept preview. tsc + build green.
