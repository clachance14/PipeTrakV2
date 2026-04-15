-- Add project-level lock timestamp for weld numbering.
-- Once any "execution touch" happens to any field weld in the project,
-- the numbering scheme is frozen — new welds append as next-available,
-- existing numbers cannot move.

ALTER TABLE projects
  ADD COLUMN weld_numbering_locked_at TIMESTAMPTZ,
  ADD COLUMN weld_numbering_locked_by UUID REFERENCES users(id);
  -- weld_numbering_locked_by is nullable: trigger may fire under service-role
  -- context where auth.uid() returns NULL (imports, backfills, edge functions).

COMMENT ON COLUMN projects.weld_numbering_locked_at IS
  'NULL = draft phase, numbering can be recomputed. NOT NULL = locked, numbers are append-only.';
COMMENT ON COLUMN projects.weld_numbering_locked_by IS
  'User who caused the lock. Nullable when lock fires under service-role context.';

-- Single trigger: detect first execution touch on any field weld in the project.
CREATE OR REPLACE FUNCTION lock_weld_numbering_on_execution_touch()
RETURNS TRIGGER AS $$
DECLARE
  v_project_id UUID;
  v_should_lock BOOLEAN := false;
BEGIN
  v_project_id := NEW.project_id;

  -- Already locked? Skip (idempotent).
  IF EXISTS (SELECT 1 FROM projects WHERE id = v_project_id AND weld_numbering_locked_at IS NOT NULL) THEN
    RETURN NEW;
  END IF;

  -- Detect a lock-worthy change on field_welds:
  IF TG_OP = 'INSERT' AND NEW.original_weld_id IS NOT NULL THEN
    v_should_lock := true;  -- repair created
  ELSIF TG_OP = 'UPDATE' THEN
    IF (OLD.welder_id IS NULL AND NEW.welder_id IS NOT NULL) THEN
      v_should_lock := true;
    ELSIF (OLD.date_welded IS NULL AND NEW.date_welded IS NOT NULL) THEN
      v_should_lock := true;
    ELSIF (OLD.nde_result IS NULL AND NEW.nde_result IS NOT NULL) THEN
      v_should_lock := true;
    ELSIF (OLD.status IS DISTINCT FROM NEW.status AND NEW.status != 'active') THEN
      v_should_lock := true;
    END IF;
  END IF;

  IF v_should_lock THEN
    UPDATE projects
    SET weld_numbering_locked_at = now(),
        weld_numbering_locked_by = auth.uid()  -- may be NULL under service-role
    WHERE id = v_project_id;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

COMMENT ON FUNCTION lock_weld_numbering_on_execution_touch() IS
  'Sets projects.weld_numbering_locked_at on first qualifying field_welds INSERT/UPDATE. Idempotent.';

CREATE TRIGGER trigger_lock_weld_numbering_on_execution_touch
  AFTER INSERT OR UPDATE ON field_welds
  FOR EACH ROW EXECUTE FUNCTION lock_weld_numbering_on_execution_touch();
