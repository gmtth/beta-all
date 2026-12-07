-- Operational rollback for 20261203130000_process_work_knowledge.sql.
-- Preserve all process content, proposals, revisions, and audit history.
-- Disable the source for new application use; do not drop tables or rows.

BEGIN;

UPDATE beta.source_system
SET active = false
WHERE code = 'work_processes';

REVOKE ALL ON TABLE
    beta.work_process,
    beta.work_process_item,
    beta.work_process_item_revision,
    beta.work_process_proposal,
    beta.work_process_proposal_change,
    beta.work_process_relation,
    beta.work_process_audit
FROM PUBLIC, anon, authenticated, service_role;

REVOKE ALL ON FUNCTION beta.search_work_processes(text, text, integer) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION beta.submit_work_process_proposal(jsonb, text, text) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION beta.list_work_process_proposals(text, integer, integer) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION beta.review_work_process_proposal(uuid, text, text, text, text, jsonb) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION beta.apply_work_process_proposal(uuid, text, text) FROM PUBLIC, anon, authenticated, service_role;

COMMIT;
