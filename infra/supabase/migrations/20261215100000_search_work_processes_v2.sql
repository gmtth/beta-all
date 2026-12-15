-- Add title/summary search and bounded offset pagination without replacing the
-- currently deployed RPC. Titles and summaries are team-wide metadata and must
-- stay generic; customer-specific detail remains in client-scoped items.
BEGIN;

CREATE INDEX work_process_title_search_idx
    ON beta.work_process USING gin (
        pg_catalog.to_tsvector('simple'::pg_catalog.regconfig, title)
    )
    WHERE status = 'active';

CREATE INDEX work_process_summary_search_idx
    ON beta.work_process USING gin (
        pg_catalog.to_tsvector('simple'::pg_catalog.regconfig, summary)
    )
    WHERE status = 'active';

CREATE FUNCTION beta.search_work_processes_v2(
    p_query text,
    p_client_scope_key text,
    p_limit integer,
    p_offset integer,
    p_search_metadata boolean DEFAULT true
)
RETURNS TABLE (
    process_id uuid,
    process_title text,
    process_summary text,
    matched_in text[],
    item_id uuid,
    item_kind text,
    revision_number integer,
    content text,
    classification text,
    client_specific boolean,
    approved_at timestamp with time zone
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
    v_query_text text;
    v_query tsquery;
BEGIN
    IF p_query IS NULL OR pg_catalog.length(pg_catalog.btrim(p_query)) < 3
       OR pg_catalog.length(p_query) > 500
       OR p_limit IS NULL OR p_limit < 1 OR p_limit > 20
       OR p_offset IS NULL OR p_offset < 0 OR p_offset > 10000
       OR p_search_metadata IS NULL
       OR (p_client_scope_key IS NOT NULL AND (
           pg_catalog.length(p_client_scope_key) NOT BETWEEN 1 AND 120
           OR p_client_scope_key !~ '^[a-z0-9]+(-[a-z0-9]+)*$'
       )) THEN
        RAISE EXCEPTION 'invalid process search request' USING ERRCODE = '22023';
    END IF;

    SELECT pg_catalog.string_agg(pg_catalog.quote_literal(term) || ':*', ' | ' ORDER BY first_position)
    INTO v_query_text
    FROM (
        SELECT term, min(position) AS first_position
        FROM (
            SELECT pg_catalog.lower(word) AS term, position
            FROM pg_catalog.regexp_split_to_table(pg_catalog.btrim(p_query), '[^[:alnum:]]+')
                 WITH ORDINALITY AS split(word, position)
            WHERE pg_catalog.char_length(word) BETWEEN 3 AND 40
        ) AS words
        GROUP BY term
        ORDER BY first_position
        LIMIT 20
    ) AS terms;

    IF v_query_text IS NULL THEN
        RETURN;
    END IF;
    v_query := pg_catalog.to_tsquery('simple'::pg_catalog.regconfig, v_query_text);

    RETURN QUERY
    WITH candidates AS (
        SELECT process.id AS process_id,
               process.title,
               process.summary,
               process.updated_at,
               item.id AS item_id,
               item.item_kind,
               revision.revision_number,
               revision.content,
               revision.classification,
               revision.client_scope_key,
               revision.approved_at,
               revision.search_vector @@ v_query AS content_match,
               p_search_metadata
                 AND pg_catalog.to_tsvector('simple'::pg_catalog.regconfig, process.title) @@ v_query AS title_match,
               p_search_metadata
                 AND pg_catalog.to_tsvector('simple'::pg_catalog.regconfig, process.summary) @@ v_query AS summary_match,
               pg_catalog.ts_rank_cd(revision.search_vector, v_query) AS content_rank,
               pg_catalog.ts_rank_cd(
                   pg_catalog.to_tsvector('simple'::pg_catalog.regconfig, process.title), v_query
               ) AS title_rank,
               pg_catalog.ts_rank_cd(
                   pg_catalog.to_tsvector('simple'::pg_catalog.regconfig, process.summary), v_query
               ) AS summary_rank
        FROM beta.work_process AS process
        JOIN beta.work_process_item AS item ON item.process_id = process.id
        JOIN beta.work_process_item_revision AS revision ON revision.item_id = item.id
        WHERE process.status = 'active'
          AND revision.is_current
          AND revision.status = 'active'
          AND revision.classification IN ('internal', 'shareable')
          AND (revision.client_scope_key IS NULL OR revision.client_scope_key = p_client_scope_key)
    ),
    matched AS (
        SELECT candidate.*,
               pg_catalog.greatest(
                   candidate.content_rank,
                   CASE WHEN p_search_metadata AND candidate.title_match THEN candidate.title_rank ELSE 0 END,
                   CASE WHEN p_search_metadata AND candidate.summary_match THEN candidate.summary_rank ELSE 0 END
               ) AS search_rank
        FROM candidates AS candidate
        WHERE candidate.content_match
           OR (p_search_metadata AND (candidate.title_match OR candidate.summary_match))
    )
    SELECT matched.process_id,
           matched.title,
           matched.summary,
           pg_catalog.array_remove(ARRAY[
               CASE WHEN p_search_metadata AND matched.title_match THEN 'title'::text END,
               CASE WHEN p_search_metadata AND matched.summary_match THEN 'summary'::text END,
               CASE WHEN matched.content_match THEN 'content'::text END
           ], NULL),
           matched.item_id,
           matched.item_kind,
           matched.revision_number,
           pg_catalog.left(matched.content, 4000),
           matched.classification,
           matched.client_scope_key IS NOT NULL,
           matched.approved_at
    FROM matched
    ORDER BY matched.search_rank DESC,
             matched.approved_at DESC,
             matched.updated_at DESC,
             matched.process_id ASC,
             matched.item_id ASC
    OFFSET p_offset
    LIMIT p_limit;
END;
$$;

REVOKE ALL ON FUNCTION beta.search_work_processes_v2(text, text, integer, integer, boolean)
    FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION beta.search_work_processes_v2(text, text, integer, integer, boolean)
    TO service_role;

COMMIT;
