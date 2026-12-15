BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SELECT extensions.plan(33);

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
    v_rejected_proposal uuid;
    v_atomic_proposal uuid;
    v_retire_proposal uuid;
    v_stale_rejected boolean := false;
BEGIN
    v_initial := pg_catalog.jsonb_build_object(
        'idempotency_key', 'f006a171-0c67-4dcc-a605-d9c2008138e1',
        'proposed_process_title', 'RPC isolation fixture',
        'change_summary', 'Create test revisions',
        'changes', pg_catalog.jsonb_build_array(
            pg_catalog.jsonb_build_object('operation', 'add_item', 'item_kind', 'rule', 'content', 'globalfixturezzq universal process rule', 'classification', 'shareable'),
            pg_catalog.jsonb_build_object('operation', 'add_item', 'item_kind', 'rule', 'content', 'clientfixturezzq acme confidential process rule', 'classification', 'internal', 'client_scope_key', 'acme'),
            pg_catalog.jsonb_build_object('operation', 'add_item', 'item_kind', 'rule', 'content', 'alfaexceptionfixturezzq escalation for fictitious Client Alfa', 'classification', 'internal', 'client_scope_key', 'client-alfa'),
            pg_catalog.jsonb_build_object('operation', 'add_item', 'item_kind', 'rule', 'content', 'betaexceptionfixturezzq calibration for fictitious Client Beta', 'classification', 'internal', 'client_scope_key', 'client-beta')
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

    INSERT INTO pg_temp.work_process_test_results VALUES (
        16,
        (SELECT process_summary = ''
         FROM beta.list_work_process_proposals('pending', 100, 0)
         WHERE proposal_id = v_proposal_id),
        'pending new-process proposal without a summary returns an empty summary'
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

    INSERT INTO pg_temp.work_process_test_results VALUES (
        17, NOT EXISTS (SELECT 1 FROM beta.search_work_processes('alfaexceptionfixturezzq')),
        'the Client Alfa exception is hidden from general search'
    );
    INSERT INTO pg_temp.work_process_test_results VALUES (
        18, NOT EXISTS (SELECT 1 FROM beta.search_work_processes('betaexceptionfixturezzq')),
        'the Client Beta exception is hidden from general search'
    );
    INSERT INTO pg_temp.work_process_test_results VALUES (
        19,
        EXISTS (SELECT 1 FROM beta.search_work_processes('alfaexceptionfixturezzq', 'client-alfa'))
        AND NOT EXISTS (SELECT 1 FROM beta.search_work_processes('betaexceptionfixturezzq', 'client-alfa')),
        'Client Alfa sees its exception and not Client Beta exception'
    );
    INSERT INTO pg_temp.work_process_test_results VALUES (
        20,
        EXISTS (SELECT 1 FROM beta.search_work_processes('betaexceptionfixturezzq', 'client-beta'))
        AND NOT EXISTS (SELECT 1 FROM beta.search_work_processes('alfaexceptionfixturezzq', 'client-beta')),
        'Client Beta sees its exception and not Client Alfa exception'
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

    v_rejected_proposal := beta.submit_work_process_proposal(
        pg_catalog.jsonb_build_object(
            'target_process_id', v_process_id,
            'idempotency_key', 'b59a0b58-36ba-4105-bfff-72bb1cf15ace',
            'change_summary', 'Rejected fixture remains auditable',
            'changes', pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
                'operation', 'add_item', 'item_kind', 'rule', 'content', 'rejectedfixturezzq must never be searchable',
                'classification', 'shareable'
            ))
        ), 'pgtap-work-process-user', 'pgtap@example.invalid'
    );
    PERFORM beta.review_work_process_proposal(
        v_rejected_proposal, 'rejected', 'pgtap-reviewer', 'reviewer@example.invalid', 'Rejected by test reviewer'
    );
    INSERT INTO pg_temp.work_process_test_results VALUES (
        11,
        EXISTS (
            SELECT 1 FROM beta.work_process_proposal AS proposal
            JOIN beta.work_process_audit AS audit ON audit.proposal_id = proposal.id
            WHERE proposal.id = v_rejected_proposal AND proposal.status = 'rejected'
              AND proposal.decided_by_email = 'reviewer@example.invalid'
              AND proposal.decision_note = 'Rejected by test reviewer'
              AND audit.action = 'proposal_rejected' AND audit.actor_user_id = 'pgtap-reviewer'
        ),
        'rejection remains in proposal history with reviewer, note, and audit actor'
    );
    INSERT INTO pg_temp.work_process_test_results VALUES (
        12, NOT EXISTS (SELECT 1 FROM beta.search_work_processes('rejectedfixturezzq')),
        'rejected proposal content never becomes searchable'
    );

    v_atomic_proposal := beta.submit_work_process_proposal(
        pg_catalog.jsonb_build_object(
            'target_process_id', v_process_id,
            'idempotency_key', 'c61f5a79-f39d-4cbb-a65f-ec5367de6c58',
            'change_summary', 'Second stale operation rolls back first operation',
            'changes', pg_catalog.jsonb_build_array(
                pg_catalog.jsonb_build_object(
                    'operation', 'update_item', 'target_item_id', v_item_id, 'base_revision_number', 2,
                    'content', 'clientfixturezzq atomic first update', 'classification', 'internal', 'client_scope_key', 'acme'
                ),
                pg_catalog.jsonb_build_object(
                    'operation', 'update_item', 'target_item_id', v_item_id, 'base_revision_number', 2,
                    'content', 'clientfixturezzq atomic second stale update', 'classification', 'internal', 'client_scope_key', 'acme'
                )
            )
        ), 'pgtap-work-process-user', 'pgtap@example.invalid'
    );
    v_stale_rejected := false;
    BEGIN
        PERFORM beta.review_work_process_proposal(v_atomic_proposal, 'approved', 'pgtap-reviewer', 'reviewer@example.invalid');
    EXCEPTION WHEN SQLSTATE '55000' THEN
        v_stale_rejected := true;
    END;
    INSERT INTO pg_temp.work_process_test_results VALUES (
        13,
        v_stale_rejected
        AND (SELECT proposal.status = 'pending' FROM beta.work_process_proposal AS proposal WHERE proposal.id = v_atomic_proposal)
        AND (SELECT revision.revision_number = 2 AND revision.content = 'clientfixturezzq acme approved revision two'
             FROM beta.work_process_item_revision AS revision WHERE revision.item_id = v_item_id AND revision.is_current)
        AND NOT EXISTS (
            SELECT 1 FROM beta.work_process_audit AS audit
            WHERE audit.proposal_id = v_atomic_proposal AND audit.action IN ('item_revision_created', 'proposal_approved')
        ),
        'failed multi-change approval rolls back prior revisions and audit rows and leaves proposal pending'
    );

    v_retire_proposal := beta.submit_work_process_proposal(
        pg_catalog.jsonb_build_object(
            'target_process_id', v_process_id,
            'idempotency_key', 'a724c10a-1d8a-4e40-a8d8-c08f73f17b2d',
            'change_summary', 'Retire current item without deleting history',
            'changes', pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
                'operation', 'retire_item', 'target_item_id', v_item_id, 'base_revision_number', 2
            ))
        ), 'pgtap-work-process-user', 'pgtap@example.invalid'
    );
    PERFORM beta.review_work_process_proposal(v_retire_proposal, 'approved', 'pgtap-reviewer', 'reviewer@example.invalid');
    INSERT INTO pg_temp.work_process_test_results VALUES (
        14,
        (SELECT current_revision.revision_number = 3 AND current_revision.status = 'retired'
                AND previous_revision.revision_number = 2 AND previous_revision.content = 'clientfixturezzq acme approved revision two'
                AND NOT previous_revision.is_current
         FROM beta.work_process_item_revision AS current_revision
         JOIN beta.work_process_item_revision AS previous_revision ON previous_revision.item_id = current_revision.item_id
         WHERE current_revision.item_id = v_item_id AND current_revision.is_current AND previous_revision.revision_number = 2),
        'retiring an item creates a retired current revision and preserves the prior revision'
    );
    INSERT INTO pg_temp.work_process_test_results VALUES (
        15, NOT EXISTS (SELECT 1 FROM beta.search_work_processes('clientfixturezzq', 'acme') WHERE item_id = v_item_id),
        'retired current revision is excluded from client-scoped search'
    );
END;
$test$;

DO $search_v2_test$
DECLARE
    v_global_proposal uuid;
    v_client_proposal uuid;
    v_global_process uuid;
    v_client_process uuid;
    v_page_one uuid[];
    v_page_two uuid[];
BEGIN
    v_global_proposal := beta.submit_work_process_proposal(
        pg_catalog.jsonb_build_object(
            'idempotency_key', 'f606a171-0c67-4dcc-a605-d9c2008138e1',
            'proposed_process_title', 'specialtitlefixturezzq calibration checklist',
            'proposed_process_summary', 'summaryfixturezzq approved shared calibration overview',
            'change_summary', 'Create global pagination fixtures',
            'changes', pg_catalog.jsonb_build_array(
                pg_catalog.jsonb_build_object('operation', 'add_item', 'item_kind', 'step', 'content', 'cursorfixturezzq global step one', 'classification', 'shareable'),
                pg_catalog.jsonb_build_object('operation', 'add_item', 'item_kind', 'step', 'content', 'cursorfixturezzq global step two', 'classification', 'shareable'),
                pg_catalog.jsonb_build_object('operation', 'add_item', 'item_kind', 'step', 'content', 'cursorfixturezzq global step three', 'classification', 'shareable')
            )
        ), 'pgtap-search-v2-user', 'search-v2@example.invalid'
    );
    PERFORM beta.review_work_process_proposal(v_global_proposal, 'approved', 'pgtap-search-v2-reviewer', 'reviewer@example.invalid');
    SELECT id INTO v_global_process
    FROM beta.work_process
    WHERE title = 'specialtitlefixturezzq calibration checklist'
    ORDER BY created_at DESC
    LIMIT 1;

    INSERT INTO pg_temp.work_process_test_results VALUES (
        21,
        EXISTS (
            SELECT 1 FROM beta.search_work_processes_v2('specialtitlefixturezzq', NULL, 20, 0)
            WHERE process_id = v_global_process
              AND process_title = 'specialtitlefixturezzq calibration checklist'
              AND matched_in @> ARRAY['title']::text[]
        ),
        'global process title is searchable and returned with a title match'
    );
    INSERT INTO pg_temp.work_process_test_results VALUES (
        22,
        EXISTS (
            SELECT 1 FROM beta.search_work_processes_v2('summaryfixturezzq', NULL, 20, 0)
            WHERE process_id = v_global_process
              AND process_summary = 'summaryfixturezzq approved shared calibration overview'
              AND matched_in @> ARRAY['summary']::text[]
        ),
        'global process summary is searchable and identified as a match'
    );
    INSERT INTO pg_temp.work_process_test_results VALUES (
        23,
        (SELECT pg_catalog.count(*) = 3
         FROM beta.search_work_processes_v2('cursorfixturezzq', NULL, 20, 0)
         WHERE process_id = v_global_process
           AND matched_in @> ARRAY['content']::text[]),
        'approved item content remains searchable and returns every matching item'
    );

    SELECT pg_catalog.array_agg(page.item_id ORDER BY page.item_id)
    INTO v_page_one
    FROM beta.search_work_processes_v2('cursorfixturezzq', NULL, 2, 0) AS page;
    SELECT pg_catalog.array_agg(page.item_id ORDER BY page.item_id)
    INTO v_page_two
    FROM beta.search_work_processes_v2('cursorfixturezzq', NULL, 2, 2) AS page;
    INSERT INTO pg_temp.work_process_test_results VALUES (
        24,
        pg_catalog.cardinality(v_page_one) = 2
        AND pg_catalog.cardinality(v_page_two) = 1
        AND NOT (v_page_one && v_page_two),
        'stable ordering and offset pages contain no duplicate result on an unchanged dataset'
    );

    INSERT INTO pg_temp.work_process_test_results VALUES (
        25,
        EXISTS (
            SELECT 1 FROM beta.search_work_processes_v2('globalfixturezzq', NULL, 20, 0)
            WHERE process_id = (
                SELECT id FROM beta.work_process WHERE title = 'RPC isolation fixture' ORDER BY created_at DESC LIMIT 1
            )
              AND process_title = 'RPC isolation fixture'
              AND process_summary IS NOT NULL
        ),
        'generic metadata remains visible while general item evidence remains searchable'
    );
    INSERT INTO pg_temp.work_process_test_results VALUES (
        26,
        EXISTS (
            SELECT 1 FROM beta.search_work_processes_v2('globalfixturezzq', 'acme', 20, 0)
            WHERE process_id = (
                SELECT id FROM beta.work_process WHERE title = 'RPC isolation fixture' ORDER BY created_at DESC LIMIT 1
            )
              AND process_title = 'RPC isolation fixture'
              AND process_summary IS NOT NULL
        ),
        'generic metadata remains visible during a client-scoped search'
    );

    v_client_proposal := beta.submit_work_process_proposal(
        pg_catalog.jsonb_build_object(
            'idempotency_key', 'a606a171-0c67-4dcc-a605-d9c2008138e1',
            'proposed_process_title', 'genericatitlefixturezzq support procedure',
            'proposed_process_summary', 'genericasummaryfixturezzq generic support overview',
            'change_summary', 'Create one-client metadata fixture',
            'changes', pg_catalog.jsonb_build_array(
                pg_catalog.jsonb_build_object(
                    'operation', 'add_item', 'item_kind', 'rule',
                    'content', 'clientaitemfixturezzq confidential instruction',
                    'classification', 'internal', 'client_scope_key', 'client-alfa'
                )
            )
        ), 'pgtap-search-v2-user', 'search-v2@example.invalid'
    );
    PERFORM beta.review_work_process_proposal(v_client_proposal, 'approved', 'pgtap-search-v2-reviewer', 'reviewer@example.invalid');
    SELECT id INTO v_client_process
    FROM beta.work_process
    WHERE title = 'genericatitlefixturezzq support procedure'
    ORDER BY created_at DESC
    LIMIT 1;

    INSERT INTO pg_temp.work_process_test_results VALUES (
        27,
        EXISTS (
            SELECT 1 FROM beta.search_work_processes_v2('genericatitlefixturezzq', 'client-alfa', 20, 0)
            WHERE process_id = v_client_process
              AND process_title = 'genericatitlefixturezzq support procedure'
              AND matched_in @> ARRAY['title']::text[]
        ),
        'generic metadata is visible with the exact client item scope'
    );
    INSERT INTO pg_temp.work_process_test_results VALUES (
        28,
        NOT EXISTS (SELECT 1 FROM beta.search_work_processes_v2('genericatitlefixturezzq', NULL, 20, 0)),
        'client-scoped item does not become a general search result'
    );
    INSERT INTO pg_temp.work_process_test_results VALUES (
        29,
        NOT EXISTS (SELECT 1 FROM beta.search_work_processes_v2('genericatitlefixturezzq', 'client-beta', 20, 0)),
        'client-scoped item does not become another client search result'
    );
    INSERT INTO pg_temp.work_process_test_results VALUES (
        30,
        EXISTS (
            SELECT 1 FROM beta.search_work_processes_v2('clientaitemfixturezzq', 'client-alfa', 20, 0)
            WHERE process_id = v_client_process AND matched_in @> ARRAY['content']::text[]
        )
        AND NOT EXISTS (
            SELECT 1 FROM beta.search_work_processes_v2('clientaitemfixturezzq', NULL, 20, 0)
        )
        AND NOT EXISTS (
            SELECT 1 FROM beta.search_work_processes_v2('clientaitemfixturezzq', 'client-beta', 20, 0)
        ),
        'content search enforces the exact client scope against general and other-client queries'
    );
END;
$search_v2_test$;

SELECT extensions.ok(passed, description)
FROM pg_temp.work_process_test_results
ORDER BY ordinal;
SELECT extensions.ok(NOT pg_catalog.has_function_privilege('anon', 'beta.submit_work_process_proposal(jsonb,text,text)', 'EXECUTE'), 'anon cannot execute proposal writes');
SELECT extensions.ok(pg_catalog.has_function_privilege('service_role', 'beta.submit_work_process_proposal(jsonb,text,text)', 'EXECUTE'), 'service_role can execute proposal writes');
SELECT extensions.ok(
    NOT pg_catalog.has_function_privilege('anon', 'beta.review_work_process_proposal(uuid,text,text,text,text,jsonb)', 'EXECUTE')
    AND NOT pg_catalog.has_function_privilege('authenticated', 'beta.submit_work_process_proposal(jsonb,text,text)', 'EXECUTE')
    AND NOT pg_catalog.has_function_privilege('authenticated', 'beta.review_work_process_proposal(uuid,text,text,text,text,jsonb)', 'EXECUTE')
    AND pg_catalog.has_function_privilege('service_role', 'beta.review_work_process_proposal(uuid,text,text,text,text,jsonb)', 'EXECUTE'),
    'only service_role can submit and review proposals'
);
SELECT * FROM extensions.finish();
ROLLBACK;
