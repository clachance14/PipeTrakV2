-- Fix: create_field_weld_with_placement was missing progress_template_id in the
-- components INSERT, violating the NOT NULL constraint added after the original RPC.
-- Mirrors the template lookup from create_unplanned_field_weld.

-- Drop existing function (original 13-param version)
DROP FUNCTION IF EXISTS create_field_weld_with_placement(
  UUID, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT,
  DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION
);

-- Also drop the 12-param version (Phase 0 refinement removed p_notes)
DROP FUNCTION IF EXISTS create_field_weld_with_placement(
  UUID, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT,
  DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION
);

CREATE OR REPLACE FUNCTION create_field_weld_with_placement(
  p_project_id UUID,
  p_drawing_id UUID,
  p_weld_number TEXT,
  p_weld_type TEXT,
  p_weld_size TEXT,
  p_spec TEXT,
  p_schedule TEXT,
  p_base_metal TEXT,
  p_position_x DOUBLE PRECISION,
  p_position_y DOUBLE PRECISION,
  p_symbol_x DOUBLE PRECISION,
  p_symbol_y DOUBLE PRECISION
) RETURNS JSON AS $$
DECLARE
  v_user_role TEXT;
  v_user_org UUID;
  v_project_org UUID;
  v_progress_template_id UUID;
  v_component_id UUID;
  v_field_weld_id UUID;
  v_placement_row drawing_placements%ROWTYPE;
  v_component_row components%ROWTYPE;
  v_field_weld_row field_welds%ROWTYPE;
BEGIN
  -- Permission check
  SELECT role, organization_id INTO v_user_role, v_user_org FROM users WHERE id = auth.uid();
  IF v_user_role NOT IN ('owner', 'admin', 'project_manager', 'foreman', 'qc_inspector') THEN
    RAISE EXCEPTION 'Insufficient permissions' USING ERRCODE = '42501';
  END IF;

  SELECT organization_id INTO v_project_org FROM projects WHERE id = p_project_id;
  IF v_project_org IS DISTINCT FROM v_user_org THEN
    RAISE EXCEPTION 'Project not in your organization' USING ERRCODE = '42501';
  END IF;

  -- Look up progress template for field_weld (same pattern as create_unplanned_field_weld)
  SELECT id INTO v_progress_template_id
  FROM progress_templates
  WHERE component_type = 'field_weld'
  LIMIT 1;

  IF v_progress_template_id IS NULL THEN
    RAISE EXCEPTION 'Progress template not found for field_weld component type'
      USING ERRCODE = '02000';
  END IF;

  -- Create component with progress_template_id
  INSERT INTO components (
    project_id, drawing_id, component_type, identity_key, current_milestones,
    progress_template_id, last_updated_by
  ) VALUES (
    p_project_id, p_drawing_id, 'field_weld',
    jsonb_build_object('weld_number', p_weld_number),
    '{}'::jsonb,
    v_progress_template_id,
    auth.uid()
  ) RETURNING id INTO v_component_id;

  -- Create field_weld sidecar
  INSERT INTO field_welds (
    component_id, project_id, weld_type, weld_size, schedule, base_metal, spec,
    created_by
  ) VALUES (
    v_component_id, p_project_id, p_weld_type, p_weld_size, p_schedule, p_base_metal, p_spec,
    auth.uid()
  ) RETURNING id INTO v_field_weld_id;

  -- Create placement
  INSERT INTO drawing_placements (
    drawing_id, project_id, target_type, target_id,
    position_x, position_y, symbol_x, symbol_y, created_by
  ) VALUES (
    p_drawing_id, p_project_id, 'field_weld', v_field_weld_id,
    p_position_x, p_position_y, p_symbol_x, p_symbol_y, auth.uid()
  ) RETURNING * INTO v_placement_row;

  SELECT * INTO v_component_row FROM components WHERE id = v_component_id;
  SELECT * INTO v_field_weld_row FROM field_welds WHERE id = v_field_weld_id;

  RETURN json_build_object(
    'component', row_to_json(v_component_row),
    'field_weld', row_to_json(v_field_weld_row),
    'placement', row_to_json(v_placement_row)
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

COMMENT ON FUNCTION create_field_weld_with_placement(
  UUID, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT,
  DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION
) IS 'Atomically inserts a field_weld component + field_welds sidecar + drawing_placements row. Looks up progress_template_id for field_weld type. Returns JSON with all three.';

GRANT EXECUTE ON FUNCTION create_field_weld_with_placement(
  UUID, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT,
  DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION
) TO authenticated;
