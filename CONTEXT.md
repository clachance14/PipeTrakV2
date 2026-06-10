# PipeTrak

Industrial pipe tracking for brownfield construction. Office staff plan and report on desktop; field crews record installation progress from phones/tablets on site.

## Language

**Field Update Path**:
The journey a field user takes on a phone to record milestone progress: drawing table → expand drawing → component card → milestone control → save.
_Avoid_: "mobile view" (ambiguous — mobile layouts exist on read-only surfaces too, but those are incidental, not the product's mobile purpose)

**Milestone Control**:
The interactive element on a component card that records progress — a checkbox for discrete milestones, a percent input for partial milestones.

**Rollback**:
A milestone update that decreases a previously recorded value; requires a reason captured via the rollback confirmation modal.

**Mobile**:
Any viewport ≤1024px wide (includes tablets); detected at runtime, not by device type.

## Relationships

- The **Field Update Path** is the only mobile surface with product-level intent; other mobile layouts are best-effort.
- A **Milestone Control** triggers exactly one milestone update; a decrease becomes a **Rollback**.
- Welder assignment and weld data entry (NDE, dates, repairs) are office/desktop operations — not part of the **Field Update Path**, even though welder assignment mutates milestones through the same RPC.

## Example dialogue

> **Dev:** "Should the weld log table get the same mobile audit as the drawing table?"
> **Domain expert:** "No — mobile exists for the **Field Update Path**. The weld log on mobile is a convenience, not a commitment."

- Milestone updates require connectivity: a failed update must visibly fail (value reverts, user is notified) — it must never appear saved when it isn't.

## Flagged ambiguities

- "mobile view" was used to mean both "everything rendered at ≤1024px" and "the field update surface" — resolved 2026-06-10: audits and automated testing target the **Field Update Path** only.
- Offline-queue code exists in the codebase but is not wired into the app — resolved 2026-06-10: offline queueing is NOT current product behavior; online-required-fail-loudly is the intended rule. The dead code is a flagged future decision, not a bug.
