-- Create import_jobs: a durable manifest row per drawing-PDF upload.
--
-- Why: the drawing import job runs entirely in the browser (DrawingUploadTab
-- drives one process-drawing edge call per page). Twice on 2026-06-09 a
-- 55-page import silently lost its tail (pages 21-55 / 30-55) because the tab
-- was refreshed/closed mid-job — and nothing recorded that pages were expected
-- but never attempted. This table makes the expected page count durable so the
-- UI can detect incomplete imports and re-dispatch only the missing pages.
--
-- Deliberately lean (user decision 2026-06-09): no per-page rows, no server
-- worker. Column naming matches the fuller design (import_job_pages + pg_cron
-- worker with leases) so that can be added later without reshaping this table.

CREATE TABLE IF NOT EXISTS import_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  file_path TEXT NOT NULL,
  file_name TEXT NOT NULL,
  total_pages INT NOT NULL CHECK (total_pages > 0),
  pages_done INT NOT NULL DEFAULT 0 CHECK (pages_done >= 0),
  status TEXT NOT NULL DEFAULT 'processing' CHECK (status IN ('processing', 'completed', 'cancelled')),
  created_by UUID NOT NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_import_jobs_project_status ON import_jobs(project_id, status);

ALTER TABLE import_jobs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view import jobs in their organization" ON import_jobs;
DROP POLICY IF EXISTS "Users can insert import jobs in their organization" ON import_jobs;
DROP POLICY IF EXISTS "Users can update import jobs in their organization" ON import_jobs;

CREATE POLICY "Users can view import jobs in their organization"
ON import_jobs FOR SELECT
USING (
  project_id IN (
    SELECT p.id FROM projects p
    WHERE p.organization_id = (SELECT organization_id FROM users WHERE id = auth.uid())
  )
);

CREATE POLICY "Users can insert import jobs in their organization"
ON import_jobs FOR INSERT
WITH CHECK (
  created_by = auth.uid()
  AND project_id IN (
    SELECT p.id FROM projects p
    WHERE p.organization_id = (SELECT organization_id FROM users WHERE id = auth.uid())
  )
);

CREATE POLICY "Users can update import jobs in their organization"
ON import_jobs FOR UPDATE
USING (
  project_id IN (
    SELECT p.id FROM projects p
    WHERE p.organization_id = (SELECT organization_id FROM users WHERE id = auth.uid())
  )
);

COMMENT ON TABLE import_jobs IS 'Durable manifest per drawing-PDF upload: expected page count vs progress, so incomplete imports (tab closed mid-job) are detectable and resumable. Lean v1 — see migration header for the deferred worker design.';
