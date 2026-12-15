-- Dropping the RPC prevents future merges but does not undo merge operations already performed.
BEGIN;

DROP FUNCTION beta.merge_feedback_clusters(uuid, uuid, text, text);

COMMIT;
