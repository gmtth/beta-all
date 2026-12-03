-- Narrow RPC boundary for analyst-taught work-process knowledge.
-- The MCP validates OAuth identity/scopes and admin role before invoking these functions.

BEGIN;

ALTER TABLE beta.work_process_audit
    DROP CONSTRAINT work_process_audit_action_check,
    ADD CONSTRAINT work_process_audit_action_check CHECK (action IN (
        'proposal_created', 'proposal_edited', 'proposal_approved', 'proposal_rejected',
        'item_revision_created', 'item_confirmed', 'process_retired',
        'relation_created', 'relation_retired'
    ));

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
    SELECT wp.id, wp.title, wi.id, wi.item_kind, wr.revision_number,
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
      AND (wr.search_vector @@ v_query
           OR pg_catalog.to_tsvector('simple'::pg_catalog.regconfig, wp.title) @@ v_query)
    ORDER BY pg_catalog.greatest(
                 pg_catalog.ts_rank_cd(wr.search_vector, v_query),
                 pg_catalog.ts_rank_cd(pg_catalog.to_tsvector('simple'::pg_catalog.regconfig, wp.title), v_query)
             ) DESC,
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

    v_target_process_id := NULLIF(p_proposal->>'target_process_id', '')::uuid;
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
            'related_process_id', c.related_process_id, 'relation_type', c.relation_type
        ) ORDER BY c.ordinal) AS value
        FROM beta.work_process_proposal_change AS c
        WHERE c.proposal_id = p.id
    ) AS changes ON true
    WHERE p_status = 'all' OR p.status = p_status
    ORDER BY CASE WHEN p.status = 'pending' THEN 0 ELSE 1 END, p.created_at, p.id
    LIMIT p_limit OFFSET p_offset;
END;
$$;

CREATE OR REPLACE FUNCTION beta.review_work_process_proposal(
    p_proposal_id uuid,
    p_decision text,
    p_actor_user_id text,
    p_actor_email text,
    p_decision_note text DEFAULT NULL,
    p_classification_edits jsonb DEFAULT NULL
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
    v_proposal beta.work_process_proposal%ROWTYPE;
    v_edit record;
    v_previous_classification text;
    v_previous_client_scope_key text;
    v_edit_count integer;
BEGIN
    IF p_proposal_id IS NULL OR p_decision IS NULL OR p_decision NOT IN ('approved', 'rejected')
       OR p_actor_user_id IS NULL OR pg_catalog.length(pg_catalog.btrim(p_actor_user_id)) NOT BETWEEN 1 AND 200
       OR p_actor_email IS NULL OR pg_catalog.length(pg_catalog.btrim(p_actor_email)) NOT BETWEEN 3 AND 320
       OR (p_decision_note IS NOT NULL AND pg_catalog.length(p_decision_note) > 1200) THEN
        RAISE EXCEPTION 'invalid proposal decision' USING ERRCODE = '22023';
    END IF;

    SELECT * INTO v_proposal FROM beta.work_process_proposal
    WHERE id = p_proposal_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'proposal not found' USING ERRCODE = 'P0002';
    END IF;
    IF v_proposal.status <> 'pending' THEN
        RAISE EXCEPTION 'proposal is no longer pending' USING ERRCODE = '55000';
    END IF;

    IF p_classification_edits IS NOT NULL THEN
        IF COALESCE(pg_catalog.jsonb_typeof(p_classification_edits), '') <> 'array'
           OR pg_catalog.jsonb_array_length(p_classification_edits) > 30 THEN
            RAISE EXCEPTION 'invalid classification edits' USING ERRCODE = '22023';
        END IF;
        FOR v_edit IN
            SELECT x.id, x.classification, x.client_scope_key
            FROM pg_catalog.jsonb_to_recordset(p_classification_edits)
                AS x(id uuid, classification text, client_scope_key text)
        LOOP
            IF v_edit.classification IS NULL OR v_edit.classification NOT IN ('internal', 'shareable')
               OR (v_edit.client_scope_key IS NOT NULL AND (pg_catalog.length(v_edit.client_scope_key) NOT BETWEEN 1 AND 120 OR v_edit.client_scope_key !~ '^[a-z0-9]+(-[a-z0-9]+)*$'))
               OR (v_edit.classification = 'shareable' AND v_edit.client_scope_key IS NOT NULL) THEN
                RAISE EXCEPTION 'invalid classification or client scope' USING ERRCODE = '22023';
            END IF;
            SELECT classification, client_scope_key
            INTO v_previous_classification, v_previous_client_scope_key
            FROM beta.work_process_proposal_change
            WHERE id = v_edit.id AND proposal_id = p_proposal_id
              AND operation IN ('add_item', 'update_item')
            FOR UPDATE;
            IF NOT FOUND THEN
                RAISE EXCEPTION 'proposal change not found or not editable' USING ERRCODE = 'P0002';
            END IF;
            IF v_previous_classification IS DISTINCT FROM v_edit.classification
               OR v_previous_client_scope_key IS DISTINCT FROM v_edit.client_scope_key THEN
                UPDATE beta.work_process_proposal_change
                SET classification = v_edit.classification,
                    client_scope_key = v_edit.client_scope_key
                WHERE id = v_edit.id AND proposal_id = p_proposal_id;
                INSERT INTO beta.work_process_audit (
                    process_id, proposal_id, action, actor_user_id, actor_email, metadata
                ) VALUES (
                    v_proposal.target_process_id, p_proposal_id, 'proposal_edited',
                    p_actor_user_id, pg_catalog.lower(pg_catalog.btrim(p_actor_email)),
                    pg_catalog.jsonb_build_object(
                        'change_id', v_edit.id,
                        'previous', pg_catalog.jsonb_build_object('classification', v_previous_classification, 'client_scope_key', v_previous_client_scope_key),
                        'updated', pg_catalog.jsonb_build_object('classification', v_edit.classification, 'client_scope_key', v_edit.client_scope_key)
                    )
                );
            END IF;
        END LOOP;
    END IF;

    IF p_decision = 'approved' THEN
        PERFORM beta.apply_work_process_proposal(p_proposal_id, p_actor_user_id, p_actor_email);
    END IF;

    UPDATE beta.work_process_proposal
    SET status = p_decision,
        decided_by_user_id = p_actor_user_id,
        decided_by_email = pg_catalog.lower(pg_catalog.btrim(p_actor_email)),
        decided_at = pg_catalog.now(),
        decision_note = NULLIF(pg_catalog.btrim(p_decision_note), '')
    WHERE id = p_proposal_id;

    INSERT INTO beta.work_process_audit (
        process_id, proposal_id, action, actor_user_id, actor_email, metadata
    ) VALUES (
        v_proposal.target_process_id, p_proposal_id,
        CASE p_decision WHEN 'approved' THEN 'proposal_approved' ELSE 'proposal_rejected' END,
        p_actor_user_id, pg_catalog.lower(pg_catalog.btrim(p_actor_email)),
        pg_catalog.jsonb_build_object('decision_note_present', NULLIF(pg_catalog.btrim(p_decision_note), '') IS NOT NULL)
    );
    RETURN p_decision;
END;
$$;

CREATE OR REPLACE FUNCTION beta.apply_work_process_proposal(
    p_proposal_id uuid,
    p_actor_user_id text,
    p_actor_email text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
    v_proposal beta.work_process_proposal%ROWTYPE;
    v_change beta.work_process_proposal_change%ROWTYPE;
    v_process_id uuid;
    v_item_id uuid;
    v_relation_id uuid;
    v_current beta.work_process_item_revision%ROWTYPE;
    v_next_revision integer;
BEGIN
    SELECT * INTO v_proposal FROM beta.work_process_proposal
    WHERE id = p_proposal_id FOR UPDATE;
    IF NOT FOUND OR v_proposal.status <> 'pending' THEN
        RAISE EXCEPTION 'proposal is no longer pending' USING ERRCODE = '55000';
    END IF;

    v_process_id := v_proposal.target_process_id;
    IF v_process_id IS NULL THEN
        INSERT INTO beta.work_process (title, summary, created_by_user_id, created_by_email)
        VALUES (v_proposal.proposed_process_title, COALESCE(v_proposal.proposed_process_summary, ''),
                v_proposal.created_by_user_id, v_proposal.created_by_email)
        RETURNING id INTO v_process_id;
        UPDATE beta.work_process_proposal SET target_process_id = v_process_id WHERE id = p_proposal_id;
    ELSE
        PERFORM 1 FROM beta.work_process WHERE id = v_process_id AND status = 'active' FOR UPDATE;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'target process is unavailable' USING ERRCODE = '55000';
        END IF;
    END IF;

    FOR v_change IN
        SELECT * FROM beta.work_process_proposal_change
        WHERE proposal_id = p_proposal_id ORDER BY ordinal FOR UPDATE
    LOOP
        IF v_change.operation = 'add_item' THEN
            INSERT INTO beta.work_process_item (process_id, item_kind, created_by_user_id, created_by_email)
            VALUES (v_process_id, v_change.item_kind, v_proposal.created_by_user_id, v_proposal.created_by_email)
            RETURNING id INTO v_item_id;
            INSERT INTO beta.work_process_item_revision (
                item_id, revision_number, content, classification, client_scope_key, status, is_current,
                created_by_user_id, created_by_email, approved_by_user_id, approved_by_email, approved_at
            ) VALUES (
                v_item_id, 1, v_change.content, v_change.classification, v_change.client_scope_key,
                'active', true, v_proposal.created_by_user_id, v_proposal.created_by_email,
                p_actor_user_id, pg_catalog.lower(pg_catalog.btrim(p_actor_email)), pg_catalog.now()
            );
            UPDATE beta.work_process_item SET last_confirmed_at = pg_catalog.now() WHERE id = v_item_id;
            INSERT INTO beta.work_process_audit (process_id, item_id, proposal_id, action, actor_user_id, actor_email)
            VALUES (v_process_id, v_item_id, p_proposal_id, 'item_revision_created', p_actor_user_id, pg_catalog.lower(pg_catalog.btrim(p_actor_email)));
        ELSIF v_change.operation = 'confirm_item' THEN
            v_item_id := v_change.target_item_id;
            SELECT * INTO v_current FROM beta.work_process_item_revision
            WHERE item_id = v_item_id AND is_current FOR UPDATE;
            IF NOT FOUND OR v_current.status <> 'active'
               OR v_current.revision_number <> v_change.base_revision_number THEN
                RAISE EXCEPTION 'item changed since confirmation proposal' USING ERRCODE = '55000';
            END IF;
            PERFORM 1 FROM beta.work_process_item WHERE id = v_item_id AND process_id = v_process_id FOR UPDATE;
            IF NOT FOUND THEN
                RAISE EXCEPTION 'target item belongs to another process' USING ERRCODE = '22023';
            END IF;
            UPDATE beta.work_process_item SET last_confirmed_at = pg_catalog.now() WHERE id = v_item_id;
            INSERT INTO beta.work_process_audit (process_id, item_id, proposal_id, action, actor_user_id, actor_email)
            VALUES (v_process_id, v_item_id, p_proposal_id, 'item_confirmed', p_actor_user_id, pg_catalog.lower(pg_catalog.btrim(p_actor_email)));
        ELSIF v_change.operation = 'retire_process' THEN
            IF EXISTS (
                SELECT 1 FROM beta.work_process_proposal AS pending
                WHERE pending.target_process_id = v_process_id
                  AND pending.id <> p_proposal_id AND pending.status = 'pending'
            ) THEN
                RAISE EXCEPTION 'process has other pending proposals' USING ERRCODE = '55000';
            END IF;
            UPDATE beta.work_process SET status = 'retired', updated_at = pg_catalog.now()
            WHERE id = v_process_id AND status = 'active';
            IF NOT FOUND THEN
                RAISE EXCEPTION 'target process is unavailable' USING ERRCODE = '55000';
            END IF;
            INSERT INTO beta.work_process_audit (process_id, proposal_id, action, actor_user_id, actor_email)
            VALUES (v_process_id, p_proposal_id, 'process_retired', p_actor_user_id, pg_catalog.lower(pg_catalog.btrim(p_actor_email)));
        ELSIF v_change.operation IN ('update_item', 'retire_item') THEN
            v_item_id := v_change.target_item_id;
            SELECT * INTO v_current FROM beta.work_process_item_revision
            WHERE item_id = v_item_id AND is_current FOR UPDATE;
            IF NOT FOUND OR v_current.status <> 'active' THEN
                RAISE EXCEPTION 'target item is unavailable' USING ERRCODE = '55000';
            END IF;
            IF v_current.revision_number <> v_change.base_revision_number THEN
                RAISE EXCEPTION 'proposal is based on an outdated revision' USING ERRCODE = '55000';
            END IF;
            PERFORM 1 FROM beta.work_process_item WHERE id = v_item_id AND process_id = v_process_id FOR UPDATE;
            IF NOT FOUND THEN
                RAISE EXCEPTION 'target item belongs to another process' USING ERRCODE = '22023';
            END IF;
            UPDATE beta.work_process_item_revision SET is_current = false WHERE id = v_current.id;
            SELECT COALESCE(pg_catalog.max(revision_number), 0) + 1 INTO v_next_revision
            FROM beta.work_process_item_revision WHERE item_id = v_item_id;
            INSERT INTO beta.work_process_item_revision (
                item_id, revision_number, content, classification, client_scope_key, status, is_current,
                created_by_user_id, created_by_email, approved_by_user_id, approved_by_email, approved_at
            ) VALUES (
                v_item_id, v_next_revision,
                CASE WHEN v_change.operation = 'retire_item' THEN v_current.content ELSE v_change.content END,
                CASE WHEN v_change.operation = 'retire_item' THEN v_current.classification ELSE v_change.classification END,
                CASE WHEN v_change.operation = 'retire_item' THEN v_current.client_scope_key ELSE v_change.client_scope_key END,
                CASE WHEN v_change.operation = 'retire_item' THEN 'retired' ELSE 'active' END,
                true, v_proposal.created_by_user_id, v_proposal.created_by_email,
                p_actor_user_id, pg_catalog.lower(pg_catalog.btrim(p_actor_email)), pg_catalog.now()
            );
            UPDATE beta.work_process_item SET last_confirmed_at = pg_catalog.now() WHERE id = v_item_id;
            INSERT INTO beta.work_process_audit (process_id, item_id, proposal_id, action, actor_user_id, actor_email)
            VALUES (v_process_id, v_item_id, p_proposal_id, 'item_revision_created', p_actor_user_id, pg_catalog.lower(pg_catalog.btrim(p_actor_email)));
        ELSIF v_change.operation = 'link_process' THEN
            PERFORM 1 FROM beta.work_process
            WHERE id = v_change.related_process_id AND status = 'active' FOR UPDATE;
            IF NOT FOUND THEN
                RAISE EXCEPTION 'related process is unavailable' USING ERRCODE = '55000';
            END IF;
            INSERT INTO beta.work_process_relation (
                process_id, related_process_id, relation_type, created_by_user_id, created_by_email
            ) VALUES (
                v_process_id, v_change.related_process_id, v_change.relation_type,
                p_actor_user_id, pg_catalog.lower(pg_catalog.btrim(p_actor_email))
            ) RETURNING id INTO v_relation_id;
            INSERT INTO beta.work_process_audit (process_id, proposal_id, relation_id, action, actor_user_id, actor_email)
            VALUES (v_process_id, p_proposal_id, v_relation_id, 'relation_created', p_actor_user_id, pg_catalog.lower(pg_catalog.btrim(p_actor_email)));
        ELSIF v_change.operation = 'unlink_process' THEN
            UPDATE beta.work_process_relation
            SET retired_by_user_id = p_actor_user_id,
                retired_by_email = pg_catalog.lower(pg_catalog.btrim(p_actor_email)), retired_at = pg_catalog.now()
            WHERE process_id = v_process_id AND related_process_id = v_change.related_process_id
              AND relation_type = v_change.relation_type AND retired_at IS NULL
            RETURNING id INTO v_relation_id;
            IF v_relation_id IS NULL THEN
                RAISE EXCEPTION 'active process relation not found' USING ERRCODE = 'P0002';
            END IF;
            INSERT INTO beta.work_process_audit (process_id, proposal_id, relation_id, action, actor_user_id, actor_email)
            VALUES (v_process_id, p_proposal_id, v_relation_id, 'relation_retired', p_actor_user_id, pg_catalog.lower(pg_catalog.btrim(p_actor_email)));
        END IF;
    END LOOP;

    UPDATE beta.work_process SET updated_at = pg_catalog.now() WHERE id = v_process_id;
END;
$$;

REVOKE ALL ON FUNCTION beta.search_work_processes(text, text, integer) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION beta.submit_work_process_proposal(jsonb, text, text) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION beta.list_work_process_proposals(text, integer, integer) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION beta.review_work_process_proposal(uuid, text, text, text, text, jsonb) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION beta.apply_work_process_proposal(uuid, text, text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION beta.search_work_processes(text, text, integer) TO service_role;
GRANT EXECUTE ON FUNCTION beta.submit_work_process_proposal(jsonb, text, text) TO service_role;
GRANT EXECUTE ON FUNCTION beta.list_work_process_proposals(text, integer, integer) TO service_role;
GRANT EXECUTE ON FUNCTION beta.review_work_process_proposal(uuid, text, text, text, text, jsonb) TO service_role;

COMMIT;
