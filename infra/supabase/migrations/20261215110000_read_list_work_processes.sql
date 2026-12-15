-- Read approved process knowledge by UUID and list generic process metadata.
-- Process titles/summaries are team-wide; item content remains client-scoped.
BEGIN;

CREATE FUNCTION beta.get_work_process_v1(
    p_process_id uuid,
    p_client_scope_key text DEFAULT NULL,
    p_item_limit integer DEFAULT 25,
    p_item_cursor uuid DEFAULT NULL
)
RETURNS TABLE (
    process_id uuid, title text, summary text, status text, updated_at timestamptz,
    items jsonb, relations jsonb, has_more_items boolean, next_item_cursor uuid
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog
AS $$
DECLARE
    v_process beta.work_process%ROWTYPE;
    v_items jsonb;
    v_relations jsonb;
    v_has_more boolean;
    v_next uuid;
BEGIN
    IF p_process_id IS NULL OR p_item_limit IS NULL OR p_item_limit < 1 OR p_item_limit > 50
       OR (p_client_scope_key IS NOT NULL AND (
           pg_catalog.length(p_client_scope_key) NOT BETWEEN 1 AND 120
           OR p_client_scope_key !~ '^[a-z0-9]+(-[a-z0-9]+)*$'
       )) THEN
        RAISE EXCEPTION 'invalid process read request' USING ERRCODE = '22023';
    END IF;

    SELECT process.* INTO v_process
    FROM beta.work_process AS process
    WHERE process.id = p_process_id;
    IF NOT FOUND THEN RETURN; END IF;

    WITH visible AS (
        SELECT item.id, item.item_kind, revision.revision_number, revision.content,
               revision.classification, revision.client_scope_key, revision.approved_at,
               item.last_confirmed_at
        FROM beta.work_process_item AS item
        JOIN beta.work_process_item_revision AS revision ON revision.item_id = item.id
        WHERE item.process_id = p_process_id
          AND revision.is_current AND revision.status = 'active'
          AND revision.classification IN ('internal', 'shareable')
          AND (revision.client_scope_key IS NULL OR revision.client_scope_key = p_client_scope_key)
          AND (p_item_cursor IS NULL OR item.id > p_item_cursor)
        ORDER BY item.id
        LIMIT p_item_limit + 1
    ), numbered AS (
        SELECT visible.*, pg_catalog.row_number() OVER (ORDER BY id) AS ordinal FROM visible
    )
    SELECT coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
               'item_id', numbered.id, 'item_kind', numbered.item_kind, 'revision_number', numbered.revision_number,
               'content', numbered.content, 'classification', numbered.classification,
               'client_scope_key', numbered.client_scope_key, 'approved_at', numbered.approved_at,
               'last_confirmed_at', numbered.last_confirmed_at
           ) ORDER BY numbered.id) FILTER (WHERE numbered.ordinal <= p_item_limit), '[]'::jsonb),
           pg_catalog.count(*) > p_item_limit,
           (pg_catalog.array_agg(numbered.id ORDER BY numbered.id))[p_item_limit]
    INTO v_items, v_has_more, v_next
    FROM numbered;

    SELECT coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
               'relation_id', relation.id, 'direction', relation.direction,
               'relation_type', relation.relation_type, 'related_process_id', related.id,
               'related_process_title', related.title, 'related_process_status', related.status
           ) ORDER BY relation.direction, relation.relation_type, related.title, related.id), '[]'::jsonb)
    INTO v_relations
    FROM (
        SELECT edge.id, 'outgoing'::text AS direction, edge.relation_type, edge.related_process_id AS related_id
        FROM beta.work_process_relation AS edge
        WHERE edge.process_id = p_process_id AND edge.retired_at IS NULL
        UNION ALL
        SELECT edge.id, 'incoming'::text, edge.relation_type, edge.process_id
        FROM beta.work_process_relation AS edge
        WHERE edge.related_process_id = p_process_id AND edge.retired_at IS NULL
    ) AS relation
    JOIN beta.work_process AS related ON related.id = relation.related_id;

    process_id := v_process.id; title := v_process.title; summary := v_process.summary;
    status := v_process.status; updated_at := v_process.updated_at;
    items := v_items; relations := v_relations;
    has_more_items := v_has_more;
    next_item_cursor := CASE WHEN v_has_more THEN v_next ELSE NULL END;
    RETURN NEXT;
END;
$$;

CREATE FUNCTION beta.list_work_processes_v1(
    p_status text DEFAULT 'active', p_limit integer DEFAULT 11,
    p_cursor_title text DEFAULT NULL, p_cursor_id uuid DEFAULT NULL
)
RETURNS TABLE (process_id uuid, title text, summary text, status text, updated_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog
AS $$
BEGIN
    IF p_status IS NULL OR p_status NOT IN ('active', 'retired', 'all') OR p_limit IS NULL OR p_limit < 1 OR p_limit > 51
       OR ((p_cursor_title IS NULL) <> (p_cursor_id IS NULL))
       OR (p_cursor_title IS NOT NULL AND pg_catalog.length(p_cursor_title) > 180) THEN
        RAISE EXCEPTION 'invalid process list request' USING ERRCODE = '22023';
    END IF;
    RETURN QUERY
    SELECT process.id, process.title, process.summary, process.status, process.updated_at
    FROM beta.work_process AS process
    WHERE (p_status = 'all' OR process.status = p_status)
      AND (p_cursor_title IS NULL OR (process.title COLLATE "C", process.id) > (p_cursor_title COLLATE "C", p_cursor_id))
    ORDER BY process.title COLLATE "C", process.id
    LIMIT p_limit + 1;
END;
$$;

REVOKE ALL ON FUNCTION beta.get_work_process_v1(uuid, text, integer, uuid) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION beta.list_work_processes_v1(text, integer, text, uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION beta.get_work_process_v1(uuid, text, integer, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION beta.list_work_processes_v1(text, integer, text, uuid) TO service_role;
COMMIT;
