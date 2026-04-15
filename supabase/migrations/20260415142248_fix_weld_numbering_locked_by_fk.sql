-- Fix: weld_numbering_locked_by FK was missing ON DELETE clause (defaulted to NO ACTION).
-- Changing to ON DELETE SET NULL so user deletion isn't blocked by this audit column.

ALTER TABLE projects
  DROP CONSTRAINT IF EXISTS projects_weld_numbering_locked_by_fkey;

ALTER TABLE projects
  ADD CONSTRAINT projects_weld_numbering_locked_by_fkey
  FOREIGN KEY (weld_numbering_locked_by)
  REFERENCES users(id)
  ON DELETE SET NULL;
