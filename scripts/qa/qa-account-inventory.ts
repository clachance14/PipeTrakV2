// One-off: inventory what the QA test account can see (projects, drawings, components)
import { createClient } from '@supabase/supabase-js';

const url = process.env.VITE_SUPABASE_URL!;
const anon = process.env.VITE_SUPABASE_ANON_KEY!;
const email = process.env.QA_TEST_EMAIL!;
const password = process.env.QA_TEST_PASSWORD!;

async function main() {
  const supabase = createClient(url, anon);
  const { data: auth, error: authErr } = await supabase.auth.signInWithPassword({ email, password });
  if (authErr) {
    console.error('LOGIN FAILED:', authErr.message);
    process.exit(1);
  }
  console.log('Logged in as', auth.user?.email, 'user_id:', auth.user?.id);

  const { data: projects, error: projErr } = await supabase
    .from('projects')
    .select('id, name, created_at');
  if (projErr) { console.error('projects error:', projErr.message); process.exit(1); }
  console.log('\nProjects visible:', projects?.length ?? 0);
  for (const p of projects ?? []) {
    console.log(`- ${p.name} (${p.id})`);
    const { count: drawingCount } = await supabase
      .from('drawings')
      .select('id', { count: 'exact', head: true })
      .eq('project_id', p.id);
    const { count: componentCount } = await supabase
      .from('components')
      .select('id', { count: 'exact', head: true })
      .eq('project_id', p.id);
    console.log(`    drawings: ${drawingCount}, components: ${componentCount}`);
  }
  await supabase.auth.signOut();
}

main();
