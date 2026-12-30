BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SELECT extensions.plan(11);

INSERT INTO beta.feedback_event (
    idempotency_key, event_type, category, signal_source, feedback_polarity,
    friction_level, actor_status, actor_user_id, actor_email, unidentified_reason, context,
    declared_reason, reason_category, reason_inference, reason_confidence,
    recorded_at, expires_at
) VALUES
    ('70a9a734-80c1-4caa-8c3a-65b4d7d25001', 'feedback', 'answer_quality', 'explicit_user', 'negative', 1,
     'identified', 'pgtap-feedback-analyst', 'pgtap-feedback@example.invalid', NULL,
     '{"goal_summary":"synthetic goal","observed_outcome":"synthetic outcome","identified_gap":"synthetic gap"}',
     NULL, 'slow_response', 'latency may have contributed', 0.8, now() - interval '1 minute', now() + interval '1 day'),
    ('70a9a734-80c1-4caa-8c3a-65b4d7d25002', 'feedback', 'answer_quality', 'explicit_user', 'negative', 1,
     'identified', 'pgtap-feedback-analyst', 'pgtap-feedback@example.invalid', NULL,
     '{"goal_summary":"synthetic goal 2","observed_outcome":"synthetic outcome 2","identified_gap":"synthetic gap 2"}',
     'The user explicitly described a second reason.', 'slow_response', NULL, NULL, now() - interval '2 minutes', now() + interval '1 day'),
    ('70a9a734-80c1-4caa-8c3a-65b4d7d25003', 'feedback', 'answer_quality', 'explicit_user', 'negative', 1,
     'unidentified', NULL, NULL, 'synthetic actor not resolved', '{"goal_summary":"unknown actor goal"}',
     NULL, 'slow_response', NULL, NULL, now() - interval '3 minutes', now() + interval '1 day'),
    ('70a9a734-80c1-4caa-8c3a-65b4d7d25004', 'feedback', 'answer_quality', 'explicit_user', 'negative', 1,
     'identified', 'pgtap-feedback-analyst', 'pgtap-feedback@example.invalid', NULL,
     '{"goal_summary":"expired context"}', NULL, 'slow_response', NULL, NULL,
     now() - interval '100 days', now() - interval '10 days');

INSERT INTO beta.feedback_event_profanity (event_id, exact_term, normalized_term, target)
SELECT e.id, 'Synthetic Term', 'synthetic term', 'beta'
FROM beta.feedback_event AS e
WHERE e.idempotency_key IN (
    '70a9a734-80c1-4caa-8c3a-65b4d7d25001',
    '70a9a734-80c1-4caa-8c3a-65b4d7d25002',
    '70a9a734-80c1-4caa-8c3a-65b4d7d25003',
    '70a9a734-80c1-4caa-8c3a-65b4d7d25004'
);

SELECT extensions.ok(
    pg_catalog.to_regprocedure('beta.list_feedback_profanity_events(text,text,text,boolean,text,integer,integer,integer)') IS NOT NULL,
    'profanity context RPC exists with a bounded, explicit filter contract'
);
SELECT extensions.ok(
    (SELECT p.prosecdef FROM pg_catalog.pg_proc AS p
      WHERE p.oid = pg_catalog.to_regprocedure('beta.list_feedback_profanity_events(text,text,text,boolean,text,integer,integer,integer)')),
    'profanity context RPC runs as a security definer'
);
SELECT extensions.ok(
    pg_catalog.has_function_privilege('service_role', 'beta.list_feedback_profanity_events(text,text,text,boolean,text,integer,integer,integer)', 'EXECUTE'),
    'service_role can execute the RPC for the master-only server route'
);
SELECT extensions.ok(
    NOT pg_catalog.has_function_privilege('anon', 'beta.list_feedback_profanity_events(text,text,text,boolean,text,integer,integer,integer)', 'EXECUTE')
    AND NOT pg_catalog.has_function_privilege('authenticated', 'beta.list_feedback_profanity_events(text,text,text,boolean,text,integer,integer,integer)', 'EXECUTE'),
    'anon and authenticated roles cannot execute the RPC directly'
);
SELECT extensions.throws_ok(
    $$SELECT * FROM beta.list_feedback_profanity_events('', 'beta', NULL, false, 'unknown', 1, 25, 0)$$,
    '22023',
    'invalid profanity event listing request',
    'invalid term filters are rejected before querying data'
);
SELECT extensions.is(
    (SELECT count(*)::integer FROM beta.list_feedback_profanity_events('synthetic term', 'beta', 'pgtap-feedback-analyst', true, 'slow_response', 1, 1, 0)),
    1,
    'identified context is filtered to the selected analyst and honors the page limit'
);
SELECT extensions.is(
    (SELECT count(*)::integer FROM beta.list_feedback_profanity_events('synthetic term', 'beta', 'pgtap-feedback-analyst', true, 'slow_response', 1, 1, 1)),
    1,
    'identified context pagination returns the next matching event'
);
SELECT extensions.ok(
    (SELECT actor_email IS NULL AND event_id IS NOT NULL
     FROM beta.list_feedback_profanity_events('synthetic term', 'beta', NULL, false, 'slow_response', 1, 25, 0)),
    'unidentified events are queryable without exposing an email'
);
SELECT extensions.is(
    (SELECT count(*)::integer FROM beta.list_feedback_profanity_events('synthetic term', 'other_person', 'pgtap-feedback-analyst', true, 'slow_response', 1, 25, 0)),
    0,
    'a different profanity target does not expose matching events'
);
SELECT extensions.is(
    (SELECT count(*)::integer FROM beta.list_feedback_profanity_events('synthetic term', 'beta', 'pgtap-feedback-analyst', true, 'tool_error', 1, 25, 0)),
    0,
    'a different reason category does not expose matching events'
);
SELECT extensions.is(
    (SELECT count(*)::integer FROM beta.list_feedback_profanity_events('synthetic term', 'beta', 'pgtap-feedback-analyst', true, 'slow_response', 1, 25, 0)),
    2,
    'expired individual context is excluded while current retained events remain visible'
);

SELECT * FROM extensions.finish();
ROLLBACK;
