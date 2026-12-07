-- Correct work-process proposal validation, scope search metadata, and admin review context.
BEGIN;

CREATE OR REPLACE FUNCTION beta.search_work_processes(
    p_query text,
    p_client_scope_key text DEFAULT NULL,
    p_limit integer DEFAULT 8
)
RETURNS TABLE (
    process_id uuid,
    process_title text,
    item_id uuid,
    item_kind text,
    revision_number integer,
    content text,
    classification text,
    client_specific boolean,
    approved_at timestamp with time zone
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
    v_query_text text;
    v_query tsquery;
BEGIN
    IF p_query IS NULL OR length(btrim(p_query)) < 3 OR length(p_query) > 500
       OR p_limit IS NULL OR p_limit < 1 OR p_limit > 20
       OR (p_client_scope_key IS NOT NULL AND (pg_catalog.length(p_client_scope_key) NOT BETWEEN 1 AND 120 OR p_client_scope_key !~ '^[a-z0-9]+(-[a-z0-9]+)*$')) THEN
        RAISE EXCEPTION 'invalid process search request' USING ERRCODE = '22023';
    END IF;

    SELECT string_agg(pg_catalog.quote_literal(term) || ':*', ' | ' ORDER BY first_position)
    INTO v_query_text
    FROM (
        SELECT term, min(position) AS first_position
        FROM (
            SELECT pg_catalog.lower(word) AS term, position
            FROM pg_catalog.regexp_split_to_table(pg_catalog.btrim(p_query), '[^[:alnum:]]+')
                 WITH ORDINALITY AS split(word, position)
            WHERE pg_catalog.char_length(word) BETWEEN 3 AND 40
        ) AS words
        GROUP BY term
        ORDER BY first_position
        LIMIT 20
    ) AS terms;

    IF v_query_text IS NULL THEN
        RETURN;
    END IF;
    v_query := pg_catalog.to_tsquery('simple'::pg_catalog.regconfig, v_query_text);

    RETURN QUERY
    SELECT wp.id, 'Processo de trabalho'::text, wi.id, wi.item_kind, wr.revision_number,
           pg_catalog.left(wr.content, 4000), wr.classification,
           wr.client_scope_key IS NOT NULL, wr.approved_at
    FROM beta.work_process_item_revision AS wr
    JOIN beta.work_process_item AS wi ON wi.id = wr.item_id
    JOIN beta.work_process AS wp ON wp.id = wi.process_id
    WHERE wp.status = 'active'
      AND wr.is_current
      AND wr.status = 'active'
      AND wr.classification IN ('internal', 'shareable')
      AND (wr.client_scope_key IS NULL OR wr.client_scope_key = p_client_scope_key)
      AND wr.search_vector @@ v_query
    ORDER BY pg_catalog.ts_rank_cd(wr.search_vector, v_query) DESC,
             wr.approved_at DESC, wp.updated_at DESC
    LIMIT p_limit;
END;
$$;

CREATE OR REPLACE FUNCTION beta.submit_work_process_proposal(
    p_proposal jsonb,
    p_actor_user_id text,
    p_actor_email text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
    v_proposal_id uuid;
    v_target_process_id uuid;
    v_idempotency_key uuid;
    v_request_hash text;
    v_change jsonb;
    v_ordinal integer := 0;
    v_change_count integer;
BEGIN
    IF p_proposal IS NULL OR pg_catalog.jsonb_typeof(p_proposal) <> 'object'
       OR pg_catalog.octet_length(p_proposal::text) > 24000
       OR p_actor_user_id IS NULL OR pg_catalog.length(pg_catalog.btrim(p_actor_user_id)) NOT BETWEEN 1 AND 200
       OR p_actor_email IS NULL OR pg_catalog.length(pg_catalog.btrim(p_actor_email)) NOT BETWEEN 3 AND 320 THEN
        RAISE EXCEPTION 'invalid work process proposal' USING ERRCODE = '22023';
    END IF;

    v_target_process_id := NULLIF(p_proposal->>'target_process_id', '')::uuid;

    IF COALESCE(pg_catalog.jsonb_typeof(p_proposal->'changes'), '') <> 'array' THEN
        RAISE EXCEPTION 'proposal changes must be an array' USING ERRCODE = '22023';
    END IF;
    v_change_count := pg_catalog.jsonb_array_length(p_proposal->'changes');
    IF v_change_count < 1 OR v_change_count > 30 THEN
        RAISE EXCEPTION 'proposal change count out of range' USING ERRCODE = '22023';
    END IF;
    IF EXISTS (
        SELECT 1 FROM pg_catalog.jsonb_array_elements(p_proposal->'changes') AS change(value)
        WHERE value->>'operation' = 'retire_process'
    ) AND v_change_count <> 1 THEN
        RAISE EXCEPTION 'process retirement must be the only proposal change' USING ERRCODE = '22023';
    END IF;
    IF v_target_process_id IS NULL AND EXISTS (
        SELECT 1 FROM pg_catalog.jsonb_array_elements(p_proposal->'changes') AS change(value)
        WHERE value->>'operation' IN ('retire_process', 'confirm_item', 'update_item', 'retire_item', 'link_process', 'unlink_process')
    ) THEN
        RAISE EXCEPTION 'new process proposal contains an operation requiring an existing process' USING ERRCODE = '22023';
    END IF;

    v_idempotency_key := (p_proposal->>'idempotency_key')::uuid;
    IF v_idempotency_key IS NULL THEN
        RAISE EXCEPTION 'proposal idempotency key is required' USING ERRCODE = '22023';
    END IF;
    IF v_target_process_id IS NULL AND NULLIF(pg_catalog.btrim(p_proposal->>'proposed_process_title'), '') IS NULL THEN
        RAISE EXCEPTION 'new process title is required' USING ERRCODE = '22023';
    END IF;
    v_request_hash := pg_catalog.md5(p_proposal::text);

    INSERT INTO beta.work_process_proposal (
        target_process_id, proposed_process_title, proposed_process_summary,
        change_summary, idempotency_key, request_hash, created_by_user_id, created_by_email
    ) VALUES (
        v_target_process_id,
        CASE WHEN v_target_process_id IS NULL THEN NULLIF(pg_catalog.btrim(p_proposal->>'proposed_process_title'), '') END,
        CASE WHEN v_target_process_id IS NULL THEN NULLIF(p_proposal->>'proposed_process_summary', '') END,
        p_proposal->>'change_summary', v_idempotency_key, v_request_hash,
        p_actor_user_id, pg_catalog.lower(pg_catalog.btrim(p_actor_email))
    )
    ON CONFLICT (created_by_user_id, idempotency_key) DO NOTHING
    RETURNING id INTO v_proposal_id;

    IF v_proposal_id IS NULL THEN
        SELECT id INTO v_proposal_id
        FROM beta.work_process_proposal
        WHERE created_by_user_id = p_actor_user_id AND idempotency_key = v_idempotency_key
          AND request_hash = v_request_hash;
        IF v_proposal_id IS NULL THEN
            RAISE EXCEPTION 'idempotency key reused with different proposal' USING ERRCODE = '22023';
        END IF;
        RETURN v_proposal_id;
    END IF;

    FOR v_change IN SELECT value FROM pg_catalog.jsonb_array_elements(p_proposal->'changes') LOOP
        INSERT INTO beta.work_process_proposal_change (
            proposal_id, ordinal, operation, target_item_id, base_revision_number, item_kind, content,
            classification, client_scope_key, related_process_id, relation_type
        ) VALUES (
            v_proposal_id, v_ordinal, v_change->>'operation',
            NULLIF(v_change->>'target_item_id', '')::uuid,
            NULLIF(v_change->>'base_revision_number', '')::integer,
            v_change->>'item_kind', v_change->>'content', v_change->>'classification',
            v_change->>'client_scope_key', NULLIF(v_change->>'related_process_id', '')::uuid,
            v_change->>'relation_type'
        );
        v_ordinal := v_ordinal + 1;
    END LOOP;

    INSERT INTO beta.work_process_audit (
        process_id, proposal_id, action, actor_user_id, actor_email, metadata
    ) VALUES (
        v_target_process_id, v_proposal_id, 'proposal_created', p_actor_user_id,
        pg_catalog.lower(pg_catalog.btrim(p_actor_email)),
        pg_catalog.jsonb_build_object('change_count', v_change_count)
    );
    RETURN v_proposal_id;
END;
$$;

CREATE OR REPLACE FUNCTION beta.list_work_process_proposals(
    p_status text DEFAULT 'pending',
    p_limit integer DEFAULT 25,
    p_offset integer DEFAULT 0
)
RETURNS TABLE (
    proposal_id uuid,
    target_process_id uuid,
    process_title text,
    process_summary text,
    change_summary text,
    status text,
    created_by_email text,
    created_at timestamp with time zone,
    decided_by_email text,
    decided_at timestamp with time zone,
    decision_note text,
    changes jsonb
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
BEGIN
    IF p_status IS NULL OR p_status NOT IN ('pending', 'approved', 'rejected', 'all')
       OR p_limit IS NULL OR p_limit < 1 OR p_limit > 100
       OR p_offset IS NULL OR p_offset < 0 OR p_offset > 10000 THEN
        RAISE EXCEPTION 'invalid proposal listing request' USING ERRCODE = '22023';
    END IF;

    RETURN QUERY
    SELECT p.id, p.target_process_id,
           COALESCE(p.proposed_process_title, wp.title),
           COALESCE(p.proposed_process_summary, wp.summary),
           p.change_summary, p.status, p.created_by_email, p.created_at,
           p.decided_by_email, p.decided_at, p.decision_note,
           COALESCE(changes.value, '[]'::jsonb)
    FROM beta.work_process_proposal AS p
    LEFT JOIN beta.work_process AS wp ON wp.id = p.target_process_id
    LEFT JOIN LATERAL (
        SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
            'id', c.id, 'ordinal', c.ordinal, 'operation', c.operation,
            'target_item_id', c.target_item_id, 'base_revision_number', c.base_revision_number, 'item_kind', c.item_kind,
            'content', c.content, 'classification', c.classification,
            'client_scope_key', c.client_scope_key,
            'base_revision_content', (
                SELECT previous_revision.content
                FROM beta.work_process_item_revision AS previous_revision
                WHERE previous_revision.item_id = c.target_item_id
                  AND previous_revision.revision_number = c.base_revision_number
                LIMIT 1
            ),
            'related_process_id', c.related_process_id,
            'related_process_title', (
                SELECT related_process.title
                FROM beta.work_process AS related_process
                WHERE related_process.id = c.related_process_id
            ),
            'relation_type', c.relation_type
        ) ORDER BY c.ordinal) AS value
        FROM beta.work_process_proposal_change AS c
        WHERE c.proposal_id = p.id
    ) AS changes ON true
    WHERE p_status = 'all' OR p.status = p_status
    ORDER BY CASE WHEN p.status = 'pending' THEN 0 ELSE 1 END, p.created_at, p.id
    LIMIT p_limit OFFSET p_offset;
END;
$$;

COMMIT;
