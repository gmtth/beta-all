BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SELECT extensions.plan(10);

DO $test$
DECLARE
    v_process uuid := '81000000-0000-4000-8000-000000000001';
    v_related uuid := '81000000-0000-4000-8000-000000000002';
    v_item uuid := '82000000-0000-4000-8000-000000000001';
    v_old bigint;
    v_current bigint;
    v_result record;
BEGIN
    INSERT INTO beta.work_process (id, title, summary, status, created_by_user_id, created_by_email)
    VALUES (v_process, 'Read RPC generic process', 'Generic team summary', 'active', 'read-test', 'read@example.invalid'),
           (v_related, 'Read RPC related process', 'Generic related summary', 'retired', 'read-test', 'read@example.invalid');
    INSERT INTO beta.work_process_item (id, process_id, item_kind, created_by_user_id, created_by_email)
    VALUES (v_item, v_process, 'rule', 'read-test', 'read@example.invalid');
    INSERT INTO beta.work_process_item_revision
      (item_id, revision_number, content, classification, client_scope_key, status, is_current,
       created_by_user_id, created_by_email, approved_by_user_id, approved_by_email, approved_at)
    VALUES (v_item, 1, 'Old general rule', 'internal', NULL, 'retired', false,
            'read-test', 'read@example.invalid', 'review-test', 'review@example.invalid', '2026-12-01T00:00:00Z')
    RETURNING id INTO v_old;
    INSERT INTO beta.work_process_item_revision
      (item_id, revision_number, content, classification, client_scope_key, status, is_current,
       created_by_user_id, created_by_email, approved_by_user_id, approved_by_email, approved_at)
    VALUES (v_item, 2, 'Current Alpha rule', 'internal', 'client-alpha', 'active', true,
            'read-test', 'read@example.invalid', 'review-test', 'review@example.invalid', '2026-12-10T00:00:00Z')
    RETURNING id INTO v_current;
    INSERT INTO beta.work_process_relation (process_id, related_process_id, relation_type, created_by_user_id, created_by_email)
    VALUES (v_process, v_related, 'depends_on', 'read-test', 'read@example.invalid'),
           (v_related, v_process, 'supports', 'read-test', 'read@example.invalid');

    SELECT * INTO v_result FROM beta.get_work_process_v1(v_process, NULL, 10, NULL);
    PERFORM extensions.ok(v_result.process_id = v_process AND v_result.title = 'Read RPC generic process', 'known UUID returns generic metadata');
    PERFORM extensions.ok(pg_catalog.jsonb_array_length(v_result.items) = 0, 'general scope does not expose Alpha item content');
    PERFORM extensions.ok(pg_catalog.jsonb_array_length(v_result.relations) = 2, 'get returns active incoming and outgoing process relations');

    SELECT * INTO v_result FROM beta.get_work_process_v1(v_process, 'client-alpha', 10, NULL);
    PERFORM extensions.ok(pg_catalog.jsonb_array_length(v_result.items) = 1, 'exact client scope returns the current approved item');
    PERFORM extensions.ok(v_result.items->0->>'content' = 'Current Alpha rule' AND (v_result.items->0->>'revision_number')::integer = 2,
        'get returns current revision content and number, not the historical revision');
    SELECT * INTO v_result FROM beta.get_work_process_v1(v_process, 'client-beta', 10, NULL);
    PERFORM extensions.ok(pg_catalog.jsonb_array_length(v_result.items) = 0, 'another client cannot read Alpha item content');
    SELECT * INTO v_result FROM beta.get_work_process_v1(v_related, NULL, 10, NULL);
    PERFORM extensions.ok(v_result.status = 'retired' AND pg_catalog.jsonb_array_length(v_result.items) = 0,
        'retired process remains retrievable without retired item revisions');
    PERFORM extensions.ok(NOT EXISTS (SELECT 1 FROM beta.get_work_process_v1('81000000-0000-4000-8000-000000000099', NULL, 10, NULL)),
        'unknown process UUID returns no row');
    PERFORM extensions.ok((SELECT pg_catalog.count(*) = 2 FROM beta.list_work_processes_v1('all', 1, NULL, NULL)),
        'process list returns one page plus a lookahead row');
    PERFORM extensions.ok(NOT pg_catalog.has_function_privilege('anon', 'beta.get_work_process_v1(uuid,text,integer,uuid)', 'EXECUTE')
        AND pg_catalog.has_function_privilege('service_role', 'beta.get_work_process_v1(uuid,text,integer,uuid)', 'EXECUTE'),
        'process read RPC is restricted to service role');
END;
$test$;

SELECT * FROM extensions.finish();
ROLLBACK;
