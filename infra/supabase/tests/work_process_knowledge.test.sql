-- Run only after applying 20261203120000_add_work_process_knowledge.sql.
-- All fixture writes are rolled back; this is not production seed data.
BEGIN;

DO $$
DECLARE
    v_result jsonb;
    v_process_id bigint;
    v_revision_id bigint;
    v_version integer;
    v_file_id bigint;
    v_search_count integer;
    v_current_revision bigint;
    v_actor_id text := 'sql-test-actor';
    v_actor_email text := 'sql-test@example.invalid';
BEGIN
    IF (SELECT count(*) FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'beta'
          AND c.relname IN ('work_process', 'work_process_revision', 'work_process_item',
                            'work_process_revision_source', 'work_process_file',
                            'work_process_file_chunk', 'work_process_audit')
          AND c.relrowsecurity) <> 7
       OR EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'beta'
                  AND tablename LIKE 'work_process%') THEN
        RAISE EXCEPTION 'new work process tables must have RLS enabled and no client policies';
    END IF;
    IF has_table_privilege('anon', 'beta.work_process', 'SELECT')
       OR has_table_privilege('authenticated', 'beta.work_process', 'SELECT')
       OR has_table_privilege('authenticated', 'beta.work_process', 'INSERT')
       OR has_table_privilege('service_role', 'beta.work_process', 'SELECT')
       OR has_table_privilege('service_role', 'beta.work_process', 'INSERT')
       OR has_table_privilege('service_role', 'beta.work_process', 'UPDATE')
       OR has_table_privilege('service_role', 'beta.work_process', 'DELETE') THEN
        RAISE EXCEPTION 'new work process tables must not grant direct API-role access';
    END IF;
    IF has_function_privilege('anon', 'beta.search_work_processes(text,integer)', 'EXECUTE')
       OR has_function_privilege('authenticated', 'beta.search_work_processes(text,integer)', 'EXECUTE')
       OR NOT has_function_privilege('service_role', 'beta.search_work_processes(text,integer)', 'EXECUTE') THEN
        RAISE EXCEPTION 'search RPC execute grants are not restricted to service_role';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM storage.buckets
                   WHERE id = 'beta-knowledge-files' AND public = false) THEN
        RAISE EXCEPTION 'private Storage bucket is missing';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM beta.source_system
                   WHERE code = 'work_processes' AND name = 'Processos de trabalho' AND active) THEN
        RAISE EXCEPTION 'work process logical source is missing';
    END IF;

    v_result := beta.save_work_process_revision(
        'codex-test-process-workflow', 'Temporary SQL test process', 'testing',
        'Exercise revision lifecycle and search in a transaction.', 'No persisted fixture remains.',
        'Test owner', 'Only the temporary test transaction.', 'Temporary process content.',
        'SQL regression fixture',
        jsonb_build_array(jsonb_build_object('item_type', 'rule', 'title', 'Temporary rule',
            'body', 'Synthetic fixture for testing searchable policy text.', 'position', 1)),
        '[]'::jsonb, v_actor_id, v_actor_email, NULL
    );
    v_process_id := (v_result->>'process_id')::bigint;
    v_revision_id := (v_result->>'revision_id')::bigint;
    v_version := (v_result->>'version')::integer;
    IF v_version <> 1 OR v_result->>'status' <> 'draft' THEN
        RAISE EXCEPTION 'new process must begin at draft revision 1';
    END IF;

    -- A draft cannot be activated without first being proposed.
    BEGIN
        PERFORM beta.transition_work_process_revision(v_revision_id, 'active', 'invalid transition', v_actor_id, v_actor_email);
        RAISE EXCEPTION 'draft-to-active transition unexpectedly succeeded';
    EXCEPTION WHEN SQLSTATE '22023' THEN
        NULL;
    END;

    PERFORM beta.transition_work_process_revision(v_revision_id, 'proposed', 'submit for review', v_actor_id, v_actor_email);
    PERFORM beta.transition_work_process_revision(v_revision_id, 'active', 'approve test fixture', v_actor_id, v_actor_email);
    SELECT count(*) INTO v_search_count
    FROM beta.search_work_processes('searchable policy text', 10)
    WHERE process_id = v_process_id AND revision_number = 1 AND result_kind = 'process_item';
    IF v_search_count <> 1 THEN RAISE EXCEPTION 'active item was not returned by lexical search'; END IF;

    -- Concurrent updates are rejected unless the caller supplies the latest version.
    BEGIN
        PERFORM beta.save_work_process_revision(
            'codex-test-process-workflow', 'Temporary SQL test process', 'testing',
            'Exercise revision lifecycle and search in a transaction.', 'No persisted fixture remains.',
            'Test owner', 'Only the temporary test transaction.', 'A second temporary version.',
            'SQL regression fixture',
            jsonb_build_array(jsonb_build_object('item_type', 'rule', 'title', 'Temporary rule v2',
                'body', 'Second synthetic fixture.', 'position', 1)),
            '[]'::jsonb, v_actor_id, v_actor_email, 0
        );
        RAISE EXCEPTION 'stale expected version unexpectedly succeeded';
    EXCEPTION WHEN SQLSTATE '40001' THEN
        NULL;
    END;

    v_result := beta.save_work_process_revision(
        'codex-test-process-workflow', 'Temporary SQL test process', 'testing',
        'Exercise revision lifecycle and search in a transaction.', 'No persisted fixture remains.',
        'Test owner', 'Only the temporary test transaction.', 'Second temporary version.',
        'SQL regression fixture',
        jsonb_build_array(jsonb_build_object('item_type', 'rule', 'title', 'Temporary rule v2',
            'body', 'Second synthetic fixture.', 'position', 1)),
        '[]'::jsonb, v_actor_id, v_actor_email, 1
    );
    v_revision_id := (v_result->>'revision_id')::bigint;
    PERFORM beta.transition_work_process_revision(v_revision_id, 'proposed', 'submit v2', v_actor_id, v_actor_email);
    PERFORM beta.transition_work_process_revision(v_revision_id, 'active', 'approve v2', v_actor_id, v_actor_email);
    SELECT count(*) INTO v_search_count
    FROM beta.work_process_revision
    WHERE process_id = v_process_id AND status = 'active';
    IF v_search_count <> 1 THEN RAISE EXCEPTION 'more than one active revision exists'; END IF;
    SELECT id INTO v_current_revision FROM beta.work_process_revision
    WHERE process_id = v_process_id AND status = 'active';
    IF v_current_revision <> v_revision_id THEN RAISE EXCEPTION 'new revision did not replace old active revision'; END IF;
    SELECT count(*) INTO v_search_count
    FROM beta.search_work_processes('searchable policy text', 10)
    WHERE process_id = v_process_id AND revision_number = 1;
    IF v_search_count <> 0 THEN RAISE EXCEPTION 'superseded revision remained in active-only search'; END IF;

    v_result := beta.save_work_process_revision(
        'codex-test-process-workflow', 'Temporary SQL test process', 'testing',
        'Exercise revision lifecycle and search in a transaction.', 'No persisted fixture remains.',
        'Test owner', 'Only the temporary test transaction.', 'Third temporary version for file indexing.',
        'SQL regression fixture',
        jsonb_build_array(jsonb_build_object('item_type', 'principle', 'title', 'File fixture principle',
            'body', 'Principle test without a required ordered step.', 'position', NULL)),
        '[]'::jsonb, v_actor_id, v_actor_email, 2
    );
    v_revision_id := (v_result->>'revision_id')::bigint;
    BEGIN
        PERFORM beta.register_work_process_file(
            v_revision_id, 'codex-test/3/00000000-0000-4000-8000-000000000002/test.txt',
            'test.txt', 'text/plain', 100, repeat('b', 64), 'internal', v_actor_id, v_actor_email
        );
        RAISE EXCEPTION 'unsupported file MIME unexpectedly succeeded';
    EXCEPTION WHEN SQLSTATE '22023' THEN
        NULL;
    END;
    v_file_id := beta.register_work_process_file(
        v_revision_id, 'codex-test/3/00000000-0000-4000-8000-000000000001/test.pdf',
        'test.pdf', 'application/pdf', 100, repeat('a', 64), 'internal', v_actor_id, v_actor_email
    );
    PERFORM beta.record_work_process_file_ingestion(
        v_file_id, 'extracting', '[]'::jsonb, NULL, v_actor_id, v_actor_email
    );
    PERFORM beta.record_work_process_file_ingestion(
        v_file_id, 'indexed', jsonb_build_array(jsonb_build_object(
            'ordinal', 0, 'section_title', 'Synthetic test page',
            'content', 'Unique file extraction phrase for citation test.',
            'locator', jsonb_build_object('page', 1, 'section', 'Synthetic test page')
        )), NULL, v_actor_id, v_actor_email
    );
    PERFORM beta.transition_work_process_revision(v_revision_id, 'proposed', 'submit file fixture', v_actor_id, v_actor_email);
    PERFORM beta.transition_work_process_revision(v_revision_id, 'active', 'approve file fixture', v_actor_id, v_actor_email);
    SELECT count(*) INTO v_search_count
    FROM beta.search_work_processes('unique file extraction phrase', 10)
    WHERE process_id = v_process_id AND file_id = v_file_id
      AND locator->>'page' = '1' AND result_kind = 'file_excerpt';
    IF v_search_count <> 1 THEN RAISE EXCEPTION 'indexed file excerpt or locator was not searchable'; END IF;

    IF (SELECT count(*) FROM beta.work_process_audit WHERE process_id = v_process_id) < 8 THEN
        RAISE EXCEPTION 'process lifecycle actions were not audited';
    END IF;
END;
$$;

ROLLBACK;
