-- Read event context for one already-aggregated offensive-term row.
-- Historical aggregates intentionally do not regain individual context after expiry.
BEGIN;

CREATE OR REPLACE FUNCTION beta.list_feedback_profanity_events(
    p_normalized_term text,
    p_target text,
    p_actor_user_id text,
    p_actor_identified boolean,
    p_reason_category text,
    p_months integer DEFAULT 1,
    p_limit integer DEFAULT 25,
    p_offset integer DEFAULT 0
)
RETURNS TABLE (
    event_id uuid,
    actor_email text,
    context jsonb,
    declared_reason text,
    reason_category text,
    reason_inference text,
    reason_confidence numeric,
    frustration_evidence text,
    friction_level smallint,
    event_type text,
    signal_source text,
    review_status text,
    recorded_at timestamp with time zone,
    exact_term text,
    target text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
BEGIN
    IF p_normalized_term IS NULL OR length(btrim(p_normalized_term)) NOT BETWEEN 1 AND 80
       OR p_target IS NULL OR p_target NOT IN ('beta', 'other_person', 'unclear')
       OR p_actor_identified IS NULL
       OR (p_actor_identified AND (p_actor_user_id IS NULL OR length(btrim(p_actor_user_id)) NOT BETWEEN 1 AND 200))
       OR (NOT p_actor_identified AND p_actor_user_id IS NOT NULL)
       OR p_reason_category IS NULL OR p_reason_category NOT IN (
           'repeated_unmet_request', 'slow_response', 'tool_error', 'inaccurate_answer',
           'missing_information', 'irrelevant_result', 'other', 'unknown'
       )
       OR p_months IS NULL OR p_months NOT BETWEEN 1 AND 12
       OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100
       OR p_offset IS NULL OR p_offset NOT BETWEEN 0 AND 10000 THEN
        RAISE EXCEPTION 'invalid profanity event listing request' USING ERRCODE = '22023';
    END IF;

    RETURN QUERY
    SELECT e.id, e.actor_email, e.context, e.declared_reason, e.reason_category,
           e.reason_inference, e.reason_confidence, e.frustration_evidence,
           e.friction_level, e.event_type, e.signal_source, e.review_status,
           e.recorded_at, p.exact_term, p.target
    FROM beta.feedback_event AS e
    JOIN beta.feedback_event_profanity AS p ON p.event_id = e.id
    WHERE p.normalized_term = p_normalized_term
      AND p.target = p_target
      AND e.actor_user_id IS NOT DISTINCT FROM p_actor_user_id
      AND (e.actor_user_id IS NOT NULL) = p_actor_identified
      AND COALESCE(e.reason_category, 'unknown') = p_reason_category
      AND e.recorded_at >= (
          date_trunc('month', now() AT TIME ZONE 'UTC')
          - (p_months - 1) * interval '1 month'
      ) AT TIME ZONE 'UTC'
      AND e.expires_at > now()
    ORDER BY e.recorded_at DESC, e.id
    LIMIT p_limit
    OFFSET p_offset;
END;
$$;

REVOKE ALL ON FUNCTION beta.list_feedback_profanity_events(text, text, text, boolean, text, integer, integer, integer)
    FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION beta.list_feedback_profanity_events(text, text, text, boolean, text, integer, integer, integer)
    TO service_role;

COMMIT;
