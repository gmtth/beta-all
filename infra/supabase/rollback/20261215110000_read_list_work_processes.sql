-- Rollback for migrations/20261215110000_read_list_work_processes.sql.
REVOKE ALL ON FUNCTION beta.get_work_process_v1(uuid, text, integer, uuid) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION beta.list_work_processes_v1(text, integer, text, uuid) FROM PUBLIC, anon, authenticated, service_role;
DROP FUNCTION beta.get_work_process_v1(uuid, text, integer, uuid);
DROP FUNCTION beta.list_work_processes_v1(text, integer, text, uuid);
