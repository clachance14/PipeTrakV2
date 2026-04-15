---
stepsCompleted: [1, 2]
inputDocuments: []
session_topic: 'Port TakeOffTrak weld-hexagon placement + updatable weld map into PipeTrak V2'
session_goals: 'Prioritized idea list + risk register + MVP cut line to feed /specify'
selected_approach: 'progressive-flow'
techniques_used: ['what-if-scenarios', 'assumption-reversal', 'scamper', 'moscow-prioritization']
ideas_generated: []
context_file: 'Weld Symbols & Weld Log — Implementation Spec (TakeOffTrak port)'
---

# Brainstorming Session Results

**Facilitator:** Cory
**Date:** 2026-04-14

## Session Overview

**Topic:** Port field-weld hexagon placement + updatable weld map into PipeTrak V2
**Goals:** Prioritized ideas, risk register, MVP cut line — raw material for `/specify`

## Technique Selection

**Approach:** Progressive Technique Flow

- **Phase 1 – Expansive Exploration:** *What If* scenarios on the 5 structural decisions
- **Phase 2 – Pattern Recognition:** *Assumption Reversal* on spec's givens
- **Phase 3 – Idea Development:** *SCAMPER* for fit/simplification
- **Phase 4 – Action Planning:** *MoSCoW* MVP cut line

## Ideas Generated

### Phase 1 — What If Scenarios (divergent)

**33 raw divergent ideas generated across 5 structural decisions + wildcards.**

### Phase 1 Decisions Locked

| # | Decision | Resolution |
|---|---|---|
| D1 | Where coordinates live | **NEW `drawing_placements` table** — generic, keyed by `(target_type, target_id)`. Future flange mapping reuses it. |
| D2 | Weld sequence semantics | **Keep PipeTrak `weld_number` string** ("W-001", "W-001.1"). Spec's integer `weld_sequence` is display-only, derived if needed. |
| D3 | Hexagon semantics | **Place = create.** Hexagon becomes the update UI for welder/NDE/size/etc. |
| D4 | Multi-page PDFs | **Each drawing row = its own placement scope** (per-page). |
| D5 | Repair visualization | **Each repair gets its own hexagon**, offset ~20px, **color-shifted by status** (active/accepted/rejected/pending-NDE). |
| Platform | Target devices | **Desktop/laptop only** for v1. Mobile deferred. |

**Open question for Phase 3:** what character(s) render inside the hexagon (weld_number is variable-length, repairs are longer)?

### Phase 2 — Assumption Reversals (14 reversals applied)

**Cuts to spec:** drop `weld_symbol_color` user pref, drop pre-placement weld type modal, drop required-size dropdown, drop session-scoped skipGaps toggle, drop gap-detection mid-placement dialog, drop dual export endpoint, drop thin popover, drop user style prefs migration, drop 3 server endpoints (replace with 2 RPCs + client).

**Kept from spec:** normalized [0..1] coordinates, per-project hex size + auto mode, 45° snap, dot + leader + hex visual model.

### Phase 2 Decisions Locked

| # | Decision | Resolution |
|---|---|---|
| L1 | Sequence lock model | **Resequence allowed during draft; frozen on first execution touch.** Stored as `projects.weld_numbering_locked_at` timestamp, set by trigger. |
| L2 | What counts as lock event | Welder assignment, date_welded, NDE result, milestone past Fit-up, status change, repair creation. NOT spec edits, hexagon drags, manual number edits. |
| L3 | Hexagon color | **Status-driven** (active=blue, accepted=green, rejected=red, pending-NDE=amber). Not a user pref. |
| L4 | Visual style prefs | **None for v1.** Hardcode `hexagon-pointy` shape, `outside-below` number placement. |
| L5 | Pre-placement form | **Eliminated.** Place hexagon → popover opens → fill specs (defaults from drawing's line/spec/material). |
| L6 | Hexagon popover scope | **Full `EditWeldDialog` equivalent** — welder, NDE, date, status, notes, specs. Not just specs. |
| L7 | Server endpoints | **2 RPCs only:** `create_field_weld_with_placement`, `recompute_weld_sequences`. Exports run client-side via `pdf-lib` + reuse `exportWeldLogToExcel`. |
| L8 | Gap-fill UX | Tool panel shows "Next: W-047" + small dropdown to pick a gap. No mid-placement modal. |



