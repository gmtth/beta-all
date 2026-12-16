BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SELECT extensions.plan(17);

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
INSERT INTO beta.work_process_proposal
  (id, target_process_id, change_summary, status, idempotency_key, request_hash, created_by_user_id, created_by_email, created_at, decided_by_user_id, decided_by_email, decided_at, decision_note)
VALUES ('83000000-0000-4000-8000-000000000001', '81000000-0000-4000-8000-000000000001', 'Pending update', 'pending', '83000000-0000-4000-8000-000000000101', repeat('a', 32), 'author-a', 'author-a@example.invalid', '2026-12-10T00:00:00Z', NULL, NULL, NULL, NULL),
       ('83000000-0000-4000-8000-000000000002', '81000000-0000-4000-8000-000000000001', 'Approved update', 'approved', '83000000-0000-4000-8000-000000000102', repeat('b', 32), 'author-b', 'author-b@example.invalid', '2026-12-11T00:00:00Z', 'review-b', 'review-b@example.invalid', '2026-12-12T00:00:00Z', 'Aprovada após revisão'),
       ('83000000-0000-4000-8000-000000000003', '81000000-0000-4000-8000-000000000001', 'Rejected update', 'rejected', '83000000-0000-4000-8000-000000000103', repeat('c', 32), 'author-c', 'author-c@example.invalid', '2026-12-13T00:00:00Z', 'review-c', 'review-c@example.invalid', '2026-12-14T00:00:00Z', 'Falta evidência');
INSERT INTO beta.work_process_proposal_change
  (id, proposal_id, ordinal, operation, target_item_id, base_revision_number, content, classification)
VALUES ('84000000-0000-4000-8000-000000000001', '83000000-0000-4000-8000-000000000001', 0, 'update_item', '82000000-0000-4000-8000-000000000001', 2, 'Proposed Alpha rule', 'internal');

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
SELECT extensions.ok((SELECT status = 'approved' AND decision_note = 'Aprovada após revisão' AND created_by_email = 'author-b@example.invalid'
    FROM beta.get_work_process_proposal_v1('83000000-0000-4000-8000-000000000002')),
    'proposal get returns state, author, reviewer outcome, and recorded note');
SELECT extensions.ok((SELECT changes->0->>'base_revision_content' = 'Current Alpha rule' AND changes->0->>'content' = 'Proposed Alpha rule'
    FROM beta.get_work_process_proposal_v1('83000000-0000-4000-8000-000000000001')),
    'proposal get includes proposed change and exact base revision content');
SELECT extensions.ok((SELECT pg_catalog.count(*) = 2 FROM beta.list_work_process_proposals_v1('all', 2, NULL, NULL, NULL)),
    'proposal list returns one row plus lookahead across statuses');
SELECT extensions.ok((SELECT proposal_id = '83000000-0000-4000-8000-000000000001'::uuid
    FROM beta.list_work_process_proposals_v1('all', 1, NULL, NULL, NULL)),
    'proposal cursor ordering puts pending proposals first');
SELECT extensions.ok((SELECT pg_catalog.count(*) = 2 AND pg_catalog.bool_and(status <> 'pending')
    FROM beta.list_work_process_proposals_v1('all', 10, 0, '2026-12-10T00:00:00Z', '83000000-0000-4000-8000-000000000001')),
    'proposal keyset cursor continues after the exact priority, timestamp, and UUID tuple');
SELECT extensions.ok((SELECT status = 'rejected' AND decision_note = 'Falta evidência'
    FROM beta.get_work_process_proposal_v1('83000000-0000-4000-8000-000000000003')),
    'rejected proposal exposes the recorded refusal reason');
SELECT extensions.ok(NOT EXISTS (SELECT 1 FROM beta.get_work_process_proposal_v1('83000000-0000-4000-8000-000000000099'))
    AND NOT pg_catalog.has_function_privilege('anon', 'beta.list_work_process_proposals_v1(text,integer,integer,timestamp with time zone,uuid)', 'EXECUTE')
    AND pg_catalog.has_function_privilege('service_role', 'beta.list_work_process_proposals_v1(text,integer,integer,timestamp with time zone,uuid)', 'EXECUTE'),
    'unknown proposal is empty and proposal read RPC is service-role-only');

SELECT * FROM extensions.finish();
ROLLBACK;
