-- Expose bounded, non-content metadata about indexed knowledge sources.
BEGIN;

CREATE FUNCTION beta.list_knowledge_sources_v1(
    p_limit integer DEFAULT 10,
    p_after_id integer DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
    v_sources jsonb;
    v_has_more boolean;
    v_next_cursor integer;
BEGIN
    IF p_limit IS NULL OR p_limit < 1 OR p_limit > 51
       OR (p_after_id IS NOT NULL AND p_after_id < 1) THEN
        RAISE EXCEPTION 'invalid knowledge source request' USING ERRCODE = '22023';
    END IF;

    WITH page AS (
        SELECT
            source.id,
            source.name,
            source.active,
            COALESCE(records.indexed_records, 0)::integer AS indexed_records,
            COALESCE(chunks.indexed_chunks, 0)::integer AS indexed_chunks,
            records.last_imported_at,
            records.latest_source_updated_at
        FROM beta.source_system AS source
        LEFT JOIN LATERAL (
            SELECT pg_catalog.count(*) AS indexed_records,
                   pg_catalog.max(record.imported_at) AS last_imported_at,
                   pg_catalog.max(record.source_updated_at) AS latest_source_updated_at
            FROM beta.source_record AS record
            WHERE record.source_system_id = source.id
              AND record.deleted_at IS NULL
              AND record.classification IN ('internal', 'shareable')
        ) AS records ON true
        LEFT JOIN LATERAL (
            SELECT pg_catalog.count(*) AS indexed_chunks
            FROM beta.record_chunk AS chunk
            JOIN beta.source_record AS record ON record.id = chunk.source_record_id
            WHERE record.source_system_id = source.id
              AND record.deleted_at IS NULL
              AND record.classification IN ('internal', 'shareable')
        ) AS chunks ON true
        WHERE p_after_id IS NULL OR source.id > p_after_id
        ORDER BY source.id
        LIMIT p_limit + 1
    ), bounded AS (
        SELECT * FROM page ORDER BY id LIMIT p_limit
    )
    SELECT
        COALESCE(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
            'id', bounded.id::text,
            'name', bounded.name,
            'active', bounded.active,
            'index_status', CASE WHEN NOT bounded.active THEN 'inactive'
                                 WHEN bounded.indexed_records > 0 THEN 'indexed'
                                 ELSE 'empty' END,
            'sync_status', CASE WHEN bounded.active THEN 'not_checked' ELSE 'not_applicable' END,
            'indexed_record_count', bounded.indexed_records,
            'indexed_chunk_count', bounded.indexed_chunks,
            'last_imported_at', bounded.last_imported_at,
            'latest_source_updated_at', bounded.latest_source_updated_at
        ) ORDER BY bounded.id), '[]'::jsonb),
        (SELECT pg_catalog.count(*) > p_limit FROM page),
        (SELECT pg_catalog.max(id) FROM bounded)
    INTO v_sources, v_has_more, v_next_cursor
    FROM bounded;

    RETURN pg_catalog.jsonb_build_object(
        'sources', v_sources,
        'has_more', v_has_more,
        'next_cursor', CASE WHEN v_has_more THEN v_next_cursor END,
        'complete', NOT v_has_more
    );
END;
$$;

REVOKE ALL ON FUNCTION beta.list_knowledge_sources_v1(integer, integer) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION beta.list_knowledge_sources_v1(integer, integer) TO service_role;

COMMIT;
