-- Migration: RPC to roll up manhour budget + earned manhours per drawing
--
-- Used by the Drawings page to show a per-drawing manhour summary once a
-- project budget exists. Returns zero rows when no components on a drawing
-- carry budgeted_manhours, so the caller can treat a missing row as "no
-- manhours assigned".
--
-- Earned manhours = sum(budgeted_manhours * percent_complete / 100) across
-- non-retired components on the drawing.

CREATE OR REPLACE FUNCTION get_drawing_manhour_rollup(p_project_id UUID)
RETURNS TABLE (
  drawing_id UUID,
  total_budgeted_manhours NUMERIC,
  total_earned_manhours NUMERIC
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT
    c.drawing_id,
    ROUND(SUM(COALESCE(c.budgeted_manhours, 0))::NUMERIC, 4) AS total_budgeted_manhours,
    ROUND(SUM(COALESCE(c.budgeted_manhours, 0) * COALESCE(c.percent_complete, 0) / 100.0)::NUMERIC, 4) AS total_earned_manhours
  FROM components c
  WHERE c.project_id = p_project_id
    AND NOT c.is_retired
    AND c.drawing_id IS NOT NULL
  GROUP BY c.drawing_id
  HAVING SUM(COALESCE(c.budgeted_manhours, 0)) > 0;
$$;

COMMENT ON FUNCTION get_drawing_manhour_rollup(UUID) IS
'Per-drawing manhour rollup (budgeted + earned) for the project. Returns only
drawings where total_budgeted_manhours > 0. SECURITY INVOKER so the caller''s
RLS on the components table gates access.';

GRANT EXECUTE ON FUNCTION get_drawing_manhour_rollup(UUID) TO authenticated;
