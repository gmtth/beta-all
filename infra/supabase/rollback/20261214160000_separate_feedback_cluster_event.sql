-- Dropping the RPC prevents future separations but does not restore cluster links
-- changed by completed operations. The audit metadata column is retained to avoid
-- deleting traceability for past operations; it may also be used by later RPCs.
BEGIN;

DROP FUNCTION beta.separate_feedback_cluster_event(uuid, uuid, text, text);

COMMIT;
