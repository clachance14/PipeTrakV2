-- Create drawing_placements: generic table for positioning any target (field_weld today, flange tomorrow)
-- on a drawing using normalized [0..1] coordinates.

CREATE TABLE drawing_placements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  drawing_id UUID NOT NULL REFERENCES drawings(id) ON DELETE CASCADE,
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,

  target_type TEXT NOT NULL CHECK (target_type IN ('field_weld')),
  target_id UUID NOT NULL,

  position_x DOUBLE PRECISION NOT NULL CHECK (position_x >= 0 AND position_x <= 1),
  position_y DOUBLE PRECISION NOT NULL CHECK (position_y >= 0 AND position_y <= 1),
  symbol_x   DOUBLE PRECISION NOT NULL CHECK (symbol_x   >= 0 AND symbol_x   <= 1),
  symbol_y   DOUBLE PRECISION NOT NULL CHECK (symbol_y   >= 0 AND symbol_y   <= 1),

  -- Render hint; v1 only supports hexagon-pointy. Kept as TEXT for future shapes.
  shape TEXT NOT NULL DEFAULT 'hexagon-pointy'
    CHECK (shape = 'hexagon-pointy'),

  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID NOT NULL REFERENCES users(id),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

  UNIQUE (target_type, target_id)
);

CREATE INDEX idx_drawing_placements_drawing_id  ON drawing_placements(drawing_id);
CREATE INDEX idx_drawing_placements_project_id  ON drawing_placements(project_id);
CREATE INDEX idx_drawing_placements_target      ON drawing_placements(target_type, target_id);

-- updated_at trigger
CREATE OR REPLACE FUNCTION update_drawing_placement_timestamp()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_update_drawing_placement_timestamp
  BEFORE UPDATE ON drawing_placements
  FOR EACH ROW EXECUTE FUNCTION update_drawing_placement_timestamp();

-- Cascade-delete placement when its field_weld is deleted.
-- Polymorphic target_type means we can't use a plain FK, so we use a trigger.
CREATE OR REPLACE FUNCTION delete_placement_on_field_weld_delete()
RETURNS TRIGGER AS $$
BEGIN
  DELETE FROM drawing_placements
  WHERE target_type = 'field_weld' AND target_id = OLD.id;
  RETURN OLD;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_delete_placement_on_field_weld_delete
  AFTER DELETE ON field_welds
  FOR EACH ROW EXECUTE FUNCTION delete_placement_on_field_weld_delete();

-- RLS
ALTER TABLE drawing_placements ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view placements in their organization"
ON drawing_placements FOR SELECT
USING (
  project_id IN (
    SELECT id FROM projects
    WHERE organization_id = (SELECT organization_id FROM users WHERE id = auth.uid())
  )
);

CREATE POLICY "Users can insert placements with permission"
ON drawing_placements FOR INSERT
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
);

CREATE POLICY "Users can delete placements if admin"
ON drawing_placements FOR DELETE
USING (
  project_id IN (
    SELECT id FROM projects
    WHERE organization_id = (SELECT organization_id FROM users WHERE id = auth.uid())
  )
  AND EXISTS (
    SELECT 1 FROM users
    WHERE id = auth.uid()
    AND role IN ('owner', 'admin', 'project_manager', 'foreman')
  )
);
