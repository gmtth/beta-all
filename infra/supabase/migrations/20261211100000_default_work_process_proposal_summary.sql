-- Preserve the string contract for new-process proposals whose optional summary is omitted.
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
           COALESCE(p.proposed_process_summary, wp.summary, ''),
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
