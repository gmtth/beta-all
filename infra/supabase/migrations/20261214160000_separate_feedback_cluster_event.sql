BEGIN;

ALTER TABLE beta.feedback_review_audit
    ADD COLUMN details jsonb;

ALTER TABLE beta.feedback_review_audit
    ADD CONSTRAINT feedback_review_audit_details_check CHECK (
        details IS NULL OR (
            jsonb_typeof(details) = 'object'
            AND details ? 'from_cluster_id'
            AND (details - 'from_cluster_id') = '{}'::jsonb
            AND jsonb_typeof(details->'from_cluster_id') = 'string'
            AND (details->>'from_cluster_id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        )
    );

CREATE OR REPLACE FUNCTION beta.separate_feedback_cluster_event(
    p_event_id uuid,
    p_expected_cluster_id uuid,
    p_actor_user_id text,
    p_actor_email text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
    v_current_cluster_id uuid;
    v_cluster_status text;
BEGIN
    IF p_event_id IS NULL OR p_expected_cluster_id IS NULL
       OR p_actor_user_id IS NULL OR length(btrim(p_actor_user_id)) NOT BETWEEN 1 AND 200
       OR p_actor_email IS NULL OR length(btrim(p_actor_email)) NOT BETWEEN 3 AND 320 THEN
        RAISE EXCEPTION 'event, cluster, and validated reviewer identity are required' USING ERRCODE = '22023';
    END IF;

    -- Coordinate with retention and cluster merges before locking individual rows.
    LOCK TABLE beta.feedback_event IN SHARE ROW EXCLUSIVE MODE;

    SELECT e.cluster_id
      INTO v_current_cluster_id
      FROM beta.feedback_event AS e
     WHERE e.id = p_event_id AND e.expires_at > now()
     FOR UPDATE;
    IF NOT FOUND THEN
        RETURN false;
    END IF;

    -- A retry after a successful request is harmless and creates no duplicate audit row.
    IF v_current_cluster_id IS NULL THEN
        RETURN true;
    END IF;
    IF v_current_cluster_id <> p_expected_cluster_id THEN
        RETURN false;
    END IF;

    SELECT c.status
      INTO v_cluster_status
      FROM beta.feedback_cluster AS c
     WHERE c.id = v_current_cluster_id
     FOR UPDATE;
    -- A dismissed suggestion can still have linked rows; separation corrects one row
    -- without reactivating that key. Merged aliases have already moved their events.
    IF NOT FOUND OR v_cluster_status NOT IN ('suggested', 'confirmed', 'dismissed') THEN
        RETURN false;
    END IF;

    UPDATE beta.feedback_event
       SET cluster_id = NULL
     WHERE id = p_event_id AND cluster_id = v_current_cluster_id AND expires_at > now();
    IF NOT FOUND THEN
        RETURN false;
    END IF;

    INSERT INTO beta.feedback_review_audit (
        object_type, object_id, actor_user_id, actor_email, action, changed_fields, details
    ) VALUES (
        'event', p_event_id, btrim(p_actor_user_id), lower(btrim(p_actor_email)),
        'split_cluster', ARRAY['cluster_id'], jsonb_build_object('from_cluster_id', v_current_cluster_id)
    );
    RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION beta.separate_feedback_cluster_event(uuid, uuid, text, text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION beta.separate_feedback_cluster_event(uuid, uuid, text, text) TO service_role;

COMMIT;
