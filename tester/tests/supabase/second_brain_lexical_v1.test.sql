-- Synthetic lexical evaluation v1. Run only in the disposable CI database.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SELECT extensions.plan(6);

CREATE TEMP TABLE lexical_v1_corpus (
  external_id text PRIMARY KEY, title text NOT NULL, body text NOT NULL,
  classification text NOT NULL
) ON COMMIT DROP;
INSERT INTO lexical_v1_corpus VALUES
 ('syn-net-01', 'Terminal sem rede após troca de placa', 'A porta do switch estava desativada. A equipe ativou a porta e confirmou a conexão.', 'internal'),
 ('syn-net-02', 'Painel mostra terminal offline', 'O monitor não atualizou o status. O terminal continuou operando durante a falha de comunicação.', 'shareable'),
 ('syn-net-03', 'Inventário de portas do switch', 'O painel lista portas do switch e números de patrimônio.', 'internal'),
 ('syn-stock-01', 'Retirada duplicada após demora', 'A confirmação atrasada gerou retirada duplicada. A chave de operação impediu reprocessamento.', 'internal'),
 ('syn-stock-02', 'Estoque indisponível no terminal', 'O sensor de estoque estava desalinhado. Após ajuste o terminal liberou itens.', 'internal'),
 ('syn-doc-01', 'Procedimento de revisão de cadastro', 'A revisão exige aprovação do responsável e registro da data.', 'shareable'),
 ('syn-secret-01', 'Terminal sem rede após troca de placa', 'Porta do switch desativada terminal sem rede troca de placa.', 'restricted');

INSERT INTO beta.source_system (code, name, active)
VALUES ('synthetic-lexical-v1', 'Synthetic lexical v1', true),
       ('synthetic-lexical-v1-other', 'Synthetic lexical v1 other', true);
INSERT INTO beta.source_record (source_system_id, external_id, record_type, title, classification)
SELECT s.id, c.external_id, 'synthetic', c.title, c.classification
FROM lexical_v1_corpus c CROSS JOIN beta.source_system s
WHERE s.code = 'synthetic-lexical-v1';
INSERT INTO beta.record_chunk (source_record_id, ordinal, section_title, content)
SELECT r.id, 0, 'Synthetic', c.body
FROM lexical_v1_corpus c JOIN beta.source_record r ON r.external_id = c.external_id
JOIN beta.source_system s ON s.id = r.source_system_id AND s.code = 'synthetic-lexical-v1';
INSERT INTO beta.source_record (source_system_id, external_id, record_type, title, classification)
SELECT id, 'syn-other-01', 'synthetic', 'Terminal sem rede após troca de placa', 'internal'
FROM beta.source_system WHERE code = 'synthetic-lexical-v1-other';
INSERT INTO beta.record_chunk (source_record_id, ordinal, section_title, content)
SELECT r.id, 0, 'Synthetic', 'Terminal sem rede troca de placa porta switch desativada'
FROM beta.source_record r JOIN beta.source_system s ON s.id = r.source_system_id
WHERE s.code = 'synthetic-lexical-v1-other';

CREATE TEMP TABLE lexical_v1_cases (
  id text PRIMARY KEY, query text NOT NULL, expected text[] NOT NULL, negative boolean NOT NULL
) ON COMMIT DROP;
INSERT INTO lexical_v1_cases VALUES
 ('net', 'terminal sem rede após troca de placa', ARRAY['syn-net-01'], false),
 ('status', 'painel mostra terminal offline comunicação', ARRAY['syn-net-02'], false),
 ('duplicate', 'retirada duplicada confirmação atrasada', ARRAY['syn-stock-01'], false),
 ('stock', 'estoque indisponível sensor desalinhado', ARRAY['syn-stock-02'], false),
 ('review', 'revisão cadastro aprovação responsável', ARRAY['syn-doc-01'], false),
 ('absent', 'quasarxyz nebulosaxyz', ARRAY[]::text[], true),
 ('ambiguous', 'painel terminal', ARRAY[]::text[], true);

CREATE TEMP TABLE lexical_v1_results ON COMMIT DROP AS
SELECT q.id AS case_id, r.external_id, r.ordinality AS rank, r.source_id, r.relevance
FROM lexical_v1_cases q
CROSS JOIN LATERAL beta.search_knowledge_v2(
  q.query, (SELECT id FROM beta.source_system WHERE code = 'synthetic-lexical-v1'),
  NULL, NULL, NULL, 5, 0
) WITH ORDINALITY AS r;

SELECT extensions.ok(NOT EXISTS (
  SELECT 1 FROM lexical_v1_results r JOIN lexical_v1_corpus c USING (external_id)
  WHERE c.classification = 'restricted'
), 'restricted records are excluded');
SELECT extensions.ok(NOT EXISTS (
  SELECT 1 FROM lexical_v1_results WHERE external_id = 'syn-other-01'
), 'source filter excludes other sources');
SELECT extensions.ok(NOT EXISTS (
  SELECT case_id FROM lexical_v1_results GROUP BY case_id HAVING count(*) > 5
), 'limit is respected');
SELECT extensions.ok(NOT EXISTS (
  SELECT case_id, external_id FROM lexical_v1_results GROUP BY case_id, external_id HAVING count(*) > 1
), 'one result per record');
SELECT extensions.is((SELECT count(*)::integer FROM lexical_v1_results WHERE case_id = 'absent'),
  0, 'unmatched negative returns no candidates');
SELECT extensions.ok(EXISTS (
  SELECT 1 FROM beta.search_knowledge_v2('syn-net-01',
    (SELECT id FROM beta.source_system WHERE code = 'synthetic-lexical-v1'))
  WHERE external_id = 'syn-net-01' AND relevance = 1
), 'exact external ID retains exact-match score');

-- Diagnostic metrics are descriptive. Ambiguous negatives are excluded from
-- positive recall/MRR and do not measure conversational abstention.
WITH positive AS (
  SELECT q.id, cardinality(q.expected) AS targets,
    count(r.external_id) FILTER (WHERE r.external_id = ANY(q.expected)) AS hits,
    min(r.rank) FILTER (WHERE r.external_id = ANY(q.expected)) AS first_rank
  FROM lexical_v1_cases q LEFT JOIN lexical_v1_results r ON r.case_id = q.id
  WHERE NOT q.negative GROUP BY q.id, q.expected
)
SELECT extensions.diag(format('lexical-v1 targets=%s hits=%s recall@5=%s MRR@5=%s',
  sum(targets), sum(hits), round(sum(hits)::numeric / sum(targets), 4),
  round(avg(coalesce(1.0 / first_rank, 0)), 4))) FROM positive;
SELECT extensions.diag(format('lexical-v1 negative %s candidates=%s', q.id, count(r.external_id)))
FROM lexical_v1_cases q LEFT JOIN lexical_v1_results r ON r.case_id = q.id
WHERE q.negative GROUP BY q.id ORDER BY q.id;

SELECT * FROM extensions.finish();
ROLLBACK;
