/**
 * Baseline reset for the mobile QA suite — safety net for crashed runs.
 *
 * Zeroes every milestone on every component in the pinned QA project
 * (1603 Dark Knight) that has progress > 0, going through the
 * update_component_milestone RPC as the QA user so triggers, history, and
 * percent_complete recalculation stay consistent with normal app writes.
 *
 * Usage:
 *   export $(grep -E '^(VITE_SUPABASE_URL|VITE_SUPABASE_ANON_KEY|QA_TEST_EMAIL|QA_TEST_PASSWORD)' .env | tr -d '\r' | xargs)
 *   npx tsx scripts/qa/reset-qa-baseline.ts
 */
import { createClient } from '@supabase/supabase-js';

const QA_PROJECT_ID = 'fd0025fc-4d81-46eb-b8fa-7b45bfba883a'; // 1603 Dark Knight

const url = process.env.VITE_SUPABASE_URL;
const anon = process.env.VITE_SUPABASE_ANON_KEY;
const email = process.env.QA_TEST_EMAIL;
const password = process.env.QA_TEST_PASSWORD;

if (!url || !anon || !email || !password) {
  console.error('Missing env: VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, QA_TEST_EMAIL, QA_TEST_PASSWORD');
  process.exit(2);
}

async function main() {
  const supabase = createClient(url!, anon!);
  const { data: auth, error: authErr } = await supabase.auth.signInWithPassword({ email: email!, password: password! });
  if (authErr || !auth.user) {
    console.error('Login failed:', authErr?.message);
    process.exit(1);
  }

  const { data: dirty, error } = await supabase
    .from('components')
    .select('id, component_type, identity_key, current_milestones, percent_complete')
    .eq('project_id', QA_PROJECT_ID)
    .gt('percent_complete', 0);
  if (error) {
    console.error('Query failed:', error.message);
    process.exit(1);
  }

  if (!dirty || dirty.length === 0) {
    console.log('Baseline clean: no components with progress > 0.');
    return;
  }

  console.log(`Resetting ${dirty.length} component(s) with progress > 0...`);
  let resets = 0;

  // Components are independent — reset them concurrently; milestones on the
  // same component stay sequential so its recalculation trigger isn't racing itself
  const resetComponent = async (component: (typeof dirty)[number]) => {
    const milestones = (component.current_milestones ?? {}) as Record<string, number | boolean>;
    for (const [name, value] of Object.entries(milestones)) {
      const numeric = typeof value === 'boolean' ? (value ? 100 : 0) : value;
      if (!numeric || numeric <= 0) continue;
      const { error: rpcErr } = await supabase.rpc('update_component_milestone', {
        p_component_id: component.id,
        p_milestone_name: name,
        p_new_value: 0,
        p_user_id: auth.user!.id,
        p_metadata: {
          rollback_reason: 'other',
          rollback_reason_label: 'Other (specify)',
          rollback_details: 'QA automation baseline reset',
        },
      });
      if (rpcErr) {
        console.error(`  FAILED ${component.id} ${name}: ${rpcErr.message}`);
      } else {
        resets++;
        console.log(`  reset ${component.component_type} ${JSON.stringify(component.identity_key)} ${name} → 0`);
      }
    }
  };

  const CONCURRENCY = 5;
  for (let i = 0; i < dirty.length; i += CONCURRENCY) {
    await Promise.all(dirty.slice(i, i + CONCURRENCY).map(resetComponent));
  }
  console.log(`Done: ${resets} milestone value(s) reset to 0.`);
  await supabase.auth.signOut();
}

main();
