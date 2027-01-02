import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

const root = fileURLToPath(new URL("../../", import.meta.url));
function body(name) {
  const sql = readFileSync(resolve(root, "infra/supabase/proposals", name), "utf8").replace(/\r\n/g, "\n");
  const start = sql.indexOf("BEGIN;\n");
  const end = sql.lastIndexOf("COMMIT;");
  if (start < 0 || end < start || sql.slice(end).trim() !== "COMMIT;") throw new Error("Invalid proposal transaction");
  const definition = sql.slice(start + "BEGIN;\n".length, end);
  if (/^\s*(BEGIN|COMMIT|ROLLBACK)\s*;/im.test(definition)) throw new Error("Nested transaction");
  return definition;
}
const candidate = body("search-knowledge-v2-candidate.sql");
const rollback = body("search-knowledge-v2-rollback.sql");
const signature = "beta.search_knowledge_v2(text,integer,text,timestamptz,timestamptz,integer,integer)";
const acl = `(SELECT coalesce(jsonb_agg(to_jsonb(a) ORDER BY a.grantor, a.grantee, a.privilege_type, a.is_grantable), '[]'::jsonb) FROM pg_proc p, LATERAL aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a WHERE p.oid = '${signature}'::regprocedure)`;
const checks = `
DO $acl$
DECLARE f oid := '${signature}'::regprocedure;
BEGIN
  IF NOT has_function_privilege('service_role', f, 'EXECUTE')
     OR has_function_privilege('anon', f, 'EXECUTE')
     OR has_function_privilege('authenticated', f, 'EXECUTE')
     OR EXISTS (SELECT 1 FROM pg_proc p, LATERAL aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
                WHERE p.oid = f AND a.grantee = 0 AND a.privilege_type = 'EXECUTE')
  THEN RAISE EXCEPTION 'Unexpected search function privileges'; END IF;
  IF (SELECT acl FROM pg_temp.original_search_definition) IS DISTINCT FROM ${acl} THEN RAISE EXCEPTION 'Function ACL changed'; END IF;
END;
$acl$;
`;
// Run only in the disposable Supabase CI database. The generator never connects.
process.stdout.write("\\set ON_ERROR_STOP on\nBEGIN;\nSET LOCAL statement_timeout = '30s';\n"
  + "CREATE TEMP TABLE original_search_definition ON COMMIT DROP AS SELECT pg_get_functiondef('" + signature + "'::regprocedure) AS definition, " + acl + " AS acl;\n"
  + candidate + checks + rollback + checks
  + "DO $restore$ BEGIN IF replace((SELECT definition FROM pg_temp.original_search_definition), chr(13), '') IS DISTINCT FROM replace(pg_get_functiondef('" + signature + "'::regprocedure), chr(13), '') THEN RAISE EXCEPTION 'Rollback did not restore function'; END IF; END; $restore$;\n"
  + "ROLLBACK;\n");
