# Mobile E2E regression runs on gstack headless browser scripts, not Playwright

Status: accepted (2026-06-10)

The field update path (phone-based milestone updates) needs real-browser regression coverage — jsdom tests only mock `window.innerWidth` and cannot catch rendered touch-target sizes, horizontal overflow, keyboard interaction, or real network failure behavior. We deliberately rejected Playwright (the industry default) in favor of checked-in scripts driving the gstack headless browse daemon at a 375x812 viewport: the daemon is already the project's standard browser tooling, supports viewport/scale emulation and screenshots, and avoids adding a second browser-automation stack and CI dependency.

## Consequences

- The suite runs **on demand, locally** ("run mobile QA"), not in GitHub Actions CI — it requires the dev server, the browse daemon, and network access to the remote Supabase database.
- Tests log in as the dedicated QA account (credentials in gitignored `.env` as `QA_TEST_EMAIL`/`QA_TEST_PASSWORD`) and are pinned to the **1603 Dark Knight** test project (`fd0025fc-4d81-46eb-b8fa-7b45bfba883a`). They perform real milestone mutations and self-revert through the UI — which exercises the rollback-with-reason flow as part of every run — with a script-based baseline reset as the safety net for crashed runs.
- The suite asserts the agreed definition of "working as intended": reachability, measured ≥44px touch targets and no horizontal scroll, discrete and partial milestone updates with optimistic UI and progress recalculation, rollback with reason, and the online-required fail-loudly rule (network failure → value reverts + error toast). Offline queueing code exists but is intentionally unwired (see CONTEXT.md).
