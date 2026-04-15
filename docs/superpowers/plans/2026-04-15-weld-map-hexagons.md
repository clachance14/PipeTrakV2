# Weld Map Hexagons — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Enable PipeTrak users to click-and-drag on ISO drawings to place numbered hexagon symbols that create and then edit field welds, and export a paper-style "weld map" PDF with green hexagons overlaid on the original drawings.

**Architecture:** A new `drawing_placements` table stores normalized coordinates (dot + hexagon positions) and is generic enough to support future flange mapping. Hexagon placement reuses the existing `create_unplanned_weld` RPC for the weld, then inserts a placement row. Hexagons are rendered as an SVG overlay inside `PdfCanvas`, with positions computed from normalized floats × current canvas pixel size (no CSS transforms). Clicking a hexagon opens a Radix Popover containing the existing `EditWeldDialog` form. Weld numbers are frozen once any execution data lands (welder, NDE, milestone past Fit-up) via a project-level `weld_numbering_locked_at` timestamp. PDF export uses `pdf-lib` client-side, overlays each drawing's placements on the original PDF, and merges via `copyPages`.

**Tech Stack:** React 18, TypeScript strict, Supabase (PostgreSQL + RLS), TanStack Query, pdfjs-dist (existing render), pdf-lib (new for export), Radix UI (Popover), react-hook-form + zod (existing EditWeldDialog form), Vitest + Testing Library.

---

## Brainstorm inputs (locked decisions)

| Decision | Resolution |
|---|---|
| Coordinate storage | New `drawing_placements` table keyed by `(target_type, target_id)`; generic for future flange mapping |
| Weld numbering | Existing string `weld_number` ("W-001", "W-001.1") — no new integer sequence stored |
| Hexagon semantics | Placement = create (via existing `create_unplanned_weld` RPC + new placement insert); click = edit (via existing `EditWeldDialog` form) |
| Multi-page PDFs | Placements scoped to a single `drawings.id` (one row per PDF page already) |
| Repair rendering | Each repair gets its own hexagon, offset ~20px from parent, shares the parent's weld dot |
| Hexagon color | Status-driven: active=blue, accepted=green, rejected=red, pending-NDE=amber |
| Hexagon content | Top half: numeric portion of weld_number ("1", "47", "47.1"). Bottom half: welder stencil ("L-17"). Horizontal center line divides them. |
| Shape / prefs | Hardcoded `hexagon-pointy`. No user style prefs in v1. |
| Pre-placement form | Eliminated — place hexagon → popover opens → fill specs (defaults inherited from drawing's line/spec/material). |
| Gap-fill | Tool panel shows next available + optional dropdown of gaps. No modal interruption. |
| Lock lifecycle | `projects.weld_numbering_locked_at` timestamp, set by trigger on first execution touch (welder assigned, date_welded, NDE entered, milestone past Fit-up, status change, repair created) |
| Resequence | Allowed in draft phase via explicit button → `recompute_weld_sequences` RPC. Blocked in locked phase. |
| Hard-delete | Allowed in draft phase. Disallowed in locked phase (retire-only). |
| Target devices | Desktop/laptop only for v1. |

---

## File structure

### New files

| File | Responsibility |
|---|---|
| `supabase/migrations/YYYYMMDDHHMMSS_create_drawing_placements.sql` | Table + index + RLS + FK constraints |
| `supabase/migrations/YYYYMMDDHHMMSS_add_weld_numbering_lock.sql` | `projects.weld_numbering_locked_at` column + trigger |
| `supabase/migrations/YYYYMMDDHHMMSS_create_weld_placement_rpcs.sql` | `create_field_weld_with_placement`, `update_placement_position`, `recompute_weld_sequences` |
| `src/lib/weld-map/constants.ts` | Hex geometry, status colors (hex + pdf-lib RGB), hexagon size defaults |
| `src/lib/weld-map/coordinates.ts` | `screenToNormalized`, `normalizedToCanvas`, `snapToAngle` |
| `src/lib/weld-map/pdf-export.ts` | `exportWeldMapPdf(projectId | drawingId)` using pdf-lib |
| `src/hooks/useDrawingPlacements.ts` | Query: placements for a drawing / project |
| `src/hooks/useCreateFieldWeldWithPlacement.ts` | Mutation: create weld + placement atomically |
| `src/hooks/useUpdatePlacementPosition.ts` | Mutation: drag hexagon to new position |
| `src/hooks/useDeletePlacement.ts` | Mutation: delete placement (and cascade to weld in draft phase) |
| `src/hooks/useRecomputeWeldSequences.ts` | Mutation: draft-phase resequence |
| `src/hooks/useProjectLockState.ts` | Query: is this project's weld numbering locked? |
| `src/stores/useWeldMapToolStore.ts` | Zustand: tool active flag, pending weld type, hex size slider value, skipGaps |
| `src/components/weld-map/WeldMapToolPanel.tsx` | Tool activation + size slider + gap-fill dropdown + export button (Mapping mode only) |
| `src/components/weld-map/WeldHexagon.tsx` | Single hexagon renderer (dot + leader + hex SVG + number/stencil text) |
| `src/components/weld-map/WeldPlacementLayer.tsx` | Overlay on `PdfCanvas`: renders placements. Accepts `readOnly` prop — if true, hexagons are inert (no drag, no popover, no create). |
| `src/components/weld-map/WeldHexagonPopover.tsx` | Radix Popover wrapping `EditWeldDialogBody` — opens on hexagon click in Mapping mode only |
| `src/components/weld-map/LockBanner.tsx` | Banner shown when project is locked |
| `src/components/weld-map/ResequenceButton.tsx` | Button that triggers `useRecomputeWeldSequences`, hidden when locked |
| `src/pages/MappingPage.tsx` | `/mapping` — tabs for Field Welds (enabled) + Flange Mapping (disabled, "Coming soon"). Field Welds tab = drawing picker list. |
| `src/pages/MappingDrawingViewerPage.tsx` | `/mapping/drawings/:drawingId` — full-screen mapping viewer. Mounts `WeldMapToolPanel` + `WeldPlacementLayer` with `readOnly=false`. |
| `tests/**` | Colocated `.test.tsx`/`.test.ts` for every new unit + integration |
| `docs/superpowers/plans/2026-04-15-weld-map-hexagons.md` | This plan |

### Modified files

| File | Change |
|---|---|
| `src/components/drawing-viewer/PdfCanvas.tsx` | Add slot for overlay layer rendered inside the canvas container |
| `src/pages/DrawingViewerPage.tsx` | Mount `WeldPlacementLayer` with `readOnly=true` — hexagons visible, inert. Do NOT mount the tool panel. |
| `src/components/Sidebar.tsx` | Add `Mapping` nav entry under QC group |
| `src/App.tsx` | Wire `/mapping` and `/mapping/drawings/:drawingId` routes, both `<ProtectedRoute>` |
| `src/pages/WeldLogPage.tsx` | Add "Export Weld Map PDF" button |
| `src/pages/DrawingsPage.tsx` | Verify field welds appear in drawing row expansion + EditWeldDialog reachable |
| `src/components/drawing-viewer/DrawingComponentSidebar.tsx` | Verify field welds appear in sidebar BOM + EditWeldDialog reachable |
| `src/components/field-welds/EditWeldDialog.tsx` | Extract form body to `<EditWeldDialogBody>` so it can be reused inside a Popover |
| `src/types/database.types.ts` | Regenerate after each migration |

---

## Dependencies

- **New runtime dep**: `pdf-lib` (required for overlaying placements on existing PDFs — `@react-pdf/renderer` cannot modify an existing PDF). Install step in Phase 6.
- **Existing runtime deps reused**: `pdfjs-dist` (viewer rendering), `xlsx` (Excel export), `@react-pdf/renderer` (weld-log PDF export, separate from weld-map PDF).

## Open questions flagged during review

- **Repair hexagon stacking direction** — brainstorm D5 said "offset ~20px from parent." Stacking at `REPAIR_OFFSET_PX × repair_index` in diagonally? Away from the dot? Clockwise rotation around parent? **Decision needed before Task 4.2.** Default assumed: diagonally down-right (+20, +20), 2nd repair at (+40, +40). Flag for Cory at Phase 4.

## App navigation & modes

**New nav entry:** Sidebar group `QC` → add `Mapping` as a 4th item (after Welders, Weld Log, Needs Review) pointing to `/mapping`.

**Two viewer modes, one underlying `WeldPlacementLayer` component:**

| Route | Mode | Tool panel | Create hexagon | Drag hexagon | Edit popover |
|---|---|---|---|---|---|
| `/mapping` | Mapping picker | — | — | — | — |
| `/mapping/drawings/:drawingId` | **Mapping mode** (`readOnly=false`) | ✅ | ✅ | ✅ | ✅ |
| `/projects/:projectId/drawings/:drawingId/viewer` | **Read-only mode** (`readOnly=true`) | ❌ | ❌ | ❌ | ❌ (hexagons visible but inert) |

**Mapping page structure** (single page, two tabs):
- Tab 1: **Field Welds** — v1 scope of this plan. Shows drawing picker; clicking a drawing navigates to `/mapping/drawings/:drawingId`.
- Tab 2: **Flange Mapping** — disabled in v1 with "Coming soon" copy. Same infrastructure reused in v2 with `target_type='flange'`.

**Field weld edit entry points (all reach the same `<EditWeldDialogBody>` form):**
1. Mapping mode — hexagon click → Radix Popover (this plan creates)
2. Weld Log row → existing `EditWeldDialog` (already works)
3. `/drawings` page → drawing row expansion shows associated welds → edit link (this plan verifies / wires if missing)
4. DrawingViewer `DrawingComponentSidebar` BOM section → field welds appear as components → existing component edit flow (this plan verifies / wires if missing)

---

## Testing strategy

- **Unit tests** colocated next to every new module (Vitest + Testing Library)
- **Integration tests** in `tests/integration/weld-map.test.ts` for RPC behavior with real Supabase client (uses service role, isolated test project)
- **RLS tests** in `tests/integration/rls/weld-map.test.ts` for drawing_placements policies across roles
- **E2E placement flow** in `tests/e2e/weld-map-placement.spec.ts` (optional if Playwright already wired; otherwise defer)
- Coverage target: ≥70% overall, ≥80% for `src/lib/weld-map/**`, ≥60% for `src/components/weld-map/**` (matches CI gates)

---

## Phase 0 — Foundation (DB + constants)

### Task 0.1: Create `drawing_placements` migration

**Files:**
- Create: `supabase/migrations/YYYYMMDDHHMMSS_create_drawing_placements.sql`

- [ ] **Step 1: Check for recent migration timestamps**

```bash
ls -lt supabase/migrations/ | head -5
```

Wait 2+ seconds if another migration was just created (timestamp collision prevention per `supabase/CLAUDE.md`).

- [ ] **Step 2: Write migration file**

Create with content below (replace `YYYYMMDDHHMMSS` with actual UTC timestamp):

```sql
-- Create drawing_placements: generic table for positioning any target (field_weld today, flange tomorrow)
-- on a drawing using normalized [0..1] coordinates.

CREATE TABLE drawing_placements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  drawing_id UUID NOT NULL REFERENCES drawings(id) ON DELETE CASCADE,
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,

  -- What this placement points at (polymorphic, but enforced via CHECK + FK triggers)
  target_type TEXT NOT NULL CHECK (target_type IN ('field_weld')),
  target_id UUID NOT NULL,

  -- Normalized coordinates [0..1] against the post-rotation PDF mediabox.
  -- Weld dot = where the weld is on the pipe.
  -- Symbol = hexagon location.
  position_x DOUBLE PRECISION NOT NULL CHECK (position_x >= 0 AND position_x <= 1),
  position_y DOUBLE PRECISION NOT NULL CHECK (position_y >= 0 AND position_y <= 1),
  symbol_x   DOUBLE PRECISION NOT NULL CHECK (symbol_x   >= 0 AND symbol_x   <= 1),
  symbol_y   DOUBLE PRECISION NOT NULL CHECK (symbol_y   >= 0 AND symbol_y   <= 1),

  -- Render hint; v1 only supports hexagon-pointy. Kept as TEXT for future shapes.
  shape TEXT NOT NULL DEFAULT 'hexagon-pointy'
    CHECK (shape = 'hexagon-pointy'),

  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID NOT NULL REFERENCES users(id),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

  -- One placement per target for v1 (relax later if we show a weld on multiple drawings)
  UNIQUE (target_type, target_id)
);

CREATE INDEX idx_drawing_placements_drawing_id  ON drawing_placements(drawing_id);
CREATE INDEX idx_drawing_placements_project_id  ON drawing_placements(project_id);
CREATE INDEX idx_drawing_placements_target      ON drawing_placements(target_type, target_id);

-- updated_at trigger
CREATE OR REPLACE FUNCTION update_drawing_placement_timestamp()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_update_drawing_placement_timestamp
  BEFORE UPDATE ON drawing_placements
  FOR EACH ROW EXECUTE FUNCTION update_drawing_placement_timestamp();

-- Cascade delete: when a field_weld is deleted, drop its placement.
-- (We do this via trigger instead of FK because target_type is polymorphic.)
CREATE OR REPLACE FUNCTION delete_placement_on_field_weld_delete()
RETURNS TRIGGER AS $$
BEGIN
  DELETE FROM drawing_placements
  WHERE target_type = 'field_weld' AND target_id = OLD.id;
  RETURN OLD;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_delete_placement_on_field_weld_delete
  AFTER DELETE ON field_welds
  FOR EACH ROW EXECUTE FUNCTION delete_placement_on_field_weld_delete();

-- RLS
ALTER TABLE drawing_placements ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view placements in their organization"
ON drawing_placements FOR SELECT
USING (
  project_id IN (
    SELECT id FROM projects
    WHERE organization_id = (SELECT organization_id FROM users WHERE id = auth.uid())
  )
);

CREATE POLICY "Users can insert placements with permission"
ON drawing_placements FOR INSERT
WITH CHECK (
  project_id IN (
    SELECT id FROM projects
    WHERE organization_id = (SELECT organization_id FROM users WHERE id = auth.uid())
  )
  AND EXISTS (
    SELECT 1 FROM users
    WHERE id = auth.uid()
    AND role IN ('owner', 'admin', 'project_manager', 'foreman', 'qc_inspector')
  )
);

CREATE POLICY "Users can update placements with permission"
ON drawing_placements FOR UPDATE
USING (
  project_id IN (
    SELECT id FROM projects
    WHERE organization_id = (SELECT organization_id FROM users WHERE id = auth.uid())
  )
  AND EXISTS (
    SELECT 1 FROM users
    WHERE id = auth.uid()
    AND role IN ('owner', 'admin', 'project_manager', 'foreman', 'qc_inspector')
  )
);

CREATE POLICY "Users can delete placements if admin"
ON drawing_placements FOR DELETE
USING (
  project_id IN (
    SELECT id FROM projects
    WHERE organization_id = (SELECT organization_id FROM users WHERE id = auth.uid())
  )
  AND EXISTS (
    SELECT 1 FROM users
    WHERE id = auth.uid()
    AND role IN ('owner', 'admin', 'project_manager', 'foreman')
  )
);
```

- [ ] **Step 3: Check for timestamp collisions**

```bash
ls supabase/migrations/*.sql | xargs -n1 basename | cut -d'_' -f1 | sort | uniq -d
```

Expected: no output.

- [ ] **Step 4: Push migration**

```bash
./db-push.sh
```

Expected: success output. If you see `prepared statement already exists`, see `supabase/CLAUDE.md` CLI troubleshooting.

- [ ] **Step 5: Regenerate types + type-check**

```bash
supabase gen types typescript --linked > src/types/database.types.ts
tsc -b
```

- [ ] **Step 6: Commit**

```bash
git add supabase/migrations/*create_drawing_placements.sql src/types/database.types.ts
git commit -m "feat(weld-map): add drawing_placements table with RLS"
```

---

### Task 0.2: Add `projects.weld_numbering_locked_at` + lock trigger

**Files:**
- Create: `supabase/migrations/YYYYMMDDHHMMSS_add_weld_numbering_lock.sql`

**Design note (from review):** Only ONE trigger, on `field_welds`. Every meaningful "execution touch" either comes through `field_welds` columns (welder, date_welded, nde_result, status) or inserts a new row (repair). We intentionally do NOT add a trigger on `components.current_milestones` because that would require hardcoding milestone names in SQL — an anti-pattern called out in MEMORY.md. Progress past Fit-up is always accompanied by a field_welds update (welder assigned or weld date set), so field_welds coverage is sufficient.

- [ ] **Step 1: Wait 2+ seconds if Task 0.1 migration was just pushed**

```bash
sleep 2
```

- [ ] **Step 2: Write migration**

```sql
-- Add project-level lock timestamp for weld numbering.
-- Once any "execution touch" happens to any field weld in the project,
-- the numbering scheme is frozen — new welds append as next-available,
-- existing numbers cannot move.

ALTER TABLE projects
  ADD COLUMN weld_numbering_locked_at TIMESTAMPTZ,
  ADD COLUMN weld_numbering_locked_by UUID REFERENCES users(id);
  -- weld_numbering_locked_by is nullable: trigger may fire under service-role
  -- context where auth.uid() returns NULL (imports, backfills, edge functions).

COMMENT ON COLUMN projects.weld_numbering_locked_at IS
  'NULL = draft phase, numbering can be recomputed. NOT NULL = locked, numbers are append-only.';
COMMENT ON COLUMN projects.weld_numbering_locked_by IS
  'User who caused the lock. Nullable when lock fires under service-role context.';

-- Single trigger: detect first execution touch on any field weld in the project.
CREATE OR REPLACE FUNCTION lock_weld_numbering_on_execution_touch()
RETURNS TRIGGER AS $$
DECLARE
  v_project_id UUID;
  v_should_lock BOOLEAN := false;
BEGIN
  v_project_id := NEW.project_id;

  -- Already locked? Skip (idempotent).
  IF EXISTS (SELECT 1 FROM projects WHERE id = v_project_id AND weld_numbering_locked_at IS NOT NULL) THEN
    RETURN NEW;
  END IF;

  -- Detect a lock-worthy change on field_welds:
  IF TG_OP = 'INSERT' AND NEW.original_weld_id IS NOT NULL THEN
    v_should_lock := true;  -- repair created
  ELSIF TG_OP = 'UPDATE' THEN
    IF (OLD.welder_id IS NULL AND NEW.welder_id IS NOT NULL) THEN
      v_should_lock := true;
    ELSIF (OLD.date_welded IS NULL AND NEW.date_welded IS NOT NULL) THEN
      v_should_lock := true;
    ELSIF (OLD.nde_result IS NULL AND NEW.nde_result IS NOT NULL) THEN
      v_should_lock := true;
    ELSIF (OLD.status IS DISTINCT FROM NEW.status AND NEW.status != 'active') THEN
      v_should_lock := true;
    END IF;
  END IF;

  IF v_should_lock THEN
    UPDATE projects
    SET weld_numbering_locked_at = now(),
        weld_numbering_locked_by = auth.uid()  -- may be NULL under service-role
    WHERE id = v_project_id;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

COMMENT ON FUNCTION lock_weld_numbering_on_execution_touch() IS
  'Sets projects.weld_numbering_locked_at on first qualifying field_welds INSERT/UPDATE. Idempotent.';

CREATE TRIGGER trigger_lock_weld_numbering_on_execution_touch
  AFTER INSERT OR UPDATE ON field_welds
  FOR EACH ROW EXECUTE FUNCTION lock_weld_numbering_on_execution_touch();
```

- [ ] **Step 3: Push + regen types + type-check**

```bash
./db-push.sh
supabase gen types typescript --linked > src/types/database.types.ts
tsc -b
```

If `db-push.sh` fails partway, check actual DB state via a quick `psql` query before re-running (per MEMORY.md: CLI doesn't always wrap migrations in transactions).

- [ ] **Step 4: Write integration test**

```typescript
// tests/integration/weld-numbering-lock.test.ts
// Uses service-role client to set up a project with a field_weld,
// then triggers each lock-worthy event and asserts projects.weld_numbering_locked_at is set.
// Covered events: welder_id INSERT, date_welded INSERT, nde_result INSERT, status change, repair INSERT.
```

- [ ] **Step 5: Commit**

```bash
git add supabase/migrations/*add_weld_numbering_lock.sql src/types/database.types.ts tests/integration/weld-numbering-lock.test.ts
git commit -m "feat(weld-map): add weld_numbering_locked_at lock trigger"
```

---

### Task 0.3: Create RPCs for weld-map writes

**Files:**
- Create: `supabase/migrations/YYYYMMDDHHMMSS_create_weld_placement_rpcs.sql`

**Design notes (from review):**
1. **No delegation to `create_unplanned_weld`**. That RPC uses legacy role names (`'pm'`, `'qc'`) and would reject users whose `users.role` is `'project_manager'` or `'qc_inspector'`. New RPC inlines the inserts using modern role names.
2. **No `COLLATE "numeric"`**. That collation does not exist in this DB. Use plain `ORDER BY` (lex order is acceptable for v1; natural sort of drawing numbers is deferred to a separate concern).
3. **All three RPCs get `COMMENT ON FUNCTION` with full signatures** (MEMORY.md gotcha for overload disambiguation).
4. **`update_placement_position` includes org-scope check** — role check alone would let a foreman from org A move hexagons in org B.

- [ ] **Step 1: Wait 2+ seconds if Task 0.2 migration was just pushed**

```bash
sleep 2
```

- [ ] **Step 2: Write migration — create_field_weld_with_placement**

```sql
CREATE OR REPLACE FUNCTION create_field_weld_with_placement(
  p_project_id UUID,
  p_drawing_id UUID,
  p_weld_number TEXT,
  p_weld_type TEXT,
  p_weld_size TEXT,
  p_spec TEXT,
  p_schedule TEXT,
  p_base_metal TEXT,
  p_notes TEXT,
  p_position_x DOUBLE PRECISION,
  p_position_y DOUBLE PRECISION,
  p_symbol_x DOUBLE PRECISION,
  p_symbol_y DOUBLE PRECISION
) RETURNS JSON AS $$
DECLARE
  v_user_role TEXT;
  v_user_org UUID;
  v_project_org UUID;
  v_component_id UUID;
  v_field_weld_id UUID;
  v_placement_row drawing_placements%ROWTYPE;
  v_component_row components%ROWTYPE;
  v_field_weld_row field_welds%ROWTYPE;
BEGIN
  -- Permission check
  SELECT role, organization_id INTO v_user_role, v_user_org FROM users WHERE id = auth.uid();
  IF v_user_role NOT IN ('owner', 'admin', 'project_manager', 'foreman', 'qc_inspector') THEN
    RAISE EXCEPTION 'Insufficient permissions' USING ERRCODE = '42501';
  END IF;

  -- Org-scope check
  SELECT organization_id INTO v_project_org FROM projects WHERE id = p_project_id;
  IF v_project_org IS DISTINCT FROM v_user_org THEN
    RAISE EXCEPTION 'Project not in your organization' USING ERRCODE = '42501';
  END IF;

  -- Insert component
  INSERT INTO components (
    project_id, drawing_id, component_type, identity_key, current_milestones,
    last_updated_by
  ) VALUES (
    p_project_id, p_drawing_id, 'field_weld',
    jsonb_build_object('weld_number', p_weld_number),
    '{}'::jsonb,
    auth.uid()
  ) RETURNING id INTO v_component_id;

  -- Insert field_weld (1:1 sidecar)
  INSERT INTO field_welds (
    component_id, project_id, weld_type, weld_size, schedule, base_metal, spec,
    created_by
  ) VALUES (
    v_component_id, p_project_id, p_weld_type, p_weld_size, p_schedule, p_base_metal, p_spec,
    auth.uid()
  ) RETURNING id INTO v_field_weld_id;

  -- Insert placement
  INSERT INTO drawing_placements (
    drawing_id, project_id, target_type, target_id,
    position_x, position_y, symbol_x, symbol_y, created_by
  ) VALUES (
    p_drawing_id, p_project_id, 'field_weld', v_field_weld_id,
    p_position_x, p_position_y, p_symbol_x, p_symbol_y, auth.uid()
  ) RETURNING * INTO v_placement_row;

  -- Fetch full rows for return
  SELECT * INTO v_component_row FROM components WHERE id = v_component_id;
  SELECT * INTO v_field_weld_row FROM field_welds WHERE id = v_field_weld_id;

  RETURN json_build_object(
    'component', row_to_json(v_component_row),
    'field_weld', row_to_json(v_field_weld_row),
    'placement', row_to_json(v_placement_row)
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

COMMENT ON FUNCTION create_field_weld_with_placement(
  UUID, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT,
  DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION
) IS 'Atomically inserts a field_weld component + field_welds sidecar + drawing_placements row. Returns JSON with all three.';

GRANT EXECUTE ON FUNCTION create_field_weld_with_placement(
  UUID, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT,
  DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION
) TO authenticated;
```

- [ ] **Step 3: Write migration — update_placement_position (with org scope)**

```sql
CREATE OR REPLACE FUNCTION update_placement_position(
  p_placement_id UUID,
  p_symbol_x DOUBLE PRECISION,
  p_symbol_y DOUBLE PRECISION
) RETURNS JSON AS $$
DECLARE
  v_row drawing_placements%ROWTYPE;
  v_user_role TEXT;
  v_user_org UUID;
  v_placement_org UUID;
BEGIN
  SELECT role, organization_id INTO v_user_role, v_user_org FROM users WHERE id = auth.uid();
  IF v_user_role NOT IN ('owner', 'admin', 'project_manager', 'foreman', 'qc_inspector') THEN
    RAISE EXCEPTION 'Insufficient permissions' USING ERRCODE = '42501';
  END IF;

  -- Org-scope check: fetch the placement's project's org
  SELECT pr.organization_id INTO v_placement_org
  FROM drawing_placements dp JOIN projects pr ON dp.project_id = pr.id
  WHERE dp.id = p_placement_id;

  IF v_placement_org IS NULL THEN
    RAISE EXCEPTION 'Placement not found' USING ERRCODE = 'P0002';
  END IF;

  IF v_placement_org IS DISTINCT FROM v_user_org THEN
    RAISE EXCEPTION 'Placement not in your organization' USING ERRCODE = '42501';
  END IF;

  UPDATE drawing_placements
  SET symbol_x = p_symbol_x, symbol_y = p_symbol_y
  WHERE id = p_placement_id
  RETURNING * INTO v_row;

  RETURN row_to_json(v_row);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

COMMENT ON FUNCTION update_placement_position(UUID, DOUBLE PRECISION, DOUBLE PRECISION) IS
  'Updates symbol_x/symbol_y for a drawing placement. Org-scoped. Weld dot (position_x/y) is NOT updated.';

GRANT EXECUTE ON FUNCTION update_placement_position(UUID, DOUBLE PRECISION, DOUBLE PRECISION) TO authenticated;
```

- [ ] **Step 4: Write migration — recompute_weld_sequences**

```sql
CREATE OR REPLACE FUNCTION recompute_weld_sequences(p_project_id UUID)
RETURNS JSON AS $$
DECLARE
  v_locked TIMESTAMPTZ;
  v_user_role TEXT;
  v_user_org UUID;
  v_project_org UUID;
  v_updated_count INT := 0;
  v_cursor RECORD;
  v_repair_cursor RECORD;
  v_new_seq INT := 0;
  v_new_number TEXT;
  v_repair_index INT;
  v_prefix CONSTANT TEXT := 'W-';
  v_pad CONSTANT INT := 3;
BEGIN
  SELECT role, organization_id INTO v_user_role, v_user_org FROM users WHERE id = auth.uid();
  IF v_user_role NOT IN ('owner', 'admin', 'project_manager') THEN
    RAISE EXCEPTION 'Insufficient permissions' USING ERRCODE = '42501';
  END IF;

  SELECT organization_id INTO v_project_org FROM projects WHERE id = p_project_id;
  IF v_project_org IS DISTINCT FROM v_user_org THEN
    RAISE EXCEPTION 'Project not in your organization' USING ERRCODE = '42501';
  END IF;

  SELECT weld_numbering_locked_at INTO v_locked FROM projects WHERE id = p_project_id;
  IF v_locked IS NOT NULL THEN
    RAISE EXCEPTION 'Cannot recompute: weld numbering locked at %', v_locked
      USING ERRCODE = 'P0001';
  END IF;

  -- Iterate non-repair field welds in drawing order (lex sort for v1)
  FOR v_cursor IN
    SELECT c.id AS component_id, fw.id AS field_weld_id
    FROM components c
    JOIN field_welds fw ON fw.component_id = c.id
    LEFT JOIN drawings d ON c.drawing_id = d.id
    WHERE c.project_id = p_project_id
      AND c.component_type = 'field_weld'
      AND fw.original_weld_id IS NULL
      AND c.is_retired = false
    ORDER BY d.drawing_no_norm NULLS LAST, d.sheet_number NULLS LAST, c.created_at
  LOOP
    v_new_seq := v_new_seq + 1;
    v_new_number := v_prefix || LPAD(v_new_seq::TEXT, v_pad, '0');

    UPDATE components
    SET identity_key = jsonb_set(identity_key, '{weld_number}', to_jsonb(v_new_number))
    WHERE id = v_cursor.component_id;

    -- Renumber repairs of this weld as v_new_number || '.N' (direct children only; repair-of-repair not supported)
    v_repair_index := 0;
    FOR v_repair_cursor IN
      SELECT c2.id
      FROM components c2
      JOIN field_welds fw2 ON fw2.component_id = c2.id
      WHERE fw2.original_weld_id = v_cursor.field_weld_id
        AND c2.is_retired = false
      ORDER BY c2.created_at
    LOOP
      v_repair_index := v_repair_index + 1;
      UPDATE components
      SET identity_key = jsonb_set(identity_key, '{weld_number}', to_jsonb(v_new_number || '.' || v_repair_index))
      WHERE id = v_repair_cursor.id;
    END LOOP;

    v_updated_count := v_updated_count + 1;
  END LOOP;

  RETURN json_build_object('updated_count', v_updated_count);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

COMMENT ON FUNCTION recompute_weld_sequences(UUID) IS
  'Draft-phase only: renumbers all non-retired field welds in a project to W-001, W-002, ... preserving repair chains (X.1, X.2). Fails if weld_numbering_locked_at is set.';

GRANT EXECUTE ON FUNCTION recompute_weld_sequences(UUID) TO authenticated;
```

- [ ] **Step 5: Push + regen types + type-check**

```bash
./db-push.sh
supabase gen types typescript --linked > src/types/database.types.ts
tsc -b
```

- [ ] **Step 6: Commit**

```bash
git add supabase/migrations/*create_weld_placement_rpcs.sql src/types/database.types.ts
git commit -m "feat(weld-map): add RPCs for placement + resequence"
```

---

### Task 0.4: Weld-map constants module

**Files:**
- Create: `src/lib/weld-map/constants.ts`
- Test: `src/lib/weld-map/constants.test.ts`

- [ ] **Step 1: Write failing test**

```typescript
// src/lib/weld-map/constants.test.ts
import { describe, it, expect } from 'vitest';
import { HEX_SIZE, STATUS_COLORS, SHAPE_SVG_POINTS, PDF_HEX_RADIUS, HEX_PDF_ANGLE_OFFSET } from './constants';

describe('weld-map constants', () => {
  it('exposes hexagon-pointy SVG points matching 56x56 viewBox', () => {
    expect(SHAPE_SVG_POINTS['hexagon-pointy']).toBe('28,2 52,16 52,42 28,56 4,42 4,16');
  });

  it('defines status colors with both hex and pdf-lib rgb', () => {
    const active = STATUS_COLORS.active;
    expect(active.hex).toMatch(/^#[0-9A-F]{6}$/i);
    expect(active.rgb.r).toBeGreaterThanOrEqual(0);
    expect(active.rgb.r).toBeLessThanOrEqual(1);
  });

  it('defines a default hex size within the 28–120 range', () => {
    expect(HEX_SIZE.default).toBe(56);
    expect(HEX_SIZE.min).toBe(28);
    expect(HEX_SIZE.max).toBe(120);
  });

  it('scales PDF hex radius from hex_symbol_size', () => {
    expect(PDF_HEX_RADIUS(56)).toBe(27);
    expect(PDF_HEX_RADIUS(112)).toBe(54);
  });

  it('rotates PDF hex vertices so the point is up', () => {
    expect(HEX_PDF_ANGLE_OFFSET).toBeCloseTo(-Math.PI / 2, 5);
  });
});
```

- [ ] **Step 2: Run test, verify fail**

```bash
npm test -- src/lib/weld-map/constants.test.ts
```

Expected: FAIL ("Cannot find module './constants'").

- [ ] **Step 3: Implement constants**

```typescript
// src/lib/weld-map/constants.ts
export const HEX_SIZE = { default: 56, min: 28, max: 120 } as const;

// Status-driven colors (reverses TakeOffTrak spec's user pref).
// hex = SVG stroke; rgb = pdf-lib rgb() (values in [0,1]).
export const STATUS_COLORS = {
  active:       { hex: '#2563EB', rgb: { r: 0.145, g: 0.388, b: 0.922 } }, // blue
  accepted:     { hex: '#16A34A', rgb: { r: 0.086, g: 0.639, b: 0.290 } }, // green
  rejected:     { hex: '#DC2626', rgb: { r: 0.863, g: 0.149, b: 0.149 } }, // red
  pending_nde:  { hex: '#D97706', rgb: { r: 0.851, g: 0.467, b: 0.024 } }, // amber
  retired:      { hex: '#9CA3AF', rgb: { r: 0.612, g: 0.639, b: 0.686 } }, // grey
} as const;

export type WeldStatusColorKey = keyof typeof STATUS_COLORS;

// SVG viewBox for hexagon is 56×56. Only hexagon-pointy supported in v1.
export const SHAPE_SVG_POINTS = {
  'hexagon-pointy': '28,2 52,16 52,42 28,56 4,42 4,16',
} as const;

// PDF-side hex construction for pointy hexagons: 6 vertices around center,
// rotated -90° so the point is up. Used by pdf-lib export.
export const HEX_PDF_ANGLE_OFFSET = -Math.PI / 2;

// On screen hex is 56 px at baseline; in PDF use radius = round((size / 56) * 27).
export const PDF_HEX_RADIUS = (hexSize: number): number =>
  Math.round((hexSize / 56) * 27);

// Repair hexagon offset (pixels at 1.0 zoom) from its parent's symbol position.
// See open-question note at top of this plan for stacking direction.
export const REPAIR_OFFSET_PX = 20;
```

- [ ] **Step 4: Run test, verify pass**

```bash
npm test -- src/lib/weld-map/constants.test.ts
```

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/weld-map/constants.ts src/lib/weld-map/constants.test.ts
git commit -m "feat(weld-map): add hex geometry + status color constants"
```

---

### Task 0.5: Coordinate transform helpers

**Files:**
- Create: `src/lib/weld-map/coordinates.ts`
- Test: `src/lib/weld-map/coordinates.test.ts`

- [ ] **Step 1: Write failing test**

```typescript
// src/lib/weld-map/coordinates.test.ts
import { describe, it, expect } from 'vitest';
import { screenToNormalized, normalizedToCanvas, snapToAngle } from './coordinates';

describe('coordinates', () => {
  it('converts a screen click inside the canvas to [0..1]', () => {
    const canvas = { left: 100, top: 50, width: 800, height: 400 };
    expect(screenToNormalized(500, 250, canvas)).toEqual({ x: 0.5, y: 0.5 });
  });

  it('returns null for clicks outside the canvas', () => {
    const canvas = { left: 100, top: 50, width: 800, height: 400 };
    expect(screenToNormalized(50, 250, canvas)).toBeNull();
    expect(screenToNormalized(1000, 250, canvas)).toBeNull();
  });

  it('converts normalized back to canvas pixels', () => {
    expect(normalizedToCanvas({ x: 0.5, y: 0.5 }, 800, 400)).toEqual({ x: 400, y: 200 });
  });

  it('snaps a point to 45° increments from origin', () => {
    const origin = { x: 0.5, y: 0.5 };
    // A point slightly north-northeast of origin snaps to 45° (exact NE)
    const snapped = snapToAngle(origin, { x: 0.6, y: 0.41 });
    // Distance preserved, angle becomes exactly 45° from origin
    expect(snapped.x).toBeCloseTo(0.5 + (snapped.x - 0.5), 5);
    // Vector from origin should be equal-magnitude in x and y dims (45°)
    expect(Math.abs(snapped.x - origin.x)).toBeCloseTo(Math.abs(snapped.y - origin.y), 5);
  });
});
```

- [ ] **Step 2: Run test, verify fail**

```bash
npm test -- src/lib/weld-map/coordinates.test.ts
```

- [ ] **Step 3: Implement**

```typescript
// src/lib/weld-map/coordinates.ts
export interface CanvasBounds {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface NormalizedPoint {
  x: number;
  y: number;
}

export function screenToNormalized(
  clientX: number,
  clientY: number,
  canvas: CanvasBounds,
): NormalizedPoint | null {
  const relX = clientX - canvas.left;
  const relY = clientY - canvas.top;
  if (relX < 0 || relX > canvas.width) return null;
  if (relY < 0 || relY > canvas.height) return null;
  return { x: relX / canvas.width, y: relY / canvas.height };
}

export function normalizedToCanvas(
  p: NormalizedPoint,
  canvasWidth: number,
  canvasHeight: number,
): { x: number; y: number } {
  return { x: p.x * canvasWidth, y: p.y * canvasHeight };
}

// Snap target to nearest 45° angle from origin, preserving distance.
export function snapToAngle(origin: NormalizedPoint, target: NormalizedPoint): NormalizedPoint {
  const dx = target.x - origin.x;
  const dy = target.y - origin.y;
  const dist = Math.hypot(dx, dy);
  if (dist === 0) return target;
  const angle = Math.atan2(dy, dx);
  const step = Math.PI / 4; // 45°
  const snapped = Math.round(angle / step) * step;
  return {
    x: origin.x + Math.cos(snapped) * dist,
    y: origin.y + Math.sin(snapped) * dist,
  };
}
```

- [ ] **Step 4: Run test, verify pass**

- [ ] **Step 5: Commit**

```bash
git add src/lib/weld-map/coordinates.ts src/lib/weld-map/coordinates.test.ts
git commit -m "feat(weld-map): add coordinate transform helpers"
```

---

## Phase 1 — Placement UI foundations (no create yet)

### Task 1.1: `useDrawingPlacements` query hook

**Files:**
- Create: `src/hooks/useDrawingPlacements.ts`
- Test: `src/hooks/useDrawingPlacements.test.ts`

- [ ] **Step 1: Write failing test**

```typescript
// src/hooks/useDrawingPlacements.test.ts
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ReactNode } from 'react';
import { useDrawingPlacements } from './useDrawingPlacements';

vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: vi.fn(() => ({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockResolvedValue({ data: [{ id: 'p1' }], error: null }),
    })),
  },
}));

const wrapper = ({ children }: { children: ReactNode }) => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
};

describe('useDrawingPlacements', () => {
  it('returns placements for a drawing', async () => {
    const { result } = renderHook(() => useDrawingPlacements({ drawingId: 'd1' }), { wrapper });
    await waitFor(() => expect(result.current.data).toBeDefined());
    expect(result.current.data).toEqual([{ id: 'p1' }]);
  });
});
```

- [ ] **Step 2: Run test, verify fail**

- [ ] **Step 3: Implement**

```typescript
// src/hooks/useDrawingPlacements.ts
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import type { Database } from '@/types/database.types';

type Placement = Database['public']['Tables']['drawing_placements']['Row'];

export function useDrawingPlacements(params: { drawingId?: string; projectId?: string }) {
  const { drawingId, projectId } = params;
  return useQuery<Placement[]>({
    queryKey: ['drawing-placements', { drawingId, projectId }],
    enabled: Boolean(drawingId || projectId),
    queryFn: async () => {
      let q = supabase.from('drawing_placements').select('*');
      if (drawingId) q = q.eq('drawing_id', drawingId);
      else if (projectId) q = q.eq('project_id', projectId);
      const { data, error } = await q;
      if (error) throw error;
      return data ?? [];
    },
  });
}
```

- [ ] **Step 4: Run test, verify pass**

- [ ] **Step 5: Commit**

---

### Task 1.2: `useWeldMapToolStore` (Zustand)

**Files:**
- Create: `src/stores/useWeldMapToolStore.ts`
- Test: `src/stores/useWeldMapToolStore.test.ts`

- [ ] **Step 1: Write failing test**

```typescript
import { describe, it, expect, beforeEach } from 'vitest';
import { useWeldMapToolStore } from './useWeldMapToolStore';

describe('useWeldMapToolStore', () => {
  beforeEach(() => useWeldMapToolStore.setState(useWeldMapToolStore.getInitialState()));

  it('toggles tool active', () => {
    useWeldMapToolStore.getState().activate();
    expect(useWeldMapToolStore.getState().isActive).toBe(true);
    useWeldMapToolStore.getState().deactivate();
    expect(useWeldMapToolStore.getState().isActive).toBe(false);
  });

  it('stores hex size within bounds', () => {
    useWeldMapToolStore.getState().setHexSize(999);
    expect(useWeldMapToolStore.getState().hexSize).toBe(120);
    useWeldMapToolStore.getState().setHexSize(-5);
    expect(useWeldMapToolStore.getState().hexSize).toBe(28);
  });
});
```

- [ ] **Step 2: Run test, verify fail**

- [ ] **Step 3: Implement**

```typescript
// src/stores/useWeldMapToolStore.ts
import { create } from 'zustand';
import { HEX_SIZE } from '@/lib/weld-map/constants';

interface ToolState {
  isActive: boolean;
  hexSize: number;
  pickedGap: string | null;
  activate: () => void;
  deactivate: () => void;
  setHexSize: (n: number) => void;
  setPickedGap: (n: string | null) => void;
}

export const useWeldMapToolStore = create<ToolState>((set) => ({
  isActive: false,
  hexSize: HEX_SIZE.default,
  pickedGap: null,
  activate: () => set({ isActive: true }),
  deactivate: () => set({ isActive: false, pickedGap: null }),
  setHexSize: (n) => set({ hexSize: Math.max(HEX_SIZE.min, Math.min(HEX_SIZE.max, n)) }),
  setPickedGap: (n) => set({ pickedGap: n }),
}));
```

- [ ] **Step 4: Run test, verify pass**

- [ ] **Step 5: Commit**

---

### Task 1.3: `WeldHexagon` component (presentation only)

**Files:**
- Create: `src/components/weld-map/WeldHexagon.tsx`
- Test: `src/components/weld-map/WeldHexagon.test.tsx`

- [ ] **Step 1: Write failing test**

```typescript
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { WeldHexagon } from './WeldHexagon';

describe('WeldHexagon', () => {
  it('renders the numeric portion of weld_number in the top half', () => {
    render(
      <svg><WeldHexagon size={56} weldNumber="W-047" welderStencil="L-17" status="active" /></svg>
    );
    expect(screen.getByText('47')).toBeInTheDocument();
    expect(screen.getByText('L-17')).toBeInTheDocument();
  });

  it('renders repair weld number with dot notation', () => {
    render(<svg><WeldHexagon size={56} weldNumber="W-012.1" welderStencil="" status="pending_nde" /></svg>);
    expect(screen.getByText('12.1')).toBeInTheDocument();
  });

  it('renders empty bottom half when welder is null', () => {
    render(<svg><WeldHexagon size={56} weldNumber="W-001" welderStencil="" status="active" /></svg>);
    expect(screen.getByText('1')).toBeInTheDocument();
    expect(screen.queryByText('L-17')).toBeNull();
  });
});
```

- [ ] **Step 2: Run test, verify fail**

- [ ] **Step 3: Implement**

```tsx
// src/components/weld-map/WeldHexagon.tsx
import { SHAPE_SVG_POINTS, STATUS_COLORS, type WeldStatusColorKey } from '@/lib/weld-map/constants';

interface Props {
  size: number;
  weldNumber: string;        // "W-047" or "W-047.1"
  welderStencil: string;     // "L-17" or ""
  status: WeldStatusColorKey;
  selected?: boolean;
}

// Strip "W-" prefix and leading zeros; keep repair dot notation.
// "W-047" -> "47", "W-047.1" -> "47.1", "W-0" -> "0"
function displayNumber(weldNumber: string): string {
  const stripped = weldNumber.replace(/^[A-Za-z]+-?/, '');
  const [head, tail] = stripped.split('.');
  const headClean = String(parseInt(head ?? '0', 10));
  return tail !== undefined ? `${headClean}.${tail}` : headClean;
}

export function WeldHexagon({ size, weldNumber, welderStencil, status, selected }: Props) {
  const color = STATUS_COLORS[status].hex;
  // viewBox 56x56; we scale outer <g> by size/56
  const scale = size / 56;
  const filter = selected
    ? 'drop-shadow(0 0 4px rgba(59,130,246,0.8)) drop-shadow(0 0 8px rgba(59,130,246,0.5))'
    : undefined;
  return (
    <g transform={`scale(${scale})`} style={{ filter }} data-testid="weld-hexagon">
      <polygon
        points={SHAPE_SVG_POINTS['hexagon-pointy']}
        fill="white"
        stroke={color}
        strokeWidth={2.5}
      />
      <line x1={4} y1={29} x2={52} y2={29} stroke={color} strokeWidth={2} />
      <text
        x={28} y={18}
        textAnchor="middle" dominantBaseline="central"
        fill={color} fontSize={13} fontWeight={700}
      >
        {displayNumber(weldNumber)}
      </text>
      {welderStencil && (
        <text
          x={28} y={42}
          textAnchor="middle" dominantBaseline="central"
          fill={color} fontSize={11} fontWeight={700}
        >
          {welderStencil}
        </text>
      )}
    </g>
  );
}
```

- [ ] **Step 4: Run test, verify pass**

- [ ] **Step 5: Commit**

---

### Task 1.4: Extract `PdfCanvas` overlay slot

**Files:**
- Modify: `src/components/drawing-viewer/PdfCanvas.tsx`

**Overlay positioning contract (critical):** `PdfCanvas` positions the canvas element with inline styles: `left: panOffset.x`, `top: panOffset.y`, `width: nativeDims.width * zoom`, `height: nativeDims.height * zoom`. The overlay MUST be an absolutely-positioned sibling with the **same** `left/top/width/height` values so children rendered in normalized [0..1] × scaled-canvas space align perfectly with PDF content at any zoom/pan.

- [ ] **Step 1: Read existing file**

Read `src/components/drawing-viewer/PdfCanvas.tsx` — specifically lines 41-73 (zoom/pan state), 239-260 (mouse handlers), 281-326 (container + canvas JSX).

- [ ] **Step 2: Write failing test — overlay receives exact canvas dims**

```tsx
// src/components/drawing-viewer/PdfCanvas.test.tsx — add
it('passes exact pan/zoom and canvas pixel dims to renderOverlay', async () => {
  const overlayCtx = vi.fn();
  render(
    <PdfCanvas
      fileUrl="/fake.pdf"
      externalZoom={2}
      renderOverlay={(ctx) => { overlayCtx(ctx); return <div data-testid="ov" />; }}
    />,
  );
  await screen.findByTestId('ov');
  const lastCall = overlayCtx.mock.calls.at(-1)?.[0];
  expect(lastCall).toMatchObject({
    zoom: 2,
    panOffsetX: expect.any(Number),
    panOffsetY: expect.any(Number),
    canvasWidth: expect.any(Number),
    canvasHeight: expect.any(Number),
  });
  // Canvas pixel width must equal nativeWidth × zoom (matches PdfCanvas canvas style)
  expect(lastCall.canvasWidth).toBeGreaterThan(0);
});
```

- [ ] **Step 3: Run test, verify fail**

Expected: TypeScript error "Property 'renderOverlay' does not exist on type Props".

- [ ] **Step 4: Add `renderOverlay` prop + overlay div**

Props interface addition:
```typescript
renderOverlay?: (ctx: {
  canvasWidth: number;   // = nativeDims.width * zoom (PIXEL size of rendered canvas)
  canvasHeight: number;  // = nativeDims.height * zoom
  zoom: number;          // current zoom factor
  panOffsetX: number;    // current pan X in container px
  panOffsetY: number;    // current pan Y in container px
}) => React.ReactNode;
```

JSX addition (inside the container div, positioned as a sibling to the canvas, AFTER the canvas so it paints on top):

```tsx
{renderOverlay && nativeDims && (
  <div
    data-testid="pdf-overlay"
    style={{
      position: 'absolute',
      left: panOffset.x,
      top: panOffset.y,
      width: nativeDims.width * zoom,
      height: nativeDims.height * zoom,
      pointerEvents: 'none', // children opt in via pointerEvents: 'auto'
    }}
  >
    {renderOverlay({
      canvasWidth: nativeDims.width * zoom,
      canvasHeight: nativeDims.height * zoom,
      zoom,
      panOffsetX: panOffset.x,
      panOffsetY: panOffset.y,
    })}
  </div>
)}
```

- [ ] **Step 5: Run test, verify pass**

- [ ] **Step 6: Write second test — overlay tracks pan**

```tsx
it('moves overlay with the canvas on pan', async () => {
  const { container } = render(
    <PdfCanvas fileUrl="/fake.pdf" renderOverlay={() => <div data-testid="ov" />} />,
  );
  await screen.findByTestId('ov');
  const ov = container.querySelector('[data-testid="pdf-overlay"]') as HTMLElement;
  const canvas = container.querySelector('canvas') as HTMLElement;
  // Pan simulation via mousedown → mousemove on the container
  fireEvent.mouseDown(container.querySelector('.pdf-viewer-container')!, { clientX: 0, clientY: 0 });
  fireEvent.mouseMove(window, { clientX: 100, clientY: 50 });
  fireEvent.mouseUp(window);
  // Overlay must match canvas left/top after pan
  expect(ov.style.left).toBe(canvas.style.left);
  expect(ov.style.top).toBe(canvas.style.top);
});
```

- [ ] **Step 7: Run, verify pass. Commit.**

```bash
git add src/components/drawing-viewer/PdfCanvas.tsx src/components/drawing-viewer/PdfCanvas.test.tsx
git commit -m "feat(pdf-canvas): add renderOverlay prop for weld-map layer"
```

---

### Task 1.5: `WeldPlacementLayer` — renders existing placements (read-only first)

**Files:**
- Create: `src/components/weld-map/WeldPlacementLayer.tsx`
- Test: `src/components/weld-map/WeldPlacementLayer.test.tsx`

- [ ] **Step 1: Write failing test** — renders one `<WeldHexagon>` per placement at normalized × canvas-dim coords.

- [ ] **Step 2: Run, fail.**

- [ ] **Step 3: Implement** — iterate `useDrawingPlacements({ drawingId })` + join with field welds (separate `useFieldWelds` query) to get weld_number, welder stencil, and status. Render SVG positioned at `position * canvasWidth/Height`. Leader line from dot to symbol only if distance > 1px.

- [ ] **Step 4: Run, pass.**

- [ ] **Step 5: Commit.**

---

### Task 1.6: Wire overlay into `DrawingViewerPage` (READ-ONLY)

**Files:**
- Modify: `src/pages/DrawingViewerPage.tsx`

The drawing viewer shows hexagons but does NOT allow placement/drag/edit. All interactive flows live in the new Mapping viewer (Phase 2).

- [ ] **Step 1: Read existing file** and find where `<PdfCanvas>` is rendered.

- [ ] **Step 2: Add `renderOverlay` prop** passing `<WeldPlacementLayer drawingId={activeDrawingId} readOnly={true} />`.

- [ ] **Step 3: Verify `WeldPlacementLayer` has a `readOnly` prop** — if not, add it to the component's interface. When `readOnly`, the layer renders hexagons with `pointer-events: none`, skips the create-drag handlers, and does not open the popover on hexagon click.

- [ ] **Step 4: Test** — add a unit test that asserts no drag / no popover fires when `readOnly=true`.

- [ ] **Step 5: Manual smoke test** — existing placements (if any) should render in the correct spots. Seed one manually via SQL if needed. Verify clicking does nothing.

- [ ] **Step 6: Commit.**

---

## Phase 2 — Mapping page + create-weld flow

### Task 2.0a: Sidebar nav entry

**Files:**
- Modify: `src/components/Sidebar.tsx`
- Modify: `src/components/Sidebar.test.tsx`

- [ ] **Step 1: Write failing test** — assert QC group contains Mapping item linking to `/mapping`.
- [ ] **Step 2: Run, fail.**
- [ ] **Step 3: Add** the Mapping item to the QC group (MapPin icon from lucide-react is appropriate).
- [ ] **Step 4: Run, pass. Commit.**

### Task 2.0b: `MappingPage` with Field Welds / Flange tabs

**Files:**
- Create: `src/pages/MappingPage.tsx`
- Test: `src/pages/MappingPage.test.tsx`

- [ ] **Step 1: Write failing test** — page renders two tabs, "Field Welds" (active default) and "Flange Mapping" (disabled, "Coming soon" copy).
- [ ] **Step 2: Run, fail.**
- [ ] **Step 3: Implement** using Radix Tabs. Field Welds tab content = drawing picker list using existing `useDrawingsWithProgress` (or similar); each row links to `/mapping/drawings/:drawingId`. Flange Mapping tab shows a disabled "Coming in a future release" panel.
- [ ] **Step 4: Run, pass. Commit.**

### Task 2.0c: Route wiring

**Files:**
- Modify: `src/App.tsx`

- [ ] Add two `<ProtectedRoute>` routes: `/mapping` → `<MappingPage>` and `/mapping/drawings/:drawingId` → `<MappingDrawingViewerPage>` (stub component in this task; real implementation in 2.4).
- [ ] Commit.

---

### Task 2.1: `useCreateFieldWeldWithPlacement` hook

**Files:**
- Create: `src/hooks/useCreateFieldWeldWithPlacement.ts`
- Test: `src/hooks/useCreateFieldWeldWithPlacement.test.ts`

- [ ] **Step 1: Write failing test** — mocks `supabase.rpc('create_field_weld_with_placement', ...)`, verifies optimistic update on `['drawing-placements']` and `['field-welds']`.

- [ ] **Step 2: Run, fail.**

- [ ] **Step 3: Implement**, following the pattern in `src/hooks/useUpdateWelderAssignment.ts` (onMutate snapshot → patch → onError rollback → onSuccess invalidate).

- [ ] **Step 4: Run, pass.**

- [ ] **Step 5: Commit.**

---

### Task 2.2: `WeldMapToolPanel` component

**Files:**
- Create: `src/components/weld-map/WeldMapToolPanel.tsx`
- Test: `src/components/weld-map/WeldMapToolPanel.test.tsx`

Panel contents:
- "Enable placement tool" toggle (button with `cursor: crosshair` effect on parent when active)
- Hex size slider (28–120)
- "Next weld #: W-047" label + small dropdown showing gaps (if any) via `findNextWeldNumber` + gap list
- "Export Weld Map PDF" button (stub for Phase 6)
- "Resequence by Drawing Order" button (disabled if locked — Phase 5)

- [ ] Steps 1-5: TDD tests for toggle, slider clamping, gap dropdown presence.

---

### Task 2.3: Placement drag interaction in `WeldPlacementLayer`

**Files:**
- Modify: `src/components/weld-map/WeldPlacementLayer.tsx`

Event flow (per spec §5):
- mousedown on overlay (only when `toolStore.isActive`) → capture weldX/Y + symbolX/Y = same point
- mousemove → update symbol (shift = snap 45°) and show preview hexagon
- mouseup → call `useCreateFieldWeldWithPlacement` with inherited defaults from drawing (line/material/schedule)

- [ ] Steps 1-5: TDD for each phase of interaction. Integration test with mock RPC.

---

### Task 2.4: `MappingDrawingViewerPage` — full mapping viewer

**Files:**
- Create: `src/pages/MappingDrawingViewerPage.tsx`
- Test: `src/pages/MappingDrawingViewerPage.test.tsx`

This page renders the PDF for the selected drawing with full placement interactivity: tool panel, placement create, drag-to-reposition, popover edit.

- [ ] **Step 1: Write failing integration test** — renders `PdfCanvas` with `WeldPlacementLayer readOnly={false}` and `WeldMapToolPanel`. Toggling the tool and clicking the canvas fires `useCreateFieldWeldWithPlacement`.
- [ ] **Step 2: Run, fail.**
- [ ] **Step 3: Implement** — route reads `:drawingId` from URL, fetches the drawing (single record) + the project, renders `PdfCanvas` full-screen with `renderOverlay` mounting `<WeldPlacementLayer readOnly={false} />` and a floating `<WeldMapToolPanel>` in the top-right. Include a back link to `/mapping`.
- [ ] **Step 4: Run, pass. Commit.**

---

## Phase 3 — Edit popover

### Task 3.1: Extract `EditWeldDialogBody`

**Files:**
- Modify: `src/components/field-welds/EditWeldDialog.tsx`
- Create: `src/components/field-welds/EditWeldDialogBody.tsx`

- [ ] Extract the form body (everything inside the Dialog `<DialogContent>`) into `<EditWeldDialogBody fieldWeld={...} onSaved={...} />`. The existing `EditWeldDialog` becomes a thin wrapper that renders the body inside a Dialog shell.

- [ ] Test: existing `EditWeldDialog.test.tsx` still passes unchanged.

---

### Task 3.2: `WeldHexagonPopover`

**Files:**
- Create: `src/components/weld-map/WeldHexagonPopover.tsx`

- [ ] Wraps `EditWeldDialogBody` inside a Radix `<Popover>` anchored to the hexagon. Opens on hexagon click. Closes on outside click or Esc.

- [ ] TDD: open/close behavior, form submission invalidates field_welds query.

---

### Task 3.3: Drag-to-reposition existing hexagon

**Files:**
- Modify: `src/components/weld-map/WeldPlacementLayer.tsx`
- Create: `src/hooks/useUpdatePlacementPosition.ts`

- [ ] Hexagon mousedown → track drag, update local symbol_x/y, commit on mouseup via `update_placement_position` RPC. Weld dot stays locked.

- [ ] TDD for drag math; integration test with mocked RPC.

---

## Phase 4 — Status colors, repair hexagons, stencil rendering

### Task 4.1: Status→color mapping from field_weld + component state

**Files:**
- Create: `src/lib/weld-map/weld-status.ts`
- Test: `src/lib/weld-map/weld-status.test.ts`

- [ ] Pure function `computeWeldStatus(fieldWeld, component): WeldStatusColorKey`:
  - `status = 'rejected'` → 'rejected'
  - `status = 'accepted'` → 'accepted'
  - `nde_required && nde_result IS NULL` → 'pending_nde'
  - otherwise → 'active'
  - (retired handled separately)

- [ ] TDD for all branches.

---

### Task 4.2: Repair hexagons

**Files:**
- Modify: `src/components/weld-map/WeldPlacementLayer.tsx`

- [ ] Repairs (`field_welds.is_repair = true`) render at the parent's weld dot but with `symbol` offset by `REPAIR_OFFSET_PX × repair_index` (1st repair: +20, 2nd: +40, etc.). Same dot, same leader from dot, different hexagon stacked diagonally.

- [ ] TDD: mock a parent + 2 repairs, verify offset math.

---

### Task 4.3: Welder stencil live data

**Files:**
- Modify: `src/components/weld-map/WeldPlacementLayer.tsx`

- [ ] Join with `welders` via existing `useFieldWelds` enrichment (already returns welder). Pass `welder?.stencil ?? ''` to `<WeldHexagon>`.

- [ ] TDD: hexagon updates stencil after `useUpdateWelderAssignment` succeeds.

---

## Phase 5 — Lock lifecycle

### Task 5.1: `useProjectLockState`

**Files:**
- Create: `src/hooks/useProjectLockState.ts`
- Test: `src/hooks/useProjectLockState.test.ts`

- [ ] Returns `{ locked: boolean; lockedAt: Date | null; lockedBy: string | null }`.

---

### Task 5.2: `useRecomputeWeldSequences`

**Files:**
- Create: `src/hooks/useRecomputeWeldSequences.ts`

- [ ] Mutation calls `recompute_weld_sequences(projectId)` RPC. On success, invalidates `['field-welds']` and `['components']`. Shows toast with updated_count.

- [ ] TDD: success path + locked-project error path.

---

### Task 5.3: `LockBanner` + `ResequenceButton`

**Files:**
- Create: `src/components/weld-map/LockBanner.tsx`
- Create: `src/components/weld-map/ResequenceButton.tsx`

- [ ] Banner shows "Weld numbering locked on {date} by {user}. New welds append; existing numbers are read-only." when locked.
- [ ] ResequenceButton: disabled + tooltip "Cannot resequence: numbering locked on {date}" when locked. Otherwise triggers the mutation after a confirm dialog.

---

### Task 5.4: Hard-delete guard

**Files:**
- Modify: `src/hooks/useRetireFieldWeld.ts` (if used for hard-delete today — check current behavior)
- Modify: `src/components/weld-map/WeldHexagonPopover.tsx`

- [ ] If project is locked, hide the "Delete" button and expose only "Retire" (the existing soft-delete path). If not locked, expose both.

---

## Phase 6 — Exports

### Task 6.1a: Install `pdf-lib` dependency

- [ ] **Step 1: Install**

```bash
npm install pdf-lib
```

- [ ] **Step 2: Verify**

```bash
npm ls pdf-lib
```

Expected: `pdf-lib@<version>` listed.

- [ ] **Step 3: Commit lockfile change**

```bash
git add package.json package-lock.json
git commit -m "deps: add pdf-lib for weld-map export"
```

---

### Task 6.1b: Hex vertex math (pure function)

**Files:**
- Create: `src/lib/weld-map/pdf-hex-geometry.ts`
- Test: `src/lib/weld-map/pdf-hex-geometry.test.ts`

- [ ] **Step 1: Write failing test**

```typescript
import { describe, it, expect } from 'vitest';
import { computeHexVertices } from './pdf-hex-geometry';

describe('computeHexVertices', () => {
  it('returns 6 vertices equidistant from center', () => {
    const verts = computeHexVertices({ cx: 100, cy: 100, radius: 20 });
    expect(verts).toHaveLength(6);
    for (const [x, y] of verts) {
      expect(Math.hypot(x - 100, y - 100)).toBeCloseTo(20, 5);
    }
  });
  it('points up (first vertex is directly above center)', () => {
    const verts = computeHexVertices({ cx: 0, cy: 0, radius: 10 });
    const [x, y] = verts[0];
    expect(x).toBeCloseTo(0, 5);
    expect(y).toBeCloseTo(10, 5); // PDF y-up
  });
});
```

- [ ] **Step 2: Run, fail.**

- [ ] **Step 3: Implement**

```typescript
// src/lib/weld-map/pdf-hex-geometry.ts
import { HEX_PDF_ANGLE_OFFSET } from './constants';

export function computeHexVertices(params: { cx: number; cy: number; radius: number }): Array<[number, number]> {
  const { cx, cy, radius } = params;
  const verts: Array<[number, number]> = [];
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i + HEX_PDF_ANGLE_OFFSET;
    verts.push([cx + radius * Math.cos(a), cy + radius * Math.sin(a)]);
  }
  return verts;
}
```

- [ ] **Step 4: Run, pass. Commit.**

---

### Task 6.1c: Per-placement PDF draw function

**Files:**
- Create: `src/lib/weld-map/pdf-draw-placement.ts`
- Test: `src/lib/weld-map/pdf-draw-placement.test.ts`

Function draws dot + leader + hexagon + center line + top number + bottom stencil on a `PDFPage` using normalized coords.

- [ ] **Step 1: Write test using pdf-lib in-memory PDF**

```typescript
import { describe, it, expect } from 'vitest';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { drawPlacementOnPage } from './pdf-draw-placement';

describe('drawPlacementOnPage', () => {
  it('draws without throwing for a minimal placement', async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([600, 800]);
    const font = await doc.embedFont(StandardFonts.HelveticaBold);
    expect(() => drawPlacementOnPage({
      page, font,
      placement: { position_x: 0.5, position_y: 0.5, symbol_x: 0.6, symbol_y: 0.4 },
      weldNumber: 'W-042',
      welderStencil: 'L-17',
      status: 'active',
      hexSize: 56,
    })).not.toThrow();
  });

  it('flips PDF Y (normalized y=0 is top of screen, bottom of PDF)', () => {
    // Pure unit: extract the y-flip helper and test separately
    // (implementation detail — document the coord flip in the function)
  });
});
```

- [ ] **Step 2: Run, fail.**

- [ ] **Step 3: Implement the function**

Core math (from spec §7, adapted):

```typescript
// src/lib/weld-map/pdf-draw-placement.ts
import { PDFPage, PDFFont, rgb } from 'pdf-lib';
import { STATUS_COLORS, PDF_HEX_RADIUS, type WeldStatusColorKey } from './constants';
import { computeHexVertices } from './pdf-hex-geometry';

interface Params {
  page: PDFPage;
  font: PDFFont;
  placement: { position_x: number; position_y: number; symbol_x: number; symbol_y: number };
  weldNumber: string;
  welderStencil: string;
  status: WeldStatusColorKey;
  hexSize: number;
}

function displayNumber(weldNumber: string): string {
  const stripped = weldNumber.replace(/^[A-Za-z]+-?/, '');
  const [head, tail] = stripped.split('.');
  const headClean = String(parseInt(head ?? '0', 10));
  return tail !== undefined ? `${headClean}.${tail}` : headClean;
}

export function drawPlacementOnPage({ page, font, placement, weldNumber, welderStencil, status, hexSize }: Params) {
  const { width, height } = page.getSize();
  const color = rgb(STATUS_COLORS[status].rgb.r, STATUS_COLORS[status].rgb.g, STATUS_COLORS[status].rgb.b);
  const hexRadius = PDF_HEX_RADIUS(hexSize);

  const weldX = placement.position_x * width;
  const weldY = (1 - placement.position_y) * height;  // PDF y-flip
  const symX  = placement.symbol_x * width;
  const symY  = (1 - placement.symbol_y) * height;

  // 1. Leader line
  page.drawLine({ start: { x: weldX, y: weldY }, end: { x: symX, y: symY }, color, thickness: 2 });

  // 2. Weld dot
  page.drawCircle({ x: weldX, y: weldY, size: 3, color });

  // 3. White background behind hexagon (so original drawing is occluded)
  page.drawCircle({ x: symX, y: symY, size: hexRadius * 0.85, color: rgb(1, 1, 1) });

  // 4. Hexagon (6 line segments)
  const verts = computeHexVertices({ cx: symX, cy: symY, radius: hexRadius });
  for (let i = 0; i < 6; i++) {
    const a = verts[i]!;
    const b = verts[(i + 1) % 6]!;
    page.drawLine({ start: { x: a[0], y: a[1] }, end: { x: b[0], y: b[1] }, color, thickness: 2 });
  }

  // 5. Horizontal center line
  const halfW = hexRadius * Math.cos(Math.PI / 6);
  page.drawLine({ start: { x: symX - halfW, y: symY }, end: { x: symX + halfW, y: symY }, color, thickness: 2 });

  // 6. Weld number (top half)
  const numText = displayNumber(weldNumber);
  const numSize = Math.round((hexRadius / 27) * 11);
  const numWidth = font.widthOfTextAtSize(numText, numSize);
  page.drawText(numText, {
    x: symX - numWidth / 2,
    y: symY + hexRadius * 0.25, // above center line (PDF y-up)
    size: numSize, font, color,
  });

  // 7. Welder stencil (bottom half)
  if (welderStencil) {
    const stSize = Math.round((hexRadius / 27) * 9);
    const stWidth = font.widthOfTextAtSize(welderStencil, stSize);
    page.drawText(welderStencil, {
      x: symX - stWidth / 2,
      y: symY - hexRadius * 0.25 - stSize * 0.7,
      size: stSize, font, color,
    });
  }
}
```

- [ ] **Step 4: Run, pass. Commit.**

---

### Task 6.1d: Orchestrator `exportWeldMapPdf`

**Files:**
- Create: `src/lib/weld-map/pdf-export.ts`
- Test: `src/lib/weld-map/pdf-export.test.ts`

- [ ] **Step 1: Write test with 2 fixture PDFs**

Uses `tests/fixtures/weld-map/blank-iso-A.pdf` + `blank-iso-B.pdf` (generate these deterministically via a one-off `npx tsx scripts/generate-weld-map-fixtures.ts` that uses pdf-lib to create blank pages, committed to repo).

Test: compose 2 drawings with 3 placements each → verify output blob is a valid PDF, has 2 pages, and contains text matching each placement's weld number.

- [ ] **Step 2: Implement**

```typescript
// src/lib/weld-map/pdf-export.ts
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { drawPlacementOnPage } from './pdf-draw-placement';
// ... signature + impl per brainstorm doc; downloads each PDF via fetch,
// overlays placements using drawPlacementOnPage, strips pages > 0,
// uses mergedDoc.copyPages() to compose.
```

- [ ] **Step 3: Run, pass. Commit.**

---

### Task 6.1e: Fixture generator script

**Files:**
- Create: `scripts/generate-weld-map-fixtures.ts`
- Create: `tests/fixtures/weld-map/blank-iso-A.pdf` (generated)
- Create: `tests/fixtures/weld-map/blank-iso-B.pdf` (generated)

- [ ] Script generates 2 blank PDFs using pdf-lib. Commit both the script and the generated files (the files are small + deterministic, so committing them is cheaper than regenerating on every test run).

---

### Task 6.2: Mount export button + download flow

**Files:**
- Modify: `src/components/weld-map/WeldMapToolPanel.tsx`
- Modify: `src/pages/WeldLogPage.tsx`

- [ ] Tool panel button: "Export This Drawing's Weld Map" → calls `exportWeldMapPdf` with just active drawing + its placements.
- [ ] Weld log page button: "Export Project Weld Map" → calls with all drawings in project.
- [ ] Both use existing download-Blob pattern (see `useWeldLogPDFExport` for reference).

---

### Task 6.3: Extend `exportWeldLogToExcel` with Drawing column (if missing)

**Files:**
- Review: `src/lib/exportWeldLog.ts`

Per research, `'Drawing'` column is already present. No change needed — just verify.

- [ ] Step 1: Verify existing export includes drawing_no_norm column.
- [ ] Step 2: If any Phase 1 changes renamed columns, update tests.

---

### Task 6.4: "Show on drawing" deep link — DEFERRED

Per review: this is polish not required by the brainstorm decisions. Move to Appendix C (post-v1 follow-ups).

---

### Task 6.5: Verify field weld edit in Drawings page row expansion

**Files:**
- Modify (if needed): `src/pages/DrawingsPage.tsx` and/or the drawing-row expansion component

- [ ] **Step 1: Manual check** — expand a drawing row on `/drawings`. Do field-weld components appear? Is an edit affordance present that opens `EditWeldDialog`?
- [ ] **Step 2: If YES to both** — skip to commit with a note confirming. No code change needed.
- [ ] **Step 3: If NO** — write a failing test in `DrawingsPage.test.tsx` that asserts field welds show up and clicking the edit affordance opens the dialog.
- [ ] **Step 4: Implement** — the minimal addition needed. Likely just a query filter including `component_type='field_weld'` and wiring the edit button to `<EditWeldDialog>`.
- [ ] **Step 5: Run, pass. Commit.**

---

### Task 6.6: Verify field weld edit in DrawingViewer sidebar BOM

**Files:**
- Modify (if needed): `src/components/drawing-viewer/DrawingComponentSidebar.tsx`

- [ ] Same pattern as Task 6.5 — field welds should already appear since the sidebar is component-type-agnostic (per research). Verify the edit click opens `EditWeldDialog` (not the generic component dialog). If not, wire it through.

---

## Phase 7 — Integration & polish

### Task 7.1: End-to-end smoke test

- [ ] Manual run-through: fresh project → import drawings → place 5 hexagons → assign welders → run `recompute_weld_sequences` → enter NDE result → verify lock fires → attempt resequence → verify blocked → export PDF → verify hexagons render correctly.

### Task 7.2: RLS test suite

**Files:**
- Create: `tests/integration/rls/weld-map.test.ts`

- [ ] Tests: (i) user in different org cannot read placements, (ii) viewer role cannot insert, (iii) foreman can insert, (iv) admin can delete, (v) update_placement_position fails for viewer.

### Task 7.3: Update PROJECT-STATUS.md only

**Files:**
- Modify: `docs/PROJECT-STATUS.md`

- [ ] Add a one-paragraph entry for this feature under the completed features section (CLAUDE.md forbids creating standalone `.md` documentation files unless explicitly requested; the existing `docs/PROJECT-STATUS.md` is the one file to update).

### Task 7.4: Final verification

```bash
npm run lint && tsc -b && npm test -- --coverage && npm run build
```

- [ ] All pass. Coverage ≥70% overall, ≥80% on `src/lib/weld-map/**`.

---

## Appendix A — Deferred / explicitly out of scope

- Mobile/touch placement — desktop only for v1
- Profile-level user style prefs (hex shape, color, number placement) — hardcoded for v1
- Spec's session-scoped `skipGaps` dialog — replaced by tool panel dropdown
- Multi-drawing single placement (one weld, two hexagons on two drawings) — `UNIQUE (target_type, target_id)` enforces 1:1 for now
- Pipe-centerline detection / auto-snap to pipe — explicitly out of spec §11
- Undo/redo stack for placements — optional per spec §11

## Appendix B — Risk register

| Risk | Impact | Mitigation |
|---|---|---|
| `recompute_weld_sequences` rewrites `identity_key.weld_number` — breaks references in weld_log_sorting, exports, RT packages | HIGH | Trigger only in draft phase; lock prevents post-execution renumbering; unit tests for each downstream consumer |
| PDF viewer zoom/pan interaction with overlay pointer events | MED | `pointer-events: none` on overlay container + `pointer-events: auto` on individual hexagons; unit-test event propagation |
| Client-side pdf-lib with 50+ drawings can time out / OOM in browser | MED | Page-by-page sequential compose with progress bar; if >100 drawings, defer to edge function (out of scope for v1) |
| Lock triggers firing from existing projects during migration | HIGH | Migration does NOT backfill `weld_numbering_locked_at` — all existing projects start unlocked. If they already have welder/NDE data, the first new update will lock them. Acceptable — a no-op for already-complete projects. |
| Gap-fill dropdown race conditions (two users place simultaneously into same gap) | LOW | RPC relies on DB UNIQUE constraint on `(project_id, component_type, identity_key)` to reject duplicates; client retries with next-available. |

## Appendix C — Post-v1 follow-ups (flagged, not in scope)

- **"Show on drawing" deep-link** from weld log row → drawing viewer + focus hexagon with 3-second glow (was Task 6.4)
- **Standalone `docs/features/weld-map.md`** — write once CLAUDE.md-style docs are explicitly requested (was Task 7.3)
- **Flange mapping** — reuses `drawing_placements` with `target_type = 'flange'`
- **User-level style prefs** (shape, color theme, number placement)
- **Mobile placement flow** (touch + Apple Pencil)
- **Bulk placement-edit tool** (reposition multiple hexagons)
- **Weld-map snapshot at lock time** (preserves a baseline for audits)
- **Natural-sort of drawing_number** for `recompute_weld_sequences` ordering (today uses plain lex order; "P-10" sorts before "P-2")
- **Repair-of-repair chains** in `recompute_weld_sequences` (today only direct children are renumbered; nested repairs not supported)
