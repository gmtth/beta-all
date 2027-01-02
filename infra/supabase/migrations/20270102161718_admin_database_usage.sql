-- Read only physical PostgreSQL sizes. No business rows are scanned.
BEGIN;

CREATE FUNCTION beta.get_admin_database_usage_v1()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  WITH expected(name, category) AS (
    VALUES
      ('source_system', 'knowledge'), ('source_record', 'knowledge'),
      ('record_chunk', 'knowledge'), ('knowledge_ingest_audit', 'knowledge'),
      ('work_process', 'processes'), ('work_process_item', 'processes'),
      ('work_process_item_revision', 'processes'), ('work_process_proposal', 'processes'),
      ('work_process_proposal_change', 'processes'), ('work_process_relation', 'processes'),
      ('work_process_audit', 'processes')
  ), sizes AS (
    SELECT e.category, count(c.oid) AS found, count(*) AS expected,
           sum(pg_total_relation_size(c.oid)) AS bytes
    FROM expected e
    LEFT JOIN pg_namespace n ON n.nspname = 'beta'
    LEFT JOIN pg_class c ON c.relnamespace = n.oid AND c.relname = e.name AND c.relkind = 'r'
    GROUP BY e.category
  ), totals AS (
    SELECT
      (SELECT bytes FROM sizes WHERE category = 'knowledge' AND found = expected) AS knowledge,
      (SELECT bytes FROM sizes WHERE category = 'processes' AND found = expected) AS processes,
      pg_database_size(current_database()) AS database_bytes
  )
  SELECT jsonb_build_object(
    'measured_at', statement_timestamp(),
    'database_bytes', database_bytes,
    'shared_knowledge_bytes', knowledge,
    'work_process_bytes', processes,
    'other_bytes', CASE WHEN knowledge IS NOT NULL AND processes IS NOT NULL
      AND database_bytes >= knowledge + processes THEN database_bytes - knowledge - processes ELSE NULL END,
    'quota_bytes', NULL,
    'movidesk_bytes', NULL,
    'clickup_bytes', NULL
  ) FROM totals;
$$;

REVOKE ALL ON FUNCTION beta.get_admin_database_usage_v1() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION beta.get_admin_database_usage_v1() TO service_role;
COMMIT;
