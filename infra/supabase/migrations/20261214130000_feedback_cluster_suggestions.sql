BEGIN;

ALTER TABLE beta.feedback_cluster
    ADD COLUMN cluster_key text;

ALTER TABLE beta.feedback_cluster
    ADD CONSTRAINT feedback_cluster_key_check CHECK (
        cluster_key IS NULL OR cluster_key ~ '^[a-z0-9]+(_[a-z0-9]+){1,7}$'
    );

CREATE UNIQUE INDEX feedback_cluster_key_unique
    ON beta.feedback_cluster (category, grouping_version, cluster_key)
    WHERE cluster_key IS NOT NULL;

CREATE OR REPLACE FUNCTION beta.suggest_feedback_event_cluster(
    p_event_id uuid,
    p_actor_user_id text,
    p_cluster_key text,
    p_label text,
    p_summary text,
    p_confidence numeric,
    p_grouping_version text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
    v_category text;
    v_event_cluster_id uuid;
    v_actor_email text;
    v_existing_id uuid;
    v_existing_status text;
    v_merged_into uuid;
    v_cluster_id uuid;
    v_cluster_status text;
    v_assigned boolean;
    v_row_count integer;
BEGIN
    IF p_event_id IS NULL
       OR p_actor_user_id IS NULL OR length(btrim(p_actor_user_id)) NOT BETWEEN 1 AND 200
       OR p_cluster_key IS NULL OR length(p_cluster_key) NOT BETWEEN 3 AND 80
       OR p_cluster_key !~ '^[a-z0-9]+(_[a-z0-9]+){1,7}$'
       OR p_label IS NULL OR length(btrim(p_label)) NOT BETWEEN 1 AND 180
       OR p_summary IS NULL OR length(p_summary) > 1200
       OR p_confidence IS NULL OR p_confidence NOT BETWEEN 0.8 AND 1
       OR p_grouping_version IS NULL OR length(btrim(p_grouping_version)) NOT BETWEEN 1 AND 80 THEN
        RAISE EXCEPTION 'invalid feedback cluster suggestion' USING ERRCODE = '22023';
    END IF;

    SELECT e.category, e.cluster_id, e.actor_email
      INTO v_category, v_event_cluster_id, v_actor_email
      FROM beta.feedback_event AS e
     WHERE e.id = p_event_id
       AND e.actor_user_id = btrim(p_actor_user_id)
       AND e.expires_at > now()
       AND e.recorded_at >= now() - interval '10 minutes'
     FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'feedback event unavailable to this actor' USING ERRCODE = '22023';
    END IF;

    IF v_event_cluster_id IS NOT NULL THEN
        SELECT c.status INTO v_cluster_status
          FROM beta.feedback_cluster AS c WHERE c.id = v_event_cluster_id;
        RETURN jsonb_build_object('cluster_id', v_event_cluster_id, 'status', 'already_linked', 'inserted', false);
    END IF;

    SELECT c.id, c.status, c.merged_into
      INTO v_existing_id, v_existing_status, v_merged_into
      FROM beta.feedback_cluster AS c
     WHERE c.category = v_category
       AND c.grouping_version = btrim(p_grouping_version)
       AND c.cluster_key = p_cluster_key
     FOR UPDATE;

    IF FOUND AND v_existing_status = 'dismissed' THEN
        RETURN jsonb_build_object('cluster_id', v_existing_id, 'status', 'dismissed', 'inserted', false);
    END IF;

    IF FOUND AND v_existing_status = 'merged' THEN
        v_cluster_id := v_merged_into;
        SELECT c.status INTO v_cluster_status
          FROM beta.feedback_cluster AS c WHERE c.id = v_cluster_id;
        IF v_cluster_id IS NULL OR v_cluster_status NOT IN ('suggested', 'confirmed') THEN
            RETURN jsonb_build_object('cluster_id', NULL, 'status', 'unavailable', 'inserted', false);
        END IF;
    ELSIF FOUND AND v_existing_status IN ('suggested', 'confirmed') THEN
        v_cluster_id := v_existing_id;
        v_cluster_status := v_existing_status;
    ELSE
        INSERT INTO beta.feedback_cluster (
            category, label, summary, status, grouping_source, grouping_version,
            confidence, created_by_user_id, cluster_key
        ) VALUES (
            v_category, btrim(p_label), btrim(p_summary), 'suggested', 'ai',
            btrim(p_grouping_version), p_confidence, btrim(p_actor_user_id), p_cluster_key
        )
        ON CONFLICT (category, grouping_version, cluster_key) WHERE cluster_key IS NOT NULL DO NOTHING
        RETURNING id, status INTO v_cluster_id, v_cluster_status;

        IF v_cluster_id IS NULL THEN
            SELECT c.id, c.status INTO v_cluster_id, v_cluster_status
              FROM beta.feedback_cluster AS c
             WHERE c.category = v_category
               AND c.grouping_version = btrim(p_grouping_version)
               AND c.cluster_key = p_cluster_key
             FOR UPDATE;
            IF v_cluster_status = 'dismissed' THEN
                RETURN jsonb_build_object('cluster_id', v_cluster_id, 'status', 'dismissed', 'inserted', false);
            END IF;
            IF v_cluster_status = 'merged' THEN
                SELECT c.merged_into INTO v_cluster_id FROM beta.feedback_cluster AS c WHERE c.id = v_cluster_id;
                SELECT c.status INTO v_cluster_status FROM beta.feedback_cluster AS c WHERE c.id = v_cluster_id;
                IF v_cluster_id IS NULL OR v_cluster_status NOT IN ('suggested', 'confirmed') THEN
                    RETURN jsonb_build_object('cluster_id', NULL, 'status', 'unavailable', 'inserted', false);
                END IF;
            END IF;
        END IF;
    END IF;

    UPDATE beta.feedback_event AS e
       SET cluster_id = v_cluster_id
     WHERE e.id = p_event_id
       AND e.actor_user_id = btrim(p_actor_user_id)
       AND e.cluster_id IS NULL
       AND e.expires_at > now()
       AND e.recorded_at >= now() - interval '10 minutes';
    GET DIAGNOSTICS v_row_count = ROW_COUNT;
    v_assigned := v_row_count > 0;

    IF v_assigned THEN
        INSERT INTO beta.feedback_review_audit (
            object_type, object_id, actor_user_id, actor_email, action, changed_fields
        ) VALUES (
            'event', p_event_id, btrim(p_actor_user_id), v_actor_email,
            'assign_cluster', ARRAY['cluster_id']
        );
    END IF;

    RETURN jsonb_build_object(
        'cluster_id', v_cluster_id,
        'status', CASE WHEN v_cluster_status = 'confirmed' THEN 'linked_confirmed' ELSE 'suggested' END,
        'inserted', v_assigned
    );
END;
$$;

REVOKE ALL ON FUNCTION beta.suggest_feedback_event_cluster(uuid, text, text, text, text, numeric, text)
    FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION beta.suggest_feedback_event_cluster(uuid, text, text, text, text, numeric, text)
    TO service_role;

COMMIT;
