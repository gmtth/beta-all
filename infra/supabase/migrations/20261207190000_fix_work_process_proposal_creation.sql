BEGIN;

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
        UPDATE beta.work_process_proposal
        SET target_process_id = v_process_id,
            proposed_process_title = NULL,
            proposed_process_summary = NULL
        WHERE id = p_proposal_id;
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

REVOKE ALL ON FUNCTION beta.apply_work_process_proposal(uuid, text, text) FROM PUBLIC, anon, authenticated, service_role;
COMMIT;
