BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SELECT extensions.plan(6);

INSERT INTO beta.feedback_cluster (id, category, label, summary, status, grouping_source, grouping_version, confidence, created_at, updated_at, expires_at)
VALUES ('70a9a734-80c1-4caa-8c3a-65b4d7d25201', 'knowledge_coverage', 'Synthetic suggested group', 'Synthetic summary', 'suggested', 'ai', 'iris-cluster-key-v1', 0.86, now(), now(), now() + interval '12 months');
INSERT INTO beta.feedback_event (
    idempotency_key, event_type, category, signal_source, feedback_polarity,
    friction_level, actor_status, actor_user_id, actor_email, context, cluster_id,
    recorded_at, expires_at
) VALUES
    ('70a9a734-80c1-4caa-8c3a-65b4d7d25201', 'self_diagnosis', 'knowledge_coverage', 'agent_self_report', NULL,
     0, 'identified', 'pgtap-confidence-analyst', 'pgtap-confidence@example.invalid', '{"goal_summary":"synthetic grouped goal"}',
     '70a9a734-80c1-4caa-8c3a-65b4d7d25201', now(), now() + interval '1 day'),
    ('70a9a734-80c1-4caa-8c3a-65b4d7d25202', 'self_diagnosis', 'knowledge_coverage', 'agent_self_report', NULL,
     0, 'identified', 'pgtap-confidence-analyst', 'pgtap-confidence@example.invalid', '{"goal_summary":"synthetic standalone goal"}',
     NULL, now(), now() + interval '1 day');

SELECT extensions.ok(
    pg_catalog.to_regprocedure('beta.list_feedback_groups(date,integer,integer)') IS NOT NULL,
    'the master group listing RPC remains available'
);
SELECT extensions.ok(
    pg_catalog.has_function_privilege('service_role', 'beta.list_feedback_groups(date,integer,integer)', 'EXECUTE'),
    'service_role retains execute access'
);
SELECT extensions.ok(
    NOT pg_catalog.has_function_privilege('anon', 'beta.list_feedback_groups(date,integer,integer)', 'EXECUTE')
    AND NOT pg_catalog.has_function_privilege('authenticated', 'beta.list_feedback_groups(date,integer,integer)', 'EXECUTE'),
    'browser roles still cannot execute the master listing RPC directly'
);
SELECT extensions.ok(
    (SELECT g.confidence = 0.86 AND g.grouping_source = 'ai'
       FROM beta.list_feedback_groups(NULL, 100, 0) AS g
      WHERE g.group_id = '70a9a734-80c1-4caa-8c3a-65b4d7d25201'),
    'cluster groups expose the original confidence and source metadata'
);
SELECT extensions.ok(
    (SELECT g.confidence IS NULL AND g.grouping_source IS NULL
       FROM beta.list_feedback_groups(NULL, 100, 0) AS g
      WHERE g.group_id = (SELECT e.id FROM beta.feedback_event AS e WHERE e.idempotency_key = '70a9a734-80c1-4caa-8c3a-65b4d7d25202')),
    'standalone events do not fabricate cluster confidence metadata'
);
SELECT extensions.is(
    (SELECT pg_catalog.count(*)::integer FROM beta.list_feedback_groups(NULL, 100, 0) AS g
      WHERE g.group_id IN ('70a9a734-80c1-4caa-8c3a-65b4d7d25201', (SELECT e.id FROM beta.feedback_event AS e WHERE e.idempotency_key = '70a9a734-80c1-4caa-8c3a-65b4d7d25202'))),
    2,
    'adding metadata preserves cluster and standalone row pagination shape'
);

SELECT * FROM extensions.finish();
ROLLBACK;
