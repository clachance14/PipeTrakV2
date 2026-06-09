---
name: feature
description: Use when the user asks to "build", "add", "improve", or "design" a PipeTrak feature with real architectural weight — a schema/data-model change, a new milestone or progress calculation, a new RPC or page workflow, anything with a genuine fork — or says "use the feature loop", "build this with Codex", "decide it yourself". SKIP for trivial work — a bugfix, copy change, rename, or dep bump should use /investigate or just be done directly.
---

# /feature — Decide-backed-by-Codex feature loop (PipeTrak)

A repeatable harness for building architecture-bearing PipeTrak features where the
user has delegated decision authority. The contract: **you make the calls, but every
decision must survive real evidence and an independent model (Codex) before it
sticks.** The user only adjudicates genuine one-way doors.

This skill is feature-agnostic. It is wired into PipeTrak's specific tools,
conventions, and data so the loop runs on real rails, not generic advice.

## When NOT to use this

This loop is for features with a real architectural fork. It is overkill for:
- bugfixes → use `/investigate` or `superpowers:systematic-debugging` (root-cause first)
- copy/UI-polish changes → just do them, or `/design-review`
- renames, dep bumps, mechanical refactors → just do them

If the request has no genuine fork (no "we could do A or B and it's hard to reverse"),
say so and drop to the lighter path instead of running the full loop.

## Existing-feature improvements (the common case)

PipeTrak is brownfield-heavy — most work improves a live feature, not greenfield. The
loop is the same, with three extra disciplines:

- **Capture the baseline first (in GROUND).** Measure current behavior on real project
  data before changing anything, so the improvement is provable. Example: before fixing
  a progress calculation, query the remote DB for the components it currently mis-scores
  and state the number you're trying to fix.
- **Map the existing consumers before you touch the path.** A working path has callers:
  hooks, views, RPCs, reports, PDF exports. Grep them, list them, and don't break them.
  Prefer additive-first: build the new piece alongside, prove it, then rewire — never
  blast a multi-file change into a business-critical path in one shot.
- **Supersede, don't duplicate, the docs.** If `docs/KNOWLEDGE-BASE.md` already covers
  this area, amend the existing entry rather than adding a contradictory one.

The fork on an existing feature is almost always "patch in place vs re-architect" —
put Codex there.

## Hard rules (PipeTrak)

- **Never auto commit or push.** Describe changes, ask before committing, ask again
  before pushing. Stage files by name, never `git add -A`.
- **Schema-first.** Invoke the `backend-schema-compliance` skill before ANY database
  insert/update/RPC/migration code. Read the table's Row type in
  `src/types/database.types.ts` before writing queries — never guess column names
  (`drawings` uses `drawing_no_raw`/`drawing_no_norm`; `components` uses
  `identity_key`/`attributes`/`current_milestones`; `drawings` has no `updated_at`).
- **Fragile zone (read-only-by-default).** The milestone/progress SQL stack:
  `calculate_earned_milestone_value`, `get_milestone_weight`, `get_component_template`,
  the `vw_manhour_progress_by_*` views, and `mv_template_milestone_weights`. Changes
  there have repeatedly caused production 0%-progress bugs. Before touching them, read
  the lessons in MEMORY.md / `docs/KNOWLEDGE-BASE.md`: never hardcode milestone names,
  use `safe_milestone_numeric()` not raw `::numeric` casts, beware function-overload
  ambiguity with DEFAULT params, keep the materialized view refreshed.
- **Migrations.** Never modify an existing migration — always a new file. Create
  migration files manually with UTC timestamps (`supabase migration new` hangs). Push
  only via `./db-push.sh`, never `supabase db push --linked`. Wait 2+ seconds between
  creating migration files. Regenerate types after schema changes
  (`supabase gen types typescript --linked > src/types/database.types.ts`).
- **The Top 10 (CLAUDE.md) are non-negotiable**: strict TS / no `any`; TDD; RLS on
  everything + SECURITY DEFINER with permission checks; no service-role key client-side;
  TanStack Query only (no bare Supabase calls in components); shadcn/Radix patterns;
  mobile-first (≤1024px, ≥44px touch targets); virtualize 50+ item lists.
- **Verify before claiming done.** No "it works" without `npm run build`,
  `npm run lint`, and `npm test` green. Evidence before assertions.

---

## The loop

Work the steps in order. Track them with TodoWrite. Each step has a concrete output.

### 1. EXPLORE — correct the mental model before touching code
- Read `CLAUDE.md`, `docs/KNOWLEDGE-BASE.md`, and `docs/GLOSSARY.md` for the area;
  check `docs/PROJECT-STATUS.md` for related feature history.
- Read the actual code paths the feature touches — hooks, components, RPCs, and the
  relevant migrations in `supabase/migrations/`. Do not trust the user's (or your own)
  description of how it works — verify in the files.
- Output: a short "here's what the code actually does vs what you assumed" if they
  differ. Surface contradictions immediately.

### 2. GRILL — one decision at a time, recommend a default each time
- Invoke `grill-me` and walk the decision tree one question at a time. For each, give
  your recommended answer. Explore the codebase to answer questions instead of asking
  when you can.
- Output: a resolved decision tree. Note which decisions are reversible vs one-way doors.

### 3. GROUND — prove it on real project data, not one example
- Use the real input. If it's an import file, parse the actual file. If it's data,
  query the real corpus. **Remote database only — there is no local Supabase.**
- **Supabase (read-only debugging):** write a `.ts` script in the project directory
  (not `/tmp/` — `node_modules` must resolve), run with `npx tsx`. Load env vars with
  `export VAR=$(grep VAR .env | cut -d= -f2 | tr -d '\r')` — `.env` has CRLF endings,
  so `source .env` fails. `supabase db execute` does not exist; use the Supabase JS
  client. Don't put template literals in Bash heredocs — use the Write tool.
- **Test the whole corpus, not the one example that prompted the work.** One component
  proves nothing; sweep every component type / project the change touches (aggregate
  pipe identity keys differ from discrete components; field welds have their own
  template stack).
- Output: evidence (numbers, samples) that the chosen approach works — and where it breaks.

### 4. CROSS-CHECK — Codex on the forks only
- For each genuine architecture fork, run the `codex` skill in **consult** mode
  (`/codex <question>`). Embed the concrete evidence from step 3 (Codex is sandboxed
  to the repo — it can read code but not DB output, so paste the facts).
- Frame it adversarially: "here is the fork and my recommendation — argue against it."
  Feed Codex any counter-argument the user raised; let it change its mind.
- Present Codex's output verbatim, then your synthesis. Flag where you disagree with
  Codex — cross-model agreement is a recommendation, not a verdict.
- **If the Codex CLI is unavailable**, dispatch a fresh context-blind Claude subagent
  (no conversation history — just the fork, the evidence, and "argue against this
  recommendation") as the independent reviewer instead.
- Output: a decision per fork, with the independent model's take on record.

### 5. DECIDE — you take reversible calls; escalate one-way doors
- **Reversible** (default values, hook shape, file layout, naming, query keys): decide
  it, state it in one line, move on. Do not ask.
- **One-way door** (schema/data-model shape, RLS posture, anything that corrupts
  progress reporting or weld history if wrong, irreversible scope): `AskUserQuestion` —
  one question, recommend the first option, name the stakes.
- When unsure which bucket: if undoing it later is cheap, it's reversible. A migration
  that drops or rewrites data is never reversible-cheap.

### 6. RECORD — make the decision durable
- **`docs/KNOWLEDGE-BASE.md`** — record a decision only when all three hold: hard to
  reverse, surprising without context, the result of a real trade-off. Amend or
  supersede existing entries in place; don't duplicate.
- **`docs/GLOSSARY.md`** — add any new domain term that surfaced (it bit you = it
  belongs there). Terms only — no implementation detail.
- **`docs/PROJECT-STATUS.md`** — update feature status when an increment ships.
- Output: doc diffs, written inline as decisions crystallize (not batched at the end).

### 7. BUILD — TDD, in increments, verified
- Follow `superpowers:test-driven-development`. Write the test (red), implement
  (green), refactor. Tests are colocated (`X.test.tsx`) or in `tests/integration/`;
  run with `npm test` (vitest). Mind the CI coverage gates: ≥70% overall,
  ≥80% `src/lib/**`, ≥60% `src/components/**`.
- Land in reviewable increments, each green, starting with the highest-risk pure piece
  (usually the SQL/RPC or `src/lib` calculation). Additive first, rewire second.
- Build regression fixtures from the real data gathered in step 3.
- **Verify** with `superpowers:verification-before-completion`: `npm run build`
  (includes `tsc -b`) + `npm run lint` + `npm test` all green before claiming any
  increment done. Report failures with the actual output.
- Then: ask before committing (per hard rules).

### 8. SWEEP — dual-model structural opportunity review
- Once an increment is green, run `/quality-sweep` on the diff: two INDEPENDENT
  structural audits (Codex + a fresh Claude subagent) that hunt code-judo
  simplifications, layering violations (bare Supabase in components, server data in
  Zustand), reinvented hooks/helpers, file-size smell. "It works" is the floor, not
  the bar.
- Apply the small behavior-preserving wins now and re-verify green; **log larger
  restructures as follow-ups rather than ballooning the PR.** A sweep must not
  silently expand scope.

---

## Output shape each run

End with: what was decided (and by whom — you vs Codex vs user), what was built and
verified (with evidence), what's recorded (KNOWLEDGE-BASE/GLOSSARY/PROJECT-STATUS),
and what increments remain. Never claim completion without green build+lint+test.
