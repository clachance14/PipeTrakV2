# Deferred follow-ups — quality sweep 2026-06-10 (mobile update-flow fixes)

Logged, not applied — each either expands scope beyond the PR or carries behavior risk.

1. **Replace the anchor rAF correction loop with the virtualizer's own option.**
   `@tanstack/virtual-core` 3.13 ships `shouldAdjustScrollPositionOnItemSizeChange`,
   which adjusts scroll when measured rows above the viewport resize — most of what
   `useExpansionAnchor`'s frame loop does. Swapping is behavior-risky (changes scroll
   feel globally, predicate needs care) so the verified loop stays for now.
   File: `src/components/drawing-table/useExpansionAnchor.ts`.

2. **Unify the components query-key scheme.** Two namespaces exist:
   `['components', { drawing_id }]` (drawing table) and
   `['projects', projectId, 'components', filters]` (useComponents). The optimistic
   update/rollback in `useUpdateMilestone` only addresses the first. Introduce a
   `componentKeys` factory in `src/lib` used by both, so cache writes/rollbacks hit
   every components cache with one predicate. Consider carrying `drawing_id` in
   `MilestoneUpdatePayload` to narrow writes (Codex suggestion).

3. **Make empty-project explicit in hook signatures.** `useComponents`,
   `useNeedsReview`, `usePackageReadiness` now have `enabled: !!projectId` but still
   type `projectId: string`; callers pass `selectedProjectId || ''`. Widen to
   `string | null | undefined` and drop the `|| ''` sentinels at call sites.

4. **Decide the fate of the offline subsystem.** `src/lib/offline-queue.ts`,
   `src/lib/sync-manager.ts`, `src/hooks/useOfflineQueue.ts`, `useSyncQueue.ts`,
   `useNetworkStatus.ts` now have zero app consumers (last one removed when
   ComponentRow's enqueue branches were deleted; intended behavior is
   online-required-fail-loudly, see CONTEXT.md). Either delete the modules + their
   tests, or wire them in as a real feature — keeping them ambient invites misuse.

## Declined

- **Rewrite the bash QA suite as a typed runner** (Codex): contradicts
  docs/adr/0001-gstack-headless-for-mobile-e2e.md — gstack-bash was an explicit
  user decision; the reviewer lacked that context by design.
