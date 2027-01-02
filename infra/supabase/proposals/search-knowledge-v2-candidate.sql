-- Proposta experimental. AplicaÃ§Ã£o remota exige decisÃ£o explÃ­cita e revisÃ£o do plano.
BEGIN;

CREATE OR REPLACE FUNCTION beta.search_knowledge_v2(
    p_query text,
    p_source_id integer DEFAULT NULL,
    p_record_type text DEFAULT NULL,
    p_created_from timestamptz DEFAULT NULL,
    p_created_to timestamptz DEFAULT NULL,
    p_limit integer DEFAULT 5,
    p_offset integer DEFAULT 0
)
RETURNS TABLE (
    record_id text,
    external_id text,
    protocol text,
    record_type text,
    title text,
    source_id text,
    source_name text,
    source_created_at timestamptz,
    source_updated_at timestamptz,
    imported_at timestamptz,
    section_title text,
    chunk_ordinal integer,
    excerpt text,
    relevance real
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
    v_terms text[];
    v_query_text text;
    v_query tsquery;
    v_term_count integer;
BEGIN
    IF p_query IS NULL OR length(btrim(p_query)) < 3 OR length(p_query) > 500
       OR (p_source_id IS NOT NULL AND p_source_id < 1)
       OR (p_record_type IS NOT NULL AND (length(btrim(p_record_type)) NOT BETWEEN 1 AND 80))
       OR (p_created_from IS NOT NULL AND p_created_to IS NOT NULL AND p_created_from > p_created_to)
       OR p_limit IS NULL OR p_limit < 1 OR p_limit > 11
       OR p_offset IS NULL OR p_offset < 0 OR p_offset > 100 THEN
        RAISE EXCEPTION 'invalid knowledge search request' USING ERRCODE = '22023';
    END IF;

    SELECT array_agg(term ORDER BY first_position)
    INTO v_terms
    FROM (
        SELECT term, min(position) AS first_position
        FROM (
            SELECT pg_catalog.lower(word) AS term, position
            FROM pg_catalog.regexp_split_to_table(pg_catalog.btrim(p_query), '[^[:alnum:]]+')
                 WITH ORDINALITY AS split(word, position)
            WHERE pg_catalog.char_length(word) BETWEEN 3 AND 40
              AND pg_catalog.lower(word) NOT IN (
                  'com', 'uma', 'que', 'para', 'dos', 'das', 'por', 'sem', 'mais',
                  'the', 'and', 'for', 'from', 'this', 'that'
              )
        ) AS words
        GROUP BY term
        ORDER BY first_position
        LIMIT 20
    ) AS terms;

    IF v_terms IS NULL OR pg_catalog.cardinality(v_terms) = 0 THEN RETURN; END IF;
    v_term_count := pg_catalog.cardinality(v_terms);
    SELECT pg_catalog.string_agg(pg_catalog.quote_literal(term) || ':*', ' | ' ORDER BY ordinal)
    INTO v_query_text
    FROM pg_catalog.unnest(v_terms) WITH ORDINALITY AS query_term(term, ordinal);
    v_query := pg_catalog.to_tsquery('simple'::pg_catalog.regconfig, v_query_text);

    RETURN QUERY
    WITH query_terms AS MATERIALIZED (
        SELECT query_term.term,
               pg_catalog.to_tsquery('simple'::pg_catalog.regconfig,
                   pg_catalog.quote_literal(query_term.term) || ':*') AS term_query
        FROM pg_catalog.unnest(v_terms) AS query_term(term)
    ), title_vectors AS MATERIALIZED (
        SELECT sr.id, pg_catalog.to_tsvector('simple'::pg_catalog.regconfig, sr.title) AS search_vector
        FROM beta.source_record AS sr
        JOIN beta.source_system AS ss ON ss.id = sr.source_system_id
        WHERE sr.deleted_at IS NULL
          AND sr.classification IN ('internal', 'shareable') AND ss.active
          AND (p_source_id IS NULL OR sr.source_system_id = p_source_id)
          AND (p_record_type IS NULL OR sr.record_type = btrim(p_record_type))
          AND (p_created_from IS NULL OR sr.source_created_at >= p_created_from)
          AND (p_created_to IS NULL OR sr.source_created_at <= p_created_to)
    ), title_scores AS MATERIALIZED (
        SELECT tv.id, tv.search_vector,
          CASE WHEN tv.search_vector @@ v_query THEN
            (SELECT (pg_catalog.count(*) FILTER (WHERE query_terms.term_query @@ tv.search_vector))::real / v_term_count::real FROM query_terms)
          ELSE 0::real END AS coverage,
          CASE WHEN tv.search_vector @@ v_query THEN pg_catalog.ts_rank_cd(tv.search_vector, v_query, 32)
          ELSE 0::real END AS title_rank
        FROM title_vectors AS tv
    ), candidates AS (
        SELECT
            sr.id::text AS candidate_record_id,
            sr.external_id AS candidate_external_id,
            CASE WHEN lower(ss.name) = 'movidesk' THEN NULLIF(sr.attributes ->> 'protocol', '') END AS candidate_protocol,
            pg_catalog.left(sr.record_type, 80) AS candidate_record_type,
            pg_catalog.left(sr.title, 500) AS candidate_title,
            sr.source_system_id::text AS candidate_source_id,
            pg_catalog.left(ss.name, 120) AS candidate_source_name,
            sr.source_created_at AS candidate_created_at,
            sr.source_updated_at AS candidate_updated_at,
            sr.imported_at AS candidate_imported_at,
            rc.section_title AS candidate_section_title,
            rc.ordinal AS candidate_chunk_ordinal,
            pg_catalog.left(rc.content, 1600) AS candidate_excerpt,
            CASE
                WHEN sr.external_id = pg_catalog.btrim(p_query)
                  OR (lower(ss.name) = 'movidesk' AND sr.attributes ->> 'protocol' = pg_catalog.btrim(p_query))
                    THEN 1.0::real
                ELSE (
                    0.70::real * (
                        SELECT (pg_catalog.count(*) FILTER (WHERE query_terms.term_query @@ rc.search_vector))::real / v_term_count::real
                        FROM query_terms
                    )
                    + 0.20::real * title_doc.coverage
                    + 0.10::real * (
                        greatest(
                            pg_catalog.ts_rank_cd(rc.search_vector, v_query, 32),
                            title_doc.title_rank
                        ) / (1.0::real + greatest(
                            pg_catalog.ts_rank_cd(rc.search_vector, v_query, 32),
                            title_doc.title_rank
                        ))
                    )
                )::real
            END AS candidate_relevance,
            sr.id AS internal_record_id
        FROM beta.record_chunk AS rc
        JOIN beta.source_record AS sr ON sr.id = rc.source_record_id
        JOIN beta.source_system AS ss ON ss.id = sr.source_system_id
        JOIN title_scores AS title_doc ON title_doc.id = sr.id
        WHERE sr.deleted_at IS NULL
          AND sr.classification IN ('internal', 'shareable')
          AND ss.active
          AND (p_source_id IS NULL OR sr.source_system_id = p_source_id)
          AND (p_record_type IS NULL OR sr.record_type = btrim(p_record_type))
          AND (p_created_from IS NULL OR sr.source_created_at >= p_created_from)
          AND (p_created_to IS NULL OR sr.source_created_at <= p_created_to)
          AND (
              rc.search_vector @@ v_query
              OR title_doc.search_vector @@ v_query
              OR sr.external_id = pg_catalog.btrim(p_query)
              OR (lower(ss.name) = 'movidesk' AND sr.attributes ->> 'protocol' = pg_catalog.btrim(p_query))
          )
    ), ranked AS (
        SELECT candidates.*,
               pg_catalog.row_number() OVER (
                   PARTITION BY internal_record_id
                   ORDER BY candidate_relevance DESC, candidate_chunk_ordinal ASC
               ) AS record_rank
        FROM candidates
    )
    SELECT candidate_record_id, candidate_external_id, candidate_protocol, candidate_record_type,
           candidate_title, candidate_source_id, candidate_source_name, candidate_created_at,
           candidate_updated_at, candidate_imported_at, candidate_section_title,
           candidate_chunk_ordinal, candidate_excerpt, candidate_relevance
    FROM ranked
    WHERE record_rank = 1
    ORDER BY candidate_relevance DESC,
             candidate_updated_at DESC NULLS LAST,
             candidate_imported_at DESC,
             candidate_chunk_ordinal ASC,
             candidate_record_id ASC
    LIMIT p_limit OFFSET p_offset;
END;
$$;

REVOKE ALL ON FUNCTION beta.search_knowledge_v2(text, integer, text, timestamptz, timestamptz, integer, integer) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION beta.search_knowledge_v2(text, integer, text, timestamptz, timestamptz, integer, integer) TO service_role;
COMMIT;
