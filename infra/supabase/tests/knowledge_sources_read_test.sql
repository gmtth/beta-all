BEGIN;
SELECT extensions.plan(9);

INSERT INTO beta.source_system (id, code, name, active)
OVERRIDING SYSTEM VALUE
VALUES (32000, 'knowledge-source-read-a', 'Source Read A', true),
       (32001, 'knowledge-source-read-b', 'Source Read B', true),
       (32002, 'knowledge-source-read-c', 'Source Read Inactive', false);
INSERT INTO beta.source_record
    (id, source_system_id, external_id, record_type, title, classification, source_created_at, source_updated_at, imported_at)
OVERRIDING SYSTEM VALUE
SELECT 910000000021, id, 'source-read-a-record', 'document', 'Source A record', 'shareable', '2026-12-01T00:00:00Z', '2026-12-02T00:00:00Z', '2026-12-03T00:00:00Z'
FROM beta.source_system WHERE code = 'knowledge-source-read-a';
INSERT INTO beta.record_chunk (source_record_id, ordinal, section_title, content)
VALUES (910000000021, 0, 'Section A', 'Source A first chunk'),
       (910000000021, 1, 'Section B', 'Source A second chunk');

SELECT extensions.is((beta.list_knowledge_sources_v1(1, 31999)->'sources'->0->>'index_status'), 'indexed', 'source page reports index availability');
SELECT extensions.is((beta.list_knowledge_sources_v1(1, 31999)->'sources'->0->>'sync_status'), 'not_checked', 'source status does not claim a live synchronization check');
SELECT extensions.is((beta.list_knowledge_sources_v1(1, 31999)->'sources'->0->>'indexed_record_count'), '1', 'source page reports visible indexed record count');
SELECT extensions.is((beta.list_knowledge_sources_v1(1, 31999)->'sources'->0->>'indexed_chunk_count'), '2', 'source page reports indexed chunk count');
SELECT extensions.is((beta.list_knowledge_sources_v1(1, 31999)->>'has_more'), 'true', 'source page lookahead signals more catalog entries');
SELECT extensions.is((beta.list_knowledge_sources_v1(1, 32000)->'sources'->0->>'id'), '32001', 'source id cursor continues in stable order');
SELECT extensions.is((beta.list_knowledge_sources_v1(50, 31999)->'sources'->2->>'index_status'), 'inactive', 'inactive source remains identifiable without implying availability');
SELECT extensions.is((beta.list_knowledge_sources_v1(50, 31999)->'sources'->0->>'last_imported_at'), '2026-12-03T00:00:00+00:00', 'source page exposes the latest indexed import timestamp');
SELECT extensions.ok(NOT pg_catalog.has_function_privilege('anon', 'beta.list_knowledge_sources_v1(integer,integer)', 'EXECUTE')
    AND pg_catalog.has_function_privilege('service_role', 'beta.list_knowledge_sources_v1(integer,integer)', 'EXECUTE'),
    'knowledge source RPC is restricted to service role');

SELECT * FROM extensions.finish();
ROLLBACK;
