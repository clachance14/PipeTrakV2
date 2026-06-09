-- Enforce category NOT NULL on project_progress_templates
--
-- Why: The prior migration (20260415125407) backfilled 385 rows that had
-- NULL category, caused by auto_clone_templates_on_project_create() dropping
-- the field during INSERT. Every per-milestone column in manhour views
-- (receive_mh_earned, install_mh_earned, etc.) collapsed to 0 because
-- mv_template_milestone_weights preferred the project-specific NULL-category
-- rows over the default system templates.
--
-- Defense in depth: make the database reject any future INSERT that forgets
-- the column, rather than discovering the bug months later in a production
-- report.

-- 1. Clean up 2 orphan rows: component_type='Field Weld' (with space, mixed
--    case — no matching system template, no components using it) in
--    project bf3c547a-c131-4d3d-a113-df65f4e18b5d.
DELETE FROM project_progress_templates
WHERE component_type = 'Field Weld'
  AND category IS NULL;

-- 2. Verify zero NULLs remain (migration fails if any slip through).
DO $$
DECLARE
  null_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO null_count
  FROM project_progress_templates
  WHERE category IS NULL;

  IF null_count > 0 THEN
    RAISE EXCEPTION 'Cannot add NOT NULL: % rows still have NULL category', null_count;
  END IF;
END;
$$;

-- 3. Enforce NOT NULL
ALTER TABLE project_progress_templates
  ALTER COLUMN category SET NOT NULL;

-- 4. Constrain to known values used by mv_template_milestone_weights +
--    vw_manhour_progress_by_* views.
ALTER TABLE project_progress_templates
  ADD CONSTRAINT project_progress_templates_category_check
  CHECK (category IN ('receive', 'install', 'punch', 'test', 'restore'));

COMMENT ON COLUMN project_progress_templates.category IS
'Milestone category used by manhour rollup views (vw_manhour_progress_by_area/_system/_test_package). NOT NULL + CHECK constraint added in migration 20260415133704 after 385-row silent-zero bug.';
