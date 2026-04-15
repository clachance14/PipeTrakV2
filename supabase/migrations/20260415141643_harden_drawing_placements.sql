-- Follow-up hardening for drawing_placements (follows 20260415141152_create_drawing_placements.sql)
-- 1. Add WITH CHECK to UPDATE policy (prevents project_id row smuggling)
-- 2. Add SECURITY DEFINER + search_path to cascade-delete trigger function
-- 3. Drop redundant target index (superseded by UNIQUE constraint's auto-index)

-- Fix 1: UPDATE policy with WITH CHECK
DROP POLICY IF EXISTS "Users can update placements with permission" ON drawing_placements;

CREATE POLICY "Users can update placements with permission"
ON drawing_placements FOR UPDATE
USING (
  project_id IN (
    SELECT id FROM projects
    WHERE organization_id = (SELECT organization_id FROM users WHERE id = auth.uid())
  )
  AND EXISTS (
    SELECT 1 FROM users
    WHERE id = auth.uid()
    AND role IN ('owner', 'admin', 'project_manager', 'foreman', 'qc_inspector')
  )
)
WITH CHECK (
  project_id IN (
    SELECT id FROM projects
    WHERE organization_id = (SELECT organization_id FROM users WHERE id = auth.uid())
  )
  AND EXISTS (
    SELECT 1 FROM users
    WHERE id = auth.uid()
    AND role IN ('owner', 'admin', 'project_manager', 'foreman', 'qc_inspector')
  )
);

-- Fix 2: harden cascade-delete trigger function
CREATE OR REPLACE FUNCTION delete_placement_on_field_weld_delete()
RETURNS TRIGGER AS $$
BEGIN
  DELETE FROM drawing_placements
  WHERE target_type = 'field_weld' AND target_id = OLD.id;
  RETURN OLD;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Fix 3: drop redundant index
DROP INDEX IF EXISTS idx_drawing_placements_target;
