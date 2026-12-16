-- Report whether an explicit Movidesk import created, changed, or confirmed a record.
-- Repeated identical imports preserve the indexed chunks; stale source revisions fail closed.
BEGIN;

ALTER TABLE beta.knowledge_ingest_audit
    ADD COLUMN outcome text,
    ADD CONSTRAINT knowledge_ingest_audit_outcome_check
        CHECK (outcome IS NULL OR outcome IN ('created', 'updated', 'unchanged'));

CREATE OR REPLACE FUNCTION beta.upsert_movidesk_knowledge_record(
    p_external_id text,
    p_title text,
    p_status text,
    p_source_created_at timestamp with time zone,
    p_source_updated_at timestamp with time zone,
    p_content_hash text,
    p_attributes jsonb,
    p_chunks jsonb,
    p_actor_email text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
    v_source_count integer;
    v_source_system_id smallint;
    v_record_id bigint;
    v_existing_hash text;
    v_existing_deleted_at timestamp with time zone;
    v_existing_source_updated_at timestamp with time zone;
    v_outcome text;
    v_payload_match boolean;
    v_chunk_count integer := 0;
    v_seen_ordinals integer[] := ARRAY[]::integer[];
    v_chunk jsonb;
    v_ordinal integer;
    v_section_title text;
    v_content text;
BEGIN
    IF p_external_id IS NULL OR p_external_id !~ '^[0-9]{1,30}$'
       OR p_title IS NULL OR length(btrim(p_title)) = 0 OR length(p_title) > 500
       OR p_content_hash IS NULL OR p_content_hash !~ '^[a-f0-9]{64}$'
       OR p_actor_email IS NULL OR p_actor_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
       OR p_attributes IS NULL OR jsonb_typeof(p_attributes) <> 'object'
       OR p_chunks IS NULL OR jsonb_typeof(p_chunks) <> 'array'
       OR jsonb_array_length(p_chunks) < 1 OR jsonb_array_length(p_chunks) > 250 THEN
        RAISE EXCEPTION 'invalid knowledge import payload' USING ERRCODE = '22023';
    END IF;

    SELECT count(*)::integer, min(id) INTO v_source_count, v_source_system_id
    FROM beta.source_system WHERE lower(code) = 'movidesk' AND active;
    IF v_source_count = 0 THEN
        SELECT count(*)::integer, min(id) INTO v_source_count, v_source_system_id
        FROM beta.source_system WHERE lower(name) = 'movidesk' AND active;
    END IF;
    IF v_source_count <> 1 OR v_source_system_id IS NULL THEN
        RAISE EXCEPTION 'Movidesk source system is missing or ambiguous' USING ERRCODE = '22023';
    END IF;

    -- Validate the whole request before changing the source row, including unchanged reimports.
    FOR v_chunk IN SELECT value FROM jsonb_array_elements(p_chunks) AS chunk(value) LOOP
        IF jsonb_typeof(v_chunk) <> 'object'
           OR jsonb_typeof(v_chunk->'ordinal') <> 'number'
           OR jsonb_typeof(v_chunk->'section_title') <> 'string'
           OR jsonb_typeof(v_chunk->'content') <> 'string' THEN
            RAISE EXCEPTION 'invalid knowledge chunk' USING ERRCODE = '22023';
        END IF;
        v_ordinal := (v_chunk->>'ordinal')::integer;
        v_section_title := btrim(v_chunk->>'section_title');
        v_content := btrim(v_chunk->>'content');
        IF v_ordinal < 0 OR length(v_section_title) = 0 OR length(v_section_title) > 120
           OR length(v_content) = 0 OR length(v_content) > 1500
           OR v_ordinal = ANY(v_seen_ordinals) THEN
            RAISE EXCEPTION 'knowledge chunk is outside allowed limits or repeats an ordinal' USING ERRCODE = '22023';
        END IF;
        v_seen_ordinals := pg_catalog.array_append(v_seen_ordinals, v_ordinal);
        v_chunk_count := v_chunk_count + 1;
    END LOOP;

    -- DO NOTHING plus a row lock handles concurrent first imports without relying on system columns.
    INSERT INTO beta.source_record (
        source_system_id, external_id, record_type, title, status,
        classification, source_created_at, source_updated_at, imported_at,
        content_hash, attributes, deleted_at
    ) VALUES (
        v_source_system_id, p_external_id, 'ticket', btrim(p_title), p_status,
        'internal', p_source_created_at, p_source_updated_at, now(),
        p_content_hash, p_attributes, NULL
    )
    ON CONFLICT (source_system_id, external_id) DO NOTHING
    RETURNING id INTO v_record_id;

    IF v_record_id IS NOT NULL THEN
        v_outcome := 'created';
    ELSE
        SELECT id, content_hash, deleted_at, source_updated_at
        INTO v_record_id, v_existing_hash, v_existing_deleted_at, v_existing_source_updated_at
        FROM beta.source_record
        WHERE source_system_id = v_source_system_id AND external_id = p_external_id
        FOR UPDATE;

        IF v_record_id IS NULL THEN
            RAISE EXCEPTION 'knowledge record disappeared during import' USING ERRCODE = '40001';
        END IF;
        IF p_source_updated_at IS NOT NULL AND v_existing_source_updated_at IS NOT NULL
           AND p_source_updated_at < v_existing_source_updated_at THEN
            RAISE EXCEPTION 'stale Movidesk ticket revision' USING ERRCODE = '40001';
        END IF;

        SELECT pg_catalog.count(*) = v_chunk_count
                   AND EXISTS (
                       SELECT 1 FROM beta.source_record AS source_record
                       WHERE source_record.id = v_record_id
                         AND source_record.record_type = 'ticket'
                         AND source_record.title = btrim(p_title)
                         AND source_record.status IS NOT DISTINCT FROM p_status
                         AND source_record.classification = 'internal'
                         AND source_record.source_created_at IS NOT DISTINCT FROM COALESCE(p_source_created_at, source_record.source_created_at)
                         AND source_record.source_updated_at IS NOT DISTINCT FROM COALESCE(p_source_updated_at, source_record.source_updated_at)
                         AND source_record.attributes = p_attributes
                         AND source_record.deleted_at IS NULL
                   )
                   AND NOT EXISTS (
                       SELECT 1
                       FROM pg_catalog.jsonb_array_elements(p_chunks) AS input(value)
                       LEFT JOIN beta.record_chunk AS stored
                         ON stored.source_record_id = v_record_id
                        AND stored.ordinal = (input.value->>'ordinal')::integer
                       WHERE stored.id IS NULL
                          OR stored.section_title <> btrim(input.value->>'section_title')
                          OR stored.content <> btrim(input.value->>'content')
                   )
        INTO v_payload_match
        FROM beta.record_chunk AS stored
        WHERE stored.source_record_id = v_record_id;

        IF v_existing_deleted_at IS NULL AND v_existing_hash = p_content_hash AND v_payload_match THEN
            -- Record the latest successful check while avoiding any chunk delete/insert.
            UPDATE beta.source_record SET imported_at = now() WHERE id = v_record_id;
            v_outcome := 'unchanged';
        ELSE
            UPDATE beta.source_record SET
                record_type = 'ticket',
                title = btrim(p_title),
                status = p_status,
                classification = 'internal',
                source_created_at = COALESCE(p_source_created_at, source_created_at),
                source_updated_at = COALESCE(p_source_updated_at, source_updated_at),
                imported_at = now(),
                content_hash = p_content_hash,
                attributes = p_attributes,
                deleted_at = NULL
            WHERE id = v_record_id;
            DELETE FROM beta.record_chunk WHERE source_record_id = v_record_id;
            v_outcome := 'updated';
        END IF;
    END IF;

    IF v_outcome <> 'unchanged' THEN
        FOR v_chunk IN SELECT value FROM jsonb_array_elements(p_chunks) AS chunk(value) LOOP
            v_ordinal := (v_chunk->>'ordinal')::integer;
            v_section_title := btrim(v_chunk->>'section_title');
            v_content := btrim(v_chunk->>'content');
            INSERT INTO beta.record_chunk (source_record_id, ordinal, section_title, content)
            VALUES (v_record_id, v_ordinal, v_section_title, v_content);
        END LOOP;
    END IF;

    INSERT INTO beta.knowledge_ingest_audit (
        source_record_id, actor_email, operation, content_hash, chunk_count, outcome
    ) VALUES (
        v_record_id, lower(btrim(p_actor_email)), 'upsert', p_content_hash, v_chunk_count, v_outcome
    );

    RETURN jsonb_build_object('record_id', v_record_id::text, 'chunk_count', v_chunk_count, 'outcome', v_outcome);
END;
$$;

REVOKE ALL ON FUNCTION beta.upsert_movidesk_knowledge_record(
    text, text, text, timestamp with time zone, timestamp with time zone,
    text, jsonb, jsonb, text
) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION beta.upsert_movidesk_knowledge_record(
    text, text, text, timestamp with time zone, timestamp with time zone,
    text, jsonb, jsonb, text
) TO service_role;

COMMIT;
