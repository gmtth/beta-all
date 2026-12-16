-- Rollback for migrations/20261215120000_read_work_process_proposals.sql.
REVOKE ALL ON FUNCTION beta.list_work_process_proposals_v1(text, integer, integer, timestamptz, uuid) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION beta.get_work_process_proposal_v1(uuid) FROM PUBLIC, anon, authenticated, service_role;
DROP FUNCTION beta.get_work_process_proposal_v1(uuid);
DROP FUNCTION beta.list_work_process_proposals_v1(text, integer, integer, timestamptz, uuid);
