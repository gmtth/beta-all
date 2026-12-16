BEGIN;
SELECT extensions.plan(20);

INSERT INTO beta.source_system (code, name, active)
VALUES ('movidesk', 'Movidesk', true)
ON CONFLICT (code) DO UPDATE SET active = true;

SELECT extensions.is(
    beta.upsert_movidesk_knowledge_record(
        '20261215000000001', 'Import outcome fixture', 'open',
        '2026-12-01T00:00:00Z', '2026-12-10T00:00:00Z', repeat('a', 64),
        '{"protocol":"20261215000000002"}'::jsonb,
        '[{"ordinal":0,"section_title":"Description","content":"original text"},{"ordinal":1,"section_title":"Interaction","content":"second text"}]'::jsonb,
        'analyst@example.invalid'
    )->>'outcome',
    'created', 'first import reports created'
);

CREATE TEMP TABLE import_outcome_baseline AS
SELECT record.id AS record_id,
       string_agg(chunk.id::text, ',' ORDER BY chunk.ordinal) AS chunk_ids,
       record.imported_at AS imported_at
FROM beta.source_record AS record
JOIN beta.source_system AS source ON source.id = record.source_system_id
JOIN beta.record_chunk AS chunk ON chunk.source_record_id = record.id
WHERE source.code = 'movidesk' AND record.external_id = '20261215000000001'
GROUP BY record.id, record.imported_at;

UPDATE beta.source_record SET imported_at = '2020-01-01T00:00:00Z'
WHERE id = (SELECT record_id FROM import_outcome_baseline);

SELECT extensions.is(
    beta.upsert_movidesk_knowledge_record(
        '20261215000000001', 'Import outcome fixture', 'open',
        '2026-12-01T00:00:00Z', '2026-12-10T00:00:00Z', repeat('a', 64),
        '{"protocol":"20261215000000002"}'::jsonb,
        '[{"ordinal":0,"section_title":"Description","content":"original text"},{"ordinal":1,"section_title":"Interaction","content":"second text"}]'::jsonb,
        'analyst@example.invalid'
    )->>'outcome',
    'unchanged', 'identical reimport reports unchanged'
);
SELECT extensions.is(
    (SELECT string_agg(chunk.id::text, ',' ORDER BY chunk.ordinal)
     FROM beta.record_chunk AS chunk WHERE chunk.source_record_id = (SELECT record_id FROM import_outcome_baseline)),
    (SELECT chunk_ids FROM import_outcome_baseline),
    'identical reimport preserves existing chunk rows'
);
SELECT extensions.ok(
    (SELECT record.imported_at > '2020-01-01T00:00:00Z'
     FROM beta.source_record AS record WHERE record.id = (SELECT record_id FROM import_outcome_baseline)),
    'unchanged reimport records the latest successful import time'
);
SELECT extensions.is(
    (SELECT outcome FROM beta.knowledge_ingest_audit ORDER BY id DESC LIMIT 1),
    'unchanged', 'audit records the unchanged outcome'
);

DELETE FROM beta.record_chunk
WHERE source_record_id = (SELECT record_id FROM import_outcome_baseline) AND ordinal = 1;
SELECT extensions.is(
    beta.upsert_movidesk_knowledge_record(
        '20261215000000001', 'Import outcome fixture', 'open',
        '2026-12-01T00:00:00Z', '2026-12-10T00:00:00Z', repeat('a', 64),
        '{"protocol":"20261215000000002"}'::jsonb,
        '[{"ordinal":0,"section_title":"Description","content":"original text"},{"ordinal":1,"section_title":"Interaction","content":"second text"}]'::jsonb,
        'analyst@example.invalid'
    )->>'outcome',
    'updated', 'same hash repairs a partial chunk index'
);
SELECT extensions.is(
    (SELECT count(*)::integer FROM beta.record_chunk WHERE source_record_id = (SELECT record_id FROM import_outcome_baseline)),
    2, 'partial index repair restores every chunk'
);

UPDATE beta.source_record SET title = 'Manual metadata drift'
WHERE id = (SELECT record_id FROM import_outcome_baseline);
SELECT extensions.is(
    beta.upsert_movidesk_knowledge_record(
        '20261215000000001', 'Import outcome fixture', 'open',
        '2026-12-01T00:00:00Z', '2026-12-10T00:00:00Z', repeat('a', 64),
        '{"protocol":"20261215000000002"}'::jsonb,
        '[{"ordinal":0,"section_title":"Description","content":"original text"},{"ordinal":1,"section_title":"Interaction","content":"second text"}]'::jsonb,
        'analyst@example.invalid'
    )->>'outcome',
    'updated', 'same hash repairs drift in indexed metadata'
);
SELECT extensions.is(
    (SELECT record.title FROM beta.source_record AS record WHERE record.id = (SELECT record_id FROM import_outcome_baseline)),
    'Import outcome fixture', 'metadata repair restores source title'
);

SELECT extensions.is(
    beta.upsert_movidesk_knowledge_record(
        '20261215000000001', 'Import outcome fixture', 'open',
        '2026-12-01T00:00:00Z', '2026-12-11T00:00:00Z', repeat('b', 64),
        '{"protocol":"20261215000000002"}'::jsonb,
        '[{"ordinal":0,"section_title":"Description","content":"updated text"}]'::jsonb,
        'analyst@example.invalid'
    )->>'outcome',
    'updated', 'changed source revision reports updated'
);
SELECT extensions.is(
    (SELECT chunk.content FROM beta.record_chunk AS chunk WHERE chunk.source_record_id = (SELECT record_id FROM import_outcome_baseline)),
    'updated text', 'updated import replaces indexed text atomically'
);
SELECT extensions.is(
    (SELECT outcome FROM beta.knowledge_ingest_audit ORDER BY id DESC LIMIT 1),
    'updated', 'audit records the updated outcome'
);

SELECT extensions.throws_ok(
    $$SELECT beta.upsert_movidesk_knowledge_record(
        '20261215000000001', 'Stale attempt', 'open',
        '2026-12-01T00:00:00Z', '2026-12-09T00:00:00Z', repeat('c', 64),
        '{}'::jsonb,
        '[{"ordinal":0,"section_title":"Description","content":"stale text"}]'::jsonb,
        'analyst@example.invalid'
    )$$,
    '40001', 'stale Movidesk ticket revision', 'older source revision is rejected'
);
SELECT extensions.is(
    (SELECT record.title FROM beta.source_record AS record WHERE record.id = (SELECT record_id FROM import_outcome_baseline)),
    'Import outcome fixture', 'stale revision leaves the existing record unchanged'
);
SELECT extensions.is(
    (SELECT chunk.content FROM beta.record_chunk AS chunk WHERE chunk.source_record_id = (SELECT record_id FROM import_outcome_baseline)),
    'updated text', 'stale revision leaves existing chunks unchanged'
);
SELECT extensions.is(
    (SELECT outcome FROM beta.knowledge_ingest_audit ORDER BY id DESC LIMIT 1),
    'updated', 'rejected stale revision creates no audit success row'
);

SELECT extensions.throws_ok(
    $$SELECT beta.upsert_movidesk_knowledge_record(
        '20261215000000001', 'Invalid duplicate chunks', 'open',
        '2026-12-01T00:00:00Z', '2026-12-12T00:00:00Z', repeat('d', 64),
        '{}'::jsonb,
        '[{"ordinal":0,"section_title":"Description","content":"first"},{"ordinal":0,"section_title":"Description","content":"duplicate"}]'::jsonb,
        'analyst@example.invalid'
    )$$,
    '22023', 'knowledge chunk is outside allowed limits or repeats an ordinal',
    'duplicate chunk ordinals are rejected before mutating an existing record'
);
SELECT extensions.is(
    (SELECT record.title FROM beta.source_record AS record WHERE record.id = (SELECT record_id FROM import_outcome_baseline)),
    'Import outcome fixture', 'invalid reimport leaves source metadata unchanged'
);
SELECT extensions.is(
    (SELECT chunk.content FROM beta.record_chunk AS chunk WHERE chunk.source_record_id = (SELECT record_id FROM import_outcome_baseline)),
    'updated text', 'invalid reimport leaves indexed content unchanged'
);

SELECT extensions.ok(NOT pg_catalog.has_function_privilege('anon', 'beta.upsert_movidesk_knowledge_record(text,text,text,timestamp with time zone,timestamp with time zone,text,jsonb,jsonb,text)', 'EXECUTE')
    AND pg_catalog.has_function_privilege('service_role', 'beta.upsert_movidesk_knowledge_record(text,text,text,timestamp with time zone,timestamp with time zone,text,jsonb,jsonb,text)', 'EXECUTE'),
    'import RPC remains restricted to service role');

SELECT * FROM extensions.finish();
ROLLBACK;
