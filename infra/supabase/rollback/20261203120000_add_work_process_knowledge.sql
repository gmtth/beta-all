-- Safe rollback for 20261203120000_add_work_process_knowledge.sql.
-- This refuses to remove any process, revision, file metadata, extracted text,
-- audit record, or Storage object created after deployment.

BEGIN;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM beta.work_process_audit)
       OR EXISTS (SELECT 1 FROM beta.work_process_file_chunk)
       OR EXISTS (SELECT 1 FROM beta.work_process_file)
       OR EXISTS (SELECT 1 FROM beta.work_process_revision_source)
       OR EXISTS (SELECT 1 FROM beta.work_process_item)
       OR EXISTS (SELECT 1 FROM beta.work_process_revision)
       OR EXISTS (SELECT 1 FROM beta.work_process) THEN
        RAISE EXCEPTION 'rollback refused: work process data or audit history exists; export and review it before a separately approved data migration';
    END IF;
    IF EXISTS (
        SELECT 1 FROM storage.objects
        WHERE bucket_id = 'beta-knowledge-files'
    ) THEN
        RAISE EXCEPTION 'rollback refused: beta-knowledge-files contains objects; preserve/export them before rollback';
    END IF;
    IF EXISTS (
        SELECT 1
        FROM beta.source_record sr
        JOIN beta.source_system ss ON ss.id = sr.source_system_id
        WHERE ss.code = 'work_processes'
    ) THEN
        RAISE EXCEPTION 'rollback refused: indexed source records reference work_processes; preserve and migrate them before rollback';
    END IF;
END;
$$;

DROP FUNCTION IF EXISTS beta.search_work_processes(text, integer);
DROP FUNCTION IF EXISTS beta.record_work_process_file_ingestion(bigint, text, jsonb, text, text, text);
DROP FUNCTION IF EXISTS beta.register_work_process_file(bigint, text, text, text, bigint, text, text, text, text);
DROP FUNCTION IF EXISTS beta.transition_work_process_revision(bigint, text, text, text, text);
DROP FUNCTION IF EXISTS beta.save_work_process_revision(
    text, text, text, text, text, text, text, text, text, jsonb, jsonb, text, text, integer, timestamptz
);

DROP TABLE beta.work_process_audit;
DROP TABLE beta.work_process_file_chunk;
DROP TABLE beta.work_process_file;
DROP TABLE beta.work_process_revision_source;
DROP TABLE beta.work_process_item;
DROP TABLE beta.work_process_revision;
DROP TABLE beta.work_process;

DELETE FROM storage.buckets
WHERE id = 'beta-knowledge-files' AND name = 'beta-knowledge-files' AND public = false;

-- Remove only the row inserted by this migration; retain it if it was edited.
DELETE FROM beta.source_system
WHERE code = 'work_processes' AND name = 'Processos de trabalho';

COMMIT;
