BEGIN;

CREATE OR REPLACE FUNCTION beta.merge_feedback_clusters(
    p_source_cluster_id uuid,
    p_target_cluster_id uuid,
    p_actor_user_id text,
    p_actor_email text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
    v_source_category text;
    v_source_status text;
    v_source_merged_into uuid;
    v_target_category text;
    v_target_status text;
    v_target_expires_at timestamptz;
BEGIN
    IF p_actor_user_id IS NULL OR length(btrim(p_actor_user_id)) NOT BETWEEN 1 AND 200
       OR p_actor_email IS NULL OR length(btrim(p_actor_email)) NOT BETWEEN 3 AND 320 THEN
        RAISE EXCEPTION 'validated reviewer identity is required' USING ERRCODE = '22023';
    END IF;
    IF p_source_cluster_id IS NULL OR p_target_cluster_id IS NULL
       OR p_source_cluster_id = p_target_cluster_id THEN
        RAISE EXCEPTION 'two distinct feedback clusters are required' USING ERRCODE = '22023';
    END IF;

    -- Serialize with the retention job, which takes the same table lock before rolling events into aggregates.
    LOCK TABLE beta.feedback_event IN SHARE ROW EXCLUSIVE MODE;

    PERFORM c.id
      FROM beta.feedback_cluster AS c
     WHERE c.id = ANY (ARRAY[p_source_cluster_id, p_target_cluster_id])
     ORDER BY c.id
     FOR UPDATE;

    SELECT c.category, c.status, c.merged_into
      INTO v_source_category, v_source_status, v_source_merged_into
      FROM beta.feedback_cluster AS c
     WHERE c.id = p_source_cluster_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'source feedback cluster not found' USING ERRCODE = '22023'; END IF;

    SELECT c.category, c.status, c.expires_at
      INTO v_target_category, v_target_status, v_target_expires_at
      FROM beta.feedback_cluster AS c
     WHERE c.id = p_target_cluster_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'target feedback cluster not found' USING ERRCODE = '22023'; END IF;

    IF v_source_status = 'merged' AND v_source_merged_into = p_target_cluster_id THEN
        RETURN true;
    END IF;
    IF v_source_status NOT IN ('suggested', 'confirmed') THEN
        RAISE EXCEPTION 'only active feedback clusters can be merged' USING ERRCODE = '22023';
    END IF;
    IF v_source_category <> v_target_category THEN
        RAISE EXCEPTION 'feedback clusters must have the same category' USING ERRCODE = '22023';
    END IF;
    IF v_target_status <> 'confirmed' THEN
        RAISE EXCEPTION 'feedback merge destination must be confirmed' USING ERRCODE = '22023';
    END IF;
    v_target_expires_at := greatest(
        v_target_expires_at,
        (SELECT c.expires_at FROM beta.feedback_cluster AS c WHERE c.id = p_source_cluster_id)
    );

    INSERT INTO beta.feedback_monthly_aggregate (
        month_start, actor_bucket, actor_user_id, actor_email, event_type, category,
        signal_source, feedback_polarity, friction_level, cluster_id, cluster_bucket,
        event_count, updated_at
    )
    SELECT a.month_start, a.actor_bucket, a.actor_user_id, a.actor_email, a.event_type, a.category,
           a.signal_source, a.feedback_polarity, a.friction_level, p_target_cluster_id,
           p_target_cluster_id, a.event_count, now()
      FROM beta.feedback_monthly_aggregate AS a
     WHERE a.cluster_id = p_source_cluster_id
    ON CONFLICT (
        month_start, actor_bucket, event_type, category, signal_source,
        feedback_polarity, friction_level, cluster_bucket
    ) DO UPDATE SET
        event_count = beta.feedback_monthly_aggregate.event_count + EXCLUDED.event_count,
        actor_email = COALESCE(EXCLUDED.actor_email, beta.feedback_monthly_aggregate.actor_email),
        updated_at = now();

    DELETE FROM beta.feedback_monthly_aggregate WHERE cluster_id = p_source_cluster_id;
    UPDATE beta.feedback_event SET cluster_id = p_target_cluster_id WHERE cluster_id = p_source_cluster_id;
    UPDATE beta.feedback_cluster SET updated_at = now() WHERE id = p_target_cluster_id;

    -- Preserve every old key as a direct alias to the active destination.
    UPDATE beta.feedback_cluster
       SET merged_into = p_target_cluster_id, expires_at = greatest(expires_at, v_target_expires_at), updated_at = now()
     WHERE status = 'merged' AND merged_into = p_source_cluster_id;

    UPDATE beta.feedback_cluster
       SET status = 'merged', merged_into = p_target_cluster_id,
           expires_at = greatest(expires_at, v_target_expires_at), updated_at = now()
     WHERE id = p_source_cluster_id;

    UPDATE beta.feedback_cluster
       SET expires_at = v_target_expires_at, updated_at = now()
     WHERE id = p_target_cluster_id;

    INSERT INTO beta.feedback_review_audit (
        object_type, object_id, actor_user_id, actor_email, action, changed_fields
    ) VALUES (
        'cluster', p_source_cluster_id, btrim(p_actor_user_id), lower(btrim(p_actor_email)),
        'merge_cluster', ARRAY['status', 'merged_into', 'feedback_event.cluster_id', 'feedback_monthly_aggregate.cluster_id']
    );
    RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION beta.merge_feedback_clusters(uuid, uuid, text, text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION beta.merge_feedback_clusters(uuid, uuid, text, text) TO service_role;

COMMIT;
