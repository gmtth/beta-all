BEGIN;
SELECT extensions.plan(9);

INSERT INTO beta.source_system (code, name, active)
VALUES ('knowledge-search-v2-a', 'Search V2 A', true), ('knowledge-search-v2-b', 'Search V2 B', true);
INSERT INTO beta.source_record
    (id, source_system_id, external_id, record_type, title, classification, source_created_at, source_updated_at, imported_at)
OVERRIDING SYSTEM VALUE
SELECT 910000000011, id, 'searchv2-a-1', 'ticket', 'needlefixturezzq alpha', 'internal', '2026-12-01T00:00:00Z', '2026-12-02T00:00:00Z', '2026-12-03T00:00:00Z'
FROM beta.source_system WHERE code = 'knowledge-search-v2-a';
INSERT INTO beta.source_record
    (id, source_system_id, external_id, record_type, title, classification, source_created_at, source_updated_at, imported_at)
OVERRIDING SYSTEM VALUE
SELECT 910000000012, id, 'searchv2-b-1', 'document', 'needlefixturezzq beta', 'shareable', '2026-12-05T00:00:00Z', '2026-12-06T00:00:00Z', '2026-12-07T00:00:00Z'
FROM beta.source_system WHERE code = 'knowledge-search-v2-b';
INSERT INTO beta.source_record
    (id, source_system_id, external_id, record_type, title, classification, source_created_at, source_updated_at, imported_at)
OVERRIDING SYSTEM VALUE
SELECT 910000000013, id, 'searchv2-a-2', 'ticket', 'needlefixturezzq gamma', 'internal', '2026-12-08T00:00:00Z', '2026-12-09T00:00:00Z', '2026-12-10T00:00:00Z'
FROM beta.source_system WHERE code = 'knowledge-search-v2-a';
INSERT INTO beta.record_chunk (source_record_id, ordinal, section_title, content)
VALUES (910000000011, 0, 'Descrição', 'needlefixturezzq conteúdo A'),
       (910000000012, 0, 'Documento', 'needlefixturezzq conteúdo B'),
       (910000000013, 0, 'Interação', 'needlefixturezzq conteúdo C');

SELECT extensions.is((SELECT source_id FROM beta.search_knowledge_v2('needlefixturezzq', NULL, NULL, NULL, NULL, 10, 0) WHERE external_id = 'searchv2-a-1'),
    (SELECT id::text FROM beta.source_system WHERE code = 'knowledge-search-v2-a'), 'results expose the source identifier');
SELECT extensions.is((SELECT source_updated_at FROM beta.search_knowledge_v2('needlefixturezzq', NULL, NULL, NULL, NULL, 10, 0) WHERE external_id = 'searchv2-a-1'),
    '2026-12-02T00:00:00Z'::timestamptz, 'results expose the source update timestamp');
SELECT extensions.is((SELECT imported_at FROM beta.search_knowledge_v2('needlefixturezzq', NULL, NULL, NULL, NULL, 10, 0) WHERE external_id = 'searchv2-a-1'),
    '2026-12-03T00:00:00Z'::timestamptz, 'results expose the index import timestamp');
SELECT extensions.is((SELECT chunk_ordinal FROM beta.search_knowledge_v2('needlefixturezzq', NULL, NULL, NULL, NULL, 10, 0) WHERE external_id = 'searchv2-a-1'),
    0, 'results expose a traceable chunk ordinal');
SELECT extensions.is((SELECT count(*)::integer FROM beta.search_knowledge_v2('needlefixturezzq', (SELECT id FROM beta.source_system WHERE code = 'knowledge-search-v2-b'), NULL, NULL, NULL, 10, 0)),
    1, 'source filter restricts results');
SELECT extensions.is((SELECT count(*)::integer FROM beta.search_knowledge_v2('needlefixturezzq', NULL, 'document', NULL, NULL, 10, 0)),
    1, 'record type filter restricts results');
SELECT extensions.is((SELECT count(*)::integer FROM beta.search_knowledge_v2('needlefixturezzq', NULL, NULL, '2026-12-05T00:00:00Z', '2026-12-07T00:00:00Z', 10, 0)),
    1, 'source-created date range is inclusive');
SELECT extensions.is((SELECT count(*)::integer FROM beta.search_knowledge_v2('needlefixturezzq', NULL, NULL, NULL, NULL, 1, 1)),
    1, 'offset page returns one subsequent match');
SELECT extensions.ok(NOT pg_catalog.has_function_privilege('anon', 'beta.search_knowledge_v2(text,integer,text,timestamp with time zone,timestamp with time zone,integer,integer)', 'EXECUTE')
    AND pg_catalog.has_function_privilege('service_role', 'beta.search_knowledge_v2(text,integer,text,timestamp with time zone,timestamp with time zone,integer,integer)', 'EXECUTE'),
    'filtered knowledge search RPC is restricted to service role');

SELECT * FROM extensions.finish();
ROLLBACK;
