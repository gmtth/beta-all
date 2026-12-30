BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SELECT extensions.plan(14);

INSERT INTO beta.feedback_event (
    idempotency_key, event_type, category, signal_source, feedback_polarity,
    friction_level, actor_status, actor_user_id, actor_email, context,
    recorded_at, expires_at
) VALUES
    ('70a9a734-80c1-4caa-8c3a-65b4d7d25101', 'self_diagnosis', 'knowledge_coverage', 'agent_self_report', NULL,
     0, 'identified', 'pgtap-cluster-analyst', 'pgtap-cluster@example.invalid',
     '{"goal_summary":"synthetic goal one","observed_outcome":"synthetic outcome","identified_gap":"synthetic gap"}', now(), now() + interval '1 day'),
    ('70a9a734-80c1-4caa-8c3a-65b4d7d25102', 'self_diagnosis', 'knowledge_coverage', 'agent_self_report', NULL,
     0, 'identified', 'pgtap-cluster-analyst', 'pgtap-cluster@example.invalid',
     '{"goal_summary":"synthetic goal two","observed_outcome":"synthetic outcome","identified_gap":"synthetic gap"}', now(), now() + interval '1 day'),
    ('70a9a734-80c1-4caa-8c3a-65b4d7d25103', 'self_diagnosis', 'knowledge_coverage', 'agent_self_report', NULL,
     0, 'identified', 'pgtap-cluster-other', 'other@example.invalid',
     '{"goal_summary":"other actor goal"}', now(), now() + interval '1 day'),
    ('70a9a734-80c1-4caa-8c3a-65b4d7d25104', 'self_diagnosis', 'knowledge_coverage', 'agent_self_report', NULL,
     0, 'identified', 'pgtap-cluster-analyst', 'pgtap-cluster@example.invalid',
     '{"goal_summary":"third matching actor goal"}', now(), now() + interval '1 day'),
    ('70a9a734-80c1-4caa-8c3a-65b4d7d25105', 'self_diagnosis', 'knowledge_coverage', 'agent_self_report', NULL,
     0, 'identified', 'pgtap-cluster-analyst', 'pgtap-cluster@example.invalid',
     '{"goal_summary":"fourth matching actor goal"}', now(), now() + interval '1 day'),
    ('70a9a734-80c1-4caa-8c3a-65b4d7d25106', 'self_diagnosis', 'knowledge_coverage', 'agent_self_report', NULL,
     0, 'identified', 'pgtap-cluster-other', 'other@example.invalid',
     '{"goal_summary":"second actor matching goal"}', now(), now() + interval '1 day'),
    ('70a9a734-80c1-4caa-8c3a-65b4d7d25107', 'self_diagnosis', 'knowledge_coverage', 'agent_self_report', NULL,
     0, 'identified', 'pgtap-cluster-analyst', 'pgtap-cluster@example.invalid',
     '{"goal_summary":"stale actor event"}', now() - interval '30 minutes', now() + interval '1 day');

SELECT extensions.ok(
    pg_catalog.to_regprocedure('beta.suggest_feedback_event_cluster(uuid,text,text,text,text,numeric,text)') IS NOT NULL,
    'cluster suggestion RPC exists with an explicit, versioned contract'
);
SELECT extensions.ok(
    (SELECT p.prosecdef FROM pg_catalog.pg_proc AS p
      WHERE p.oid = pg_catalog.to_regprocedure('beta.suggest_feedback_event_cluster(uuid,text,text,text,text,numeric,text)')),
    'cluster suggestion RPC runs as a security definer'
);
SELECT extensions.ok(
    pg_catalog.has_function_privilege('service_role', 'beta.suggest_feedback_event_cluster(uuid,text,text,text,text,numeric,text)', 'EXECUTE'),
    'only the trusted server role can invoke the cluster suggestion RPC'
);
SELECT extensions.ok(
    NOT pg_catalog.has_function_privilege('anon', 'beta.suggest_feedback_event_cluster(uuid,text,text,text,text,numeric,text)', 'EXECUTE')
    AND NOT pg_catalog.has_function_privilege('authenticated', 'beta.suggest_feedback_event_cluster(uuid,text,text,text,text,numeric,text)', 'EXECUTE'),
    'browser roles cannot invoke the cluster suggestion RPC directly'
);

SELECT extensions.is(
    (SELECT beta.suggest_feedback_event_cluster(e.id, 'pgtap-cluster-analyst', 'missing_process_condition', 'Falta condição', 'Uma condição necessária ainda não está documentada.', 0.86, 'iris-cluster-key-v1')->>'status'
       FROM beta.feedback_event AS e WHERE e.idempotency_key = '70a9a734-80c1-4caa-8c3a-65b4d7d25101'),
    'suggested',
    'a reusable high-confidence key creates a suggested group'
);
SELECT extensions.ok(
    (SELECT e.cluster_id IS NOT NULL AND e.context->>'identified_gap' = 'synthetic gap'
       FROM beta.feedback_event AS e WHERE e.idempotency_key = '70a9a734-80c1-4caa-8c3a-65b4d7d25101'),
    'linking preserves original event context and assigns only the cluster reference'
);
SELECT extensions.is(
    (SELECT (beta.suggest_feedback_event_cluster(e.id, 'pgtap-cluster-analyst', 'missing_process_condition', 'Alternate label', 'Alternate summary', 0.91, 'iris-cluster-key-v1')->>'cluster_id')::uuid
       FROM beta.feedback_event AS e WHERE e.idempotency_key = '70a9a734-80c1-4caa-8c3a-65b4d7d25102'),
    (SELECT e.cluster_id FROM beta.feedback_event AS e WHERE e.idempotency_key = '70a9a734-80c1-4caa-8c3a-65b4d7d25101'),
    'the same canonical key reuses the pending group without rewriting its evidence'
);

UPDATE beta.feedback_cluster AS c SET status = 'confirmed'
 WHERE c.cluster_key = 'missing_process_condition' AND c.grouping_version = 'iris-cluster-key-v1';
SELECT extensions.is(
    (SELECT beta.suggest_feedback_event_cluster(e.id, 'pgtap-cluster-analyst', 'missing_process_condition', 'Falta condição', 'Resumo', 0.86, 'iris-cluster-key-v1')->>'status'
       FROM beta.feedback_event AS e WHERE e.idempotency_key = '70a9a734-80c1-4caa-8c3a-65b4d7d25104'),
    'linked_confirmed',
    'a master-confirmed canonical key may categorize later matching events without implying a confirmed cause or knowledge change'
);
SELECT extensions.is(
    (SELECT beta.suggest_feedback_event_cluster(e.id, 'pgtap-cluster-other', 'missing_process_condition', 'Falta condição', 'Resumo', 0.86, 'iris-cluster-key-v1')->>'status'
       FROM beta.feedback_event AS e WHERE e.idempotency_key = '70a9a734-80c1-4caa-8c3a-65b4d7d25106'),
    'linked_confirmed',
    'another actor can join the shared approved key using only their own new event'
);
SELECT extensions.ok(
    (SELECT a.actor_user_id = e.actor_user_id AND a.actor_email = e.actor_email
       FROM beta.feedback_review_audit AS a
       JOIN beta.feedback_event AS e ON e.id = a.object_id
      WHERE a.object_type = 'event' AND a.action = 'assign_cluster'
        AND e.idempotency_key = '70a9a734-80c1-4caa-8c3a-65b4d7d25106'),
    'assignment audit attributes the exact OAuth actor and email of the event'
);
UPDATE beta.feedback_cluster AS c SET status = 'dismissed'
 WHERE c.cluster_key = 'missing_process_condition' AND c.grouping_version = 'iris-cluster-key-v1';
SELECT extensions.is(
    (SELECT beta.suggest_feedback_event_cluster(e.id, 'pgtap-cluster-analyst', 'missing_process_condition', 'Falta condição', 'Resumo', 0.86, 'iris-cluster-key-v1')->>'status'
       FROM beta.feedback_event AS e WHERE e.idempotency_key = '70a9a734-80c1-4caa-8c3a-65b4d7d25105'),
    'dismissed',
    'a master-dismissed key is not silently reintroduced'
);
SELECT extensions.throws_ok(
    $$SELECT beta.suggest_feedback_event_cluster(e.id, 'wrong-actor', 'missing_process_condition', 'Falta condição', 'Resumo', 0.86, 'iris-cluster-key-v1') FROM beta.feedback_event AS e WHERE e.idempotency_key = '70a9a734-80c1-4caa-8c3a-65b4d7d25103'$$,
    '22023', 'feedback event unavailable to this actor',
    'the RPC cannot link another actor’s event'
);
SELECT extensions.throws_ok(
    $$SELECT beta.suggest_feedback_event_cluster(e.id, 'pgtap-cluster-other', 'uncertain_issue', 'Issue', 'Resumo', 0.79, 'iris-cluster-key-v1') FROM beta.feedback_event AS e WHERE e.idempotency_key = '70a9a734-80c1-4caa-8c3a-65b4d7d25103'$$,
    '22023', 'invalid feedback cluster suggestion',
    'suggestions below the minimum confidence are rejected'
);
SELECT extensions.throws_ok(
    $$SELECT beta.suggest_feedback_event_cluster(e.id, 'pgtap-cluster-analyst', 'stale_problem_key', 'Stale', 'Resumo', 0.86, 'iris-cluster-key-v1') FROM beta.feedback_event AS e WHERE e.idempotency_key = '70a9a734-80c1-4caa-8c3a-65b4d7d25107'$$,
    '22023', 'feedback event unavailable to this actor',
    'the RPC rejects events outside the immediate post-record association window'
);

SELECT * FROM extensions.finish();
ROLLBACK;
