-- Remove the additive v2 search RPC and its indexes; the previous RPC remains intact.
BEGIN;

REVOKE ALL ON FUNCTION beta.search_work_processes_v2(text, text, integer, integer, boolean)
    FROM PUBLIC, anon, authenticated, service_role;
DROP FUNCTION beta.search_work_processes_v2(text, text, integer, integer, boolean);
DROP INDEX beta.work_process_summary_search_idx;
DROP INDEX beta.work_process_title_search_idx;

COMMIT;
