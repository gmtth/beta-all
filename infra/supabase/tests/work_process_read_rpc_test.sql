BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SELECT extensions.plan(10);

INSERT INTO beta.work_process (id, title, summary, status, created_by_user_id, created_by_email)
VALUES ('81000000-0000-4000-8000-000000000001', 'Read RPC generic process', 'Generic team summary', 'active', 'read-test', 'read@example.invalid'),
       ('81000000-0000-4000-8000-000000000002', 'Read RPC related process', 'Generic related summary', 'retired', 'read-test', 'read@example.invalid');
INSERT INTO beta.work_process_item (id, process_id, item_kind, created_by_user_id, created_by_email)
VALUES ('82000000-0000-4000-8000-000000000001', '81000000-0000-4000-8000-000000000001', 'rule', 'read-test', 'read@example.invalid');
INSERT INTO beta.work_process_item_revision
  (item_id, revision_number, content, classification, client_scope_key, status, is_current,
   created_by_user_id, created_by_email, approved_by_user_id, approved_by_email, approved_at)
VALUES ('82000000-0000-4000-8000-000000000001', 1, 'Old general rule', 'internal', NULL, 'retired', false,
        'read-test', 'read@example.invalid', 'review-test', 'review@example.invalid', '2026-12-01T00:00:00Z'),
       ('82000000-0000-4000-8000-000000000001', 2, 'Current Alpha rule', 'internal', 'client-alpha', 'active', true,
        'read-test', 'read@example.invalid', 'review-test', 'review@example.invalid', '2026-12-10T00:00:00Z');
INSERT INTO beta.work_process_relation (process_id, related_process_id, relation_type, created_by_user_id, created_by_email)
VALUES ('81000000-0000-4000-8000-000000000001', '81000000-0000-4000-8000-000000000002', 'depends_on', 'read-test', 'read@example.invalid'),
       ('81000000-0000-4000-8000-000000000002', '81000000-0000-4000-8000-000000000001', 'supports', 'read-test', 'read@example.invalid');

SELECT extensions.ok((SELECT process_id = '81000000-0000-4000-8000-000000000001'::uuid AND title = 'Read RPC generic process'
    FROM beta.get_work_process_v1('81000000-0000-4000-8000-000000000001', NULL, 10, NULL)), 'known UUID returns generic metadata');
SELECT extensions.ok((SELECT pg_catalog.jsonb_array_length(items) = 0
    FROM beta.get_work_process_v1('81000000-0000-4000-8000-000000000001', NULL, 10, NULL)), 'general scope does not expose Alpha item content');
SELECT extensions.ok((SELECT pg_catalog.jsonb_array_length(relations) = 2
    FROM beta.get_work_process_v1('81000000-0000-4000-8000-000000000001', NULL, 10, NULL)), 'get returns active incoming and outgoing process relations');
SELECT extensions.ok((SELECT pg_catalog.jsonb_array_length(items) = 1
    FROM beta.get_work_process_v1('81000000-0000-4000-8000-000000000001', 'client-alpha', 10, NULL)), 'exact client scope returns the current approved item');
SELECT extensions.ok((SELECT items->0->>'content' = 'Current Alpha rule' AND (items->0->>'revision_number')::integer = 2
    FROM beta.get_work_process_v1('81000000-0000-4000-8000-000000000001', 'client-alpha', 10, NULL)), 'get returns current revision, not historical content');
SELECT extensions.ok((SELECT pg_catalog.jsonb_array_length(items) = 0
    FROM beta.get_work_process_v1('81000000-0000-4000-8000-000000000001', 'client-beta', 10, NULL)), 'another client cannot read Alpha item content');
SELECT extensions.ok((SELECT status = 'retired' AND pg_catalog.jsonb_array_length(items) = 0
    FROM beta.get_work_process_v1('81000000-0000-4000-8000-000000000002', NULL, 10, NULL)), 'retired process remains retrievable without retired item revisions');
SELECT extensions.ok(NOT EXISTS (SELECT 1 FROM beta.get_work_process_v1('81000000-0000-4000-8000-000000000099', NULL, 10, NULL)), 'unknown process UUID returns no row');
SELECT extensions.ok((SELECT pg_catalog.count(*) = 2 FROM beta.list_work_processes_v1('all', 1, NULL, NULL)), 'process list returns one page plus lookahead');
SELECT extensions.ok(NOT pg_catalog.has_function_privilege('anon', 'beta.get_work_process_v1(uuid,text,integer,uuid)', 'EXECUTE')
    AND pg_catalog.has_function_privilege('service_role', 'beta.get_work_process_v1(uuid,text,integer,uuid)', 'EXECUTE'),
    'process read RPC is restricted to service role');

SELECT * FROM extensions.finish();
ROLLBACK;
