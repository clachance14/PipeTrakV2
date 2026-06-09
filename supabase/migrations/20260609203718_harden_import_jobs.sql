-- Harden import_jobs (sweep findings, 2026-06-09):
--
-- 1. updated_at trigger (house pattern, update_updated_at_column from 00056) —
--    updated_at is the banner's staleness heartbeat; stamping it client-side
--    meant any future caller forgetting the stamp silently broke stranded-job
--    detection.
-- 2. Monotonic pages_done — progress writes are fire-and-forget from the
--    browser; network reordering could land an older (lower) pages_done after
--    a newer one and regress the manifest.
-- 3. Column-level UPDATE privilege — the org-wide UPDATE policy let clients
--    rewrite file_path/total_pages/created_by, which Resume trusts as
--    immutable inputs. Clients may only change pages_done and status.

CREATE TRIGGER update_import_jobs_updated_at
  BEFORE UPDATE ON import_jobs
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE OR REPLACE FUNCTION import_jobs_monotonic_pages_done()
RETURNS TRIGGER AS $$
BEGIN
  NEW.pages_done := GREATEST(OLD.pages_done, NEW.pages_done);
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER import_jobs_pages_done_monotonic
  BEFORE UPDATE ON import_jobs
  FOR EACH ROW
  EXECUTE FUNCTION import_jobs_monotonic_pages_done();

REVOKE UPDATE ON import_jobs FROM authenticated;
GRANT UPDATE (pages_done, status) ON import_jobs TO authenticated;

COMMENT ON FUNCTION import_jobs_monotonic_pages_done() IS 'pages_done can only grow: shields the manifest from out-of-order fire-and-forget progress writes from the browser.';
