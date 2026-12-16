BEGIN;
SELECT extensions.plan(10);

INSERT INTO beta.source_system (code, name, active)
VALUES ('knowledge-record-read-test', 'Movidesk', true);

INSERT INTO beta.source_record
    (id, source_system_id, external_id, record_type, title, status, classification,
     source_created_at, source_updated_at, imported_at, attributes)
OVERRIDING SYSTEM VALUE
SELECT 910000000001, id, '20261215000000001', 'ticket', 'Read record fixture', 'open', 'internal',
       '2026-12-01T00:00:00Z', '2026-12-12T00:00:00Z', '2026-12-13T00:00:00Z', '{"protocol":"20261215000000099"}'::jsonb
FROM beta.source_system WHERE code = 'knowledge-record-read-test';
INSERT INTO beta.record_chunk (source_record_id, ordinal, section_title, content)
VALUES (910000000001, 0, 'Descrição', 'Conteúdo integral do registro, primeiro trecho.'),
       (910000000001, 1, 'Interação 1', 'Conteúdo integral da primeira interação.'),
       (910000000001, 2, 'Interação 2', 'Conteúdo integral da segunda interação.');

INSERT INTO beta.source_record (id, source_system_id, external_id, record_type, title, classification, deleted_at)
OVERRIDING SYSTEM VALUE
SELECT 910000000002, id, 'restricted-fixture', 'document', 'Restricted fixture', 'restricted', NULL
FROM beta.source_system WHERE code = 'knowledge-record-read-test';
INSERT INTO beta.source_record (id, source_system_id, external_id, record_type, title, classification, deleted_at)
OVERRIDING SYSTEM VALUE
SELECT 910000000003, id, 'deleted-fixture', 'document', 'Deleted fixture', 'internal', now()
FROM beta.source_system WHERE code = 'knowledge-record-read-test';

SELECT extensions.is(beta.get_knowledge_record_v1(910000000001, NULL, 1)->>'found', 'true', 'authorized internal record is found');
SELECT extensions.is(beta.get_knowledge_record_v1(910000000001, NULL, 1)->'record'->>'protocol', '20261215000000099', 'Movidesk protocol is returned separately from canonical external ID');
SELECT extensions.is(jsonb_array_length(beta.get_knowledge_record_v1(910000000001, NULL, 1)->'chunks'), 1, 'record content is returned in a bounded page');
SELECT extensions.is(beta.get_knowledge_record_v1(910000000001, NULL, 1)->>'has_more', 'true', 'lookahead identifies additional chunks');
SELECT extensions.is(beta.get_knowledge_record_v1(910000000001, 0, 2)->'chunks'->0->>'ordinal', '1', 'ordinal cursor continues without repeating the previous chunk');
SELECT extensions.is(beta.get_knowledge_record_v1(910000000001, 0, 2)->>'complete', 'true', 'final page marks the indexed record complete');
SELECT extensions.is(beta.get_knowledge_record_v1(910000000099, NULL, 10)->>'found', 'false', 'unknown record is an explicit not-found result');
SELECT extensions.is(beta.get_knowledge_record_v1(910000000002, NULL, 10)->>'found', 'false', 'restricted record is not exposed');
SELECT extensions.is(beta.get_knowledge_record_v1(910000000003, NULL, 10)->>'found', 'false', 'deleted record is not exposed');
SELECT extensions.ok(NOT pg_catalog.has_function_privilege('anon', 'beta.get_knowledge_record_v1(bigint,integer,integer)', 'EXECUTE')
    AND pg_catalog.has_function_privilege('service_role', 'beta.get_knowledge_record_v1(bigint,integer,integer)', 'EXECUTE'),
    'knowledge record RPC is restricted to service role');

SELECT * FROM extensions.finish();
ROLLBACK;
