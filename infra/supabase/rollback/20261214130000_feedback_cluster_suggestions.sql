BEGIN;
DROP FUNCTION IF EXISTS beta.suggest_feedback_event_cluster(uuid, text, text, text, text, numeric, text);
DROP INDEX IF EXISTS beta.feedback_cluster_key_unique;
ALTER TABLE beta.feedback_cluster DROP CONSTRAINT IF EXISTS feedback_cluster_key_check;
ALTER TABLE beta.feedback_cluster DROP COLUMN IF EXISTS cluster_key;
COMMIT;
