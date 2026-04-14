# Threaded Pipe Footage-Only Weight — Design Spec

**Date:** 2026-04-14
**Status:** Draft (pending review)
**Author:** Cory LaChance (with Claude)

---

## Problem

Threaded pipe components receive too few manhours relative to the labor they actually represent. On recent projects, threaded runs consistently look under-allocated next to welded pipe of comparable complexity.

The current weight formula for `threaded_pipe` is:

```
weight = diameter^1.5 × linear_feet × 0.1
```

Applied to typical small-bore runs:

| Component | Formula | Weight |
|---|---|---|
| 1" threaded pipe (100 ft) | `1.0^1.5 × 100 × 0.1` | **10** |
| 2" threaded pipe (100 ft) | `2.83 × 100 × 0.1` | **28.3** |
| 6" welded pipe (100 ft) | `14.7 × 100 × 0.1` | **147** |
| 12" welded pipe (100 ft) | `41.6 × 100 × 0.1` | **416** |

Industry rule-of-thumb install manhours per 100 ft:

- 1" threaded: ~30 hrs
- 6" welded: ~150 hrs → real ratio **5×**, model says **14.7×**
- 12" welded: ~300 hrs → real ratio **10×**, model says **41.6×**

Root cause is the `diameter^1.5` exponent. Threaded systems are nearly all ≤ 2" small-bore where labor-per-foot is relatively flat across sizes (½"/1"/2" threaded install is within ~20% of each other in practice). The `^1.5` exponent punishes small diameters disproportionately and widens the gap versus welded pipe beyond what the real manhour ratios justify.

## Mental Model

Manhour allocation across a threaded pipe run has two labor components, each captured by a different entity in the system:

| Labor type | Captured by |
|---|---|
| **Installation** (hanging, routing, supporting the run) | `threaded_pipe` component weight |
| **Fabrication** (threading joints, assembling, tightening) | `fitting` components (each weighted `diameter^1.5`) |

This architecture is correct — installation scales with footage, fabrication scales with joint count. More footage generally yields more fittings, so fabrication labor already scales with run length via the fitting components themselves.

What's wrong is how `threaded_pipe` itself is weighted: it should capture installation labor only, and that labor is footage-driven — not diameter-driven.

## Change

### Formula update

| Component type | Before | After |
|---|---|---|
| `threaded_pipe` (has `linear_feet`) | `diameter^1.5 × linear_feet × 0.1` | `linear_feet × K` |
| `threaded_pipe` (no `linear_feet`, has `diameter`) | `diameter^1.5` (with warning) | `DEFAULT_LF × K` (with warning) |
| `threaded_pipe` (no data) | `1.0` fallback | `DEFAULT_LF × K` fallback |
| `pipe` (welded) | `diameter^1.5 × linear_feet × 0.1` | **unchanged** |
| `fitting` | `diameter^1.5` | **unchanged** |
| All other components | `diameter^1.5` | **unchanged** |

### Constants

- **K = 0.3** — installation weight per linear foot of threaded pipe.
  - Calibration: 100 ft of threaded pipe → 30 weight units, yielding a ~1:5 ratio against 100 ft of 6" welded pipe (147 weight), matching the ~30 hrs vs 150 hrs rule-of-thumb.
- **DEFAULT_LF = 50 ft** — assumed footage when `linear_feet` is missing.
  - Rationale: 50 ft is a deliberate conservative midpoint — long enough to signal "this component represents meaningful labor" (so it doesn't get starved out of the proportional distribution), short enough to avoid over-allocating hours to a component whose footage is unknown. Still emits a warning so the PM sees the missing data and can edit the component. Can be calibrated against observed medians once we have field data from real projects.

### Known miscalibrations left in place

This spec fixes threaded_pipe only. The welded-pipe formula (`diameter^1.5 × linear_feet × 0.1`) also over-weights large diameters relative to real manhour ratios — e.g. 12" welded at 416 weight vs ~300 hrs would imply a ~13.9× gap to 1" threaded (30 weight / 30 hrs), where real-world ratio is ~10×. We accept that for now because:

1. Brownfield petrochem projects skew heavily to small-bore threaded labor being *the* chronically under-allocated category, which is what superintendents notice first.
2. Welded pipe is almost always paired with weld components that carry their own weight, so the run-component over-weighting is partially absorbed.
3. Adjusting the welded side touches every project's active budget behavior and is a bigger blast radius; out of scope for this change.

Revisiting welded pipe calibration is tracked as a follow-up, not part of this design.

### Why no diameter term on threaded_pipe

Threaded systems are overwhelmingly ≤ 2" small-bore. Field labor per foot for ½"/1"/2" threaded is relatively flat (within ~20%). Keeping `diameter^1.5` on the pipe run would continue to over-weight 2" vs 1" threaded by 2.83×, which isn't reality. Whatever size-driven fabrication variance exists is already captured by the fitting components, which retain the `diameter^1.5` formula.

**Large-bore threaded (≥ 3") — known limitation.** Some older utility/air systems have 3"-4" threaded pipe; labor per foot at 4" is probably ~1.5× to 2× what 1" is, not flat. Under this spec, a 4" threaded run gets the same per-foot weight as a 1" run, which under-weights the larger size. We accept this because:

1. 3"+ threaded is rare in the projects we track — not worth a formula branch yet.
2. The existing aggregate-size warning path already lets PMs spot mis-categorized large-bore threaded (they'd typically be welded instead).
3. If a project has substantial large-bore threaded, the PM can revise the component to `pipe` type to pick up the diameter-scaled formula, or we add a size cap later.

A test case for 4" threaded pipe is included to lock current behavior, so any future change is deliberate.

### Data flow (unchanged, for reference)

1. PM creates or revises a manhour budget via the `create_manhour_budget` RPC.
2. RPC iterates every non-retired component in the project:
   - Detects aggregate vs individual (aggregate if `identity_key ? 'pipe_id'`).
   - Reads `size` and `linear_feet`/`total_linear_feet` from the appropriate source (`attributes` for aggregates, `identity_key` for individuals).
   - Applies the weight formula for the component type.
   - Writes result to `components.manhour_weight`.
3. RPC distributes `total_budgeted_manhours` proportionally by weight across all components.
4. Budget versioning is unchanged — the previous active budget is deactivated, a new one inserted.

## Scope

### Files changed

1. `src/lib/manhour/calculate-weight.ts`
   - Replace the `threaded_pipe` branch of `calculateWeight()` with the footage-only logic.
   - Introduce `THREADED_PIPE_INSTALL_FACTOR` (K = 0.3) and `THREADED_PIPE_DEFAULT_LF` (50) as named constants.
   - Update the `usesLinearFeet`/`getFallbackWeight` helpers so threaded behavior matches the new logic.

2. New migration: `<timestamp>_threaded_pipe_footage_only_weight.sql`
   - `CREATE OR REPLACE FUNCTION create_manhour_budget(...)` with the new threaded branch.
   - Same two constants declared inline as plpgsql variables (`v_threaded_install_factor`, `v_threaded_default_lf`).
   - Update the function `COMMENT` to reflect the new behavior.

3. Tests
   - `src/lib/manhour/calculate-weight.test.ts` — add/update cases for:
     - Threaded pipe with typical footage (50, 100, 200 ft) at sizes ½", 1", 2"
     - Threaded pipe at 4" with 100 ft (locks current behavior for large-bore threaded limitation)
     - Threaded pipe with `linear_feet = 0`
     - Threaded pipe missing `linear_feet` (aggregate and individual)
     - Threaded pipe missing `size` (should still get footage-based weight if lf present)
     - Regression: welded pipe formula still produces old values
     - Regression: fittings untouched
   - `tests/integration/manhour/budget-creation.test.ts` — verify a project with a mix of welded + threaded produces sensible allocations; threaded run of 100 ft gets ~30 weight units.

### Non-goals

- Welded `pipe` formula remains `diameter^1.5 × linear_feet × 0.1`.
- Fitting weights remain `diameter^1.5`.
- Existing active budgets are **not** auto-reweighted. To apply the new formula the PM creates a new budget revision (existing versioning mechanism). Migration does **not** bump existing `components.manhour_weight` values; it only replaces the RPC so the next revision uses the new logic.
- K is **not** exposed as a project-level setting in this change. If real projects show the default K=0.3 is off for particular work mixes, we can promote it to a project setting later.
- No change to the `fitting` weighting to "account for threaded density" — current per-fitting weight already scales fabrication labor with joint count, which is sufficient.

## Edge cases

| Case | Behavior |
|---|---|
| Threaded pipe, `linear_feet = 0` | Weight = `DEFAULT_LF × K` = 15, warning emitted |
| Threaded pipe, `linear_feet` missing | Weight = `DEFAULT_LF × K` = 15, warning emitted |
| Threaded pipe, `size` missing but `linear_feet` present | Weight = `linear_feet × K` (size does not affect threaded weight — it's still stored and displayed, just not used in the weight formula) |
| Threaded pipe, `size` and `linear_feet` both missing | Weight = `DEFAULT_LF × K` = 15, warning emitted |
| Threaded pipe, negative `linear_feet` | Treat as invalid → `DEFAULT_LF × K`, warning |
| Aggregate threaded pipe (identity has `pipe_id`) | Read `size`/`total_linear_feet` from `attributes`; same footage-only formula |
| Individual threaded pipe segment | Read `linear_feet` from `identity_key`; same footage-only formula |
| Welded pipe (any case) | No change |

## Testing strategy

- **Unit** (`calculate-weight.test.ts`): Exhaustive table of `(componentType, identityKey, attributes) → weight`. Assert exact numeric results so the K constant is pinned and any future change is intentional.

- **Integration** (`budget-creation.test.ts`): Seed a project with:
  - 1 × threaded_pipe aggregate (1", 100 ft)
  - 4 × 1" threaded fittings (assuming fittings continue to use `diameter^1.5`)
  - 1 × welded pipe aggregate (6", 100 ft)
  - 5 × 6" field welds (field welds are fittings-category with size 6", weight = `6^1.5` each)

  Budget total = **1000 hrs**. Expected weights:

  | Component | Formula | Weight |
  |---|---|---|
  | threaded_pipe 1" × 100 ft | `100 × 0.3` | 30 |
  | 4 × 1" threaded fitting | `4 × 1^1.5` | 4 |
  | pipe (welded) 6" × 100 ft | `6^1.5 × 100 × 0.1` | ≈ 146.969 |
  | 5 × 6" field weld | `5 × 6^1.5` | ≈ 73.485 |
  | **Total weight** | | ≈ **254.454** |

  Expected `budgeted_manhours` (weight / total × 1000):

  | Component | Expected hrs |
  |---|---|
  | threaded_pipe 1" × 100 ft | ≈ 117.90 |
  | Each 1" threaded fitting | ≈ 3.93 |
  | pipe (welded) 6" × 100 ft | ≈ 577.59 |
  | Each 6" field weld | ≈ 57.77 |

  Assert each component's `budgeted_manhours` is within 0.5 hrs of these expected values (ROUND to 4 decimals per RPC). **Sanity check**: threaded run + its fittings = ~133.62 hrs, welded run + its welds = ~866.39 hrs. Welded:threaded ratio ≈ 6.5×, consistent with a single 6" run dwarfing a single 1" run at equal footage — aligns with the design intent.

  If `field_weld` components don't follow the `diameter^1.5` formula or use a different component_type than `fitting`, adjust the fixture to use whatever fitting-category components the project uses (confirm against `progress_templates` at test time).

- **Regression**: Existing welded pipe tests and fitting tests must pass unchanged. Run the full `calculate-weight.test.ts` suite to confirm only threaded_pipe expectations changed.

## Deployment

1. Push migration via `./db-push.sh`.
2. Regenerate types: `supabase gen types typescript --linked > src/types/database.types.ts`.
3. Deploy frontend. TypeScript changes in `calculate-weight.ts` are only used for preview/validation UI — the authoritative budget math runs in the RPC.
4. Communicate to users:
   - **New budgets will use the updated formula.** Existing active budgets are unaffected.
   - **Important — revising an existing budget will also apply the new formula.** The `create_manhour_budget` RPC always recomputes `manhour_weight` for every component, so even a revision with the same total hours will reallocate: threaded pipe allocations will go up, welded pipe allocations will go down correspondingly. Make this explicit in the release note and in the manhours UI's revision-confirmation dialog (reuse existing "impact summary" if available) so PMs aren't surprised when % complete per area shifts after a revision.

### Rollback plan

If K=0.3 proves badly miscalibrated in the field:

- **Short-term**: push a follow-up migration with an adjusted K constant. Because migrations only update the RPC definition (not existing `manhour_weight` values), rollback is a PM action — they create a new budget revision with the corrected formula.
- **Structural rollback**: if the whole footage-only approach is wrong, push a migration reverting `create_manhour_budget` to the pre-change SQL (the prior migration `20260206152542_fix_budget_rpc_aggregate_weights.sql` is preserved in git history and can be reinstated verbatim).
- **Longer-term**: if we find K varies meaningfully by project, promote it to a `project_manhour_settings` table (out of scope here, but the code path is small — read K in the RPC from settings rather than a local constant).

## Open questions

- [ ] Is K = 0.3 the right starting point, or should we calibrate against a specific project's actual hours?
- [ ] Should we emit the warning list to the PM UI on budget creation (existing warnings flow already does this — just confirm coverage for the new DEFAULT_LF fallback cases)?
