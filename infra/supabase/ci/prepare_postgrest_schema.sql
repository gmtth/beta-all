-- CI-only bootstrap so PostgREST can load the beta schema before migrations run.
-- Run only against the disposable local database; never against a linked project.
CREATE SCHEMA IF NOT EXISTS beta;
