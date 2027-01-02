import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

const root = fileURLToPath(new URL("../../", import.meta.url));
const readMigration = name => readFileSync(resolve(root, "infra/supabase/migrations", name), "utf8").replace(/\r\n/g, "\n");
const schema = readMigration("20261020120000_initial_knowledge_schema.sql");
const protocol = readMigration("20261022120000_add_movidesk_protocol_search.sql");
const migration = readMigration("20261215140000_search_knowledge_v2.sql");
const args = process.argv.slice(2);
if (args.some(arg => !["--compare", "--low-memory"].includes(arg)) || new Set(args).size !== args.length) {
  throw new Error("Usage: node knowledge-search-performance.mjs [--compare] [--low-memory]");
}
const candidate = args.includes("--compare") ? readMigration("../proposals/search-knowledge-v2-candidate.sql") : null;

function between(text, start, end) {
  const a = text.indexOf(start);
  const b = text.indexOf(end, a);
  if (a < 0 || b < 0) throw new Error("Migration layout changed: " + start);
  return text.slice(a, b);
}

const candidateFunction = candidate === null ? null : (() => {
  const start = candidate.indexOf("CREATE OR REPLACE FUNCTION beta.search_knowledge_v2(");
  const end = candidate.indexOf("$$;", start);
  if (start < 0 || end < start) throw new Error("Unexpected candidate function layout.");
  return candidate.slice(start, end + 3)
    .replace("CREATE OR REPLACE FUNCTION beta.search_knowledge_v2(", "CREATE FUNCTION pg_temp.search_knowledge_candidate(")
    .replaceAll("beta.", "pg_temp.");
})();

const tables = between(schema, "CREATE TABLE beta.source_system", "ALTER TABLE beta.source_system")
  .replaceAll("CREATE TABLE beta.", "CREATE TEMP TABLE pg_temp.")
  .replaceAll("beta.", "pg_temp.");
const protocolIndex = between(protocol, "CREATE INDEX IF NOT EXISTS source_record_movidesk_protocol_idx", "-- PostgreSQL does not allow")
  .replaceAll("beta.", "pg_temp.");
const baseline = between(migration, "CREATE FUNCTION beta.search_knowledge_v2(", "\nREVOKE ALL")
  .replaceAll("beta.", "pg_temp.").trim();

function instrument(definition, name) {
  const split = definition.indexOf("    RETURN QUERY\n");
  const end = definition.lastIndexOf(";\nEND;");
  if (split < 0 || end < split) throw new Error("Unexpected function body.");
  let head = definition.slice(0, split);
  head = head.replace(/CREATE FUNCTION pg_temp\.[a-z_0-9]+\(/, "CREATE FUNCTION pg_temp." + name + "(")
    .replace(/RETURNS TABLE \([\s\S]*?\)\nLANGUAGE plpgsql/, "RETURNS jsonb\nLANGUAGE plpgsql")
    .replace("\nSTABLE\n", "\nVOLATILE\n")
    .replace(/\nBEGIN\n/, "\n    v_plan jsonb;\nBEGIN\n")
    .replace("THEN RETURN; END IF;", "THEN RETURN NULL; END IF;");
  let query = definition.slice(split + "    RETURN QUERY\n".length, end);
  const names = ["p_query", "p_source_id", "p_record_type", "p_created_from", "p_created_to", "p_limit", "p_offset", "v_terms", "v_query", "v_term_count"];
  query = query.replace(new RegExp("\\b(" + names.join("|") + ")\\b", "g"), key => "$" + (names.indexOf(key) + 1));
  return head + "    EXECUTE $benchplan$ EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) " + query
    + " $benchplan$ INTO v_plan USING p_query, p_source_id, p_record_type, p_created_from, p_created_to, p_limit, p_offset, v_terms, v_query, v_term_count;\n"
    + "    RETURN v_plan;\nEND;\n$$;";
}

const fixture = `
INSERT INTO pg_temp.source_system (code, name) VALUES ('synthetic-movidesk', 'Movidesk'), ('synthetic-docs', 'Documentos');
INSERT INTO pg_temp.source_record
  (source_system_id, external_id, record_type, title, classification, source_created_at, source_updated_at, imported_at, attributes, deleted_at)
SELECT s.id, CASE WHEN n IN (12, 13) THEN '20260101000000011' WHEN n = 16 THEN 'collision-nonnumeric' WHEN n = 25 THEN '88888888888888888' ELSE 'synthetic-' || n END, 'ticket',
       CASE WHEN n = 17 THEN 'título acentuado titleonlybenchmark'
            WHEN n = 19 THEN 'restrictedonlybenchmark'
            WHEN n = 20 THEN 'deletedonlybenchmark'
            WHEN n = 26 THEN 'sourceonlybenchmark'
            WHEN n % 17 = 0 THEN 'Relatório integração de máquina ' || n
            WHEN n % 5 = 0 THEN 'Máquina offline no painel ' || n
            WHEN n % 3 = 0 THEN 'Falha de comunicação e estoque ' || n
            ELSE 'Atendimento técnico equipamento ' || n END,
       CASE WHEN n = 19 THEN 'restricted' WHEN n = 21 THEN 'confidential' WHEN n % 23 = 0 THEN 'shareable' ELSE 'internal' END,
       '2026-01-01'::timestamptz + n * interval '1 hour',
       '2026-01-02'::timestamptz + n * interval '1 hour',
       '2026-12-28'::timestamptz,
       jsonb_build_object('protocol', CASE WHEN n IN (11, 14, 19, 20, 21) THEN '20260101000000011' WHEN n = 17 THEN 'collision-nonnumeric' WHEN n = 25 THEN '88888888888888888' ELSE '20260101' || lpad(n::text, 9, '0') END),
       CASE WHEN n = 20 THEN '2026-02-01'::timestamptz ELSE NULL END
FROM generate_series(1, 6159) n JOIN pg_temp.source_system s
  ON s.code = CASE WHEN n % 13 = 0 THEN 'synthetic-docs' ELSE 'synthetic-movidesk' END;
INSERT INTO pg_temp.record_chunk (source_record_id, ordinal, section_title, content)
SELECT r.id, n, CASE WHEN n = 0 THEN 'Descrição' ELSE 'Interação ' || n END,
       CASE WHEN r.external_id = 'synthetic-15' THEN '20260101000000011 atendimento lexical. '
            WHEN (r.id + n) % 11 = 0 THEN 'Relatório integração apresentou divergência na exportação de dados. '
            WHEN (r.id + n) % 5 = 0 THEN 'Máquina offline no painel durante a verificação de comunicação. '
            WHEN (r.id + n) % 3 = 0 THEN 'Estoque e retirada registrados durante o atendimento técnico. '
            ELSE 'Equipamento em atendimento com verificação de rede e configuração. ' END
       || repeat('Procedimento sintético de teste e confirmação operacional. ', 3)
       || ' Registro ' || r.id || ' trecho ' || n
FROM pg_temp.source_record r
CROSS JOIN LATERAL generate_series(0, CASE WHEN r.id <= 4783 THEN 6 ELSE 5 END) n;
ANALYZE pg_temp.source_system;
ANALYZE pg_temp.source_record;
ANALYZE pg_temp.record_chunk;
DO $counts$
BEGIN
  IF (SELECT count(*) FROM pg_temp.source_record) <> 6159
     OR (SELECT count(*) FROM pg_temp.record_chunk) <> 41737 THEN
    RAISE EXCEPTION 'Unexpected synthetic corpus size';
  END IF;
END;
$counts$;
`;
const summary = `
CREATE FUNCTION pg_temp.bench_plan_summary(p_plan jsonb) RETURNS jsonb
LANGUAGE sql AS $summary$
WITH RECURSIVE nodes AS (
  SELECT p_plan->0->'Plan' AS node
  UNION ALL
  SELECT child FROM nodes CROSS JOIN LATERAL jsonb_array_elements(coalesce(node->'Plans', '[]'::jsonb)) child
)
SELECT jsonb_build_object(
  'planning_ms', p_plan->0->'Planning Time',
  'execution_ms', p_plan->0->'Execution Time',
  'nodes', (SELECT jsonb_agg(jsonb_build_object(
      'type', node->'Node Type', 'relation', node->'Relation Name', 'index', node->'Index Name',
      'rows', node->'Actual Rows', 'loops', node->'Actual Loops',
      'total_cost', node->'Total Cost', 'actual_total_ms', node->'Actual Total Time',
      'local_reads', node->'Local Read Blocks', 'temp_writes', node->'Temp Written Blocks',
      'shared_hits', node->'Shared Hit Blocks', 'local_hits', node->'Local Hit Blocks',
      'temp_reads', node->'Temp Read Blocks')) FROM nodes)
);
$summary$;
`;
const parity = candidate ? `
DO $parity$
DECLARE c record; a jsonb; b jsonb;
BEGIN
  FOR c IN SELECT * FROM (VALUES
    ('page', 'máquina offline', 1, NULL::text, NULL::timestamptz, NULL::timestamptz, 2, 2, 2),
    ('type-date', 'relatório integração', 1, 'ticket', '2026-01-01'::timestamptz, '2026-01-03'::timestamptz, 3, 0, 3),
    ('negative', 'zzqnonexistentzzq', NULL, NULL, NULL, NULL, 3, 0, 0),
    ('twenty-no-match', 'zzterm01 zzterm02 zzterm03 zzterm04 zzterm05 zzterm06 zzterm07 zzterm08 zzterm09 zzterm10 zzterm11 zzterm12 zzterm13 zzterm14 zzterm15 zzterm16 zzterm17 zzterm18 zzterm19 zzterm20', NULL, NULL, NULL, NULL, 3, 0, 0),
    ('twenty-partial', 'titleonlybenchmark zzterm01 zzterm02 zzterm03 zzterm04 zzterm05 zzterm06 zzterm07 zzterm08 zzterm09 zzterm10 zzterm11 zzterm12 zzterm13 zzterm14 zzterm15 zzterm16 zzterm17 zzterm18 zzterm19', 1, NULL, NULL, NULL, 3, 0, 1),
    ('accented-title', 'acentuado titleonlybench', 1, NULL, NULL, NULL, 3, 0, 1),
    ('overlap-title', 'titleonlybench titleonlybenchmark', 1, NULL, NULL, NULL, 3, 0, 1),
    ('title-only', 'titleonlybenchmark', 1, NULL, NULL, NULL, 3, 0, 1),
    ('source-match', 'sourceonlybenchmark', 2, NULL, NULL, NULL, 3, 0, 1),
    ('source-excluded', 'sourceonlybenchmark', 1, NULL, NULL, NULL, 3, 0, 0),
    ('restricted', 'restrictedonlybenchmark', 1, NULL, NULL, NULL, 3, 0, 0),
    ('deleted', 'deletedonlybenchmark', 1, NULL, NULL, NULL, 3, 0, 0),
    ('external', 'synthetic-11', 1, NULL, NULL, NULL, 3, 0, 1),
    ('protocol', '20260101000000011', 1, NULL, NULL, NULL, 3, 0, 3),
    ('numeric-collision-and-lexical', '20260101000000011', 1, NULL, NULL, NULL, 10, 0, 4),
    ('numeric-offset', '20260101000000011', 1, NULL, NULL, NULL, 3, 3, 1),
    ('numeric-exact-page', '20260101000000011', 1, NULL, NULL, NULL, 1, 1, 1),
    ('numeric-exact-limit', '20260101000000011', 1, NULL, NULL, NULL, 2, 0, 2),
    ('same-record-exact-fields', '88888888888888888', 1, NULL, NULL, NULL, 1, 0, 1),
    ('numeric-all-sources', '20260101000000011', NULL, NULL, NULL, NULL, 10, 0, 5),
    ('numeric-source-two', '20260101000000011', 2, NULL, NULL, NULL, 10, 0, 1),
    ('numeric-date', '20260101000000011', 1, 'ticket',
      '2026-01-01'::timestamptz + interval '12 hours', '2026-01-01'::timestamptz + interval '14 hours', 10, 0, 2),
    ('three-terms', 'máquina offline painel', 1, NULL, NULL, NULL, 3, 0, 3),
    ('overlapping-prefixes', 'proce procedimento', 1, NULL, NULL, NULL, 3, 0, 3),
    ('deduplicated-terms', 'máquina máquina offline', 1, NULL, NULL, NULL, 3, 0, 3),
    ('nonnumeric-collision', 'collision-nonnumeric', 1, NULL, NULL, NULL, 10, 0, 2)
  ) v(name,q,source_id,kind,from_date,to_date,lim,off,expected_count) LOOP
    SELECT coalesce(jsonb_agg(to_jsonb(x) - 'ordinality' ORDER BY x.ordinality), '[]'::jsonb) INTO a
      FROM pg_temp.search_knowledge_v2(c.q,c.source_id,c.kind,c.from_date,c.to_date,c.lim,c.off) WITH ORDINALITY x;
    SELECT coalesce(jsonb_agg(to_jsonb(x) - 'ordinality' ORDER BY x.ordinality), '[]'::jsonb) INTO b
      FROM pg_temp.search_knowledge_candidate(c.q,c.source_id,c.kind,c.from_date,c.to_date,c.lim,c.off) WITH ORDINALITY x;
    IF jsonb_array_length(a) <> c.expected_count THEN
      RAISE EXCEPTION 'Unexpected baseline count for %: %', c.name, jsonb_array_length(a);
    END IF;
    IF a IS DISTINCT FROM b THEN RAISE EXCEPTION 'Ordered result mismatch: %', c.name; END IF;
  END LOOP;
END;
$parity$;
` : "";
const variants = candidate ? ["baseline", "candidate"] : ["baseline"];
const bench = "\nCREATE TEMP TABLE bench_results (case_name text, variant text, repetition integer, elapsed_ms numeric, result_count integer, plan jsonb) ON COMMIT DROP;\n"
  + "DO $bench$\nDECLARE c record; variant text; i integer; started timestamptz; result jsonb; baseline_result jsonb; plan jsonb; elapsed numeric;\nBEGIN\n"
  + "FOR c IN SELECT * FROM (VALUES ('filtered', 'relatório integração', 1, 3), ('broad', 'máquina offline', NULL::integer, 6), ('exact', '20260101000000011', 1, 6), ('selective-prefix', 'proce sint', 2, 3), ('broad-prefix', 'proce sint', NULL::integer, 3), ('twenty-no-match', 'zzterm01 zzterm02 zzterm03 zzterm04 zzterm05 zzterm06 zzterm07 zzterm08 zzterm09 zzterm10 zzterm11 zzterm12 zzterm13 zzterm14 zzterm15 zzterm16 zzterm17 zzterm18 zzterm19 zzterm20', NULL::integer, 3)) v(name, q, source_id, lim) LOOP\n"
  + "FOR variant IN SELECT unnest(ARRAY[" + variants.map(x => "'" + x + "'").join(",") + "]) LOOP\n"
  + "FOR i IN 1..2 LOOP\n"
  + "started := clock_timestamp();\n"
  + "IF variant = 'baseline' THEN\n"
  + "SELECT coalesce(jsonb_agg(to_jsonb(x) - 'ordinality' ORDER BY x.ordinality), '[]'::jsonb) INTO result FROM pg_temp.search_knowledge_v2(c.q, c.source_id, NULL, NULL, NULL, c.lim, 0) WITH ORDINALITY x;\n"
  + (candidate ? "ELSE\nSELECT coalesce(jsonb_agg(to_jsonb(x) - 'ordinality' ORDER BY x.ordinality), '[]'::jsonb) INTO result FROM pg_temp.search_knowledge_candidate(c.q, c.source_id, NULL, NULL, NULL, c.lim, 0) WITH ORDINALITY x;\n" : "")
  + "END IF;\n"
  + "elapsed := extract(epoch FROM clock_timestamp() - started) * 1000;\n"
  + "IF variant = 'baseline' THEN baseline_result := result; ELSE IF result IS DISTINCT FROM baseline_result THEN RAISE EXCEPTION 'Ordered result mismatch: %', c.name; END IF; END IF;\n"
  + "IF i = 1 THEN\nIF variant = 'baseline' THEN plan := pg_temp.bench_baseline_plan(c.q, c.source_id, NULL, NULL, NULL, c.lim, 0);\n"
  + (candidate ? "ELSE plan := pg_temp.bench_candidate_plan(c.q, c.source_id, NULL, NULL, NULL, c.lim, 0);\n" : "")
  + "END IF;\nELSE plan := NULL; END IF;\n"
  + "INSERT INTO pg_temp.bench_results VALUES (c.name, variant, i, round(elapsed, 2), jsonb_array_length(result), CASE WHEN plan IS NULL THEN NULL ELSE pg_temp.bench_plan_summary(plan) END);\n"
  + "END LOOP;\nEND LOOP;\nEND LOOP;\nEND;\n$bench$;\n"
  + "SELECT case_name, variant, repetition, elapsed_ms, result_count, plan FROM pg_temp.bench_results ORDER BY case_name, variant, repetition;\n";

process.stdout.write("\\set ON_ERROR_STOP on\nBEGIN;\nSET LOCAL statement_timeout = '600s';\n"
  + "SET LOCAL work_mem = '" + (args.includes("--low-memory") ? "64kB" : "64MB") + "';\n"
  + tables + "\n" + protocolIndex + "\n" + baseline + "\n"
  + instrument(baseline, "bench_baseline_plan") + "\n"
  + (candidateFunction ? candidateFunction + "\n" + instrument(candidateFunction, "bench_candidate_plan") + "\n" : "")
  + fixture + summary + parity + bench + "ROLLBACK;\n");
