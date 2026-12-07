BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SELECT extensions.plan(12);

CREATE TEMP TABLE work_process_test_results (
    ordinal integer PRIMARY KEY,
    passed boolean NOT NULL,
    description text NOT NULL
) ON COMMIT DROP;

DO $test$
DECLARE
    v_initial jsonb;
    v_process_id uuid;
    v_proposal_id uuid;
    v_repeat_id uuid;
    v_item_id uuid;
    v_first_update uuid;
    v_stale_update uuid;
    v_stale_rejected boolean := false;
BEGIN
    v_initial := pg_catalog.jsonb_build_object(
        'idempotency_key', 'f006a171-0c67-4dcc-a605-d9c2008138e1',
        'proposed_process_title', 'RPC isolation fixture',
        'proposed_process_summary', 'Ephemeral transaction-local test fixture',
        'change_summary', 'Create test revisions',
        'changes', pg_catalog.jsonb_build_array(
            pg_catalog.jsonb_build_object('operation', 'add_item', 'item_kind', 'rule', 'content', 'globalfixturezzq universal process rule', 'classification', 'shareable'),
            pg_catalog.jsonb_build_object('operation', 'add_item', 'item_kind', 'rule', 'content', 'clientfixturezzq acme confidential process rule', 'classification', 'internal', 'client_scope_key', 'acme')
        )
    );
    v_proposal_id := beta.submit_work_process_proposal(v_initial, 'pgtap-work-process-user', 'pgtap@example.invalid');
    v_repeat_id := beta.submit_work_process_proposal(v_initial, 'pgtap-work-process-user', 'pgtap@example.invalid');
    INSERT INTO pg_temp.work_process_test_results VALUES (
        1, v_repeat_id = v_proposal_id,
        'submitting the same idempotency key and payload returns the original proposal'
    );

    INSERT INTO pg_temp.work_process_test_results VALUES (
        2, NOT EXISTS (SELECT 1 FROM beta.search_work_processes('globalfixturezzq')),
        'pending proposal content is not visible to search'
    );

    BEGIN
        PERFORM beta.submit_work_process_proposal(
            v_initial || pg_catalog.jsonb_build_object('change_summary', 'Changed payload'),
            'pgtap-work-process-user', 'pgtap@example.invalid'
        );
    EXCEPTION WHEN SQLSTATE '22023' THEN
        v_stale_rejected := true;
    END;
    INSERT INTO pg_temp.work_process_test_results VALUES (
        3, v_stale_rejected,
        'reusing an idempotency key with a different payload is rejected'
    );

    PERFORM beta.review_work_process_proposal(v_proposal_id, 'approved', 'pgtap-reviewer', 'reviewer@example.invalid');
    SELECT target_process_id INTO v_process_id FROM beta.work_process_proposal WHERE id = v_proposal_id;
    SELECT item.id INTO v_item_id
      FROM beta.work_process_item AS item
      JOIN beta.work_process_item_revision AS revision ON revision.item_id = item.id AND revision.is_current
     WHERE item.process_id = v_process_id AND revision.content = 'clientfixturezzq acme confidential process rule';

    INSERT INTO pg_temp.work_process_test_results VALUES (
        4, EXISTS (SELECT 1 FROM beta.search_work_processes('globalfixturezzq')),
        'approved shareable content is globally searchable'
    );
    INSERT INTO pg_temp.work_process_test_results VALUES (
        5,
        (SELECT process_title FROM beta.list_work_process_proposals('approved', 100, 0) WHERE proposal_id = v_proposal_id)
            = 'RPC isolation fixture',
        'approving a new process preserves its title in the admin proposal history'
    );
    INSERT INTO pg_temp.work_process_test_results VALUES (
        6, NOT EXISTS (SELECT 1 FROM beta.search_work_processes('clientfixturezzq')),
        'client-specific content is hidden when no client scope is supplied'
    );
    INSERT INTO pg_temp.work_process_test_results VALUES (
        7, EXISTS (SELECT 1 FROM beta.search_work_processes('clientfixturezzq', 'acme')),
        'client-specific content is visible to its exact client scope'
    );
    INSERT INTO pg_temp.work_process_test_results VALUES (
        8, NOT EXISTS (SELECT 1 FROM beta.search_work_processes('clientfixturezzq', 'other-client')),
        'client-specific content is hidden from another client scope'
    );

    v_first_update := beta.submit_work_process_proposal(
        pg_catalog.jsonb_build_object(
            'target_process_id', v_process_id,
            'idempotency_key', 'b874af74-b4c7-4f9e-9a35-bb56e3d0ce10',
            'change_summary', 'First concurrent update',
            'changes', pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
                'operation', 'update_item', 'target_item_id', v_item_id, 'base_revision_number', 1,
                'content', 'clientfixturezzq acme approved revision two', 'classification', 'internal', 'client_scope_key', 'acme'
            ))
        ), 'pgtap-work-process-user', 'pgtap@example.invalid'
    );
    v_stale_update := beta.submit_work_process_proposal(
        pg_catalog.jsonb_build_object(
            'target_process_id', v_process_id,
            'idempotency_key', 'd3fe714d-caba-4c45-9c5e-2e8bb8d01223',
            'change_summary', 'Stale concurrent update',
            'changes', pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
                'operation', 'update_item', 'target_item_id', v_item_id, 'base_revision_number', 1,
                'content', 'clientfixturezzq acme stale revision', 'classification', 'internal', 'client_scope_key', 'acme'
            ))
        ), 'pgtap-work-process-user', 'pgtap@example.invalid'
    );
    PERFORM beta.review_work_process_proposal(v_first_update, 'approved', 'pgtap-reviewer', 'reviewer@example.invalid');
    v_stale_rejected := false;
    BEGIN
        PERFORM beta.review_work_process_proposal(v_stale_update, 'approved', 'pgtap-reviewer', 'reviewer@example.invalid');
    EXCEPTION WHEN SQLSTATE '55000' THEN
        v_stale_rejected := true;
    END;
    INSERT INTO pg_temp.work_process_test_results VALUES (
        9, v_stale_rejected,
        'approval rejects an update based on an outdated revision'
    );
    INSERT INTO pg_temp.work_process_test_results VALUES (
        10,
        (SELECT revision.revision_number FROM beta.work_process_item_revision AS revision WHERE revision.item_id = v_item_id AND revision.is_current) = 2,
        'rejected stale update leaves the approved current revision intact'
    );
END;
$test$;

SELECT extensions.ok(passed, description)
FROM pg_temp.work_process_test_results
ORDER BY ordinal;
SELECT extensions.ok(NOT pg_catalog.has_function_privilege('anon', 'beta.submit_work_process_proposal(jsonb,text,text)', 'EXECUTE'), 'anon cannot execute proposal writes');
SELECT extensions.ok(pg_catalog.has_function_privilege('service_role', 'beta.submit_work_process_proposal(jsonb,text,text)', 'EXECUTE'), 'service_role can execute proposal writes');
SELECT * FROM extensions.finish();
ROLLBACK;
