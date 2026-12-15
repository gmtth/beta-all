-- Read proposal history for authorized analysts; human review remains a separate operation.
BEGIN;

CREATE FUNCTION beta.list_work_process_proposals_v1(
    p_status text DEFAULT 'pending', p_limit integer DEFAULT 21,
    p_cursor_priority integer DEFAULT NULL, p_cursor_created_at timestamptz DEFAULT NULL, p_cursor_id uuid DEFAULT NULL
)
RETURNS TABLE (
    proposal_id uuid, target_process_id uuid, process_title text, process_summary text, change_summary text,
    status text, created_by_email text, created_at timestamptz, decided_by_email text, decided_at timestamptz,
    decision_note text, changes jsonb
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog
AS $$
BEGIN
    IF p_status IS NULL OR p_status NOT IN ('pending', 'approved', 'rejected', 'all')
       OR p_limit IS NULL OR p_limit < 1 OR p_limit > 51
       OR ((p_cursor_priority IS NULL OR p_cursor_created_at IS NULL OR p_cursor_id IS NULL)
           AND NOT (p_cursor_priority IS NULL AND p_cursor_created_at IS NULL AND p_cursor_id IS NULL))
       OR (p_cursor_priority IS NOT NULL AND p_cursor_priority NOT IN (0, 1)) THEN
        RAISE EXCEPTION 'invalid proposal listing request' USING ERRCODE = '22023';
    END IF;
    RETURN QUERY
    SELECT p.id, p.target_process_id, COALESCE(p.proposed_process_title, wp.title),
           COALESCE(p.proposed_process_summary, wp.summary, ''), p.change_summary, p.status,
           p.created_by_email, p.created_at, p.decided_by_email, p.decided_at, p.decision_note,
           COALESCE(changes.value, '[]'::jsonb)
    FROM beta.work_process_proposal AS p
    LEFT JOIN beta.work_process AS wp ON wp.id = p.target_process_id
    LEFT JOIN LATERAL (
        SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
            'id', c.id, 'ordinal', c.ordinal, 'operation', c.operation,
            'target_item_id', c.target_item_id, 'base_revision_number', c.base_revision_number, 'item_kind', c.item_kind,
            'content', c.content, 'classification', c.classification, 'client_scope_key', c.client_scope_key,
            'base_revision_content', (SELECT r.content FROM beta.work_process_item_revision AS r
                WHERE r.item_id = c.target_item_id AND r.revision_number = c.base_revision_number LIMIT 1),
            'related_process_id', c.related_process_id,
            'related_process_title', (SELECT related.title FROM beta.work_process AS related WHERE related.id = c.related_process_id),
            'relation_type', c.relation_type
        ) ORDER BY c.ordinal) AS value
        FROM beta.work_process_proposal_change AS c WHERE c.proposal_id = p.id
    ) AS changes ON true
    WHERE (p_status = 'all' OR p.status = p_status)
      AND (p_cursor_id IS NULL OR
        (CASE WHEN p.status = 'pending' THEN 0 ELSE 1 END, p.created_at, p.id) >
        (p_cursor_priority, p_cursor_created_at, p_cursor_id))
    ORDER BY CASE WHEN p.status = 'pending' THEN 0 ELSE 1 END, p.created_at, p.id
    LIMIT p_limit;
END;
$$;

CREATE FUNCTION beta.get_work_process_proposal_v1(p_proposal_id uuid)
RETURNS TABLE (
    proposal_id uuid, target_process_id uuid, process_title text, process_summary text, change_summary text,
    status text, created_by_email text, created_at timestamptz, decided_by_email text, decided_at timestamptz,
    decision_note text, changes jsonb
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog
AS $$
    SELECT p.id, p.target_process_id, COALESCE(p.proposed_process_title, wp.title),
           COALESCE(p.proposed_process_summary, wp.summary, ''), p.change_summary, p.status,
           p.created_by_email, p.created_at, p.decided_by_email, p.decided_at, p.decision_note,
           COALESCE(changes.value, '[]'::jsonb)
    FROM beta.work_process_proposal AS p
    LEFT JOIN beta.work_process AS wp ON wp.id = p.target_process_id
    LEFT JOIN LATERAL (
        SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
            'id', c.id, 'ordinal', c.ordinal, 'operation', c.operation,
            'target_item_id', c.target_item_id, 'base_revision_number', c.base_revision_number, 'item_kind', c.item_kind,
            'content', c.content, 'classification', c.classification, 'client_scope_key', c.client_scope_key,
            'base_revision_content', (SELECT r.content FROM beta.work_process_item_revision AS r
                WHERE r.item_id = c.target_item_id AND r.revision_number = c.base_revision_number LIMIT 1),
            'related_process_id', c.related_process_id,
            'related_process_title', (SELECT related.title FROM beta.work_process AS related WHERE related.id = c.related_process_id),
            'relation_type', c.relation_type
        ) ORDER BY c.ordinal) AS value
        FROM beta.work_process_proposal_change AS c WHERE c.proposal_id = p.id
    ) AS changes ON true
    WHERE p.id = p_proposal_id
$$;

REVOKE ALL ON FUNCTION beta.list_work_process_proposals_v1(text, integer, integer, timestamptz, uuid) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION beta.get_work_process_proposal_v1(uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION beta.list_work_process_proposals_v1(text, integer, integer, timestamptz, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION beta.get_work_process_proposal_v1(uuid) TO service_role;

COMMIT;
