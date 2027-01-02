-- Bounded logical text samples. No business data is returned.
BEGIN;
CREATE FUNCTION beta.get_admin_database_usage_v2()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $$
  WITH sources(code) AS (VALUES ('movidesk'::text), ('clickup'::text)),
  resolved AS (
    SELECT s.code, count(ss.id) AS matches, min(ss.id) AS id
    FROM sources s LEFT JOIN beta.source_system ss ON lower(ss.code) = s.code
    GROUP BY s.code
  ),
  candidates AS MATERIALIZED (
    SELECT s.code, r.id, r.external_id
    FROM resolved s CROSS JOIN LATERAL (
      SELECT sr.id, sr.external_id FROM beta.source_record sr
      WHERE sr.source_system_id = s.id AND s.matches = 1
      ORDER BY sr.external_id LIMIT 51
    ) r
  ),
  ranked AS (
    SELECT *, row_number() OVER (PARTITION BY code ORDER BY external_id) AS rn
    FROM candidates
  ),
  chunk_samples AS MATERIALIZED (
    SELECT r.code, r.id, c.content_bytes, c.ordinal
    FROM ranked r CROSS JOIN LATERAL (
      SELECT rc.ordinal, octet_length(rc.content) AS content_bytes
      FROM beta.record_chunk rc WHERE rc.source_record_id = r.id
      ORDER BY rc.ordinal LIMIT 101
    ) c WHERE r.rn <= 50
  ),
  ranked_chunks AS (
    SELECT *, row_number() OVER (PARTITION BY code, id ORDER BY ordinal) AS rn
    FROM chunk_samples
  ),
  results AS (
    SELECT s.code, CASE WHEN s.matches = 1 THEN jsonb_build_object(
      'records_sampled', (SELECT count(*) FROM ranked r WHERE r.code = s.code AND r.rn <= 50),
      'chunks_sampled', (SELECT count(*) FROM ranked_chunks c WHERE c.code = s.code AND c.rn <= 100),
      'text_bytes_sampled', coalesce((SELECT sum(content_bytes) FROM ranked_chunks c WHERE c.code = s.code AND c.rn <= 100), 0),
      'complete', NOT EXISTS (SELECT 1 FROM ranked r WHERE r.code = s.code AND r.rn > 50)
        AND NOT EXISTS (SELECT 1 FROM ranked_chunks c WHERE c.code = s.code AND c.rn > 100)
    ) ELSE NULL END AS sample FROM resolved s
  )
  SELECT beta.get_admin_database_usage_v1() || jsonb_build_object(
    'source_samples', (SELECT jsonb_object_agg(code, sample) FROM results)
  );
$$;
REVOKE ALL ON FUNCTION beta.get_admin_database_usage_v2() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION beta.get_admin_database_usage_v2() TO service_role;
COMMIT;
