-- Add equipment + nozzle columns for nozzle trim drawing support.
-- Trim drawings (drawing_type = 'trim') have per-nozzle BOM tables:
--   Equipment | Nozzle | NPD | Part Description | Commodity Code | Total
-- The nozzle (e.g. L1A, P1, S2) is the install location a field crew uses to
-- locate trim work; equipment (e.g. D-929) is the vessel/exchanger tag.
-- Both are NULL for iso-sourced BOM items.

ALTER TABLE drawing_bom_items
  ADD COLUMN IF NOT EXISTS equipment TEXT NULL,
  ADD COLUMN IF NOT EXISTS nozzle TEXT NULL;

COMMENT ON COLUMN drawing_bom_items.equipment IS
  'Equipment tag from nozzle trim drawings (e.g. D-929). NULL for iso drawings.';
COMMENT ON COLUMN drawing_bom_items.nozzle IS
  'Nozzle identifier from nozzle trim drawings (e.g. L1A, P1, S2). NULL for iso drawings.';
