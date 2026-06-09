-- Harden create_field_weld_with_placement (same signature, body-only changes):
--
-- 1. SECURITY: validate p_drawing_id belongs to p_project_id. The previous body
--    checked only that the project was in the caller's org, so a valid user could
--    pass a drawing_id from another project (even another org) and create
--    component/placement rows attached to that foreign drawing.
-- 2. CORRECTNESS: progress template lookup now ORDER BY version DESC. The bare
--    LIMIT 1 could nondeterministically return an outdated template version
--    (get_component_template() deliberately uses MAX(version) for this reason).
-- 3. Restore RETURNING * INTO for components/field_welds inserts (the 20260415143006
--    refinement that the 20260416133149 fix accidentally rebased away).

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

  -- Scope the drawing to the project (prevents cross-project/org placement)
  PERFORM 1 FROM drawings WHERE id = p_drawing_id AND project_id = p_project_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Drawing not found in project' USING ERRCODE = '42501';
  END IF;

  -- Look up the LATEST progress template for field_weld
  SELECT id INTO v_progress_template_id
  FROM progress_templates
  WHERE component_type = 'field_weld'
  ORDER BY version DESC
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
  ) RETURNING * INTO v_component_row;

  -- Create field_weld sidecar
  INSERT INTO field_welds (
    component_id, project_id, weld_type, weld_size, schedule, base_metal, spec,
    created_by
  ) VALUES (
    v_component_row.id, p_project_id, p_weld_type, p_weld_size, p_schedule, p_base_metal, p_spec,
    auth.uid()
  ) RETURNING * INTO v_field_weld_row;

  -- Create placement
  INSERT INTO drawing_placements (
    drawing_id, project_id, target_type, target_id,
    position_x, position_y, symbol_x, symbol_y, created_by
  ) VALUES (
    p_drawing_id, p_project_id, 'field_weld', v_field_weld_row.id,
    p_position_x, p_position_y, p_symbol_x, p_symbol_y, auth.uid()
  ) RETURNING * INTO v_placement_row;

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
) IS 'Atomically inserts a field_weld component + field_welds sidecar + drawing_placements row. Validates the drawing belongs to the project and uses the latest field_weld progress template version. Returns JSON with all three.';
