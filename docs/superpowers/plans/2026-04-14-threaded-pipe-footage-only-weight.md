# Threaded Pipe Footage-Only Weight Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Change `threaded_pipe` manhour weight formula from `diameter^1.5 × linear_feet × 0.1` to `linear_feet × K` (K=0.3) in both the TypeScript preview code and the authoritative SQL RPC, so small-bore threaded pipe receives realistic manhour allocations relative to welded pipe.

**Architecture:** Two places compute weight: `src/lib/manhour/calculate-weight.ts` (preview only) and the `create_manhour_budget` plpgsql RPC (authoritative). Both must change identically. The TypeScript change comes first so tests drive the design, then a new SQL migration mirrors the logic, then an integration test confirms end-to-end budget allocation.

**Tech Stack:** TypeScript (Vitest), PostgreSQL plpgsql, Supabase CLI, `./db-push.sh` script for migration pushes.

**Spec:** [`docs/superpowers/specs/2026-04-14-threaded-pipe-footage-only-weight-design.md`](../specs/2026-04-14-threaded-pipe-footage-only-weight-design.md)

---

## File Structure

**Created:**
- `supabase/migrations/<timestamp>_threaded_pipe_footage_only_weight.sql` — new migration replacing `create_manhour_budget` RPC

**Modified:**
- `src/lib/manhour/calculate-weight.ts` — add constants, split `threaded_pipe` branch from `pipe` branch, footage-only logic for threaded
- `src/lib/manhour/calculate-weight.test.ts` — update threaded_pipe expectations, add new cases (4" large-bore, size-missing-lf-present)
- `src/types/database.types.ts` — regenerated after migration push
- `tests/integration/manhour/budget-creation.test.ts` — may need a new `it()` block verifying mixed welded+threaded allocation

---

## Task 1: Update TypeScript calculateWeight for threaded_pipe footage-only

**Files:**
- Modify: `src/lib/manhour/calculate-weight.ts`
- Modify: `src/lib/manhour/calculate-weight.test.ts`

**Why first:** TypeScript is non-breaking (used only for preview UI). Lets us drive the constants + branch logic with tests before touching SQL. Once green, SQL migration is a straight port.

- [ ] **Step 1: Read the current calculate-weight.ts in full**

```bash
cat src/lib/manhour/calculate-weight.ts
```

Expected: familiarize with existing `buildEffectiveIdentityKey`, `usesLinearFeet`, `getFallbackWeight`, and the main `calculateWeight` function. Note that `usesLinearFeet` returns true for both `PIPE` and anything containing `THREADED` — we'll split that.

- [ ] **Step 2: Read the current test file to find all threaded_pipe assertions**

```bash
grep -n "threaded" src/lib/manhour/calculate-weight.test.ts
```

Expected: A list of line numbers. Key tests that will need updated expectations:
- `describe('threaded pipe with linear feet', ...)` around line 131 — whole block
- `'returns fixed weight of 1.0 for threaded_pipe with no size field'` around line 265
- `'handles linear_feet with invalid value by using diameter-based weight'` around line 361 — invalid lf cases for threaded
- `'pipe and threaded_pipe produce identical weights for same diameter + footage'` around line 483 — will explicitly diverge
- `'calculates weight for aggregate threaded_pipe with attributes'` around line 472

- [ ] **Step 3: Write the new failing tests for threaded_pipe footage-only**

Add these tests at the end of `src/lib/manhour/calculate-weight.test.ts` inside a new `describe('threaded_pipe footage-only formula (K=0.3)', ...)` block:

```typescript
describe('threaded_pipe footage-only formula (K=0.3)', () => {
  it('1 inch threaded pipe × 100 ft → 30 weight (linear_feet × 0.3)', () => {
    const identityKey = { size: '1', linear_feet: '100' };
    const result = calculateWeight(identityKey, 'threaded_pipe');

    expect(result.weight).toBeCloseTo(30, 4);
    expect(result.basis).toBe('linear_feet');
    expect(result.metadata).toEqual({ linearFeet: 100, factor: 0.3 });
  });

  it('2 inch threaded pipe × 50 ft → 15 weight (diameter ignored)', () => {
    const identityKey = { size: '2', linear_feet: '50' };
    const result = calculateWeight(identityKey, 'threaded_pipe');

    expect(result.weight).toBeCloseTo(15, 4);
    expect(result.basis).toBe('linear_feet');
    expect(result.metadata).toEqual({ linearFeet: 50, factor: 0.3 });
  });

  it('1/2 inch threaded pipe × 200 ft → 60 weight', () => {
    const identityKey = { size: '1/2', linear_feet: '200' };
    const result = calculateWeight(identityKey, 'threaded_pipe');

    expect(result.weight).toBeCloseTo(60, 4);
    expect(result.basis).toBe('linear_feet');
  });

  it('4 inch threaded pipe × 100 ft → 30 weight (locks large-bore limitation)', () => {
    // Known limitation: 4" threaded gets same per-foot weight as 1". This test
    // exists to lock current behavior so any future change is deliberate.
    const identityKey = { size: '4', linear_feet: '100' };
    const result = calculateWeight(identityKey, 'threaded_pipe');

    expect(result.weight).toBeCloseTo(30, 4);
    expect(result.basis).toBe('linear_feet');
  });

  it('threaded_pipe with linear_feet = 0 uses DEFAULT_LF × K = 15', () => {
    const identityKey = { size: '1', linear_feet: '0' };
    const result = calculateWeight(identityKey, 'threaded_pipe');

    expect(result.weight).toBeCloseTo(15, 4);
    expect(result.basis).toBe('fixed');
    expect(result.metadata).toMatchObject({ reason: 'missing_or_zero_linear_feet' });
  });

  it('threaded_pipe with missing linear_feet uses DEFAULT_LF × K = 15', () => {
    const identityKey = { size: '1' };
    const result = calculateWeight(identityKey, 'threaded_pipe');

    expect(result.weight).toBeCloseTo(15, 4);
    expect(result.basis).toBe('fixed');
    expect(result.metadata).toMatchObject({ reason: 'missing_or_zero_linear_feet' });
  });

  it('threaded_pipe with negative linear_feet uses DEFAULT_LF × K = 15', () => {
    const identityKey = { size: '1', linear_feet: '-50' };
    const result = calculateWeight(identityKey, 'threaded_pipe');

    expect(result.weight).toBeCloseTo(15, 4);
    expect(result.basis).toBe('fixed');
    expect(result.metadata).toMatchObject({ reason: 'missing_or_zero_linear_feet' });
  });

  it('threaded_pipe with size missing but linear_feet present uses footage formula', () => {
    const identityKey = { linear_feet: '100' };
    const result = calculateWeight(identityKey, 'threaded_pipe');

    expect(result.weight).toBeCloseTo(30, 4);
    expect(result.basis).toBe('linear_feet');
  });

  it('threaded_pipe with no data (no size, no linear_feet) uses DEFAULT_LF × K', () => {
    const identityKey = {};
    const result = calculateWeight(identityKey, 'threaded_pipe');

    expect(result.weight).toBeCloseTo(15, 4);
    expect(result.basis).toBe('fixed');
  });

  it('aggregate threaded_pipe reads total_linear_feet from attributes', () => {
    const identityKey = { pipe_id: 'abc-123' };
    const attributes = { size: '1', total_linear_feet: '150' };
    const result = calculateWeight(identityKey, 'threaded_pipe', attributes);

    expect(result.weight).toBeCloseTo(45, 4);
    expect(result.basis).toBe('linear_feet');
  });

  it('welded pipe formula is unchanged — 6" × 100 ft = diameter^1.5 × lf × 0.1', () => {
    const identityKey = { size: '6', linear_feet: '100' };
    const result = calculateWeight(identityKey, 'pipe');

    expect(result.weight).toBeCloseTo(Math.pow(6, 1.5) * 100 * 0.1, 4);
    expect(result.basis).toBe('linear_feet');
    expect(result.metadata).toMatchObject({ diameter: 6, linearFeet: 100 });
  });
});
```

- [ ] **Step 4: Run the new tests, confirm they FAIL**

Run: `npx vitest run src/lib/manhour/calculate-weight.test.ts -t "footage-only"`

Expected: 11 failing tests (weights come back 28.3, 14.7, etc. — the `^1.5` values).

- [ ] **Step 5: Update calculate-weight.ts — add constants and split the threaded branch**

Edit `src/lib/manhour/calculate-weight.ts`:

1. Add constants near the top of the file (after the `WeightResult` interface):

```typescript
/**
 * Threaded pipe installation factor (weight per linear foot).
 * Rationale: K=0.3 calibrates 100 ft threaded → 30 weight units, matching
 * the ~30 hrs/100 ft rule-of-thumb and yielding a ~1:5 ratio against 6" welded.
 */
const THREADED_PIPE_INSTALL_FACTOR = 0.3;

/**
 * Fallback footage for threaded_pipe when linear_feet is missing/invalid.
 * Conservative midpoint — enough to keep the component in the proportional
 * distribution, not so much that it over-allocates on missing data.
 */
const THREADED_PIPE_DEFAULT_LF = 50;
```

2. Update `usesLinearFeet` to only be consulted for welded `pipe` now. Rename and narrow:

```typescript
/**
 * Check if welded pipe component uses the diameter × linear_feet formula.
 * Threaded pipe has its own footage-only formula, handled separately.
 */
function usesWeldedPipeFootageFormula(componentType: string): boolean {
  return componentType.toUpperCase() === 'PIPE';
}

function isThreadedPipe(componentType: string): boolean {
  return componentType.toUpperCase().includes('THREADED');
}
```

3. Insert a dedicated threaded_pipe branch at the top of `calculateWeight`, BEFORE the existing size-normalization logic. The threaded branch must not depend on `size` at all:

```typescript
export function calculateWeight(
  identityKey: Record<string, unknown>,
  componentType: string,
  attributes?: Record<string, unknown>
): WeightResult {
  const effectiveKey = buildEffectiveIdentityKey(identityKey, attributes);

  // Dedicated branch for threaded_pipe — footage only, diameter ignored.
  if (isThreadedPipe(componentType)) {
    const linearFeetRaw = effectiveKey.linear_feet ?? effectiveKey.LINEAR_FEET;
    const linearFeet = parseLinearFeet(linearFeetRaw);

    if (linearFeet === null || linearFeet <= 0) {
      return {
        weight: THREADED_PIPE_DEFAULT_LF * THREADED_PIPE_INSTALL_FACTOR,
        basis: 'fixed',
        metadata: {
          reason: 'missing_or_zero_linear_feet',
          defaultLinearFeet: THREADED_PIPE_DEFAULT_LF,
          factor: THREADED_PIPE_INSTALL_FACTOR,
        },
      };
    }

    return {
      weight: linearFeet * THREADED_PIPE_INSTALL_FACTOR,
      basis: 'linear_feet',
      metadata: { linearFeet, factor: THREADED_PIPE_INSTALL_FACTOR },
    };
  }

  // ... rest of function (size-based logic) unchanged, but replace the
  // `usesLinearFeet(componentType)` call further down with
  // `usesWeldedPipeFootageFormula(componentType)` so only welded pipe
  // triggers the diameter × lf × 0.1 path.
}
```

4. Remove the old `usesLinearFeet` function (replaced by `usesWeldedPipeFootageFormula` + `isThreadedPipe`). If anything else imports it, update those imports.

5. Update `getFallbackWeight` — threaded no longer uses it (threaded never reaches that fallback path now). Simplify if no other callers need the threaded branch:

```typescript
function getFallbackWeight(_componentType: string): number {
  // Threaded_pipe has its own dedicated branch; all other components use 0.5.
  return 0.5;
}
```

- [ ] **Step 6: Run the new tests, confirm they PASS**

Run: `npx vitest run src/lib/manhour/calculate-weight.test.ts -t "footage-only"`

Expected: 11 passing tests.

- [ ] **Step 7: Run the FULL calculate-weight test file**

Run: `npx vitest run src/lib/manhour/calculate-weight.test.ts`

Expected: many failures in the OLD `describe('threaded pipe with linear feet', ...)` block and the older threaded-related tests. List them for the next step.

- [ ] **Step 8: Update or remove obsolete threaded tests**

For each old threaded test that now fails, decide:

1. **Old block `describe('threaded pipe with linear feet', ...)`** (around line 131): the formula changed. Update each test's expected value. For example:
   - `2 inch × 10 ft`: was `2.83 × 10 × 0.1 = 2.83`; now `10 × 0.3 = 3.0`.
   - `4 inch × 5 ft`: was `8 × 5 × 0.1 = 4.0`; now `5 × 0.3 = 1.5`.
   - `1 inch × 20 ft`: was `1 × 20 × 0.1 = 2.0`; now `20 × 0.3 = 6.0`.
   - `1/2 inch × 15 ft`: was `0.354 × 15 × 0.1 ≈ 0.53`; now `15 × 0.3 = 4.5`.
   - `2" × 0 linear feet`: was `0`; now `DEFAULT_LF × K = 15` with `basis: 'fixed'`.
   - `2" × 7.5 lf decimal`: was `2.83 × 7.5 × 0.1 ≈ 2.12`; now `7.5 × 0.3 = 2.25`.

   Also update `metadata` expectations — the new threaded branch returns `{ linearFeet, factor }`, not `{ diameter, linearFeet }`.

2. **`'returns fixed weight of 1.0 for threaded_pipe with no size field'`** (around line 265): rename + update. New behavior: threaded with no size/lf returns `DEFAULT_LF × K = 15`, basis `'fixed'`. If the test specifically asserts the old 1.0 behavior for documentation, update it to assert new behavior; don't preserve a misleading expectation.

3. **Invalid/negative linear_feet tests** (lines 361, 371, 381 for threaded_pipe): old behavior was "fall back to diameter^1.5". New behavior: fall back to `DEFAULT_LF × K = 15`. Update expected weights and metadata reasons.

4. **`'pipe and threaded_pipe produce identical weights for same diameter + footage'`** (around line 483): this assertion is no longer true. Change it to an explicit divergence test:

```typescript
it('pipe and threaded_pipe diverge — threaded ignores diameter, welded uses diameter^1.5 × lf × 0.1', () => {
  const identityKey = { pipe_id: 'abc' };
  const attributes = { size: '4', total_linear_feet: '20' };

  const pipeResult = calculateWeight(identityKey, 'pipe', attributes);
  const threadedResult = calculateWeight(identityKey, 'threaded_pipe', attributes);

  // Welded: 4^1.5 × 20 × 0.1 = 16
  expect(pipeResult.weight).toBeCloseTo(16, 4);
  // Threaded: 20 × 0.3 = 6 (diameter ignored)
  expect(threadedResult.weight).toBeCloseTo(6, 4);
});
```

5. **`'aggregate threaded_pipe with attributes'`** (around line 472): update expected weight for new formula; the aggregate path still resolves through `buildEffectiveIdentityKey`, so the test mostly changes the expected number.

- [ ] **Step 9: Run full calculate-weight test file — should be all green**

Run: `npx vitest run src/lib/manhour/calculate-weight.test.ts`

Expected: 100% passing.

- [ ] **Step 10: Run the full test suite — catch any other consumers**

Run: `npm test`

Expected: all tests pass. If any test outside `calculate-weight.test.ts` breaks (e.g. a snapshot comparing budget distributions, or a fixture that hard-coded a threaded weight), investigate: the test either needs its expected values updated, or there's a consumer we didn't know about. **Do not paper over with `toBeCloseTo` loosening — fix the actual expected value.**

- [ ] **Step 11: Commit**

```bash
git add src/lib/manhour/calculate-weight.ts src/lib/manhour/calculate-weight.test.ts
git commit -m "$(cat <<'EOF'
feat(manhour): threaded_pipe weight = linear_feet × K (footage-only)

Drops diameter scaling from threaded_pipe weight. Small-bore threaded
labor is approximately flat per foot across sizes; the diameter^1.5
exponent was under-allocating threaded pipe by ~3x relative to welded.

Welded pipe formula unchanged. Fitting weights unchanged.

Refs: docs/superpowers/specs/2026-04-14-threaded-pipe-footage-only-weight-design.md
EOF
)"
```

---

## Task 2: Create SQL migration — update create_manhour_budget RPC

**Files:**
- Create: `supabase/migrations/<UTC_timestamp>_threaded_pipe_footage_only_weight.sql`
- Regenerate: `src/types/database.types.ts` (no schema change expected, but run anyway for safety)

**Why this task:** The RPC is authoritative for budget allocation. TypeScript changes alone don't affect stored `budgeted_manhours`. This migration mirrors the TypeScript change in plpgsql so the next budget revision a PM creates will use the new formula.

- [ ] **Step 1: Check for recent migration timestamps (collision prevention)**

```bash
ls -lt supabase/migrations/ | head -5
```

Expected: most recent is `20260414151628_get_drawing_manhour_rollup.sql` or similar. Note the timestamp.

- [ ] **Step 2: Generate a UTC timestamp that is AFTER the most recent one**

```bash
date -u +%Y%m%d%H%M%S
```

Expected: something like `20260414160000`. If the output is within 1 second of the most recent migration, wait 2 seconds and re-run. Use the result as `<timestamp>` below.

- [ ] **Step 3: Create the migration file manually with the Write tool**

Filename: `supabase/migrations/<timestamp>_threaded_pipe_footage_only_weight.sql`

Content:

```sql
-- Migration: Update create_manhour_budget RPC to use footage-only formula for threaded_pipe
-- Rationale: diameter^1.5 × linear_feet × 0.1 over-weights diameter for small-bore threaded
--            (< 2"), under-allocating threaded pipe vs welded. New formula: linear_feet × K
--            where K = 0.3 (calibrated against 30 hrs/100 ft rule-of-thumb).
-- Welded pipe formula and fitting weights are UNCHANGED.
-- Note: existing components.manhour_weight values are NOT updated. PM must create a new
--       budget revision to apply the new formula.

CREATE OR REPLACE FUNCTION create_manhour_budget(
  p_project_id UUID,
  p_total_budgeted_manhours NUMERIC,
  p_revision_reason TEXT,
  p_effective_date DATE DEFAULT CURRENT_DATE
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_budget_id UUID;
  v_version_number INTEGER;
  v_total_components INTEGER;
  v_components_allocated INTEGER := 0;
  v_components_with_warnings INTEGER := 0;
  v_total_weight NUMERIC := 0;
  v_warnings JSONB := '[]'::JSONB;
  v_component RECORD;
  v_diameter NUMERIC;
  v_weight NUMERIC;
  v_linear_feet NUMERIC;
  v_budgeted_mh NUMERIC;
  v_is_aggregate BOOLEAN;
  v_size_source TEXT;
  -- Threaded pipe footage-only constants (keep in sync with src/lib/manhour/calculate-weight.ts)
  v_threaded_install_factor CONSTANT NUMERIC := 0.3;
  v_threaded_default_lf CONSTANT NUMERIC := 50;
BEGIN
  -- VALIDATION 1: Check permission
  IF NOT check_manhour_permission(p_project_id) THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'UNAUTHORIZED',
      'message', 'Only Owner, Admin, or Project Manager can create budgets'
    );
  END IF;

  -- VALIDATION 2: Check budget amount
  IF p_total_budgeted_manhours <= 0 THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'INVALID_BUDGET',
      'message', 'Total budgeted manhours must be greater than 0'
    );
  END IF;

  -- VALIDATION 3: Check project has components
  SELECT COUNT(*) INTO v_total_components
  FROM components
  WHERE project_id = p_project_id AND NOT is_retired;

  IF v_total_components = 0 THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'NO_COMPONENTS',
      'message', 'Project has no non-retired components'
    );
  END IF;

  -- GET NEXT VERSION NUMBER
  SELECT COALESCE(MAX(version_number), 0) + 1 INTO v_version_number
  FROM project_manhour_budgets
  WHERE project_id = p_project_id;

  -- CREATE BUDGET RECORD (trigger will deactivate previous active budget)
  INSERT INTO project_manhour_budgets (
    project_id,
    version_number,
    total_budgeted_manhours,
    revision_reason,
    effective_date,
    is_active,
    created_by
  ) VALUES (
    p_project_id,
    v_version_number,
    p_total_budgeted_manhours,
    p_revision_reason,
    p_effective_date,
    true,
    auth.uid()
  ) RETURNING id INTO v_budget_id;

  -- PHASE 1: Calculate weights for all components
  FOR v_component IN
    SELECT id, component_type, identity_key, attributes
    FROM components
    WHERE project_id = p_project_id AND NOT is_retired
  LOOP
    v_is_aggregate := (v_component.identity_key ? 'pipe_id');

    -- Read size and linear_feet from correct source
    -- Keep cast style identical to prior migration (20260206152542) to avoid
    -- silent behavior changes on components with existing data.
    IF v_is_aggregate THEN
      v_diameter := parse_size_diameter(COALESCE(v_component.attributes->>'size', ''));
      v_linear_feet := (v_component.attributes->>'total_linear_feet')::NUMERIC;
      v_size_source := 'attributes';
    ELSE
      v_diameter := parse_size_diameter(v_component.identity_key->>'size');
      v_linear_feet := (v_component.identity_key->>'linear_feet')::NUMERIC;
      v_size_source := 'identity_key';
    END IF;

    -- THREADED_PIPE: footage-only formula (diameter ignored)
    IF v_component.component_type = 'threaded_pipe' THEN
      IF v_linear_feet IS NULL OR v_linear_feet <= 0 THEN
        v_weight := v_threaded_default_lf * v_threaded_install_factor;
        v_components_with_warnings := v_components_with_warnings + 1;
        v_warnings := v_warnings || jsonb_build_object(
          'component_id', v_component.id,
          'identity_key', v_component.identity_key,
          'reason', format(
            'threaded_pipe missing/zero linear_feet from %s; using default %s ft × %s factor = %s',
            v_size_source, v_threaded_default_lf, v_threaded_install_factor,
            v_threaded_default_lf * v_threaded_install_factor
          )
        );
      ELSE
        v_weight := v_linear_feet * v_threaded_install_factor;
      END IF;

    -- WELDED PIPE with linear feet: unchanged formula
    ELSIF v_component.component_type = 'pipe'
          AND v_diameter IS NOT NULL AND v_diameter > 0
          AND v_linear_feet IS NOT NULL AND v_linear_feet > 0 THEN
      v_weight := POWER(v_diameter, 1.5) * v_linear_feet * 0.1;

    -- WELDED PIPE aggregate missing footage: diameter-only fallback with warning
    ELSIF v_component.component_type = 'pipe'
          AND v_is_aggregate
          AND v_diameter IS NOT NULL AND v_diameter > 0
          AND (v_linear_feet IS NULL OR v_linear_feet = 0) THEN
      v_weight := POWER(v_diameter, 1.5);
      v_components_with_warnings := v_components_with_warnings + 1;
      v_warnings := v_warnings || jsonb_build_object(
        'component_id', v_component.id,
        'identity_key', v_component.identity_key,
        'reason', 'Aggregate welded pipe has size but no total_linear_feet; using diameter-only weight'
      );

    -- OTHER COMPONENTS: existing diameter^1.5 or fixed fallback
    ELSIF v_diameter IS NULL OR v_diameter <= 0 THEN
      v_weight := 0.5;
      v_components_with_warnings := v_components_with_warnings + 1;
      v_warnings := v_warnings || jsonb_build_object(
        'component_id', v_component.id,
        'identity_key', v_component.identity_key,
        'reason', format('No parseable size from %s, fixed weight (0.5) assigned', v_size_source)
      );
    ELSE
      v_weight := POWER(v_diameter, 1.5);
    END IF;

    UPDATE components SET manhour_weight = v_weight WHERE id = v_component.id;

    v_total_weight := v_total_weight + v_weight;
    v_components_allocated := v_components_allocated + 1;
  END LOOP;

  -- VALIDATION 4: Check total weight is not zero
  IF v_total_weight = 0 THEN
    DELETE FROM project_manhour_budgets WHERE id = v_budget_id;
    RETURN jsonb_build_object(
      'success', false,
      'error', 'ZERO_WEIGHT',
      'message', 'Sum of component weights is zero, cannot distribute budget'
    );
  END IF;

  -- PHASE 2: Distribute manhours proportionally by weight
  FOR v_component IN
    SELECT id, manhour_weight
    FROM components
    WHERE project_id = p_project_id AND NOT is_retired
  LOOP
    v_budgeted_mh := ROUND((v_component.manhour_weight / v_total_weight) * p_total_budgeted_manhours, 4);
    UPDATE components SET budgeted_manhours = v_budgeted_mh WHERE id = v_component.id;
  END LOOP;

  RETURN jsonb_build_object(
    'success', true,
    'budget_id', v_budget_id,
    'version_number', v_version_number,
    'distribution_summary', jsonb_build_object(
      'total_components', v_total_components,
      'components_allocated', v_components_allocated,
      'components_with_warnings', v_components_with_warnings,
      'total_weight', ROUND(v_total_weight, 4),
      'total_allocated_mh', p_total_budgeted_manhours
    ),
    'warnings', v_warnings
  );
END;
$$;

COMMENT ON FUNCTION create_manhour_budget(UUID, NUMERIC, TEXT, DATE) IS
  'Create project manhour budget and auto-distribute to components by weight. '
  'threaded_pipe uses footage-only formula (linear_feet × 0.3); welded pipe and '
  'other components unchanged. SECURITY DEFINER, Owner/Admin/PM only.';
```

**Important notes for the implementer:**
- The constant block (`v_threaded_install_factor`, `v_threaded_default_lf`) MUST match the TypeScript values. If you change K, change both.
- Linear_feet cast style (`(jsonb->>'key')::NUMERIC`) is **identical** to the prior migration to avoid silent behavior changes. Do not introduce `NULLIF` or other defensive casts in this change — empty-string edge cases aren't covered by tests and shouldn't regress here.
- The `COMMENT ON FUNCTION` uses the full signature `(UUID, NUMERIC, TEXT, DATE)` — required because PostgreSQL may have ambiguity with overloads (see memory note about `calculate_earned_milestone_value`).
- **No materialized view refresh is needed.** This migration changes the RPC body only — it does not touch `progress_templates`, `project_progress_templates`, or `mv_template_milestone_weights`. The auto-refresh triggers from migration `20260210223621` handle template changes; weight-formula changes flow through to `components.manhour_weight` on the next budget revision.

- [ ] **Step 4: Verify no duplicate timestamp**

```bash
ls supabase/migrations/*.sql | xargs -n1 basename | cut -d'_' -f1 | sort | uniq -d
```

Expected: **empty output** (no duplicates). If anything shows, the new migration collided with an existing one — rename your file with timestamp + 1 second.

- [ ] **Step 4.5: Verify no overload ambiguity before pushing**

Before pushing, confirm exactly one `create_manhour_budget` function exists in the remote DB. Write a throwaway script (use the Write tool, not a heredoc):

`check-rpc-overloads.ts`:

```typescript
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.VITE_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

async function main() {
  const { data, error } = await supabase.rpc('execute_sql', {
    query: `
      SELECT
        p.proname,
        pg_get_function_identity_arguments(p.oid) AS args
      FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public' AND p.proname = 'create_manhour_budget';
    `
  });
  if (error) {
    // execute_sql may not exist; fall back to informational message
    console.log('Unable to query pg_proc directly. Manually verify in Supabase dashboard that only one create_manhour_budget overload exists.');
    return;
  }
  console.log(data);
}
main();
```

Run:

```bash
export VITE_SUPABASE_URL=$(grep VITE_SUPABASE_URL .env | cut -d= -f2 | tr -d '\r') && \
export SUPABASE_SERVICE_ROLE_KEY=$(grep SUPABASE_SERVICE_ROLE_KEY .env | cut -d= -f2 | tr -d '\r') && \
npx tsx check-rpc-overloads.ts && rm check-rpc-overloads.ts
```

Expected: exactly one row showing `create_manhour_budget` with args `p_project_id uuid, p_total_budgeted_manhours numeric, p_revision_reason text, p_effective_date date`. If `execute_sql` doesn't exist in this project, the script will print a fallback message — then manually check the Supabase SQL editor by running the query directly. **Do not proceed if there are multiple overloads** — drop the obsolete ones with an explicit `DROP FUNCTION` in the new migration.

- [ ] **Step 5: Push the migration**

```bash
./db-push.sh
```

Expected: output ending with `Finished supabase db push.` or similar success message. If you see `prepared statement "lrupsc_1_0" already exists`, it's benign — the migration still applied. If the push fails with a SQL error, read it carefully; the most likely cause is a mismatch in function signature (`DROP FUNCTION` first if needed).

- [ ] **Step 6: Verify the RPC was updated**

Write a throwaway verification script to confirm the new behavior on a test project. Use the Write tool to create `verify-threaded-weight.ts` in the project root:

```typescript
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.VITE_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

async function main() {
  // Query: find any threaded_pipe component with linear_feet data,
  // print its current manhour_weight. After a budget revision,
  // the weight should reflect lf × 0.3.
  const { data, error } = await supabase
    .from('components')
    .select('id, component_type, identity_key, attributes, manhour_weight')
    .eq('component_type', 'threaded_pipe')
    .not('attributes->total_linear_feet', 'is', null)
    .limit(3);

  if (error) { console.error(error); return; }
  console.log('Sample threaded_pipe components (weights not yet recalculated):');
  console.log(JSON.stringify(data, null, 2));
}
main();
```

Run:

```bash
export VITE_SUPABASE_URL=$(grep VITE_SUPABASE_URL .env | cut -d= -f2 | tr -d '\r') && \
export SUPABASE_SERVICE_ROLE_KEY=$(grep SUPABASE_SERVICE_ROLE_KEY .env | cut -d= -f2 | tr -d '\r') && \
npx tsx verify-threaded-weight.ts && rm verify-threaded-weight.ts
```

Expected: prints 0-3 components. This just confirms connectivity and schema. The weights shown are from the PREVIOUS budget revision — they won't change until a PM revises the budget. That's by design.

- [ ] **Step 7: Type regeneration — SKIP unless diff is clean**

Function body changes don't alter the RPC signature, so no regeneration is strictly required. If you do run it, inspect the diff first:

```bash
supabase gen types typescript --linked > /tmp/new-types.ts
diff src/types/database.types.ts /tmp/new-types.ts | head -50
```

**Do NOT include the regenerated file in this commit if the diff contains changes unrelated to this migration** (e.g. drift from other in-flight branches). If the diff is empty or reflects only comment updates from this migration, copy it over:

```bash
mv /tmp/new-types.ts src/types/database.types.ts
```

Otherwise, leave `src/types/database.types.ts` unchanged and skip to Step 8.

- [ ] **Step 8: Run full test suite again — nothing should break from SQL change**

Run: `npm test`

Expected: all green. TypeScript tests don't exercise the RPC directly unless an integration test does.

- [ ] **Step 9: Commit**

Only stage `database.types.ts` if its diff was clean per Step 7:

```bash
git add supabase/migrations/<timestamp>_threaded_pipe_footage_only_weight.sql
# If types were regenerated with a clean diff:
# git add src/types/database.types.ts
git commit -m "$(cat <<'EOF'
feat(db): threaded_pipe footage-only weight in create_manhour_budget RPC

Mirrors the TypeScript change in plpgsql. Existing components.manhour_weight
values are not updated by this migration; PMs must create a new budget
revision to apply the new formula.

The SQL constants (v_threaded_install_factor = 0.3, v_threaded_default_lf = 50)
must be kept in sync with src/lib/manhour/calculate-weight.ts.

Refs: docs/superpowers/specs/2026-04-14-threaded-pipe-footage-only-weight-design.md
EOF
)"
```

---

## Task 3: Integration test — mixed welded+threaded budget allocation

**Files:**
- Modify (or add `it` block to): `tests/integration/manhour/budget-creation.test.ts`

**Why this task:** The unit tests cover the TypeScript formula. This integration test covers the SQL RPC end-to-end: seed a project, call `create_manhour_budget`, assert allocations match the spec's expected table.

- [ ] **Step 1: Read existing budget-creation.test.ts to understand patterns**

Use the Read tool on `tests/integration/manhour/budget-creation.test.ts` in full. Find and note:

- The name of the existing component-seeding helper (may be `createTestProject`, `seedProjectWithComponents`, or inline `supabase.from('components').insert(...)` calls).
- The assertion style for component weights (exact match or `toBeCloseTo`).
- The existing test signatures — do they take projectId as a setup, or do they create one per test?

**Copy the exact seeding approach used by existing tests.** If the helper is inline, the new `it()` block should also seed inline using the same pattern.

- [ ] **Step 2: Inspect auth setup from budget-versioning.test.ts**

Use the Read tool on `tests/integration/manhour/budget-versioning.test.ts`. Find:

- How the test establishes an authenticated session (likely `supabase.auth.signInWithPassword` or a test-user helper).
- How the user gets the Owner/Admin/PM role required for `check_manhour_permission` to pass.
- Any `beforeAll` / `beforeEach` hooks that need to be mirrored.

**`create_manhour_budget` is SECURITY DEFINER with a permission check.** The test will silently return `{ success: false, error: 'UNAUTHORIZED' }` without an Owner/Admin/PM session. You must reuse the existing auth setup — not invent one.

- [ ] **Step 3: Determine the correct `field_weld` component type**

Run:

```bash
grep -rn "component_type.*field_weld\|component_type.*'weld'" src/types/database.types.ts supabase/migrations/ 2>/dev/null | head -20
```

Expected: find the canonical component_type string for field welds (likely `field_weld` or `weld`). Use this in the test fixture. **If field welds are modeled differently (e.g. as a separate table with no `component_type='field_weld'` rows), simplify the fixture to use 5 additional `fitting` components at 6" as stand-ins**, and add a comment explaining the substitution. The goal is verifying the threaded allocation math; the exact component_type for the "weld" role is secondary.

- [ ] **Step 4: Add the integration test**

Add a new `it` block inside the existing `describe('create_manhour_budget', ...)`:

```typescript
it('allocates threaded pipe proportionally using footage-only formula (K=0.3)', async () => {
  // Seed: 1×threaded_pipe aggregate 1" 100ft, 4×1" threaded fittings,
  //       1×welded pipe aggregate 6" 100ft, 5×6" field welds.
  const { projectId } = await createTestProjectWithComponents([
    {
      component_type: 'threaded_pipe',
      identity_key: { pipe_id: 'tp-1' },
      attributes: { size: '1', total_linear_feet: '100' },
    },
    ...Array.from({ length: 4 }, (_, i) => ({
      component_type: 'fitting' as const,
      identity_key: { tag: `tf-${i}`, size: '1' },
      attributes: {},
    })),
    {
      component_type: 'pipe',
      identity_key: { pipe_id: 'wp-1' },
      attributes: { size: '6', total_linear_feet: '100' },
    },
    ...Array.from({ length: 5 }, (_, i) => ({
      component_type: 'field_weld' as const,  // adjust if canonical name differs
      identity_key: { tag: `fw-${i}`, size: '6' },
      attributes: {},
    })),
  ]);

  const { data, error } = await supabase.rpc('create_manhour_budget', {
    p_project_id: projectId,
    p_total_budgeted_manhours: 1000,
    p_revision_reason: 'Initial budget — footage-only threaded test',
  });

  expect(error).toBeNull();
  expect(data).toMatchObject({ success: true });

  // Read back all components
  const { data: components } = await supabase
    .from('components')
    .select('component_type, identity_key, manhour_weight, budgeted_manhours')
    .eq('project_id', projectId);

  const threaded = components!.find(c => c.component_type === 'threaded_pipe')!;
  const welded = components!.find(c => c.component_type === 'pipe')!;
  const fittings = components!.filter(c => c.component_type === 'fitting');
  const welds = components!.filter(c => c.component_type === 'field_weld');

  // Per spec expected table:
  // threaded_pipe 1"×100ft: 100 × 0.3 = 30
  // fitting 1": 1^1.5 = 1 each, 4 total = 4
  // pipe 6"×100ft: 6^1.5 × 100 × 0.1 ≈ 146.969
  // field_weld 6": 6^1.5 ≈ 14.697 each, 5 total ≈ 73.485
  // Total: ~254.454

  expect(threaded.manhour_weight).toBeCloseTo(30, 2);
  fittings.forEach(f => expect(f.manhour_weight).toBeCloseTo(1, 2));
  expect(welded.manhour_weight).toBeCloseTo(146.969, 2);
  welds.forEach(w => expect(w.manhour_weight).toBeCloseTo(14.697, 2));

  const totalWeight = 30 + 4 + 146.969 + 5 * 14.697;
  expect(threaded.budgeted_manhours).toBeCloseTo((30 / totalWeight) * 1000, 1);
  expect(welded.budgeted_manhours).toBeCloseTo((146.969 / totalWeight) * 1000, 1);

  // Sanity check from spec: threaded + its fittings vs welded + its welds
  const threadedBundle = threaded.budgeted_manhours + fittings.reduce((a, f) => a + f.budgeted_manhours, 0);
  const weldedBundle = welded.budgeted_manhours + welds.reduce((a, w) => a + w.budgeted_manhours, 0);
  expect(threadedBundle + weldedBundle).toBeCloseTo(1000, 1);
  // The 1:5 design ratio is pipe-component-only (30:147). The bundled ratio
  // runs higher (~6.5×) because the welded bundle has 5 welds vs 4 fittings;
  // this is expected and doesn't indicate miscalibration.
  expect(weldedBundle / threadedBundle).toBeGreaterThan(5);
  expect(weldedBundle / threadedBundle).toBeLessThan(8);
});
```

**Note on `createTestProjectWithComponents`:** if a helper like this doesn't exist, look for what the other tests in `budget-creation.test.ts` use and mirror that. Do NOT invent a new helper — reuse existing infrastructure. If the setup is inline in other tests, copy that pattern.

- [ ] **Step 5: Run the integration test**

Run: `npx vitest run tests/integration/manhour/budget-creation.test.ts -t "footage-only"`

Expected: PASS. If it fails:
- If `field_weld` component_type doesn't exist, you already substituted `fitting` in Step 3 — adjust the filter in the assertions accordingly.
- If the RPC call errors with a permission issue, the test setup may not be establishing an authed user with Owner/Admin/PM role — revisit Step 2.
- If the weights are off by a known factor (e.g. exactly 10x), re-check `total_linear_feet` parsing — it's stored as string.

- [ ] **Step 6: Run the full integration test suite**

Run: `npx vitest run tests/integration/manhour/`

Expected: all existing manhour integration tests still pass. If `budget-versioning.test.ts` had threaded components with hardcoded expected weights, update those similarly to Task 1 Step 8.

- [ ] **Step 7: Run the full project test suite**

Run: `npm test`

Expected: green. Then `tsc -b` to confirm no type errors.

```bash
npx tsc -b
```

- [ ] **Step 8: Commit**

```bash
git add tests/integration/manhour/budget-creation.test.ts
git commit -m "$(cat <<'EOF'
test(manhour): verify threaded footage-only allocation end-to-end

Integration test seeds a mixed welded+threaded project and asserts
create_manhour_budget produces the expected per-component weights and
proportional hour allocations matching the spec's expected table.

Refs: docs/superpowers/specs/2026-04-14-threaded-pipe-footage-only-weight-design.md
EOF
)"
```

---

## Task 4: Final verification and release note

**Files:**
- None (validation only)

- [ ] **Step 1: Run the full CI-equivalent pipeline locally**

```bash
npm run lint && npx tsc -b && npm test
```

Expected: all steps pass.

- [ ] **Step 2: Inspect git log for the feature branch**

```bash
git log --oneline main..HEAD
```

Expected: 3 clean commits:
1. `feat(manhour): threaded_pipe weight = linear_feet × K (footage-only)`
2. `feat(db): threaded_pipe footage-only weight in create_manhour_budget RPC`
3. `test(manhour): verify threaded footage-only allocation end-to-end`

- [ ] **Step 3: Prepare a release note for users**

The spec calls out that users need to be told about the revision-reallocation behavior. Draft a short note (do NOT commit this to the repo automatically — surface it to the user so they decide where it goes):

> **Manhour allocation update — threaded pipe**
>
> We've updated how the system budgets manhours for threaded pipe. Threaded pipe weight is now based on linear footage alone (not pipe size), because field labor per foot is roughly the same across ½" / 1" / 2" threaded work. Fittings still scale by size, so fabrication labor is still captured there.
>
> **Action for PMs:** the next time you revise your project's manhour budget — even if you keep the same total hours — threaded pipe allocations will increase and welded pipe allocations will decrease correspondingly. Percent-complete by area/test-package may shift accordingly. Your existing active budget is unchanged until you revise it.

- [ ] **Step 4: Ready for review**

Report status to the user. Do NOT create a PR or push to main without explicit approval.

---

## Follow-ups (not in this plan — track separately)

- Calibrate K against actual labor data from a completed project (spec open question #1)
- Evaluate whether welded pipe needs similar recalibration for large bore (noted as known miscalibration in spec)
- Consider promoting K and DEFAULT_LF to `project_manhour_settings` if multiple projects need different values
