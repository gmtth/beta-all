BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SELECT extensions.plan(3);

-- Check the migrated catalog, without inserting or reading application rows.
CREATE TEMP VIEW security_tables AS
SELECT c.oid, c.relname, c.relrowsecurity
FROM pg_catalog.pg_class c
JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'beta' AND c.relkind = 'r'
  AND c.relname IN (
    'source_system', 'source_record', 'record_chunk', 'knowledge_ingest_audit',
    'work_process', 'work_process_item', 'work_process_item_revision',
    'work_process_proposal', 'work_process_proposal_change',
    'work_process_relation', 'work_process_audit'
  );

SELECT extensions.ok(
  (SELECT count(*) = 11 AND bool_and(relrowsecurity) FROM security_tables),
  'knowledge and work-process tables exist and have RLS enabled'
);
SELECT extensions.ok(
  NOT EXISTS (SELECT 1 FROM security_tables
    WHERE pg_catalog.has_table_privilege('anon', oid, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')),
  'anonymous callers have no direct table privileges'
);
SELECT extensions.ok(
  NOT EXISTS (SELECT 1 FROM security_tables
    WHERE pg_catalog.has_table_privilege('authenticated', oid, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')),
  'authenticated callers have no direct table privileges'
);

SELECT * FROM extensions.finish();
ROLLBACK;
