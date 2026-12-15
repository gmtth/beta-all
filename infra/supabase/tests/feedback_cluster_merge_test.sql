BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SELECT extensions.plan(19);

INSERT INTO beta.feedback_cluster (id, category, label, summary, status, grouping_source, grouping_version, confidence, merged_into, created_by_user_id, created_at, updated_at, expires_at, cluster_key)
VALUES
    ('70a9a734-80c1-4caa-8c3a-65b4d7d25301', 'knowledge_coverage', 'Source synthetic group', 'Source summary', 'suggested', 'ai', 'iris-cluster-key-v1', 0.86, NULL, 'pgtap-merge-actor', now(), now(), now() + interval '12 months', 'missing_process_condition'),
    ('70a9a734-80c1-4caa-8c3a-65b4d7d25302', 'knowledge_coverage', 'Target synthetic group', 'Target summary', 'confirmed', 'human', 'iris-cluster-key-v1', 0.92, NULL, 'pgtap-merge-actor', now(), now(), now() + interval '12 months', 'process_documentation_gap'),
    ('70a9a734-80c1-4caa-8c3a-65b4d7d25303', 'knowledge_coverage', 'Legacy alias group', 'Alias summary', 'merged', 'ai', 'iris-cluster-key-v1', 0.81, '70a9a734-80c1-4caa-8c3a-65b4d7d25301', 'pgtap-merge-actor', now(), now(), now() + interval '12 months', 'legacy_process_gap'),
    ('70a9a734-80c1-4caa-8c3a-65b4d7d25304', 'knowledge_coverage', 'Alternate target', 'Alternate summary', 'suggested', 'ai', 'iris-cluster-key-v1', 0.84, NULL, 'pgtap-merge-actor', now(), now(), now() + interval '12 months', 'alternate_process_gap'),
    ('70a9a734-80c1-4caa-8c3a-65b4d7d25305', 'knowledge_coverage', 'Dismissed source', 'Dismissed summary', 'dismissed', 'ai', 'iris-cluster-key-v1', 0.8, NULL, 'pgtap-merge-actor', now(), now(), now() + interval '12 months', 'dismissed_process_gap'),
    ('70a9a734-80c1-4caa-8c3a-65b4d7d25306', 'tool_capability', 'Other category', 'Other summary', 'suggested', 'ai', 'iris-cluster-key-v1', 0.83, NULL, 'pgtap-merge-actor', now(), now(), now() + interval '12 months', 'other_tool_gap'),
    ('70a9a734-80c1-4caa-8c3a-65b4d7d25307', 'knowledge_coverage', 'Pending source', 'Pending source summary', 'suggested', 'ai', 'iris-cluster-key-v1', 0.82, NULL, 'pgtap-merge-actor', now(), now(), now() + interval '12 months', 'pending_source_group');

INSERT INTO beta.feedback_event (
    idempotency_key, event_type, category, signal_source, feedback_polarity,
    friction_level, actor_status, actor_user_id, actor_email, context, cluster_id,
    recorded_at, expires_at
) VALUES (
    '70a9a734-80c1-4caa-8c3a-65b4d7d25301', 'self_diagnosis', 'knowledge_coverage', 'agent_self_report', NULL,
    0, 'identified', 'pgtap-merge-actor', 'merge-actor@example.invalid',
    '{"goal_summary":"preserve this context","observed_outcome":"synthetic outcome","identified_gap":"synthetic gap"}',
    '70a9a734-80c1-4caa-8c3a-65b4d7d25301', now(), now() + interval '1 day'),
    ('70a9a734-80c1-4caa-8c3a-65b4d7d25302', 'self_diagnosis', 'knowledge_coverage', 'agent_self_report', NULL,
     0, 'identified', 'pgtap-merge-actor', 'merge-actor@example.invalid',
     '{"goal_summary":"future alias event","observed_outcome":"synthetic outcome","identified_gap":"synthetic gap"}',
     NULL, now(), now() + interval '1 day');

INSERT INTO beta.feedback_monthly_aggregate (
    month_start, actor_bucket, actor_user_id, actor_email, event_type, category,
    signal_source, feedback_polarity, friction_level, cluster_id, cluster_bucket,
    event_count, updated_at
) VALUES
    (date_trunc('month', now() AT TIME ZONE 'UTC')::date, 'pgtap-merge-actor', 'pgtap-merge-actor', 'merge-actor@example.invalid', 'self_diagnosis', 'knowledge_coverage', 'agent_self_report', '', 0,
     '70a9a734-80c1-4caa-8c3a-65b4d7d25301', '70a9a734-80c1-4caa-8c3a-65b4d7d25301', 3, now()),
    (date_trunc('month', now() AT TIME ZONE 'UTC')::date, 'pgtap-merge-actor', 'pgtap-merge-actor', 'merge-actor@example.invalid', 'self_diagnosis', 'knowledge_coverage', 'agent_self_report', '', 0,
     '70a9a734-80c1-4caa-8c3a-65b4d7d25302', '70a9a734-80c1-4caa-8c3a-65b4d7d25302', 5, now());

SELECT extensions.ok(
    pg_catalog.to_regprocedure('beta.merge_feedback_clusters(uuid,uuid,text,text)') IS NOT NULL,
    'merge RPC exists with an explicit two-cluster contract'
);
SELECT extensions.ok(
    (SELECT p.prosecdef FROM pg_catalog.pg_proc AS p WHERE p.oid = pg_catalog.to_regprocedure('beta.merge_feedback_clusters(uuid,uuid,text,text)')),
    'merge RPC runs as a security definer'
);
SELECT extensions.ok(
    pg_catalog.has_function_privilege('service_role', 'beta.merge_feedback_clusters(uuid,uuid,text,text)', 'EXECUTE'),
    'service_role can execute the server-only merge RPC'
);
SELECT extensions.ok(
    NOT pg_catalog.has_function_privilege('anon', 'beta.merge_feedback_clusters(uuid,uuid,text,text)', 'EXECUTE')
    AND NOT pg_catalog.has_function_privilege('authenticated', 'beta.merge_feedback_clusters(uuid,uuid,text,text)', 'EXECUTE'),
    'browser roles cannot execute the merge RPC directly'
);
SELECT extensions.throws_ok(
    $$SELECT beta.merge_feedback_clusters('70a9a734-80c1-4caa-8c3a-65b4d7d25307', '70a9a734-80c1-4caa-8c3a-65b4d7d25304', 'pgtap-master', 'master@example.invalid')$$,
    '22023', 'feedback merge destination must be confirmed',
    'a suggested group cannot be a merge destination'
);
SELECT extensions.ok(
    (SELECT status = 'suggested' AND merged_into IS NULL FROM beta.feedback_cluster WHERE id = '70a9a734-80c1-4caa-8c3a-65b4d7d25307')
    AND (SELECT status = 'suggested' AND merged_into IS NULL FROM beta.feedback_cluster WHERE id = '70a9a734-80c1-4caa-8c3a-65b4d7d25304')
    AND NOT EXISTS (SELECT 1 FROM beta.feedback_review_audit WHERE object_id = '70a9a734-80c1-4caa-8c3a-65b4d7d25307' AND action = 'merge_cluster'),
    'a rejected merge leaves source, destination, and audit unchanged'
);
SELECT extensions.is(
    beta.merge_feedback_clusters('70a9a734-80c1-4caa-8c3a-65b4d7d25301', '70a9a734-80c1-4caa-8c3a-65b4d7d25302', 'pgtap-master', 'master@example.invalid'),
    true,
    'master can merge compatible active groups'
);
SELECT extensions.ok(
    (SELECT status = 'merged' AND merged_into = '70a9a734-80c1-4caa-8c3a-65b4d7d25302' AND cluster_key = 'missing_process_condition'
       FROM beta.feedback_cluster WHERE id = '70a9a734-80c1-4caa-8c3a-65b4d7d25301'),
    'source becomes a retained key alias to the destination'
);
SELECT extensions.ok(
    (SELECT cluster_id = '70a9a734-80c1-4caa-8c3a-65b4d7d25302'
            AND context->>'identified_gap' = 'synthetic gap'
       FROM beta.feedback_event WHERE idempotency_key = '70a9a734-80c1-4caa-8c3a-65b4d7d25301'),
    'events move to the destination without rewriting their original context'
);
SELECT extensions.is(
    (SELECT event_count FROM beta.feedback_monthly_aggregate
      WHERE cluster_id = '70a9a734-80c1-4caa-8c3a-65b4d7d25302'
        AND actor_user_id = 'pgtap-merge-actor' AND event_type = 'self_diagnosis'),
    8::bigint,
    'colliding source and target aggregate counts are summed'
);
SELECT extensions.is(
    (SELECT pg_catalog.count(*)::integer FROM beta.feedback_monthly_aggregate WHERE cluster_id = '70a9a734-80c1-4caa-8c3a-65b4d7d25301'),
    0,
    'no monthly aggregate remains assigned to the merged source'
);
SELECT extensions.ok(
    (SELECT merged_into = '70a9a734-80c1-4caa-8c3a-65b4d7d25302'
       FROM beta.feedback_cluster WHERE id = '70a9a734-80c1-4caa-8c3a-65b4d7d25303'),
    'pre-existing alias chains are flattened to the active destination'
);
SELECT extensions.ok(
    (SELECT a.actor_user_id = 'pgtap-master' AND a.actor_email = 'master@example.invalid'
       FROM beta.feedback_review_audit AS a
      WHERE a.object_type = 'cluster' AND a.object_id = '70a9a734-80c1-4caa-8c3a-65b4d7d25301' AND a.action = 'merge_cluster'),
    'audit records the authenticated master identity'
);
SELECT extensions.ok(
    (SELECT result.value->>'status' = 'linked_confirmed'
            AND result.value->>'cluster_id' = '70a9a734-80c1-4caa-8c3a-65b4d7d25302'
       FROM (SELECT beta.suggest_feedback_event_cluster(e.id, 'pgtap-merge-actor', 'missing_process_condition', 'Source synthetic group', 'Source summary', 0.86, 'iris-cluster-key-v1') AS value
               FROM beta.feedback_event AS e WHERE e.idempotency_key = '70a9a734-80c1-4caa-8c3a-65b4d7d25302') AS result),
    'future suggestions using the merged source key redirect to the active target'
);
SELECT extensions.ok(
    beta.merge_feedback_clusters('70a9a734-80c1-4caa-8c3a-65b4d7d25301', '70a9a734-80c1-4caa-8c3a-65b4d7d25302', 'pgtap-master', 'master@example.invalid')
    AND (SELECT pg_catalog.count(*)::integer = 1 FROM beta.feedback_review_audit WHERE object_id = '70a9a734-80c1-4caa-8c3a-65b4d7d25301' AND action = 'merge_cluster')
    AND (SELECT event_count = 8 FROM beta.feedback_monthly_aggregate WHERE cluster_id = '70a9a734-80c1-4caa-8c3a-65b4d7d25302' AND actor_user_id = 'pgtap-merge-actor' AND event_type = 'self_diagnosis'),
    'retrying the same merge is idempotent and does not duplicate audit or counts'
);
SELECT extensions.throws_ok(
    $$SELECT beta.merge_feedback_clusters('70a9a734-80c1-4caa-8c3a-65b4d7d25302', '70a9a734-80c1-4caa-8c3a-65b4d7d25302', 'pgtap-master', 'master@example.invalid')$$,
    '22023', 'two distinct feedback clusters are required',
    'a cluster cannot be merged into itself'
);
SELECT extensions.throws_ok(
    $$SELECT beta.merge_feedback_clusters('70a9a734-80c1-4caa-8c3a-65b4d7d25306', '70a9a734-80c1-4caa-8c3a-65b4d7d25304', 'pgtap-master', 'master@example.invalid')$$,
    '22023', 'feedback clusters must have the same category',
    'clusters from different categories cannot be merged'
);
SELECT extensions.throws_ok(
    $$SELECT beta.merge_feedback_clusters('70a9a734-80c1-4caa-8c3a-65b4d7d25305', '70a9a734-80c1-4caa-8c3a-65b4d7d25302', 'pgtap-master', 'master@example.invalid')$$,
    '22023', 'only active feedback clusters can be merged',
    'dismissed clusters cannot be merged'
);
SELECT extensions.throws_ok(
    $$SELECT beta.merge_feedback_clusters('70a9a734-80c1-4caa-8c3a-65b4d7d25301', '70a9a734-80c1-4caa-8c3a-65b4d7d25304', 'pgtap-master', 'master@example.invalid')$$,
    '22023', 'only active feedback clusters can be merged',
    'a merged alias cannot be redirected to a different destination'
);

SELECT * FROM extensions.finish();
ROLLBACK;
