BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SELECT extensions.plan(19);

INSERT INTO beta.feedback_cluster (
    id, category, label, summary, status, grouping_source, grouping_version,
    confidence, merged_into, created_by_user_id, created_at, updated_at, expires_at, cluster_key
) VALUES
    ('81a9a734-80c1-4caa-8c3a-65b4d7d25301', 'knowledge_coverage', 'Active group', 'Synthetic active group', 'suggested', 'ai', 'iris-cluster-key-v1', 0.86, NULL, 'pgtap-split-actor', now(), now(), now() + interval '12 months', 'split_source_group'),
    ('81a9a734-80c1-4caa-8c3a-65b4d7d25302', 'knowledge_coverage', 'Other active group', 'Synthetic other group', 'confirmed', 'human', 'iris-cluster-key-v1', 0.92, NULL, 'pgtap-split-actor', now(), now(), now() + interval '12 months', 'split_other_group'),
    ('81a9a734-80c1-4caa-8c3a-65b4d7d25303', 'knowledge_coverage', 'Dismissed group', 'Synthetic dismissed group', 'dismissed', 'ai', 'iris-cluster-key-v1', 0.80, NULL, 'pgtap-split-actor', now(), now(), now() + interval '12 months', 'split_dismissed_group'),
    ('81a9a734-80c1-4caa-8c3a-65b4d7d25304', 'knowledge_coverage', 'Merge destination', 'Synthetic merge destination', 'confirmed', 'human', 'iris-cluster-key-v1', 0.90, NULL, 'pgtap-split-actor', now(), now(), now() + interval '12 months', 'split_merge_destination'),
    ('81a9a734-80c1-4caa-8c3a-65b4d7d25305', 'knowledge_coverage', 'Merged alias', 'Synthetic merged alias', 'merged', 'ai', 'iris-cluster-key-v1', 0.81, '81a9a734-80c1-4caa-8c3a-65b4d7d25304', 'pgtap-split-actor', now(), now(), now() + interval '12 months', 'split_merged_alias');

INSERT INTO beta.feedback_event (
    id, idempotency_key, event_type, category, signal_source, feedback_polarity,
    friction_level, frustration_evidence, actor_status, actor_user_id, actor_email,
    context, declared_reason, reason_category, review_status, cluster_id, recorded_at, expires_at
) VALUES
    ('81a9a734-80c1-4caa-8c3a-65b4d7d25311', '81a9a734-80c1-4caa-8c3a-65b4d7d25321', 'self_diagnosis', 'knowledge_coverage', 'agent_self_report', NULL, 0, 'none', 'identified', 'pgtap-split-actor', 'split@example.invalid', '{"goal_summary":"preserve this context","observed_outcome":"synthetic outcome","identified_gap":"synthetic gap"}', NULL, NULL, 'new', '81a9a734-80c1-4caa-8c3a-65b4d7d25301', now() - interval '1 hour', now() + interval '1 day'),
    ('81a9a734-80c1-4caa-8c3a-65b4d7d25312', '81a9a734-80c1-4caa-8c3a-65b4d7d25322', 'self_diagnosis', 'knowledge_coverage', 'agent_self_report', NULL, 0, 'none', 'identified', 'pgtap-split-actor', 'split@example.invalid', '{"goal_summary":"keep this event grouped"}', NULL, NULL, 'reviewed', '81a9a734-80c1-4caa-8c3a-65b4d7d25301', now() - interval '2 hours', now() + interval '1 day'),
    ('81a9a734-80c1-4caa-8c3a-65b4d7d25313', '81a9a734-80c1-4caa-8c3a-65b4d7d25323', 'self_diagnosis', 'knowledge_coverage', 'agent_self_report', NULL, 0, 'none', 'identified', 'pgtap-split-actor', 'split@example.invalid', '{"goal_summary":"already standalone"}', NULL, NULL, 'new', NULL, now() - interval '3 hours', now() + interval '1 day'),
    ('81a9a734-80c1-4caa-8c3a-65b4d7d25314', '81a9a734-80c1-4caa-8c3a-65b4d7d25324', 'self_diagnosis', 'knowledge_coverage', 'agent_self_report', NULL, 0, 'none', 'identified', 'pgtap-split-actor', 'split@example.invalid', '{"goal_summary":"will roll up without group"}', NULL, NULL, 'new', '81a9a734-80c1-4caa-8c3a-65b4d7d25301', now() - interval '100 days', now() - interval '1 day'),
    ('81a9a734-80c1-4caa-8c3a-65b4d7d25315', '81a9a734-80c1-4caa-8c3a-65b4d7d25325', 'self_diagnosis', 'knowledge_coverage', 'agent_self_report', NULL, 0, 'none', 'identified', 'pgtap-split-actor', 'split@example.invalid', '{"goal_summary":"dismissed group member"}', NULL, NULL, 'new', '81a9a734-80c1-4caa-8c3a-65b4d7d25303', now() - interval '1 hour', now() + interval '1 day'),
    ('81a9a734-80c1-4caa-8c3a-65b4d7d25316', '81a9a734-80c1-4caa-8c3a-65b4d7d25326', 'self_diagnosis', 'knowledge_coverage', 'agent_self_report', NULL, 0, 'none', 'identified', 'pgtap-split-actor', 'split@example.invalid', '{"goal_summary":"invalid merged alias member"}', NULL, NULL, 'new', '81a9a734-80c1-4caa-8c3a-65b4d7d25305', now() - interval '1 hour', now() + interval '1 day');

INSERT INTO beta.feedback_monthly_aggregate (
    month_start, actor_bucket, actor_user_id, actor_email, event_type, category,
    signal_source, feedback_polarity, friction_level, cluster_id, cluster_bucket,
    event_count, updated_at
) VALUES (
    date_trunc('month', now() AT TIME ZONE 'UTC')::date, 'pgtap-split-actor', 'pgtap-split-actor',
    'split@example.invalid', 'self_diagnosis', 'knowledge_coverage', 'agent_self_report', '', 0,
    '81a9a734-80c1-4caa-8c3a-65b4d7d25301', '81a9a734-80c1-4caa-8c3a-65b4d7d25301', 4, now()
);

INSERT INTO beta.feedback_event_profanity (event_id, exact_term, normalized_term, target)
VALUES ('81a9a734-80c1-4caa-8c3a-65b4d7d25311', 'Synthetic Term', 'synthetic term', 'beta');

SELECT extensions.ok(
    pg_catalog.to_regprocedure('beta.separate_feedback_cluster_event(uuid,uuid,text,text)') IS NOT NULL,
    'separation RPC exists with expected event and cluster contract'
);
SELECT extensions.ok(
    (SELECT p.prosecdef FROM pg_catalog.pg_proc AS p WHERE p.oid = pg_catalog.to_regprocedure('beta.separate_feedback_cluster_event(uuid,uuid,text,text)')),
    'separation RPC runs as a security definer'
);
SELECT extensions.ok(
    pg_catalog.has_function_privilege('service_role', 'beta.separate_feedback_cluster_event(uuid,uuid,text,text)', 'EXECUTE')
    AND NOT pg_catalog.has_function_privilege('anon', 'beta.separate_feedback_cluster_event(uuid,uuid,text,text)', 'EXECUTE')
    AND NOT pg_catalog.has_function_privilege('authenticated', 'beta.separate_feedback_cluster_event(uuid,uuid,text,text)', 'EXECUTE'),
    'only service_role can execute the separation RPC directly'
);
SELECT extensions.is(
    beta.separate_feedback_cluster_event('81a9a734-80c1-4caa-8c3a-65b4d7d25311', '81a9a734-80c1-4caa-8c3a-65b4d7d25301', 'pgtap-master', 'master@example.invalid'),
    true,
    'master separates a retained event from its expected group'
);
SELECT extensions.ok(
    (SELECT cluster_id IS NULL AND context->>'identified_gap' = 'synthetic gap'
            AND actor_user_id = 'pgtap-split-actor' AND review_status = 'new'
            AND frustration_evidence = 'none'
       FROM beta.feedback_event WHERE id = '81a9a734-80c1-4caa-8c3a-65b4d7d25311'),
    'only the cluster link changes; context, identity, and review state remain'
);
SELECT extensions.is(
    (SELECT count(*) FROM beta.feedback_event_profanity WHERE event_id = '81a9a734-80c1-4caa-8c3a-65b4d7d25311'),
    1::bigint,
    'offensive term evidence remains attached to the preserved event'
);
SELECT extensions.is(
    (SELECT cluster_id FROM beta.feedback_event WHERE id = '81a9a734-80c1-4caa-8c3a-65b4d7d25312'),
    '81a9a734-80c1-4caa-8c3a-65b4d7d25301'::uuid,
    'other events remain attached to their original group'
);
SELECT extensions.ok(
    (SELECT object_type = 'event' AND object_id = '81a9a734-80c1-4caa-8c3a-65b4d7d25311'
            AND actor_user_id = 'pgtap-master' AND actor_email = 'master@example.invalid'
            AND action = 'split_cluster' AND changed_fields = ARRAY['cluster_id']
            AND details->>'from_cluster_id' = '81a9a734-80c1-4caa-8c3a-65b4d7d25301'
       FROM beta.feedback_review_audit WHERE object_id = '81a9a734-80c1-4caa-8c3a-65b4d7d25311' AND action = 'split_cluster'),
    'audit records master identity and the previous group without conversation content'
);
SELECT extensions.ok(
    beta.separate_feedback_cluster_event('81a9a734-80c1-4caa-8c3a-65b4d7d25311', '81a9a734-80c1-4caa-8c3a-65b4d7d25301', 'pgtap-master', 'master@example.invalid')
    AND (SELECT count(*) = 1 FROM beta.feedback_review_audit WHERE object_id = '81a9a734-80c1-4caa-8c3a-65b4d7d25311' AND action = 'split_cluster'),
    'retry is idempotent and does not duplicate its audit entry'
);
SELECT extensions.is(
    beta.separate_feedback_cluster_event('81a9a734-80c1-4caa-8c3a-65b4d7d25312', '81a9a734-80c1-4caa-8c3a-65b4d7d25302', 'pgtap-master', 'master@example.invalid'),
    false,
    'a stale expected cluster is rejected'
);
SELECT extensions.is(
    (SELECT cluster_id FROM beta.feedback_event WHERE id = '81a9a734-80c1-4caa-8c3a-65b4d7d25312'),
    '81a9a734-80c1-4caa-8c3a-65b4d7d25301'::uuid,
    'a stale request leaves the current link untouched'
);
SELECT extensions.is(
    beta.separate_feedback_cluster_event('81a9a734-80c1-4caa-8c3a-65b4d7d25399', '81a9a734-80c1-4caa-8c3a-65b4d7d25301', 'pgtap-master', 'master@example.invalid'),
    false,
    'an unknown event is not changed'
);
SELECT extensions.is(
    beta.separate_feedback_cluster_event('81a9a734-80c1-4caa-8c3a-65b4d7d25314', '81a9a734-80c1-4caa-8c3a-65b4d7d25301', 'pgtap-master', 'master@example.invalid'),
    false,
    'an expired event cannot be separated from aggregate history'
);
SELECT extensions.is(
    beta.separate_feedback_cluster_event('81a9a734-80c1-4caa-8c3a-65b4d7d25313', '81a9a734-80c1-4caa-8c3a-65b4d7d25301', 'pgtap-master', 'master@example.invalid'),
    true,
    'retry for an already standalone event is harmless'
);
SELECT extensions.is(
    beta.separate_feedback_cluster_event('81a9a734-80c1-4caa-8c3a-65b4d7d25315', '81a9a734-80c1-4caa-8c3a-65b4d7d25303', 'pgtap-master', 'master@example.invalid'),
    true,
    'an individual event can be separated from a dismissed suggestion without reactivating it'
);
SELECT extensions.is(
    beta.separate_feedback_cluster_event('81a9a734-80c1-4caa-8c3a-65b4d7d25316', '81a9a734-80c1-4caa-8c3a-65b4d7d25305', 'pgtap-master', 'master@example.invalid'),
    false,
    'events cannot be separated through a merged alias'
);
SELECT extensions.is(
    (SELECT event_count FROM beta.feedback_monthly_aggregate
      WHERE actor_user_id = 'pgtap-split-actor' AND cluster_id = '81a9a734-80c1-4caa-8c3a-65b4d7d25301'),
    4::bigint,
    'existing monthly aggregates remain unchanged by separating retained detail'
);
UPDATE beta.feedback_event
   SET expires_at = now() - interval '1 second'
 WHERE id = '81a9a734-80c1-4caa-8c3a-65b4d7d25311';
SELECT extensions.ok(
    beta.aggregate_and_expire_feedback_events() >= 1,
    'retention rollup processes expired fixture events'
);
SELECT extensions.is(
    (SELECT event_count FROM beta.feedback_monthly_aggregate
      WHERE actor_user_id = 'pgtap-split-actor' AND cluster_id IS NULL AND event_type = 'self_diagnosis'),
    1::bigint,
    'later retention rollup counts the separated event without a cluster'
);
SELECT * FROM extensions.finish();
ROLLBACK;
