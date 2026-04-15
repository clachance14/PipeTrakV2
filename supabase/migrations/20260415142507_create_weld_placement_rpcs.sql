-- create_field_weld_with_placement: atomically inserts component + field_weld + drawing_placement.
-- Uses modern role names (does NOT delegate to legacy create_unplanned_weld).

CREATE OR REPLACE FUNCTION create_field_weld_with_placement(
  p_project_id UUID,
  p_drawing_id UUID,
  p_weld_number TEXT,
  p_weld_type TEXT,
  p_weld_size TEXT,
  p_spec TEXT,
  p_schedule TEXT,
  p_base_metal TEXT,
  p_notes TEXT,
  p_position_x DOUBLE PRECISION,
  p_position_y DOUBLE PRECISION,
  p_symbol_x DOUBLE PRECISION,
  p_symbol_y DOUBLE PRECISION
) RETURNS JSON AS $$
DECLARE
  v_user_role TEXT;
  v_user_org UUID;
  v_project_org UUID;
  v_component_id UUID;
  v_field_weld_id UUID;
  v_placement_row drawing_placements%ROWTYPE;
  v_component_row components%ROWTYPE;
  v_field_weld_row field_welds%ROWTYPE;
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
  ) RETURNING id INTO v_component_id;

  INSERT INTO field_welds (
    component_id, project_id, weld_type, weld_size, schedule, base_metal, spec,
    created_by
  ) VALUES (
    v_component_id, p_project_id, p_weld_type, p_weld_size, p_schedule, p_base_metal, p_spec,
    auth.uid()
  ) RETURNING id INTO v_field_weld_id;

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
  UUID, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT,
  DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION
) IS 'Atomically inserts a field_weld component + field_welds sidecar + drawing_placements row. Returns JSON with all three.';

GRANT EXECUTE ON FUNCTION create_field_weld_with_placement(
  UUID, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT,
  DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION, DOUBLE PRECISION
) TO authenticated;

-- update_placement_position: hexagon drag. Weld dot (position_x/y) is NOT updated; only symbol.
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

  SELECT pr.organization_id INTO v_placement_org
  FROM drawing_placements dp JOIN projects pr ON dp.project_id = pr.id
  WHERE dp.id = p_placement_id;

  IF v_placement_org IS NULL THEN
    RAISE EXCEPTION 'Placement not found' USING ERRCODE = 'P0002';
  END IF;

  IF v_placement_org IS DISTINCT FROM v_user_org THEN
    RAISE EXCEPTION 'Placement not in your organization' USING ERRCODE = '42501';
  END IF;

  UPDATE drawing_placements
  SET symbol_x = p_symbol_x, symbol_y = p_symbol_y
  WHERE id = p_placement_id
  RETURNING * INTO v_row;

  RETURN row_to_json(v_row);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

COMMENT ON FUNCTION update_placement_position(UUID, DOUBLE PRECISION, DOUBLE PRECISION) IS
  'Updates symbol_x/symbol_y for a drawing placement. Org-scoped. Weld dot (position_x/y) is NOT updated.';

GRANT EXECUTE ON FUNCTION update_placement_position(UUID, DOUBLE PRECISION, DOUBLE PRECISION) TO authenticated;

-- recompute_weld_sequences: draft-phase renumber. Fails if project is locked.
CREATE OR REPLACE FUNCTION recompute_weld_sequences(p_project_id UUID)
RETURNS JSON AS $$
DECLARE
  v_locked TIMESTAMPTZ;
  v_user_role TEXT;
  v_user_org UUID;
  v_project_org UUID;
  v_updated_count INT := 0;
  v_cursor RECORD;
  v_repair_cursor RECORD;
  v_new_seq INT := 0;
  v_new_number TEXT;
  v_repair_index INT;
  v_prefix CONSTANT TEXT := 'W-';
  v_pad CONSTANT INT := 3;
BEGIN
  SELECT role, organization_id INTO v_user_role, v_user_org FROM users WHERE id = auth.uid();
  IF v_user_role NOT IN ('owner', 'admin', 'project_manager') THEN
    RAISE EXCEPTION 'Insufficient permissions' USING ERRCODE = '42501';
  END IF;

  SELECT organization_id INTO v_project_org FROM projects WHERE id = p_project_id;
  IF v_project_org IS DISTINCT FROM v_user_org THEN
    RAISE EXCEPTION 'Project not in your organization' USING ERRCODE = '42501';
  END IF;

  SELECT weld_numbering_locked_at INTO v_locked FROM projects WHERE id = p_project_id;
  IF v_locked IS NOT NULL THEN
    RAISE EXCEPTION 'Cannot recompute: weld numbering locked at %', v_locked
      USING ERRCODE = 'P0001';
  END IF;

  FOR v_cursor IN
    SELECT c.id AS component_id, fw.id AS field_weld_id
    FROM components c
    JOIN field_welds fw ON fw.component_id = c.id
    LEFT JOIN drawings d ON c.drawing_id = d.id
    WHERE c.project_id = p_project_id
      AND c.component_type = 'field_weld'
      AND fw.original_weld_id IS NULL
      AND c.is_retired = false
    ORDER BY d.drawing_no_norm NULLS LAST, d.sheet_number NULLS LAST, c.created_at
  LOOP
    v_new_seq := v_new_seq + 1;
    v_new_number := v_prefix || LPAD(v_new_seq::TEXT, v_pad, '0');

    UPDATE components
    SET identity_key = jsonb_set(identity_key, '{weld_number}', to_jsonb(v_new_number))
    WHERE id = v_cursor.component_id;

    v_repair_index := 0;
    FOR v_repair_cursor IN
      SELECT c2.id
      FROM components c2
      JOIN field_welds fw2 ON fw2.component_id = c2.id
      WHERE fw2.original_weld_id = v_cursor.field_weld_id
        AND c2.is_retired = false
      ORDER BY c2.created_at
    LOOP
      v_repair_index := v_repair_index + 1;
      UPDATE components
      SET identity_key = jsonb_set(identity_key, '{weld_number}', to_jsonb(v_new_number || '.' || v_repair_index))
      WHERE id = v_repair_cursor.id;
    END LOOP;

    v_updated_count := v_updated_count + 1;
  END LOOP;

  RETURN json_build_object('updated_count', v_updated_count);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

COMMENT ON FUNCTION recompute_weld_sequences(UUID) IS
  'Draft-phase only: renumbers all non-retired field welds in a project to W-001, W-002, ... preserving repair chains (X.1, X.2). Fails if weld_numbering_locked_at is set.';

GRANT EXECUTE ON FUNCTION recompute_weld_sequences(UUID) TO authenticated;
