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
  - Prevents zero-weight components when footage data is incomplete. Still triggers a warning so the PM knows data is missing and can edit the component.

### Why no diameter term on threaded_pipe

Threaded systems are overwhelmingly ≤ 2" small-bore. Field labor per foot for ½"/1"/2" threaded is relatively flat (within ~20%). Keeping `diameter^1.5` on the pipe run would continue to over-weight 2" vs 1" threaded by 2.83×, which isn't reality. Whatever size-driven fabrication variance exists is already captured by the fitting components, which retain the `diameter^1.5` formula.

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
| Threaded pipe, `size` missing but `linear_feet` present | Weight = `linear_feet × K` (size irrelevant for threaded going forward) |
| Threaded pipe, `size` and `linear_feet` both missing | Weight = `DEFAULT_LF × K` = 15, warning emitted |
| Threaded pipe, negative `linear_feet` | Treat as invalid → `DEFAULT_LF × K`, warning |
| Aggregate threaded pipe (identity has `pipe_id`) | Read `size`/`total_linear_feet` from `attributes`; same footage-only formula |
| Individual threaded pipe segment | Read `linear_feet` from `identity_key`; same footage-only formula |
| Welded pipe (any case) | No change |

## Testing strategy

- **Unit** (`calculate-weight.test.ts`): Exhaustive table of `(componentType, identityKey, attributes) → weight`. Assert exact numeric results so the K constant is pinned and any future change is intentional.
- **Integration** (`budget-creation.test.ts`): Seed a project with:
  - 1 × threaded_pipe aggregate (1", 100 ft)
  - 4 × 1" threaded fittings
  - 1 × welded pipe aggregate (6", 100 ft)
  - 5 × 6" field welds
  Budget a known total (e.g. 1000 hrs), call `create_manhour_budget`, assert each component's `budgeted_manhours` is within 0.1 of the expected proportional share.
- **Regression**: Existing welded pipe tests and fitting tests must pass unchanged.

## Deployment

1. Push migration via `./db-push.sh`.
2. Regenerate types: `supabase gen types typescript --linked > src/types/database.types.ts`.
3. Deploy frontend. TypeScript changes in `calculate-weight.ts` are only used for preview/validation UI — the authoritative budget math runs in the RPC.
4. Communicate to users: **new budgets will use the updated formula; existing active budgets are unaffected until a new revision is created.**

## Open questions

- [ ] Is K = 0.3 the right starting point, or should we calibrate against a specific project's actual hours?
- [ ] Should we emit the warning list to the PM UI on budget creation (existing warnings flow already does this — just confirm coverage for the new DEFAULT_LF fallback cases)?
