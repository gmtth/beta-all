-- Add versioned, auditable work processes and private file-backed evidence.
-- Existing knowledge tables, sources, RPCs, grants, and records are preserved.

BEGIN;

-- A stable logical source key lets source-listing clients discover this area
-- without relying on a numeric ID or replacing existing source rows.
INSERT INTO beta.source_system (code, name, active)
VALUES ('work_processes', 'Processos de trabalho', true)
ON CONFLICT (code) DO NOTHING;

CREATE TABLE IF NOT EXISTS beta.work_process (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    slug text NOT NULL UNIQUE,
    title text NOT NULL,
    domain text NOT NULL,
    objective text NOT NULL,
    expected_outcome text NOT NULL,
    functional_owner text NOT NULL,
    created_by_user_id text NOT NULL,
    created_by_email text NOT NULL,
    updated_by_user_id text NOT NULL,
    updated_by_email text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT work_process_slug_check CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
    CONSTRAINT work_process_title_check CHECK (length(btrim(title)) BETWEEN 1 AND 240),
    CONSTRAINT work_process_domain_check CHECK (length(btrim(domain)) BETWEEN 1 AND 120),
    CONSTRAINT work_process_objective_check CHECK (length(btrim(objective)) BETWEEN 1 AND 2000),
    CONSTRAINT work_process_outcome_check CHECK (length(btrim(expected_outcome)) BETWEEN 1 AND 2000),
    CONSTRAINT work_process_owner_check CHECK (length(btrim(functional_owner)) BETWEEN 1 AND 240),
    CONSTRAINT work_process_created_identity_check CHECK (
        length(btrim(created_by_user_id)) BETWEEN 1 AND 200
        AND length(btrim(created_by_email)) BETWEEN 3 AND 320
    ),
    CONSTRAINT work_process_updated_identity_check CHECK (
        length(btrim(updated_by_user_id)) BETWEEN 1 AND 200
        AND length(btrim(updated_by_email)) BETWEEN 3 AND 320
    )
);

COMMENT ON TABLE beta.work_process IS
    'Stable identity for a work process; normative content lives in immutable, versioned revisions.';
COMMENT ON COLUMN beta.work_process.slug IS
    'Stable human-readable key; never derived from a numeric database ID.';
COMMENT ON COLUMN beta.work_process.functional_owner IS
    'Functional role or team responsible for process correctness, not an authorization grant.';

CREATE TABLE IF NOT EXISTS beta.work_process_revision (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    process_id bigint NOT NULL REFERENCES beta.work_process(id) ON DELETE RESTRICT,
    version integer NOT NULL,
    status text NOT NULL DEFAULT 'draft',
    process_title text NOT NULL,
    domain text NOT NULL,
    objective text NOT NULL,
    expected_outcome text NOT NULL,
    functional_owner text NOT NULL,
    content text NOT NULL,
    applicable_scope text NOT NULL,
    change_reason text NOT NULL,
    created_by_user_id text NOT NULL,
    created_by_email text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    approved_by_user_id text,
    approved_by_email text,
    approved_at timestamptz,
    effective_from timestamptz,
    effective_to timestamptz,
    replaces_revision_id bigint REFERENCES beta.work_process_revision(id) ON DELETE RESTRICT,
    last_reviewed_at timestamptz,
    next_review_at timestamptz,
    CONSTRAINT work_process_revision_version_key UNIQUE (process_id, version),
    CONSTRAINT work_process_revision_version_check CHECK (version > 0),
    CONSTRAINT work_process_revision_status_check CHECK (
        status IN ('draft', 'proposed', 'active', 'superseded', 'rejected', 'archived')
    ),
    CONSTRAINT work_process_revision_title_check CHECK (length(btrim(process_title)) BETWEEN 1 AND 240),
    CONSTRAINT work_process_revision_domain_check CHECK (length(btrim(domain)) BETWEEN 1 AND 120),
    CONSTRAINT work_process_revision_objective_check CHECK (length(btrim(objective)) BETWEEN 1 AND 2000),
    CONSTRAINT work_process_revision_outcome_check CHECK (length(btrim(expected_outcome)) BETWEEN 1 AND 2000),
    CONSTRAINT work_process_revision_owner_check CHECK (length(btrim(functional_owner)) BETWEEN 1 AND 240),
    CONSTRAINT work_process_revision_content_check CHECK (length(btrim(content)) BETWEEN 1 AND 20000),
    CONSTRAINT work_process_revision_scope_check CHECK (length(btrim(applicable_scope)) BETWEEN 1 AND 4000),
    CONSTRAINT work_process_revision_reason_check CHECK (length(btrim(change_reason)) BETWEEN 1 AND 2000),
    CONSTRAINT work_process_revision_created_identity_check CHECK (
        length(btrim(created_by_user_id)) BETWEEN 1 AND 200
        AND length(btrim(created_by_email)) BETWEEN 3 AND 320
    ),
    CONSTRAINT work_process_revision_approval_pair_check CHECK (
        (approved_by_user_id IS NULL AND approved_by_email IS NULL AND approved_at IS NULL)
        OR (length(btrim(approved_by_user_id)) BETWEEN 1 AND 200
            AND length(btrim(approved_by_email)) BETWEEN 3 AND 320 AND approved_at IS NOT NULL)
    ),
    CONSTRAINT work_process_revision_active_approval_check CHECK (
        status <> 'active' OR (approved_at IS NOT NULL AND effective_from IS NOT NULL)
    ),
    CONSTRAINT work_process_revision_effective_window_check CHECK (
        effective_to IS NULL OR (effective_from IS NOT NULL AND effective_to > effective_from)
    ),
    CONSTRAINT work_process_revision_review_window_check CHECK (
        next_review_at IS NULL OR last_reviewed_at IS NULL OR next_review_at > last_reviewed_at
    ),
    CONSTRAINT work_process_revision_no_self_replacement_check CHECK (
        replaces_revision_id IS NULL OR replaces_revision_id <> id
    )
);

COMMENT ON TABLE beta.work_process_revision IS
    'Append-only process versions; active means approved and currently in force. A newer version never overwrites historical content.';
COMMENT ON COLUMN beta.work_process_revision.process_title IS
    'Snapshot of the process identity metadata at this revision, so historical revisions remain interpretable.';
COMMENT ON COLUMN beta.work_process_revision.status IS
    'Controlled lifecycle: draft, proposed, active, superseded, rejected, archived.';
COMMENT ON COLUMN beta.work_process_revision.replaces_revision_id IS
    'Optional explicit link to the earlier revision this revision replaces.';

CREATE UNIQUE INDEX IF NOT EXISTS work_process_one_active_revision_idx
    ON beta.work_process_revision (process_id)
    WHERE status = 'active';
CREATE INDEX IF NOT EXISTS work_process_revision_process_version_idx
    ON beta.work_process_revision (process_id, version DESC);
CREATE INDEX IF NOT EXISTS work_process_revision_review_due_idx
    ON beta.work_process_revision (next_review_at)
    WHERE status = 'active' AND next_review_at IS NOT NULL;

CREATE TABLE IF NOT EXISTS beta.work_process_item (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    revision_id bigint NOT NULL REFERENCES beta.work_process_revision(id) ON DELETE RESTRICT,
    position integer,
    item_type text NOT NULL,
    title text NOT NULL,
    body text NOT NULL,
    actor text,
    condition_text text,
    trigger_text text,
    input_text text,
    action_text text,
    decision_text text,
    priority_text text,
    exception_text text,
    escalation_text text,
    expected_result text,
    evidence_required text,
    completion_criteria text,
    metric text,
    prohibited_action text,
    metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
    search_vector tsvector GENERATED ALWAYS AS (
        to_tsvector('simple'::regconfig, concat_ws(' ', title, body, actor,
            condition_text, trigger_text, input_text, action_text, decision_text,
            priority_text, exception_text, escalation_text, expected_result,
            evidence_required, completion_criteria, metric, prohibited_action))
    ) STORED,
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT work_process_item_position_check CHECK (position IS NULL OR position >= 0),
    CONSTRAINT work_process_item_type_check CHECK (
        item_type IN ('principle', 'rule', 'condition', 'step', 'decision', 'exception',
                      'escalation', 'evidence', 'outcome', 'metric', 'prohibition', 'other')
    ),
    CONSTRAINT work_process_item_title_check CHECK (length(btrim(title)) BETWEEN 1 AND 240),
    CONSTRAINT work_process_item_body_check CHECK (length(btrim(body)) BETWEEN 1 AND 5000),
    CONSTRAINT work_process_item_optional_text_limits_check CHECK (
        coalesce(length(actor), 0) <= 240
        AND coalesce(length(condition_text), 0) <= 2000
        AND coalesce(length(trigger_text), 0) <= 2000
        AND coalesce(length(input_text), 0) <= 2000
        AND coalesce(length(action_text), 0) <= 3000
        AND coalesce(length(decision_text), 0) <= 2000
        AND coalesce(length(priority_text), 0) <= 500
        AND coalesce(length(exception_text), 0) <= 3000
        AND coalesce(length(escalation_text), 0) <= 2000
        AND coalesce(length(expected_result), 0) <= 2000
        AND coalesce(length(evidence_required), 0) <= 2000
        AND coalesce(length(completion_criteria), 0) <= 2000
        AND coalesce(length(metric), 0) <= 1000
        AND coalesce(length(prohibited_action), 0) <= 2000
        AND octet_length(metadata::text) <= 12000
    ),
    CONSTRAINT work_process_item_metadata_check CHECK (jsonb_typeof(metadata) = 'object'),
    CONSTRAINT work_process_item_revision_position_key UNIQUE (revision_id, position)
);

COMMENT ON TABLE beta.work_process_item IS
    'Atomic, typed and searchable statements attached to exactly one process revision.';
COMMENT ON COLUMN beta.work_process_item.position IS
    'Optional display order; principles may have no order, while ordered steps use a non-negative value.';
COMMENT ON COLUMN beta.work_process_item.search_vector IS
    'Generated lexical index over the item text; embeddings are not created by this migration.';

CREATE INDEX IF NOT EXISTS work_process_item_search_idx ON beta.work_process_item USING gin (search_vector);
CREATE INDEX IF NOT EXISTS work_process_item_revision_order_idx
    ON beta.work_process_item (revision_id, position NULLS FIRST, id);

CREATE TABLE IF NOT EXISTS beta.work_process_revision_source (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    revision_id bigint NOT NULL REFERENCES beta.work_process_revision(id) ON DELETE RESTRICT,
    source_record_id bigint REFERENCES beta.source_record(id) ON DELETE RESTRICT,
    source_url text,
    source_label text,
    locator jsonb NOT NULL DEFAULT '{}'::jsonb,
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT work_process_revision_source_reference_check CHECK (
        source_record_id IS NOT NULL OR nullif(btrim(source_url), '') IS NOT NULL
    ),
    CONSTRAINT work_process_revision_source_url_check CHECK (
        source_url IS NULL OR length(source_url) <= 2000
    ),
    CONSTRAINT work_process_revision_source_label_check CHECK (
        source_label IS NULL OR length(source_label) <= 300
    ),
    CONSTRAINT work_process_revision_source_locator_check CHECK (
        jsonb_typeof(locator) = 'object' AND octet_length(locator::text) <= 4000
    )
);

CREATE UNIQUE INDEX IF NOT EXISTS work_process_revision_source_record_key
    ON beta.work_process_revision_source (revision_id, source_record_id)
    WHERE source_record_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS work_process_revision_source_revision_idx
    ON beta.work_process_revision_source (revision_id, id);

COMMENT ON TABLE beta.work_process_revision_source IS
    'Traceable provenance for a revision, optionally linked to an existing indexed record and its page/section/row locator.';

CREATE TABLE IF NOT EXISTS beta.work_process_file (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    revision_id bigint NOT NULL REFERENCES beta.work_process_revision(id) ON DELETE RESTRICT,
    object_path text NOT NULL UNIQUE,
    original_filename text NOT NULL,
    mime_type text NOT NULL,
    size_bytes bigint NOT NULL,
    sha256 text NOT NULL,
    classification text NOT NULL DEFAULT 'internal',
    ingestion_status text NOT NULL DEFAULT 'uploaded',
    safe_error text,
    ingestion_attempts integer NOT NULL DEFAULT 0,
    last_attempt_at timestamptz,
    uploaded_by_user_id text NOT NULL,
    uploaded_by_email text NOT NULL,
    uploaded_at timestamptz NOT NULL DEFAULT now(),
    indexed_at timestamptz,
    CONSTRAINT work_process_file_name_check CHECK (length(btrim(original_filename)) BETWEEN 1 AND 500),
    CONSTRAINT work_process_file_mime_check CHECK (length(btrim(mime_type)) BETWEEN 1 AND 160),
    CONSTRAINT work_process_file_size_check CHECK (size_bytes > 0),
    CONSTRAINT work_process_file_hash_check CHECK (sha256 ~ '^[a-f0-9]{64}$'),
    CONSTRAINT work_process_file_classification_check CHECK (classification IN ('internal', 'shareable')),
    CONSTRAINT work_process_file_status_check CHECK (
        ingestion_status IN ('uploaded', 'extracting', 'indexed', 'failed')
    ),
    CONSTRAINT work_process_file_error_check CHECK (safe_error IS NULL OR safe_error IN (
        'storage_upload_failed', 'unsupported_file_type', 'file_size_limit',
        'text_extraction_failed', 'ocr_failed', 'index_write_failed', 'unknown_ingestion_error'
    )),
    CONSTRAINT work_process_file_attempts_check CHECK (ingestion_attempts >= 0),
    CONSTRAINT work_process_file_uploaded_identity_check CHECK (
        length(btrim(uploaded_by_user_id)) BETWEEN 1 AND 200
        AND length(btrim(uploaded_by_email)) BETWEEN 3 AND 320
    ),
    CONSTRAINT work_process_file_indexed_state_check CHECK (
        ingestion_status <> 'indexed' OR indexed_at IS NOT NULL
    )
);

COMMENT ON TABLE beta.work_process_file IS
    'Metadata for a private Supabase Storage object; binary bytes never live in PostgreSQL columns.';
COMMENT ON COLUMN beta.work_process_file.safe_error IS
    'Allowlisted error category only; never store parser traces, credentials, raw messages or document text here.';
COMMENT ON COLUMN beta.work_process_file.object_path IS
    'Private Storage object path, accessible only through the authorized backend.';

CREATE INDEX IF NOT EXISTS work_process_file_revision_idx ON beta.work_process_file (revision_id, id);
CREATE INDEX IF NOT EXISTS work_process_file_retry_idx
    ON beta.work_process_file (last_attempt_at NULLS FIRST, id)
    WHERE ingestion_status IN ('uploaded', 'failed');

CREATE TABLE IF NOT EXISTS beta.work_process_file_chunk (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    file_id bigint NOT NULL REFERENCES beta.work_process_file(id) ON DELETE RESTRICT,
    ordinal integer NOT NULL,
    section_title text NOT NULL DEFAULT '',
    content text NOT NULL,
    locator jsonb NOT NULL DEFAULT '{}'::jsonb,
    search_vector tsvector GENERATED ALWAYS AS (
        to_tsvector('simple'::regconfig, concat_ws(' ', section_title, content))
    ) STORED,
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT work_process_file_chunk_ordinal_check CHECK (ordinal >= 0),
    CONSTRAINT work_process_file_chunk_section_check CHECK (length(section_title) <= 240),
    CONSTRAINT work_process_file_chunk_content_check CHECK (length(btrim(content)) BETWEEN 1 AND 5000),
    CONSTRAINT work_process_file_chunk_locator_check CHECK (jsonb_typeof(locator) = 'object'),
    CONSTRAINT work_process_file_chunk_file_ordinal_key UNIQUE (file_id, ordinal)
);

COMMENT ON TABLE beta.work_process_file_chunk IS
    'Text extracted by the future Worker/MCP pipeline, with page/sheet/section locators for citations.';
COMMENT ON COLUMN beta.work_process_file_chunk.locator IS
    'Structured location such as page, heading, workbook sheet, row or OCR region; extraction is not performed by SQL.';

CREATE INDEX IF NOT EXISTS work_process_file_chunk_search_idx ON beta.work_process_file_chunk USING gin (search_vector);
CREATE INDEX IF NOT EXISTS work_process_file_chunk_file_idx ON beta.work_process_file_chunk (file_id, ordinal);

CREATE TABLE IF NOT EXISTS beta.work_process_audit (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    process_id bigint NOT NULL REFERENCES beta.work_process(id) ON DELETE RESTRICT,
    revision_id bigint REFERENCES beta.work_process_revision(id) ON DELETE RESTRICT,
    file_id bigint REFERENCES beta.work_process_file(id) ON DELETE RESTRICT,
    action text NOT NULL,
    actor_user_id text NOT NULL,
    actor_email text NOT NULL,
    reason text,
    details jsonb NOT NULL DEFAULT '{}'::jsonb,
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT work_process_audit_action_check CHECK (
        action IN ('process_created', 'process_identity_updated', 'revision_created',
                   'revision_proposed', 'revision_approved', 'revision_rejected',
                   'revision_superseded', 'revision_archived', 'file_uploaded',
                   'file_extract_started', 'file_indexed', 'file_failed')
    ),
    CONSTRAINT work_process_audit_identity_check CHECK (
        length(btrim(actor_user_id)) BETWEEN 1 AND 200
        AND length(btrim(actor_email)) BETWEEN 3 AND 320
    ),
    CONSTRAINT work_process_audit_reason_check CHECK (reason IS NULL OR length(reason) <= 2000),
    CONSTRAINT work_process_audit_details_check CHECK (
        jsonb_typeof(details) = 'object' AND octet_length(details::text) <= 8000
    )
);

COMMENT ON TABLE beta.work_process_audit IS
    'Append-only lifecycle and file-ingestion audit; actor identity is injected only by the verified backend.';

CREATE INDEX IF NOT EXISTS work_process_audit_process_time_idx
    ON beta.work_process_audit (process_id, created_at DESC);
CREATE INDEX IF NOT EXISTS work_process_audit_revision_time_idx
    ON beta.work_process_audit (revision_id, created_at DESC)
    WHERE revision_id IS NOT NULL;

-- All new tables are backend-only. RLS is enabled without client policies;
-- no direct table DML is granted to API roles.
ALTER TABLE beta.work_process ENABLE ROW LEVEL SECURITY;
ALTER TABLE beta.work_process_revision ENABLE ROW LEVEL SECURITY;
ALTER TABLE beta.work_process_item ENABLE ROW LEVEL SECURITY;
ALTER TABLE beta.work_process_revision_source ENABLE ROW LEVEL SECURITY;
ALTER TABLE beta.work_process_file ENABLE ROW LEVEL SECURITY;
ALTER TABLE beta.work_process_file_chunk ENABLE ROW LEVEL SECURITY;
ALTER TABLE beta.work_process_audit ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE beta.work_process, beta.work_process_revision,
    beta.work_process_item, beta.work_process_revision_source,
    beta.work_process_file, beta.work_process_file_chunk,
    beta.work_process_audit FROM PUBLIC, anon, authenticated, service_role;

-- This bucket is private and has no storage.objects policies. The Worker uses
-- its existing server-side secret after OAuth authorization; never expose it to a client.
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM storage.buckets WHERE name = 'beta-knowledge-files' AND id <> 'beta-knowledge-files') THEN
        RAISE EXCEPTION 'Storage bucket name beta-knowledge-files is already in use; inspect it before applying this migration';
    END IF;
    IF EXISTS (SELECT 1 FROM storage.buckets WHERE id = 'beta-knowledge-files' AND public) THEN
        RAISE EXCEPTION 'Storage bucket beta-knowledge-files is public; inspect it before applying this migration';
    END IF;
    INSERT INTO storage.buckets (id, name, public)
    VALUES ('beta-knowledge-files', 'beta-knowledge-files', false)
    ON CONFLICT (id) DO NOTHING;
END;
$$;

CREATE OR REPLACE FUNCTION beta.save_work_process_revision(
    p_slug text,
    p_title text,
    p_domain text,
    p_objective text,
    p_expected_outcome text,
    p_functional_owner text,
    p_applicable_scope text,
    p_content text,
    p_change_reason text,
    p_items jsonb,
    p_sources jsonb,
    p_actor_user_id text,
    p_actor_email text,
    p_expected_version integer DEFAULT NULL,
    p_next_review_at timestamptz DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
    v_process_id bigint;
    v_revision_id bigint;
    v_version integer;
    v_existing boolean;
    v_item jsonb;
    v_source jsonb;
    v_item_count integer := 0;
    v_source_count integer := 0;
    v_position integer;
    v_item_type text;
    v_actor_email text;
    v_old_identity jsonb;
BEGIN
    v_actor_email := lower(btrim(p_actor_email));
    IF p_slug IS NULL OR p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$'
       OR p_title IS NULL OR length(btrim(p_title)) NOT BETWEEN 1 AND 240
       OR p_domain IS NULL OR length(btrim(p_domain)) NOT BETWEEN 1 AND 120
       OR p_objective IS NULL OR length(btrim(p_objective)) NOT BETWEEN 1 AND 2000
       OR p_expected_outcome IS NULL OR length(btrim(p_expected_outcome)) NOT BETWEEN 1 AND 2000
       OR p_functional_owner IS NULL OR length(btrim(p_functional_owner)) NOT BETWEEN 1 AND 240
       OR p_applicable_scope IS NULL OR length(btrim(p_applicable_scope)) NOT BETWEEN 1 AND 4000
       OR p_content IS NULL OR length(btrim(p_content)) NOT BETWEEN 1 AND 20000
       OR p_change_reason IS NULL OR length(btrim(p_change_reason)) NOT BETWEEN 1 AND 2000
       OR p_next_review_at IS NOT NULL AND p_next_review_at <= now()
       OR p_items IS NULL OR CASE WHEN jsonb_typeof(p_items) = 'array'
            THEN jsonb_array_length(p_items) NOT BETWEEN 1 AND 200 ELSE true END
       OR p_sources IS NULL OR CASE WHEN jsonb_typeof(p_sources) = 'array'
            THEN jsonb_array_length(p_sources) > 50 ELSE true END
       OR p_actor_user_id IS NULL OR length(btrim(p_actor_user_id)) NOT BETWEEN 1 AND 200
       OR v_actor_email IS NULL OR v_actor_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' THEN
        RAISE EXCEPTION 'invalid work process revision payload' USING ERRCODE = '22023';
    END IF;

    -- Serialize competing creates/updates for the same stable process key.
    PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_slug, 0));
    SELECT id INTO v_process_id FROM beta.work_process WHERE slug = p_slug FOR UPDATE;
    v_existing := FOUND;
    IF v_existing THEN
        SELECT jsonb_build_object('title', title, 'domain', domain, 'objective', objective,
            'expected_outcome', expected_outcome, 'functional_owner', functional_owner)
        INTO v_old_identity FROM beta.work_process WHERE id = v_process_id;
        SELECT coalesce(max(version), 0) INTO v_version
        FROM beta.work_process_revision WHERE process_id = v_process_id;
        IF p_expected_version IS DISTINCT FROM v_version THEN
            RAISE EXCEPTION 'work process version conflict' USING ERRCODE = '40001';
        END IF;
        UPDATE beta.work_process SET
            title = btrim(p_title), domain = btrim(p_domain), objective = btrim(p_objective),
            expected_outcome = btrim(p_expected_outcome), functional_owner = btrim(p_functional_owner),
            updated_by_user_id = btrim(p_actor_user_id), updated_by_email = v_actor_email,
            updated_at = now()
        WHERE id = v_process_id;
    ELSE
        IF p_expected_version IS NOT NULL THEN
            RAISE EXCEPTION 'work process version conflict' USING ERRCODE = '40001';
        END IF;
        INSERT INTO beta.work_process (
            slug, title, domain, objective, expected_outcome, functional_owner,
            created_by_user_id, created_by_email, updated_by_user_id, updated_by_email
        ) VALUES (
            p_slug, btrim(p_title), btrim(p_domain), btrim(p_objective),
            btrim(p_expected_outcome), btrim(p_functional_owner),
            btrim(p_actor_user_id), v_actor_email, btrim(p_actor_user_id), v_actor_email
        ) RETURNING id INTO v_process_id;
        v_version := 0;
    END IF;

    INSERT INTO beta.work_process_revision (
        process_id, version, status, process_title, domain, objective, expected_outcome,
        functional_owner, content, applicable_scope, change_reason, next_review_at,
        created_by_user_id, created_by_email, replaces_revision_id
    ) VALUES (
        v_process_id, v_version + 1, 'draft', btrim(p_title), btrim(p_domain),
        btrim(p_objective), btrim(p_expected_outcome), btrim(p_functional_owner),
        btrim(p_content), btrim(p_applicable_scope), btrim(p_change_reason), p_next_review_at,
        btrim(p_actor_user_id), v_actor_email,
        (SELECT id FROM beta.work_process_revision WHERE process_id = v_process_id ORDER BY version DESC LIMIT 1)
    ) RETURNING id INTO v_revision_id;

    FOR v_item IN SELECT value FROM jsonb_array_elements(p_items) AS entries(value) LOOP
        IF jsonb_typeof(v_item) <> 'object'
           OR jsonb_typeof(v_item->'item_type') <> 'string'
           OR jsonb_typeof(v_item->'title') <> 'string'
           OR jsonb_typeof(v_item->'body') <> 'string'
           OR (v_item ? 'metadata' AND jsonb_typeof(v_item->'metadata') <> 'object') THEN
            RAISE EXCEPTION 'invalid work process item' USING ERRCODE = '22023';
        END IF;
        v_item_type := v_item->>'item_type';
        IF v_item_type NOT IN ('principle', 'rule', 'condition', 'step', 'decision', 'exception',
                               'escalation', 'evidence', 'outcome', 'metric', 'prohibition', 'other')
           OR length(btrim(v_item->>'title')) NOT BETWEEN 1 AND 240
           OR length(btrim(v_item->>'body')) NOT BETWEEN 1 AND 5000 THEN
            RAISE EXCEPTION 'invalid work process item' USING ERRCODE = '22023';
        END IF;
        v_position := NULL;
        IF v_item ? 'position' AND jsonb_typeof(v_item->'position') <> 'null' THEN
            IF jsonb_typeof(v_item->'position') <> 'number' THEN
                RAISE EXCEPTION 'invalid work process item position' USING ERRCODE = '22023';
            END IF;
            v_position := (v_item->>'position')::integer;
        END IF;
        INSERT INTO beta.work_process_item (
            revision_id, position, item_type, title, body, actor, condition_text,
            trigger_text, input_text, action_text, decision_text, priority_text,
            exception_text, escalation_text, expected_result, evidence_required,
            completion_criteria, metric, prohibited_action, metadata
        ) VALUES (
            v_revision_id, v_position, v_item_type, btrim(v_item->>'title'), btrim(v_item->>'body'),
            nullif(btrim(v_item->>'actor'), ''), nullif(btrim(v_item->>'condition'), ''),
            nullif(btrim(v_item->>'trigger'), ''), nullif(btrim(v_item->>'input'), ''),
            nullif(btrim(v_item->>'action'), ''), nullif(btrim(v_item->>'decision'), ''),
            nullif(btrim(v_item->>'priority'), ''), nullif(btrim(v_item->>'exception'), ''),
            nullif(btrim(v_item->>'escalation'), ''), nullif(btrim(v_item->>'expected_result'), ''),
            nullif(btrim(v_item->>'evidence_required'), ''), nullif(btrim(v_item->>'completion_criteria'), ''),
            nullif(btrim(v_item->>'metric'), ''), nullif(btrim(v_item->>'prohibited_action'), ''),
            coalesce(v_item->'metadata', '{}'::jsonb)
        );
        v_item_count := v_item_count + 1;
    END LOOP;

    FOR v_source IN SELECT value FROM jsonb_array_elements(p_sources) AS entries(value) LOOP
        IF jsonb_typeof(v_source) <> 'object'
           OR (v_source ? 'locator' AND jsonb_typeof(v_source->'locator') <> 'object') THEN
            RAISE EXCEPTION 'invalid work process provenance' USING ERRCODE = '22023';
        END IF;
        IF nullif(btrim(v_source->>'source_record_id'), '') IS NOT NULL
           AND (v_source->>'source_record_id') !~ '^[0-9]{1,20}$' THEN
            RAISE EXCEPTION 'invalid work process source record reference' USING ERRCODE = '22023';
        END IF;
        IF nullif(btrim(v_source->>'source_record_id'), '') IS NULL
           AND nullif(btrim(v_source->>'source_url'), '') IS NULL THEN
            RAISE EXCEPTION 'work process provenance requires a source record or URL' USING ERRCODE = '22023';
        END IF;
        INSERT INTO beta.work_process_revision_source (
            revision_id, source_record_id, source_url, source_label, locator
        ) VALUES (
            v_revision_id,
            nullif(v_source->>'source_record_id', '')::bigint,
            nullif(btrim(v_source->>'source_url'), ''),
            nullif(btrim(v_source->>'source_label'), ''),
            coalesce(v_source->'locator', '{}'::jsonb)
        );
        v_source_count := v_source_count + 1;
    END LOOP;

    IF NOT v_existing THEN
        INSERT INTO beta.work_process_audit (process_id, revision_id, action, actor_user_id, actor_email, reason)
        VALUES (v_process_id, v_revision_id, 'process_created', btrim(p_actor_user_id), v_actor_email, btrim(p_change_reason));
    ELSIF v_old_identity IS DISTINCT FROM jsonb_build_object(
        'title', btrim(p_title), 'domain', btrim(p_domain), 'objective', btrim(p_objective),
        'expected_outcome', btrim(p_expected_outcome), 'functional_owner', btrim(p_functional_owner)
    ) THEN
        INSERT INTO beta.work_process_audit (process_id, revision_id, action, actor_user_id, actor_email, reason, details)
        VALUES (v_process_id, v_revision_id, 'process_identity_updated', btrim(p_actor_user_id), v_actor_email,
            btrim(p_change_reason), jsonb_build_object('before', v_old_identity, 'after',
                jsonb_build_object('title', btrim(p_title), 'domain', btrim(p_domain),
                    'objective', btrim(p_objective), 'expected_outcome', btrim(p_expected_outcome),
                    'functional_owner', btrim(p_functional_owner))));
    END IF;
    INSERT INTO beta.work_process_audit (process_id, revision_id, action, actor_user_id, actor_email, reason, details)
    VALUES (v_process_id, v_revision_id, 'revision_created', btrim(p_actor_user_id), v_actor_email,
            btrim(p_change_reason), jsonb_build_object('version', v_version + 1, 'items', v_item_count, 'sources', v_source_count));

    RETURN jsonb_build_object('process_id', v_process_id, 'revision_id', v_revision_id, 'version', v_version + 1, 'status', 'draft');
END;
$$;

CREATE OR REPLACE FUNCTION beta.transition_work_process_revision(
    p_revision_id bigint,
    p_new_status text,
    p_reason text,
    p_actor_user_id text,
    p_actor_email text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
    v_process_id bigint;
    v_old_status text;
    v_actor_email text := lower(btrim(p_actor_email));
    v_action text;
    v_previous_revision_id bigint;
BEGIN
    IF p_revision_id IS NULL OR p_new_status IS NULL
       OR p_new_status NOT IN ('proposed', 'active', 'superseded', 'rejected', 'archived')
       OR p_reason IS NULL OR length(btrim(p_reason)) NOT BETWEEN 1 AND 2000
       OR p_actor_user_id IS NULL OR length(btrim(p_actor_user_id)) NOT BETWEEN 1 AND 200
       OR v_actor_email IS NULL OR v_actor_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' THEN
        RAISE EXCEPTION 'invalid work process transition' USING ERRCODE = '22023';
    END IF;
    SELECT process_id INTO v_process_id
    FROM beta.work_process_revision WHERE id = p_revision_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'work process revision not found' USING ERRCODE = '22023'; END IF;
    PERFORM 1 FROM beta.work_process WHERE id = v_process_id FOR UPDATE;
    SELECT status INTO v_old_status FROM beta.work_process_revision
    WHERE id = p_revision_id AND process_id = v_process_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'work process revision changed during transition' USING ERRCODE = '40001'; END IF;

    IF NOT (
        (v_old_status = 'draft' AND p_new_status IN ('proposed', 'rejected', 'archived'))
        OR (v_old_status = 'proposed' AND p_new_status IN ('active', 'rejected', 'archived'))
        OR (v_old_status = 'active' AND p_new_status IN ('superseded', 'archived'))
        OR (v_old_status = 'superseded' AND p_new_status = 'archived')
        OR (v_old_status = 'rejected' AND p_new_status = 'archived')
    ) THEN
        RAISE EXCEPTION 'unsupported work process revision transition' USING ERRCODE = '22023';
    END IF;

    IF p_new_status = 'active' THEN
        SELECT id INTO v_previous_revision_id
        FROM beta.work_process_revision
        WHERE process_id = v_process_id AND status = 'active' AND id <> p_revision_id
        FOR UPDATE;
        UPDATE beta.work_process_revision
        SET status = 'superseded', effective_to = now()
        WHERE process_id = v_process_id AND status = 'active' AND id <> p_revision_id;
        UPDATE beta.work_process_revision
        SET status = 'active', approved_by_user_id = btrim(p_actor_user_id),
            approved_by_email = v_actor_email, approved_at = now(), effective_from = now(),
            effective_to = NULL, last_reviewed_at = now()
        WHERE id = p_revision_id;
        v_action := 'revision_approved';
    ELSE
        UPDATE beta.work_process_revision
        SET status = p_new_status,
            effective_to = CASE WHEN v_old_status = 'active' THEN now() ELSE effective_to END
        WHERE id = p_revision_id;
        v_action := CASE p_new_status
            WHEN 'proposed' THEN 'revision_proposed'
            WHEN 'rejected' THEN 'revision_rejected'
            WHEN 'superseded' THEN 'revision_superseded'
            ELSE 'revision_archived'
        END;
    END IF;

    INSERT INTO beta.work_process_audit (process_id, revision_id, action, actor_user_id, actor_email, reason, details)
    VALUES (v_process_id, p_revision_id, v_action, btrim(p_actor_user_id), v_actor_email,
            btrim(p_reason), jsonb_build_object('from', v_old_status, 'to', p_new_status));
    IF p_new_status = 'active' AND v_previous_revision_id IS NOT NULL THEN
        INSERT INTO beta.work_process_audit (process_id, revision_id, action, actor_user_id, actor_email, reason)
        VALUES (v_process_id, v_previous_revision_id, 'revision_superseded', btrim(p_actor_user_id), v_actor_email,
               'Automatically superseded by activation of a newer approved revision.');
    END IF;
    RETURN jsonb_build_object('revision_id', p_revision_id, 'status', p_new_status);
END;
$$;

CREATE OR REPLACE FUNCTION beta.register_work_process_file(
    p_revision_id bigint,
    p_object_path text,
    p_original_filename text,
    p_mime_type text,
    p_size_bytes bigint,
    p_sha256 text,
    p_classification text,
    p_actor_user_id text,
    p_actor_email text
)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
    v_process_id bigint;
    v_file_id bigint;
    v_process_slug text;
    v_revision_version integer;
    v_actor_email text := lower(btrim(p_actor_email));
BEGIN
    IF p_revision_id IS NULL OR p_object_path IS NULL OR length(btrim(p_object_path)) NOT BETWEEN 1 AND 1000
       OR p_original_filename IS NULL OR length(btrim(p_original_filename)) NOT BETWEEN 1 AND 500
       OR p_mime_type IS NULL OR p_mime_type NOT IN (
            'application/pdf',
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'image/jpeg', 'image/png', 'image/tiff', 'image/webp'
       )
       OR p_size_bytes IS NULL OR p_size_bytes <= 0
       OR p_sha256 IS NULL OR p_sha256 !~ '^[a-f0-9]{64}$'
       OR p_classification IS NULL OR p_classification NOT IN ('internal', 'shareable')
       OR p_actor_user_id IS NULL OR length(btrim(p_actor_user_id)) NOT BETWEEN 1 AND 200
       OR v_actor_email IS NULL OR v_actor_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' THEN
        RAISE EXCEPTION 'invalid work process file metadata' USING ERRCODE = '22023';
    END IF;
    SELECT p.id, p.slug, r.version INTO v_process_id, v_process_slug, v_revision_version
    FROM beta.work_process_revision r JOIN beta.work_process p ON p.id = r.process_id
    WHERE r.id = p_revision_id AND r.status IN ('draft', 'proposed');
    IF NOT FOUND THEN
        RAISE EXCEPTION 'files can only be attached to draft or proposed revisions' USING ERRCODE = '22023';
    END IF;
    PERFORM 1 FROM beta.work_process WHERE id = v_process_id FOR UPDATE;
    PERFORM 1 FROM beta.work_process_revision
    WHERE id = p_revision_id AND process_id = v_process_id AND status IN ('draft', 'proposed')
    FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'revision changed while attaching file metadata' USING ERRCODE = '40001';
    END IF;
    IF p_object_path !~ ('^' || v_process_slug || '/' || v_revision_version::text
        || '/[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/[A-Za-z0-9][A-Za-z0-9._-]{0,199}$') THEN
        RAISE EXCEPTION 'invalid private Storage object path' USING ERRCODE = '22023';
    END IF;
    INSERT INTO beta.work_process_file (
        revision_id, object_path, original_filename, mime_type, size_bytes, sha256,
        classification, uploaded_by_user_id, uploaded_by_email
    ) VALUES (
        p_revision_id, btrim(p_object_path), btrim(p_original_filename), btrim(p_mime_type),
        p_size_bytes, p_sha256, p_classification, btrim(p_actor_user_id), v_actor_email
    ) RETURNING id INTO v_file_id;
    INSERT INTO beta.work_process_audit (process_id, revision_id, file_id, action, actor_user_id, actor_email, details)
    VALUES (v_process_id, p_revision_id, v_file_id, 'file_uploaded', btrim(p_actor_user_id), v_actor_email,
            jsonb_build_object('mime_type', btrim(p_mime_type), 'size_bytes', p_size_bytes, 'sha256', p_sha256));
    RETURN v_file_id;
END;
$$;

CREATE OR REPLACE FUNCTION beta.record_work_process_file_ingestion(
    p_file_id bigint,
    p_status text,
    p_chunks jsonb,
    p_safe_error text,
    p_actor_user_id text,
    p_actor_email text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
    v_process_id bigint;
    v_revision_id bigint;
    v_old_status text;
    v_chunk jsonb;
    v_count integer := 0;
    v_ordinal integer;
    v_actor_email text := lower(btrim(p_actor_email));
    v_action text;
BEGIN
    IF p_file_id IS NULL OR p_status IS NULL OR p_status NOT IN ('extracting', 'indexed', 'failed')
       OR p_chunks IS NULL OR CASE WHEN jsonb_typeof(p_chunks) = 'array'
            THEN jsonb_array_length(p_chunks) > 2000 ELSE true END
       OR p_safe_error IS NOT NULL AND p_safe_error NOT IN (
            'storage_upload_failed', 'unsupported_file_type', 'file_size_limit',
            'text_extraction_failed', 'ocr_failed', 'index_write_failed', 'unknown_ingestion_error'
       )
       OR p_actor_user_id IS NULL OR length(btrim(p_actor_user_id)) NOT BETWEEN 1 AND 200
       OR v_actor_email IS NULL OR v_actor_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' THEN
        RAISE EXCEPTION 'invalid work process file ingestion state' USING ERRCODE = '22023';
    END IF;
    IF (p_status = 'indexed' AND (jsonb_array_length(p_chunks) < 1 OR p_safe_error IS NOT NULL))
       OR (p_status = 'failed' AND (jsonb_array_length(p_chunks) <> 0 OR p_safe_error IS NULL))
       OR (p_status = 'extracting' AND (jsonb_array_length(p_chunks) <> 0 OR p_safe_error IS NOT NULL)) THEN
        RAISE EXCEPTION 'file ingestion state and payload do not agree' USING ERRCODE = '22023';
    END IF;

    SELECT p.id, f.revision_id
    INTO v_process_id, v_revision_id
    FROM beta.work_process_file f
    JOIN beta.work_process_revision r ON r.id = f.revision_id
    JOIN beta.work_process p ON p.id = r.process_id
    WHERE f.id = p_file_id AND r.status IN ('draft', 'proposed');
    IF NOT FOUND THEN
        RAISE EXCEPTION 'file ingestion is allowed only for draft or proposed revisions' USING ERRCODE = '22023';
    END IF;
    PERFORM 1 FROM beta.work_process WHERE id = v_process_id FOR UPDATE;
    SELECT f.ingestion_status INTO v_old_status
    FROM beta.work_process_file f
    JOIN beta.work_process_revision r ON r.id = f.revision_id
    WHERE f.id = p_file_id AND f.revision_id = v_revision_id
      AND r.status IN ('draft', 'proposed')
    FOR UPDATE OF f, r;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'revision changed while updating file ingestion' USING ERRCODE = '40001';
    END IF;
    IF NOT (v_old_status IN ('uploaded', 'failed', 'extracting', 'indexed')) THEN
        RAISE EXCEPTION 'unsupported file ingestion transition' USING ERRCODE = '22023';
    END IF;
    IF p_status = 'indexed' AND v_old_status <> 'extracting' THEN
        RAISE EXCEPTION 'file must be in extracting state before it can be indexed' USING ERRCODE = '22023';
    END IF;

    IF p_status = 'extracting' THEN
        UPDATE beta.work_process_file SET ingestion_status = 'extracting', safe_error = NULL,
            ingestion_attempts = ingestion_attempts + 1, last_attempt_at = now()
        WHERE id = p_file_id;
        v_action := 'file_extract_started';
    ELSIF p_status = 'failed' THEN
        UPDATE beta.work_process_file SET ingestion_status = 'failed', safe_error = btrim(p_safe_error),
            last_attempt_at = now()
        WHERE id = p_file_id;
        v_action := 'file_failed';
    ELSE
        DELETE FROM beta.work_process_file_chunk WHERE file_id = p_file_id;
        FOR v_chunk IN SELECT value FROM jsonb_array_elements(p_chunks) AS entries(value) LOOP
            IF jsonb_typeof(v_chunk) <> 'object'
               OR jsonb_typeof(v_chunk->'ordinal') <> 'number'
               OR jsonb_typeof(v_chunk->'content') <> 'string'
               OR v_chunk ? 'locator' AND jsonb_typeof(v_chunk->'locator') <> 'object' THEN
                RAISE EXCEPTION 'invalid extracted work process chunk' USING ERRCODE = '22023';
            END IF;
            v_ordinal := (v_chunk->>'ordinal')::integer;
            IF v_ordinal < 0 OR length(coalesce(v_chunk->>'section_title', '')) > 240
               OR length(btrim(v_chunk->>'content')) NOT BETWEEN 1 AND 5000 THEN
                RAISE EXCEPTION 'extracted work process chunk is outside allowed limits' USING ERRCODE = '22023';
            END IF;
            INSERT INTO beta.work_process_file_chunk (file_id, ordinal, section_title, content, locator)
            VALUES (p_file_id, v_ordinal, coalesce(v_chunk->>'section_title', ''),
                    btrim(v_chunk->>'content'), coalesce(v_chunk->'locator', '{}'::jsonb));
            v_count := v_count + 1;
        END LOOP;
        UPDATE beta.work_process_file SET ingestion_status = 'indexed', safe_error = NULL,
            last_attempt_at = now(), indexed_at = now()
        WHERE id = p_file_id;
        v_action := 'file_indexed';
    END IF;
    INSERT INTO beta.work_process_audit (process_id, revision_id, file_id, action, actor_user_id, actor_email, details)
    VALUES (v_process_id, v_revision_id, p_file_id, v_action, btrim(p_actor_user_id), v_actor_email,
            jsonb_build_object('status', p_status, 'chunk_count', v_count));
    RETURN jsonb_build_object('file_id', p_file_id, 'status', p_status, 'chunk_count', v_count);
END;
$$;

CREATE OR REPLACE FUNCTION beta.search_work_processes(
    p_query text,
    p_limit integer DEFAULT 5
)
RETURNS TABLE (
    process_id bigint,
    process_slug text,
    process_title text,
    domain text,
    process_objective text,
    expected_outcome text,
    applicable_scope text,
    revision_id bigint,
    revision_number integer,
    result_kind text,
    item_type text,
    item_title text,
    excerpt text,
    source_label text,
    source_url text,
    source_record_id bigint,
    file_id bigint,
    locator jsonb,
    structured_details jsonb,
    relevance real
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
    v_terms text[];
    v_query_text text;
    v_query tsquery;
    v_term_count integer;
BEGIN
    IF p_query IS NULL OR length(btrim(p_query)) < 3 OR length(p_query) > 500
       OR p_limit IS NULL OR p_limit < 1 OR p_limit > 20 THEN
        RAISE EXCEPTION 'invalid work process search request' USING ERRCODE = '22023';
    END IF;
    SELECT array_agg(term ORDER BY first_position) INTO v_terms
    FROM (
        SELECT term, min(position) AS first_position
        FROM (
            SELECT pg_catalog.lower(word) AS term, position
            FROM pg_catalog.regexp_split_to_table(pg_catalog.btrim(p_query), '[^[:alnum:]]+')
                 WITH ORDINALITY AS split(word, position)
            WHERE pg_catalog.char_length(word) BETWEEN 2 AND 40
              AND pg_catalog.lower(word) NOT IN ('com', 'uma', 'que', 'para', 'dos', 'das', 'por', 'sem', 'mais', 'the', 'and', 'for')
        ) words
        GROUP BY term ORDER BY first_position LIMIT 20
    ) terms;
    IF v_terms IS NULL OR pg_catalog.cardinality(v_terms) = 0 THEN RETURN; END IF;
    v_term_count := pg_catalog.cardinality(v_terms);
    SELECT pg_catalog.string_agg(pg_catalog.quote_literal(term) || ':*', ' | ' ORDER BY ordinal)
    INTO v_query_text FROM pg_catalog.unnest(v_terms) WITH ORDINALITY AS q(term, ordinal);
    v_query := pg_catalog.to_tsquery('simple'::pg_catalog.regconfig, v_query_text);

    RETURN QUERY
    WITH query_terms AS MATERIALIZED (
        SELECT pg_catalog.to_tsquery('simple'::pg_catalog.regconfig,
            pg_catalog.quote_literal(term) || ':*') AS term_query
        FROM pg_catalog.unnest(v_terms) AS q(term)
    ), candidates AS (
        SELECT p.id AS c_process_id, p.slug AS c_slug, r.process_title AS c_title, r.domain AS c_domain,
               r.objective AS c_objective, r.expected_outcome AS c_expected_outcome,
               r.applicable_scope AS c_applicable_scope,
               r.id AS c_revision_id, r.version AS c_revision_number,
               'process_item'::text AS c_result_kind, i.item_type AS c_item_type,
               i.title AS c_item_title, pg_catalog.left(i.body, 1800) AS c_excerpt,
               coalesce(src.source_label,
                   CASE WHEN src.source_record_id IS NOT NULL THEN 'source_record:' || src.source_record_id::text END) AS c_source_label,
               src.source_url AS c_source_url,
               src.source_record_id AS c_source_record_id, NULL::bigint AS c_file_id,
               coalesce(src.locator, '{}'::jsonb) AS c_locator,
               pg_catalog.jsonb_strip_nulls(pg_catalog.jsonb_build_object(
                   'actor', i.actor, 'condition', i.condition_text, 'trigger', i.trigger_text,
                   'input', i.input_text, 'action', i.action_text, 'decision', i.decision_text,
                   'priority', i.priority_text, 'exception', i.exception_text,
                   'escalation', i.escalation_text, 'expected_result', i.expected_result,
                   'evidence_required', i.evidence_required, 'completion_criteria', i.completion_criteria,
                   'metric', i.metric, 'prohibited_action', i.prohibited_action, 'metadata', i.metadata
               )) AS c_structured_details,
               (SELECT count(*) FILTER (WHERE qt.term_query @@ i.search_vector
                    OR qt.term_query @@ pg_catalog.to_tsvector('simple'::pg_catalog.regconfig, r.process_title))::real / v_term_count::real
                FROM query_terms qt) AS c_relevance,
               i.id AS c_id
        FROM beta.work_process_item i
        JOIN beta.work_process_revision r ON r.id = i.revision_id
        JOIN beta.work_process p ON p.id = r.process_id
        LEFT JOIN LATERAL (
            SELECT s.source_record_id, s.source_url, s.source_label, s.locator
            FROM beta.work_process_revision_source s
            WHERE s.revision_id = r.id ORDER BY s.id LIMIT 1
        ) src ON true
        WHERE r.status = 'active' AND r.approved_at IS NOT NULL
          AND r.effective_from <= statement_timestamp()
          AND (r.effective_to IS NULL OR r.effective_to > statement_timestamp())
          AND (i.search_vector @@ v_query
               OR pg_catalog.to_tsvector('simple'::pg_catalog.regconfig, r.process_title) @@ v_query)

        UNION ALL

        SELECT p.id, p.slug, r.process_title, r.domain, r.objective, r.expected_outcome,
               r.applicable_scope, r.id, r.version,
               'file_excerpt'::text, 'file'::text,
               f.original_filename, pg_catalog.left(fc.content, 1800), f.original_filename,
               NULL::text, NULL::bigint, f.id, fc.locator, '{}'::jsonb,
               (SELECT count(*) FILTER (WHERE qt.term_query @@ fc.search_vector
                    OR qt.term_query @@ pg_catalog.to_tsvector('simple'::pg_catalog.regconfig, r.process_title))::real / v_term_count::real
                FROM query_terms qt),
               fc.id
        FROM beta.work_process_file_chunk fc
        JOIN beta.work_process_file f ON f.id = fc.file_id AND f.indexed_at IS NOT NULL
        JOIN beta.work_process_revision r ON r.id = f.revision_id
        JOIN beta.work_process p ON p.id = r.process_id
        WHERE r.status = 'active' AND r.approved_at IS NOT NULL
          AND r.effective_from <= statement_timestamp()
          AND (r.effective_to IS NULL OR r.effective_to > statement_timestamp())
          AND f.classification IN ('internal', 'shareable')
          AND (fc.search_vector @@ v_query
               OR pg_catalog.to_tsvector('simple'::pg_catalog.regconfig, r.process_title) @@ v_query)
    )
    SELECT c.c_process_id, c.c_slug, c.c_title, c.c_domain, c.c_objective,
           c.c_expected_outcome, c.c_applicable_scope, c.c_revision_id,
           c.c_revision_number, c.c_result_kind, c.c_item_type, c.c_item_title,
           c.c_excerpt, c.c_source_label, c.c_source_url,
           c.c_source_record_id, c.c_file_id,
           c.c_locator, c.c_structured_details, c.c_relevance
    FROM candidates c
    ORDER BY c.c_relevance DESC, c.c_process_id, c.c_id
    LIMIT p_limit;
END;
$$;

REVOKE ALL ON FUNCTION beta.save_work_process_revision(
    text, text, text, text, text, text, text, text, text, jsonb, jsonb, text, text, integer, timestamptz
) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION beta.transition_work_process_revision(bigint, text, text, text, text)
    FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION beta.register_work_process_file(bigint, text, text, text, bigint, text, text, text, text)
    FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION beta.record_work_process_file_ingestion(bigint, text, jsonb, text, text, text)
    FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION beta.search_work_processes(text, integer)
    FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION beta.save_work_process_revision(
    text, text, text, text, text, text, text, text, text, jsonb, jsonb, text, text, integer, timestamptz
) TO service_role;
GRANT EXECUTE ON FUNCTION beta.transition_work_process_revision(bigint, text, text, text, text)
    TO service_role;
GRANT EXECUTE ON FUNCTION beta.register_work_process_file(bigint, text, text, text, bigint, text, text, text, text)
    TO service_role;
GRANT EXECUTE ON FUNCTION beta.record_work_process_file_ingestion(bigint, text, jsonb, text, text, text)
    TO service_role;
GRANT EXECUTE ON FUNCTION beta.search_work_processes(text, integer)
    TO service_role;

COMMIT;
