-- Refinement: drop unused p_notes, use RETURNING * INTO directly (no re-SELECT), collapse existence oracle.

DROP FUNCTION IF EXISTS create_field_weld_with_placement(
  UUID, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT,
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
-- Atomicity note: PL/pgSQL functions run inside the caller's transaction,
-- so any INSERT raising will roll back the preceding INSERTs automatically.
-- Do NOT wrap in BEGIN...EXCEPTION — that would swallow the rollback.
DECLARE
  v_user_role TEXT;
  v_user_org UUID;
  v_project_org UUID;
  v_component_row components%ROWTYPE;
  v_field_weld_row field_welds%ROWTYPE;
  v_placement_row drawing_placements%ROWTYPE;
BEGIN
  SELECT role, organization_id INTO v_user_role, v_user_org FROM users WHERE id = auth.uid();
  IF v_user_role NOT IN ('owner', 'admin', 'project_manager', 'foreman', 'qc_inspector') THEN
    RAISE EXCEPTION 'Insufficient permissions' USING ERRCODE = '42501';
  END IF;

  SELECT organization_id INTO v_project_org FROM projects WHERE id = p_project_id;
  IF v_project_org IS DISTINCT FROM v_user_org THEN
    RAISE EXCEPTION 'Project not in your organization' USING ERRCODE = '42501';
  END IF;

  INSERT INTO components (
    project_id, drawing_id, component_type, identity_key, current_milestones,
    last_updated_by
  ) VALUES (
    p_project_id, p_drawing_id, 'field_weld',
    jsonb_build_object('weld_number', p_weld_number),
    '{}'::jsonb,
    auth.uid()
  ) RETURNING * INTO v_component_row;

  INSERT INTO field_welds (
    component_id, project_id, weld_type, weld_size, schedule, base_metal, spec,
    created_by
  ) VALUES (
    v_component_row.id, p_project_id, p_weld_type, p_weld_size, p_schedule, p_base_metal, p_spec,
    auth.uid()
  ) RETURNING * INTO v_field_weld_row;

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
) IS 'Atomically inserts a field_weld component + field_welds sidecar + drawing_placements row. Returns JSON with all three.';

GRANT EXECUTE ON FUNCTION create_field_weld_with_placement(
  UUID, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT,
  DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION
) TO authenticated;


DROP FUNCTION IF EXISTS update_placement_position(
  UUID, DOUBLE PRECISION, DOUBLE PRECISION
);

CREATE OR REPLACE FUNCTION update_placement_position(
  p_placement_id UUID,
  p_symbol_x DOUBLE PRECISION,
  p_symbol_y DOUBLE PRECISION
) RETURNS JSON AS $$
DECLARE
  v_row drawing_placements%ROWTYPE;
  v_user_role TEXT;
  v_user_org UUID;
  v_placement_org UUID;
BEGIN
  SELECT role, organization_id INTO v_user_role, v_user_org FROM users WHERE id = auth.uid();
  IF v_user_role NOT IN ('owner', 'admin', 'project_manager', 'foreman', 'qc_inspector') THEN
    RAISE EXCEPTION 'Insufficient permissions' USING ERRCODE = '42501';
  END IF;

  -- Fetch the placement's org in the same statement that fetches/updates it.
  -- Collapse "not found" and "wrong org" into a single error to avoid existence oracle.
  SELECT pr.organization_id INTO v_placement_org
  FROM drawing_placements dp JOIN projects pr ON dp.project_id = pr.id
  WHERE dp.id = p_placement_id;

  IF v_placement_org IS NULL OR v_placement_org IS DISTINCT FROM v_user_org THEN
    RAISE EXCEPTION 'Placement not found or not accessible' USING ERRCODE = '42501';
  END IF;

  UPDATE drawing_placements
  SET symbol_x = p_symbol_x, symbol_y = p_symbol_y
  WHERE id = p_placement_id
  RETURNING * INTO v_row;

  RETURN row_to_json(v_row);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

COMMENT ON FUNCTION update_placement_position(UUID, DOUBLE PRECISION, DOUBLE PRECISION) IS
  'Updates symbol_x/symbol_y for a drawing placement. Org-scoped. Weld dot (position_x/y) is NOT updated. Collapses not-found + cross-org errors to avoid existence oracle.';

GRANT EXECUTE ON FUNCTION update_placement_position(UUID, DOUBLE PRECISION, DOUBLE PRECISION) TO authenticated;
