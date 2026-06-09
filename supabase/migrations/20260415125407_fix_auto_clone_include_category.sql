-- Fix auto-clone trigger to carry `category` from system templates into
-- project_progress_templates, and backfill existing rows.
--
-- Bug: auto_clone_templates_on_project_create() (migration 20260206160423)
-- INSERTed milestones from progress_templates.milestones_config but omitted
-- the `category` field. Every project created since then has priority-1
-- rows in project_progress_templates with category = NULL.
--
-- These rows override the default templates in mv_template_milestone_weights
-- (priority 1 > priority 2). When category is NULL, every per-category
-- aggregation in vw_manhour_progress_by_area/_system/_test_package collapses
-- to 0 (receive_mh_earned, install_mh_earned, punch_mh_earned, etc.).
-- The top-line total_mh_earned still works because it uses
-- components.percent_complete directly, not the category breakdown.
--
-- Fix:
--   1. Backfill category on existing rows by matching against
--      progress_templates.milestones_config (latest version per type).
--   2. Patch the trigger to carry category going forward.
--   3. Refresh mv_template_milestone_weights.

-- 1. Backfill existing NULL categories from system templates
UPDATE project_progress_templates ppt
SET category = (m.milestone->>'category')
FROM progress_templates pt,
     jsonb_array_elements(pt.milestones_config) AS m(milestone)
WHERE ppt.category IS NULL
  AND ppt.component_type = pt.component_type
  AND ppt.milestone_name = (m.milestone->>'name')
  AND pt.version = (
    SELECT MAX(pt2.version)
    FROM progress_templates pt2
    WHERE pt2.component_type = pt.component_type
  );

-- 2. Patch trigger to include category on future project creates
CREATE OR REPLACE FUNCTION auto_clone_templates_on_project_create()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  INSERT INTO project_progress_templates (
    project_id,
    component_type,
    milestone_name,
    weight,
    milestone_order,
    is_partial,
    requires_welder,
    category
  )
  SELECT
    NEW.id,
    pt.component_type,
    (milestone->>'name')::text AS milestone_name,
    (milestone->>'weight')::integer AS weight,
    (milestone->>'order')::integer AS milestone_order,
    COALESCE((milestone->>'is_partial')::boolean, false) AS is_partial,
    COALESCE((milestone->>'requires_welder')::boolean, false) AS requires_welder,
    (milestone->>'category')::text AS category
  FROM progress_templates pt,
       jsonb_array_elements(pt.milestones_config) AS milestone
  WHERE pt.version = (
    SELECT MAX(pt2.version)
    FROM progress_templates pt2
    WHERE pt2.component_type = pt.component_type
  );

  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION auto_clone_templates_on_project_create IS
'Trigger function to automatically clone latest system templates for new projects by unpacking milestones_config JSONB. Uses MAX(version) per component_type. Includes category for manhour progress per-milestone breakdowns.';

-- 3. Refresh the materialized view so view changes take effect immediately
REFRESH MATERIALIZED VIEW mv_template_milestone_weights;
