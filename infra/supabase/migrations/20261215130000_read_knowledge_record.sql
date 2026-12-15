-- Read one authorized knowledge record and its indexed text in bounded pages.
BEGIN;

CREATE OR REPLACE FUNCTION beta.get_knowledge_record_v1(
    p_record_id bigint,
    p_after_ordinal integer DEFAULT NULL,
    p_limit integer DEFAULT 25
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
    v_record jsonb;
    v_chunks jsonb;
    v_has_more boolean;
    v_next_cursor integer;
    v_has_indexed_chunks boolean;
BEGIN
    IF p_record_id IS NULL OR p_record_id < 1
       OR (p_after_ordinal IS NOT NULL AND p_after_ordinal < 0)
       OR p_limit IS NULL OR p_limit < 1 OR p_limit > 50 THEN
        RAISE EXCEPTION 'invalid knowledge record request' USING ERRCODE = '22023';
    END IF;

    SELECT pg_catalog.jsonb_build_object(
        'record_id', record.id::text,
        'external_id', record.external_id,
        'protocol', CASE WHEN lower(source.name) = 'movidesk' THEN NULLIF(record.attributes ->> 'protocol', '') END,
        'record_type', record.record_type,
        'title', record.title,
        'status', record.status,
        'classification', record.classification,
        'source_name', source.name,
        'source_created_at', record.source_created_at,
        'source_updated_at', record.source_updated_at,
        'imported_at', record.imported_at
    )
    INTO v_record
    FROM beta.source_record AS record
    JOIN beta.source_system AS source ON source.id = record.source_system_id
    WHERE record.id = p_record_id
      AND record.deleted_at IS NULL
      AND record.classification IN ('internal', 'shareable')
      AND source.active;

    IF v_record IS NULL THEN
        RETURN pg_catalog.jsonb_build_object(
            'found', false, 'record', NULL, 'chunks', '[]'::jsonb,
            'has_indexed_chunks', false, 'has_more', false,
            'next_cursor', NULL, 'complete', true
        );
    END IF;

    SELECT EXISTS (
        SELECT 1 FROM beta.record_chunk AS chunk WHERE chunk.source_record_id = p_record_id
    ) INTO v_has_indexed_chunks;

    WITH page AS (
        SELECT chunk.ordinal, chunk.section_title, chunk.content
        FROM beta.record_chunk AS chunk
        WHERE chunk.source_record_id = p_record_id
          AND (p_after_ordinal IS NULL OR chunk.ordinal > p_after_ordinal)
        ORDER BY chunk.ordinal
        LIMIT p_limit + 1
    ), bounded AS (
        SELECT * FROM page ORDER BY ordinal LIMIT p_limit
    )
    SELECT
        COALESCE(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
            'ordinal', bounded.ordinal,
            'section_title', bounded.section_title,
            'content', bounded.content
        ) ORDER BY bounded.ordinal), '[]'::jsonb),
        (SELECT pg_catalog.count(*) > p_limit FROM page),
        (SELECT pg_catalog.max(ordinal) FROM bounded)
    INTO v_chunks, v_has_more, v_next_cursor
    FROM bounded;

    RETURN pg_catalog.jsonb_build_object(
        'found', true,
        'record', v_record,
        'chunks', v_chunks,
        'has_indexed_chunks', v_has_indexed_chunks,
        'has_more', v_has_more,
        'next_cursor', CASE WHEN v_has_more THEN v_next_cursor END,
        'complete', NOT v_has_more
    );
END;
$$;

REVOKE ALL ON FUNCTION beta.get_knowledge_record_v1(bigint, integer, integer) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION beta.get_knowledge_record_v1(bigint, integer, integer) TO service_role;

COMMIT;
