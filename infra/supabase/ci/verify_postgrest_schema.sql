-- CI-only assertion after promoting the disposable Postgres to the full stack.
DO $verify$
BEGIN
  IF pg_catalog.to_regnamespace('beta') IS NULL THEN
    RAISE EXCEPTION 'beta schema was not preserved across full Supabase startup';
  END IF;
END;
$verify$;
