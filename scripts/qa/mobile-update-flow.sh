#!/usr/bin/env bash
# Mobile update-flow QA suite — the "run mobile QA" command.
#
# Drives the gstack headless browse daemon through the field update path at a
# phone viewport (375x812) against the live dev server and the remote Supabase
# database. See docs/adr/0001-gstack-headless-for-mobile-e2e.md for why this
# exists and CONTEXT.md for the Field Update Path definition.
#
# What it asserts (the agreed 6-point checklist):
#   1. Reachability    — login → drawing table → expand drawing
#   2. Ergonomics      — milestone tap targets measure ≥44px, no horizontal
#                        scroll, no empty-project 400s on load
#   3. Discrete update — tap checkbox → exactly ONE RPC → persists on reload →
#                        drawing progress recalculates
#   4. Partial update  — percent entry saves (1 RPC) and SURVIVES RELOAD
#                        (regression: threaded-pipe _LF display bug), junk
#                        input (150) rejected with no RPC
#   5. Rollback        — decrease opens the reason modal; confirming reverts
#                        the value (this is also the suite's data cleanup)
#   6. Fail loudly     — with the network broken, a tap shows the error toast
#                        and the optimistic value reverts
#
# Data contract: runs ONLY against project "1603 Dark Knight" as the QA
# account (QA_TEST_EMAIL / QA_TEST_PASSWORD in .env). Every milestone it sets,
# it rolls back through the UI. If a run crashes midway, restore the baseline
# with: npx tsx scripts/qa/reset-qa-baseline.ts
#
# Requirements: dev server on localhost:5173 (npm run dev), gstack browse
# built. The fail-loudly step patches the supabase client via Vite's dev-mode
# module graph, so this suite only works against a dev server (not a build).
#
# Steps run in execution order (1-8); the "checklist N" notes map each step to
# the 6-point checklist above. Order differs because rollback steps double as
# data cleanup for the update steps before them.
#
# Usage: bash scripts/qa/mobile-update-flow.sh

set -u

APP=http://localhost:5173
# Pinned QA fixtures in 1603 Dark Knight (fd0025fc-4d81-46eb-b8fa-7b45bfba883a)
SPOOL_DRAWING=cc74f4ec-444c-4432-95ab-9101d9ee8703     # A-89246, spool components (discrete milestones)
THREADED_DRAWING=1a423f1d-9af9-4b78-96b4-4a20b1fe72d0  # A-89246, threaded pipe (partial milestones)
ANCHOR_DRAWING=b4a55fe4-440a-449d-9d18-41b8c7322de5    # E929.TRIM, deep in the list (scroll-anchor test)

REPORT_DIR=${QA_REPORT_DIR:-/tmp/pipetrak-mobile-qa/$(date +%Y%m%d-%H%M%S)}
mkdir -p "$REPORT_DIR"

_ROOT=$(git rev-parse --show-toplevel 2>/dev/null || pwd)
B="$HOME/.claude/skills/gstack/browse/dist/browse"
[ -x "$_ROOT/.claude/skills/gstack/browse/dist/browse" ] && B="$_ROOT/.claude/skills/gstack/browse/dist/browse"

PASS=0
FAIL=0
FAILURES=()

ok()   { PASS=$((PASS+1)); echo "  PASS: $1"; }
bad()  { FAIL=$((FAIL+1)); FAILURES+=("$1"); echo "  FAIL: $1"; "$B" screenshot "$REPORT_DIR/fail-$FAIL.png" >/dev/null 2>&1 || true; }
step() { echo; echo "== $1"; }

assert_eq() { # label expected actual
  if [ "$2" = "$3" ]; then ok "$1"; else bad "$1 (expected '$2', got '$3')"; fi
}

rpc_count() { "$B" network 2>/dev/null | grep -c "rpc/update_component_milestone"; }

js() { "$B" js "$1" 2>/dev/null | grep -v "UNTRUSTED" ; }

confirm_rollback() { # selects a reason and confirms the open rollback modal
  "$B" click '#rollback-reason' >/dev/null && sleep 0.5
  "$B" click 'text="Data entry error"' >/dev/null && sleep 0.3
  "$B" click 'button:has-text("Confirm Rollback")' >/dev/null && sleep 2.5
}

# Simulate a dead network by breaking the supabase client's bound fetch via
# Vite's dev-mode module graph (the one place this suite touches supabase-js
# internals — and why it requires the dev server, not a build)
break_network()   { js "import('/src/lib/supabase.ts').then(m => { m.supabase.rest.fetch = () => Promise.reject(new TypeError('Failed to fetch')); return 'patched'; })" >/dev/null; }
restore_network() { "$B" reload >/dev/null && sleep 3; }

# ── Preflight ────────────────────────────────────────────────────────────────
step "Preflight"
[ -x "$B" ] || { echo "FATAL: browse binary not found at $B"; exit 2; }
curl -sf -o /dev/null "$APP" || { echo "FATAL: dev server not running at $APP (npm run dev)"; exit 2; }
EMAIL=$(grep '^QA_TEST_EMAIL' "$_ROOT/.env" | cut -d= -f2 | tr -d '\r')
PASS_WORD=$(grep '^QA_TEST_PASSWORD' "$_ROOT/.env" | cut -d= -f2 | tr -d '\r')
[ -n "$EMAIL" ] && [ -n "$PASS_WORD" ] || { echo "FATAL: QA_TEST_EMAIL/QA_TEST_PASSWORD missing from .env"; exit 2; }
ok "dev server up, browse ready, credentials loaded"

# ── Step 1 — checklist 1 (reachability) ─────────────────────────────────────
step "Step 1 — login at 375x812 (reachability)"
"$B" viewport 375x812 >/dev/null
"$B" goto "$APP/login" >/dev/null && sleep 1.5
"$B" fill 'input[type="email"]' "$EMAIL" >/dev/null 2>&1 || "$B" fill 'text=Email' "$EMAIL" >/dev/null
"$B" fill 'input[type="password"]' "$PASS_WORD" >/dev/null 2>&1 || "$B" fill 'text=Password' "$PASS_WORD" >/dev/null
"$B" click 'button:has-text("Sign in")' >/dev/null && sleep 3.5
URL=$("$B" url 2>/dev/null | tail -1)
case "$URL" in *dashboard*) ok "logged in → dashboard";; *) bad "login did not reach dashboard (at $URL)";; esac

PROJECT=$(js "document.querySelector('select, [role=combobox]')?.textContent?.trim().slice(0,40) || ''")
case "$PROJECT" in *"1603 Dark Knight"*) ok "1603 Dark Knight is the active project";; *) bad "active project is not 1603 Dark Knight: $PROJECT";; esac

# ── Step 2 — checklist 2 (ergonomics) ───────────────────────────────────────
step "Step 2 — drawing table ergonomics"
"$B" network --clear >/dev/null; "$B" console --clear >/dev/null
"$B" goto "$APP/drawings?expanded=$SPOOL_DRAWING" >/dev/null && sleep 3.5
assert_eq "no 400 responses on load" "0" "$("$B" network 2>/dev/null | grep -c '→ 400')"
assert_eq "no horizontal overflow" "true" "$(js "document.documentElement.scrollWidth <= window.innerWidth")"
SMALL=$(js "Array.from(document.querySelectorAll('button[role=checkbox]')).filter(cb => { const w = cb.parentElement.getBoundingClientRect(); return w.width > 0 && (w.height < 44); }).length")
assert_eq "all milestone tap targets ≥44px tall" "0" "$SMALL"

# ── 2b. Scroll anchor: expanding a drawing while another is expanded ────────
# Regression (2026-06-10): tapping a drawing while another was expanded above
# collapsed it and yanked the viewport. The tapped row must stay pixel-fixed.
step "Step 3 — scroll anchor on expand"
FOUND=""
for OFFSET in 1000 1200 1400 1600 1800 2000 2400 2800; do
  VIS=$(js "(() => { const c = document.querySelector('[data-drawing-id]').closest('.overflow-auto'); c.scrollTop = $OFFSET; const cr = c.getBoundingClientRect(); const row = document.querySelector('[data-drawing-id=\"$ANCHOR_DRAWING\"]'); if (!row) return 'no'; const r = row.getBoundingClientRect(); return (r.top > cr.top + 100 && r.bottom < cr.bottom - 100) ? 'yes' : 'no'; })()")
  sleep 0.4
  if [ "$VIS" = "yes" ]; then FOUND=1; break; fi
done
if [ -z "$FOUND" ]; then
  bad "could not bring anchor drawing into mid-viewport"
else
  js "(() => { const row = document.querySelector('[data-drawing-id=\"$ANCHOR_DRAWING\"]'); window.__anchorTop = Math.round(row.getBoundingClientRect().top); return window.__anchorTop; })()" >/dev/null
  "$B" click "[data-drawing-id=\"$ANCHOR_DRAWING\"] [role=\"button\"][aria-label^=\"Expand\"]" >/dev/null && sleep 1.5
  DRIFT=$(js "(() => { const row = document.querySelector('[data-drawing-id=\"$ANCHOR_DRAWING\"]'); if (!row) return 999; return Math.abs(Math.round(row.getBoundingClientRect().top) - window.__anchorTop); })()")
  if [ "${DRIFT:-999}" -le 2 ] 2>/dev/null; then ok "tapped row stays pixel-fixed on expand (drift ${DRIFT}px)"; else bad "tapped row drifted ${DRIFT}px on expand"; fi
  # restore: collapse it again and return to the spool drawing for step 3
  "$B" click "[data-drawing-id=\"$ANCHOR_DRAWING\"] [role=\"button\"][aria-label^=\"Collapse\"]" >/dev/null 2>&1 || true
fi
"$B" goto "$APP/drawings?expanded=$SPOOL_DRAWING" >/dev/null && sleep 3.5

# ── Step 4 — checklist 3 (discrete update) ──────────────────────────────────
step "Step 4 — discrete update (spool Receive)"
"$B" network --clear >/dev/null
"$B" click 'button[aria-label="Receive milestone"] >> nth=0' >/dev/null && sleep 2.5
assert_eq "exactly one RPC per tap" "1" "$(rpc_count)"
assert_eq "checkbox checked optimistically" "checked" "$(js "document.querySelector('button[aria-label=\"Receive milestone\"]').getAttribute('data-state')")"
"$B" reload >/dev/null && sleep 3
assert_eq "checked state persists after reload" "checked" "$(js "document.querySelector('button[aria-label=\"Receive milestone\"]').getAttribute('data-state')")"
PROGRESS=$(js "document.body.innerText.match(/A-89246[^\\n]*?(\\d+)%/)?.[1] || '0'")
if [ "$PROGRESS" != "0" ]; then ok "drawing progress recalculated (${PROGRESS}%)"; else bad "drawing progress did not move off 0%"; fi

# ── Step 5 — checklist 6 (fail loudly), run while Receive=100 ───────────────
step "Step 5 — network failure: toast + revert"
break_network
"$B" click 'button[aria-label="Erect milestone"] >> nth=0' >/dev/null && sleep 3
assert_eq "optimistic value reverts on failure" "unchecked" "$(js "document.querySelector('button[aria-label=\"Erect milestone\"]').getAttribute('data-state')")"
TOAST=$(js "document.querySelector('[data-sonner-toast]')?.textContent || 'NO TOAST'")
case "$TOAST" in *"Failed to update"*) ok "error toast shown";; *) bad "no error toast on network failure (got: $TOAST)";; esac
restore_network

# ── Step 6 — checklist 5 (rollback), doubles as Receive cleanup ─────────────
step "Step 6 — rollback spool Receive via modal"
"$B" click 'button[aria-label="Receive milestone"] >> nth=0' >/dev/null && sleep 1.2
MODAL=$(js "document.body.innerText.includes('Confirm Milestone Rollback')")
assert_eq "decrease opens rollback modal" "true" "$MODAL"
CONFIRM_DISABLED=$(js "document.querySelector('button[disabled]')?.textContent?.includes('Confirm Rollback') ?? false")
assert_eq "confirm disabled until reason chosen" "true" "$CONFIRM_DISABLED"
confirm_rollback
assert_eq "rollback reverts checkbox" "unchecked" "$(js "document.querySelector('button[aria-label=\"Receive milestone\"]').getAttribute('data-state')")"
assert_eq "drawing back to 0%" "0%" "$(js "document.body.innerText.match(/A-89246[^\\n]*?(\\d+%)/)?.[1] || '?'")"

# ── Step 7 — checklist 4 (partial update) ───────────────────────────────────
step "Step 7 — partial update (threaded pipe Fabricate)"
"$B" goto "$APP/drawings?expanded=$THREADED_DRAWING" >/dev/null && sleep 3.5
"$B" network --clear >/dev/null
"$B" click 'input[aria-label^="Fabricate milestone"] >> nth=0' >/dev/null
"$B" fill 'input[aria-label^="Fabricate milestone"] >> nth=0' "50" >/dev/null
"$B" press Enter >/dev/null && sleep 2.5
assert_eq "percent entry fires exactly one RPC" "1" "$(rpc_count)"
"$B" reload >/dev/null && sleep 3.5
assert_eq "percent value survives reload (threaded-pipe regression)" "50" "$(js "document.querySelector('input[aria-label*=\"Fabricate\"]').value")"

"$B" network --clear >/dev/null
"$B" fill 'input[aria-label^="Fabricate milestone"] >> nth=0' "150" >/dev/null
"$B" press Enter >/dev/null && sleep 1.5
assert_eq "out-of-range entry sends no RPC" "0" "$(rpc_count)"

# ── Step 8 — checklist 5 (rollback), doubles as Fabricate cleanup ───────────
step "Step 8 — rollback Fabricate to 0 via modal"
"$B" reload >/dev/null && sleep 3.5
"$B" fill 'input[aria-label^="Fabricate milestone"] >> nth=0' "0" >/dev/null
"$B" press Enter >/dev/null && sleep 1.2
assert_eq "partial decrease opens rollback modal" "true" "$(js "document.body.innerText.includes('Confirm Milestone Rollback')")"
confirm_rollback
assert_eq "Fabricate restored to 0" "0" "$(js "document.querySelector('input[aria-label*=\"Fabricate\"]').value")"

# ── Report ──────────────────────────────────────────────────────────────────
echo
echo "════════════════════════════════════════"
echo "Mobile QA: $PASS passed, $FAIL failed"
echo "Report dir: $REPORT_DIR"
if [ "$FAIL" -gt 0 ]; then
  printf ' - %s\n' "${FAILURES[@]}"
  echo "If milestones were left dirty, run: npx tsx scripts/qa/reset-qa-baseline.ts"
  exit 1
fi
exit 0
