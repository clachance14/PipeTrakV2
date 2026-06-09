---
name: quality-sweep
description: Use after a feature build is green (it is step 8 of /feature), or standalone when the user says "quality sweep", "opportunity review", "is this well-built", "look for code-judo", "structural review of my changes". Runs on the diff vs the base branch. It does not approve merely-correct code — it hunts simplifications, layering violations, reinvented helpers, and structure regressions a correctness review misses.
---

# /quality-sweep — dual-model structural opportunity review (PipeTrak)

After a build is green, "it works" is the floor, not the bar. This skill runs two
**independent** structural-quality audits over the diff — one by Codex, one by Claude —
then merges them. The goal is to surface opportunities to make the change dramatically
simpler or cleaner **without changing behavior**, and to catch structure regressions a
correctness review misses.

Two models, not one — and both **context-blind**. A model reviewing its own output inside
the conversation that produced it rubber-stamps it: it carries every assumption and
rationalization that wrote the code. So neither pass is allowed to run in the building
conversation's context. Codex is independent by construction (separate process, sandboxed
to the repo, never sees this chat). The Claude pass is made independent by running it as a
**fresh subagent** that receives only the diff + these dimensions — no conversation
history, no design rationale. The value is the disagreement between two blind reviewers.

## Preconditions
- **Build/lint/test must be green first.** Never restructure broken code. If
  `npm run build` / `npm run lint` / `npm test` aren't green, stop and say so.
- There is a diff to review (vs the base branch, usually `main`). If the working tree
  is clean and the branch matches base, ask what to review.

## The dimensions (the lens both models apply)

Rank findings in this descending order of severity:

1. **Structural regression** `[P1]` — a previously cohesive module got more
   coupled/harder to scan; a behavior-risky shortcut. Blocking.
2. **Missed code-judo** `[P2]` — a restructure that makes the implementation
   dramatically simpler while preserving behavior. ("Is there a move that makes this
   half the size?")
3. **Spaghetti branching** `[P2]` — new ad-hoc conditionals / special cases scattered
   into an already-busy shared flow (component-type switches, milestone-name special
   cases) instead of behind their own abstraction or template lookup.
4. **Reinvented helper** `[P2]` — duplicated logic that an existing hook, `src/lib`
   util, or SQL helper already does (e.g. re-deriving milestone weights instead of
   `get_milestone_weight`, raw casts instead of `safe_milestone_numeric()`, a new
   fetch where a TanStack Query hook exists). Search before building; reuse before
   invent.
5. **Layering violation** `[P2]` — logic in the wrong layer: bare Supabase calls in a
   component (must go through a TanStack Query hook), server data stored in Zustand,
   a data-modifying RPC without SECURITY DEFINER + an explicit permission check,
   missing `project_id`/`user_id` scoping, service-role key anywhere client-side,
   business logic in UI. (See CLAUDE.md Top 10.)
6. **Type/boundary murk** `[P3]` — `any` (forbidden by strict mode) or casts used to
   dodge `noUncheckedIndexedAccess`, needless optionality, cast-heavy contracts, loose
   object shapes instead of generated `database.types.ts` types.
7. **File-size / decomposition** `[P3]` — the PR pushes a file well past ~1000 lines
   or a function ballooned; a 50+ item list rendered without virtualization
   (@tanstack/react-virtual) or pagination.
8. **Needless serialization / mobile misses** `[P3]` — serial `await`s on independent
   work that should be `Promise.all`; on UI diffs, touch targets under 44px or no
   ≤1024px handling.

A finding must name the file:line, the specific smell, and the concrete restructure —
not "consider improving X."

## Workflow

### 1. Scope the diff
Determine the base branch and capture the changed files:
`git diff <base>...HEAD --stat` (plus uncommitted changes if reviewing the working
tree). Note any file the PR pushes past ~1000 lines.

### 2. Codex pass (independent)
Run `/codex review` (it reviews the branch diff against base and emits `[P1]`/`[P2]`
findings) with this focus appended:

> Audit for STRUCTURAL QUALITY, not correctness. For each changed file, ask: is there a code-judo move that makes this dramatically simpler with identical behavior? Did a cohesive module get more coupled? Are new special-cases scattered into a shared flow instead of behind an abstraction? Is an existing hook/util/SQL helper reinvented? Is logic in the wrong layer (bare Supabase calls in a component instead of a TanStack Query hook, server data in Zustand, an RPC mutating data without SECURITY DEFINER + permission check, missing project_id scoping)? Any `any`/needless optionality/cast-heavy contracts? Did a file cross ~1000 lines, or a 50+ item list render unvirtualized? Any serial awaits that should be Promise.all? Rank findings [P1] structural-regression > [P2] missed-simplification/spaghetti/reinvent/layering > [P3] types/file-size/serialization. Each finding: file:line, the smell, the concrete restructure. Do NOT approve merely-correct code.

Present Codex's output verbatim. Capture its findings list.
**If the Codex CLI is unavailable**, substitute a second fresh Claude subagent
(separately dispatched, same blind prompt as step 3) so there are still two
independent passes.

### 3. Claude pass (independent — a FRESH subagent, not the building conversation)
Do NOT review the code yourself in this conversation — you wrote it, so you're biased
toward approving it. Dispatch a fresh subagent (a code-reviewer agent type if one is
available, otherwise `general-purpose`) whose prompt contains ONLY:
- the diff (or the changed file paths to read), and
- the eight dimensions above + the `[P1]/[P2]/[P3]` ranking and output shape.

Do not include the design rationale, the feature's goals, or any "why" from this chat —
the subagent must judge the code cold, the same way Codex does. It returns its findings
list; that is the Claude pass. (When `/quality-sweep` is invoked standalone with no
building context, you may review directly — the bias only exists when you authored the
code in-conversation.)

### 4. Merge (cross-model)
```
QUALITY SWEEP — CROSS-MODEL
  Both found:    [findings both models raised]
  Only Codex:    [Codex-unique]
  Only Claude:   [Claude-unique]
  Agreement: X% (N/M unique findings overlap)
```
Both-found findings are the highest-confidence opportunities.

### 5. Decide — apply now vs log as follow-up
For each finding:
- **Apply now** if it's small, behavior-preserving, in-scope, and re-verifiable green.
  Code-judo simplifications that shrink the diff usually qualify.
- **Log as follow-up** (don't silently expand the PR) if it's a larger restructure,
  touches files outside this change, or risks behavior. A quality sweep must not
  balloon scope — record it as a `TODO`/issue and move on.
- A `[P1]` structural regression introduced by THIS change should be fixed now, not
  logged. Anything touching the milestone/progress SQL stack goes through the
  `backend-schema-compliance` skill, never as a casual sweep fix.

State the apply/log split explicitly. This is a reversible-vs-one-way-door call; only
escalate to the user if a fix would change behavior or scope.

### 6. Apply + re-verify
Apply the apply-now set (behavior-preserving edits only). Re-run `npm run build` +
`npm run lint` + `npm test` — all green before claiming done. Never auto-commit.
Report what was applied, what was logged, and the cross-model agreement rate.

## Output
End with: cross-model finding table, the apply/log decision per finding, verification
result, and the deferred-follow-up list. If nothing structural was found, say so
plainly — a clean sweep is a valid result, but only after both models genuinely looked.
