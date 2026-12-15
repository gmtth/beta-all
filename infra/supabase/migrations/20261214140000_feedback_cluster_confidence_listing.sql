BEGIN;

DROP FUNCTION beta.list_feedback_groups(date, integer, integer);

CREATE FUNCTION beta.list_feedback_groups(
    p_from date DEFAULT NULL,
    p_limit integer DEFAULT 25,
    p_offset integer DEFAULT 0
)
RETURNS TABLE (
    group_id uuid,
    cluster_id uuid,
    category text,
    label text,
    summary text,
    status text,
    event_count bigint,
    last_recorded_at timestamp with time zone,
    confidence numeric,
    grouping_source text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
    WITH grouped AS (
        SELECT c.id AS group_id, c.id AS cluster_id, c.category, c.label, c.summary,
               c.status, count(e.id)::bigint AS event_count, max(e.recorded_at) AS last_recorded_at,
               c.confidence, c.grouping_source
        FROM beta.feedback_cluster AS c
        LEFT JOIN beta.feedback_event AS e ON e.cluster_id = c.id
            AND e.expires_at > now()
            AND (p_from IS NULL OR e.recorded_at >= p_from::timestamp AT TIME ZONE 'UTC')
        GROUP BY c.id
    ), standalone AS (
        SELECT e.id AS group_id, NULL::uuid AS cluster_id, e.category,
               e.category AS label, ''::text AS summary, e.review_status AS status,
               1::bigint AS event_count, e.recorded_at AS last_recorded_at,
               NULL::numeric AS confidence, NULL::text AS grouping_source
        FROM beta.feedback_event AS e
        WHERE e.cluster_id IS NULL
          AND e.expires_at > now()
          AND (p_from IS NULL OR e.recorded_at >= p_from::timestamp AT TIME ZONE 'UTC')
    ), all_groups AS (
        SELECT * FROM grouped
        UNION ALL
        SELECT * FROM standalone
    )
    SELECT g.group_id, g.cluster_id, g.category, g.label, g.summary, g.status,
           g.event_count, g.last_recorded_at, g.confidence, g.grouping_source
    FROM all_groups AS g
    WHERE g.last_recorded_at IS NOT NULL
    ORDER BY g.last_recorded_at DESC, g.group_id
    LIMIT LEAST(GREATEST(COALESCE(p_limit, 25), 1), 100)
    OFFSET LEAST(GREATEST(COALESCE(p_offset, 0), 0), 10000);
$$;

REVOKE ALL ON FUNCTION beta.list_feedback_groups(date, integer, integer) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION beta.list_feedback_groups(date, integer, integer) TO service_role;

COMMIT;
