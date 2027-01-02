BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SELECT extensions.plan(13);
SELECT extensions.has_function('beta', 'get_admin_database_usage_v2', ARRAY[]::text[], 'v2 exists');
SELECT extensions.ok(has_function_privilege('service_role','beta.get_admin_database_usage_v2()','EXECUTE'), 'service role permitted');
SELECT extensions.ok(NOT has_function_privilege('anon','beta.get_admin_database_usage_v2()','EXECUTE'), 'anon denied');
SELECT extensions.ok(NOT has_function_privilege('authenticated','beta.get_admin_database_usage_v2()','EXECUTE'), 'authenticated denied');
SELECT extensions.ok((SELECT prosecdef AND proconfig @> ARRAY['search_path=pg_catalog'] FROM pg_proc WHERE oid='beta.get_admin_database_usage_v2()'::regprocedure), 'fixed search path');
INSERT INTO beta.source_system(code,name) VALUES ('movidesk','Movidesk'),('clickup','ClickUp') ON CONFLICT (code) DO NOTHING;
INSERT INTO beta.source_record(source_system_id,external_id,record_type)
SELECT id, '__usage_test_' || lpad(n::text,3,'0'), 'test' FROM beta.source_system CROSS JOIN generate_series(1,51) n WHERE code='movidesk';
INSERT INTO beta.record_chunk(source_record_id,ordinal,content)
SELECT sr.id, n, 'á' FROM beta.source_record sr JOIN beta.source_system ss ON ss.id=sr.source_system_id
CROSS JOIN generate_series(1,101) n WHERE ss.code='movidesk' AND sr.external_id='__usage_test_001';
SELECT extensions.is((beta.get_admin_database_usage_v2()->'source_samples'->'movidesk'->>'records_sampled')::integer, 50, 'record sample bounded');
SELECT extensions.is((beta.get_admin_database_usage_v2()->'source_samples'->'movidesk'->>'chunks_sampled')::integer, 100, 'chunk sample bounded');
SELECT extensions.is((beta.get_admin_database_usage_v2()->'source_samples'->'movidesk'->>'text_bytes_sampled')::integer, 200, 'UTF8 text bytes');
SELECT extensions.is((beta.get_admin_database_usage_v2()->'source_samples'->'movidesk'->>'complete')::boolean, false, 'partial marked');
SELECT extensions.is((beta.get_admin_database_usage_v2()->'source_samples'->'clickup'->>'records_sampled')::integer, 0, 'empty source');
SELECT extensions.is((beta.get_admin_database_usage_v2()->'source_samples'->'clickup'->>'complete')::boolean, true, 'empty complete');
SELECT extensions.ok((beta.get_admin_database_usage_v2()->>'database_bytes')::bigint > 0, 'physical total retained');
SELECT extensions.ok(NOT ((beta.get_admin_database_usage_v2()->'source_samples'->'movidesk') ? 'content'), 'no content returned');
SELECT * FROM extensions.finish();
ROLLBACK;
