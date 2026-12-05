-- Conversational, analyst-taught work-process knowledge.
-- Stores only processed process content and permanent item-level revisions.
-- No conversation transcripts, uploaded files, extracted documents, or embeddings.

BEGIN;

INSERT INTO beta.source_system (code, name, active)
VALUES ('work_processes', 'Processos de trabalho', true)
ON CONFLICT (code) DO UPDATE
SET name = EXCLUDED.name,
    active = true;

CREATE TABLE beta.work_process (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    title text NOT NULL,
    summary text NOT NULL DEFAULT '',
    status text NOT NULL DEFAULT 'active',
    created_by_user_id text NOT NULL,
    created_by_email text NOT NULL,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now(),
    CONSTRAINT work_process_pkey PRIMARY KEY (id),
    CONSTRAINT work_process_title_check CHECK (length(btrim(title)) BETWEEN 1 AND 180),
    CONSTRAINT work_process_summary_check CHECK (length(summary) <= 1200),
    CONSTRAINT work_process_status_check CHECK (status IN ('active', 'retired')),
    CONSTRAINT work_process_created_by_user_id_check CHECK (length(btrim(created_by_user_id)) BETWEEN 1 AND 200),
    CONSTRAINT work_process_created_by_email_check CHECK (length(btrim(created_by_email)) BETWEEN 3 AND 320)
);

CREATE TABLE beta.work_process_item (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    process_id uuid NOT NULL,
    item_kind text NOT NULL,
    created_by_user_id text NOT NULL,
    created_by_email text NOT NULL,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    last_confirmed_at timestamp with time zone,
    CONSTRAINT work_process_item_pkey PRIMARY KEY (id),
    CONSTRAINT work_process_item_process_id_fkey FOREIGN KEY (process_id)
        REFERENCES beta.work_process(id),
    CONSTRAINT work_process_item_kind_check CHECK (item_kind IN (
        'rule', 'step', 'condition', 'exception', 'decision', 'definition', 'other'
    )),
    CONSTRAINT work_process_item_created_by_user_id_check CHECK (length(btrim(created_by_user_id)) BETWEEN 1 AND 200),
    CONSTRAINT work_process_item_created_by_email_check CHECK (length(btrim(created_by_email)) BETWEEN 3 AND 320)
);

CREATE TABLE beta.work_process_item_revision (
    id bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
    item_id uuid NOT NULL,
    revision_number integer NOT NULL,
    content text NOT NULL,
    classification text NOT NULL,
    client_scope_key text,
    status text NOT NULL DEFAULT 'active',
    is_current boolean NOT NULL DEFAULT true,
    search_vector tsvector GENERATED ALWAYS AS (
        to_tsvector('simple'::regconfig, content)
    ) STORED,
    created_by_user_id text NOT NULL,
    created_by_email text NOT NULL,
    approved_by_user_id text NOT NULL,
    approved_by_email text NOT NULL,
    approved_at timestamp with time zone NOT NULL DEFAULT now(),
    CONSTRAINT work_process_item_revision_pkey PRIMARY KEY (id),
    CONSTRAINT work_process_item_revision_item_id_fkey FOREIGN KEY (item_id)
        REFERENCES beta.work_process_item(id),
    CONSTRAINT work_process_item_revision_item_number_key UNIQUE (item_id, revision_number),
    CONSTRAINT work_process_item_revision_number_check CHECK (revision_number > 0),
    CONSTRAINT work_process_item_revision_content_check CHECK (length(btrim(content)) BETWEEN 1 AND 4000),
    CONSTRAINT work_process_item_revision_classification_check CHECK (classification IN ('internal', 'shareable')),
    CONSTRAINT work_process_item_revision_scope_check CHECK (
        (classification = 'shareable' AND client_scope_key IS NULL)
        OR (classification = 'internal' AND (client_scope_key IS NULL OR (length(client_scope_key) BETWEEN 1 AND 120 AND client_scope_key ~ '^[a-z0-9]+(-[a-z0-9]+)*$')))
    ),
    CONSTRAINT work_process_item_revision_status_check CHECK (status IN ('active', 'retired')),
    CONSTRAINT work_process_item_revision_created_by_user_id_check CHECK (length(btrim(created_by_user_id)) BETWEEN 1 AND 200),
    CONSTRAINT work_process_item_revision_created_by_email_check CHECK (length(btrim(created_by_email)) BETWEEN 3 AND 320),
    CONSTRAINT work_process_item_revision_approved_by_user_id_check CHECK (length(btrim(approved_by_user_id)) BETWEEN 1 AND 200),
    CONSTRAINT work_process_item_revision_approved_by_email_check CHECK (length(btrim(approved_by_email)) BETWEEN 3 AND 320)
);

CREATE UNIQUE INDEX work_process_item_revision_current_key
    ON beta.work_process_item_revision (item_id)
    WHERE is_current;
CREATE INDEX work_process_item_revision_search_idx
    ON beta.work_process_item_revision USING gin (search_vector);
CREATE INDEX work_process_item_revision_scope_idx
    ON beta.work_process_item_revision (classification, client_scope_key, status)
    WHERE is_current;

CREATE TABLE beta.work_process_proposal (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    target_process_id uuid,
    proposed_process_title text,
    proposed_process_summary text,
    change_summary text NOT NULL,
    status text NOT NULL DEFAULT 'pending',
    idempotency_key uuid NOT NULL,
    request_hash text NOT NULL,
    created_by_user_id text NOT NULL,
    created_by_email text NOT NULL,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    decided_by_user_id text,
    decided_by_email text,
    decided_at timestamp with time zone,
    decision_note text,
    CONSTRAINT work_process_proposal_pkey PRIMARY KEY (id),
    CONSTRAINT work_process_proposal_target_process_id_fkey FOREIGN KEY (target_process_id)
        REFERENCES beta.work_process(id),
    CONSTRAINT work_process_proposal_created_by_idempotency_key UNIQUE (created_by_user_id, idempotency_key),
    CONSTRAINT work_process_proposal_status_check CHECK (status IN ('pending', 'approved', 'rejected')),
    CONSTRAINT work_process_proposal_request_hash_check CHECK (request_hash ~ '^[a-f0-9]{32}$'),
    CONSTRAINT work_process_proposal_title_check CHECK (
        proposed_process_title IS NULL OR length(btrim(proposed_process_title)) BETWEEN 1 AND 180
    ),
    CONSTRAINT work_process_proposal_summary_check CHECK (
        proposed_process_summary IS NULL OR length(proposed_process_summary) <= 1200
    ),
    CONSTRAINT work_process_proposal_change_summary_check CHECK (length(btrim(change_summary)) BETWEEN 1 AND 1200),
    CONSTRAINT work_process_proposal_new_process_check CHECK (
        target_process_id IS NOT NULL OR proposed_process_title IS NOT NULL
    ),
    CONSTRAINT work_process_proposal_target_metadata_check CHECK (
        target_process_id IS NULL OR (proposed_process_title IS NULL AND proposed_process_summary IS NULL)
    ),
    CONSTRAINT work_process_proposal_decision_state_check CHECK (
        (status = 'pending' AND decided_by_user_id IS NULL AND decided_by_email IS NULL AND decided_at IS NULL)
        OR (status IN ('approved', 'rejected') AND decided_by_user_id IS NOT NULL AND decided_by_email IS NOT NULL AND decided_at IS NOT NULL)
    ),
    CONSTRAINT work_process_proposal_created_by_user_id_check CHECK (length(btrim(created_by_user_id)) BETWEEN 1 AND 200),
    CONSTRAINT work_process_proposal_created_by_email_check CHECK (length(btrim(created_by_email)) BETWEEN 3 AND 320),
    CONSTRAINT work_process_proposal_decided_by_user_id_check CHECK (
        decided_by_user_id IS NULL OR length(btrim(decided_by_user_id)) BETWEEN 1 AND 200
    ),
    CONSTRAINT work_process_proposal_decided_by_email_check CHECK (
        decided_by_email IS NULL OR length(btrim(decided_by_email)) BETWEEN 3 AND 320
    ),
    CONSTRAINT work_process_proposal_decision_note_check CHECK (
        decision_note IS NULL OR length(decision_note) <= 1200
    )
);

CREATE INDEX work_process_proposal_pending_idx
    ON beta.work_process_proposal (created_at, id)
    WHERE status = 'pending';
CREATE INDEX work_process_proposal_target_idx
    ON beta.work_process_proposal (target_process_id, created_at DESC);

CREATE TABLE beta.work_process_proposal_change (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    proposal_id uuid NOT NULL,
    ordinal smallint NOT NULL,
    operation text NOT NULL,
    target_item_id uuid,
    base_revision_number integer,
    item_kind text,
    content text,
    classification text,
    client_scope_key text,
    related_process_id uuid,
    relation_type text,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    CONSTRAINT work_process_proposal_change_pkey PRIMARY KEY (id),
    CONSTRAINT work_process_proposal_change_proposal_id_fkey FOREIGN KEY (proposal_id)
        REFERENCES beta.work_process_proposal(id),
    CONSTRAINT work_process_proposal_change_target_item_id_fkey FOREIGN KEY (target_item_id)
        REFERENCES beta.work_process_item(id),
    CONSTRAINT work_process_proposal_change_related_process_id_fkey FOREIGN KEY (related_process_id)
        REFERENCES beta.work_process(id),
    CONSTRAINT work_process_proposal_change_ordinal_key UNIQUE (proposal_id, ordinal),
    CONSTRAINT work_process_proposal_change_ordinal_check CHECK (ordinal >= 0),
    CONSTRAINT work_process_proposal_change_base_revision_check CHECK (
        base_revision_number IS NULL OR base_revision_number > 0
    ),
    CONSTRAINT work_process_proposal_change_operation_check CHECK (operation IN (
        'add_item', 'update_item', 'retire_item', 'confirm_item', 'retire_process', 'link_process', 'unlink_process'
    )),
    CONSTRAINT work_process_proposal_change_item_kind_check CHECK (
        item_kind IS NULL OR item_kind IN ('rule', 'step', 'condition', 'exception', 'decision', 'definition', 'other')
    ),
    CONSTRAINT work_process_proposal_change_classification_check CHECK (
        classification IS NULL OR classification IN ('internal', 'shareable')
    ),
    CONSTRAINT work_process_proposal_change_scope_check CHECK (
        client_scope_key IS NULL OR (length(client_scope_key) BETWEEN 1 AND 120 AND client_scope_key ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
    ),
    CONSTRAINT work_process_proposal_change_content_check CHECK (
        content IS NULL OR length(btrim(content)) BETWEEN 1 AND 4000
    ),
    CONSTRAINT work_process_proposal_change_shape_check CHECK (
        (operation = 'add_item' AND target_item_id IS NULL AND base_revision_number IS NULL AND item_kind IS NOT NULL AND content IS NOT NULL AND classification IS NOT NULL AND related_process_id IS NULL AND relation_type IS NULL)
        OR (operation = 'update_item' AND target_item_id IS NOT NULL AND base_revision_number IS NOT NULL AND item_kind IS NULL AND content IS NOT NULL AND classification IS NOT NULL AND related_process_id IS NULL AND relation_type IS NULL)
        OR (operation = 'retire_item' AND target_item_id IS NOT NULL AND base_revision_number IS NOT NULL AND item_kind IS NULL AND content IS NULL AND classification IS NULL AND client_scope_key IS NULL AND related_process_id IS NULL AND relation_type IS NULL)
        OR (operation = 'confirm_item' AND target_item_id IS NOT NULL AND base_revision_number IS NOT NULL AND item_kind IS NULL AND content IS NULL AND classification IS NULL AND client_scope_key IS NULL AND related_process_id IS NULL AND relation_type IS NULL)
        OR (operation = 'retire_process' AND target_item_id IS NULL AND base_revision_number IS NULL AND item_kind IS NULL AND content IS NULL AND classification IS NULL AND client_scope_key IS NULL AND related_process_id IS NULL AND relation_type IS NULL)
        OR (operation IN ('link_process', 'unlink_process') AND target_item_id IS NULL AND base_revision_number IS NULL AND item_kind IS NULL AND content IS NULL AND classification IS NULL AND client_scope_key IS NULL AND related_process_id IS NOT NULL AND relation_type IN ('related_to', 'depends_on', 'exception_to', 'supersedes', 'supports'))
    ),
    CONSTRAINT work_process_proposal_change_scope_classification_check CHECK (
        classification IS DISTINCT FROM 'shareable' OR client_scope_key IS NULL
    )
);

CREATE TABLE beta.work_process_relation (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    process_id uuid NOT NULL,
    related_process_id uuid NOT NULL,
    relation_type text NOT NULL,
    created_by_user_id text NOT NULL,
    created_by_email text NOT NULL,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    retired_by_user_id text,
    retired_by_email text,
    retired_at timestamp with time zone,
    CONSTRAINT work_process_relation_pkey PRIMARY KEY (id),
    CONSTRAINT work_process_relation_process_id_fkey FOREIGN KEY (process_id)
        REFERENCES beta.work_process(id),
    CONSTRAINT work_process_relation_related_process_id_fkey FOREIGN KEY (related_process_id)
        REFERENCES beta.work_process(id),
    CONSTRAINT work_process_relation_no_self_link_check CHECK (process_id <> related_process_id),
    CONSTRAINT work_process_relation_type_check CHECK (relation_type IN (
        'related_to', 'depends_on', 'exception_to', 'supersedes', 'supports'
    )),
    CONSTRAINT work_process_relation_retirement_state_check CHECK (
        (retired_by_user_id IS NULL AND retired_by_email IS NULL AND retired_at IS NULL)
        OR (retired_by_user_id IS NOT NULL AND retired_by_email IS NOT NULL AND retired_at IS NOT NULL)
    ),
    CONSTRAINT work_process_relation_created_by_user_id_check CHECK (length(btrim(created_by_user_id)) BETWEEN 1 AND 200),
    CONSTRAINT work_process_relation_created_by_email_check CHECK (length(btrim(created_by_email)) BETWEEN 3 AND 320),
    CONSTRAINT work_process_relation_retired_by_user_id_check CHECK (
        retired_by_user_id IS NULL OR length(btrim(retired_by_user_id)) BETWEEN 1 AND 200
    ),
    CONSTRAINT work_process_relation_retired_by_email_check CHECK (
        retired_by_email IS NULL OR length(btrim(retired_by_email)) BETWEEN 3 AND 320
    )
);

CREATE UNIQUE INDEX work_process_relation_active_key
    ON beta.work_process_relation (process_id, related_process_id, relation_type)
    WHERE retired_at IS NULL;
CREATE INDEX work_process_relation_related_idx
    ON beta.work_process_relation (related_process_id, process_id)
    WHERE retired_at IS NULL;

CREATE TABLE beta.work_process_audit (
    id bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
    process_id uuid,
    item_id uuid,
    proposal_id uuid,
    relation_id uuid,
    action text NOT NULL,
    actor_user_id text NOT NULL,
    actor_email text NOT NULL,
    metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    CONSTRAINT work_process_audit_pkey PRIMARY KEY (id),
    CONSTRAINT work_process_audit_process_id_fkey FOREIGN KEY (process_id)
        REFERENCES beta.work_process(id),
    CONSTRAINT work_process_audit_item_id_fkey FOREIGN KEY (item_id)
        REFERENCES beta.work_process_item(id),
    CONSTRAINT work_process_audit_proposal_id_fkey FOREIGN KEY (proposal_id)
        REFERENCES beta.work_process_proposal(id),
    CONSTRAINT work_process_audit_relation_id_fkey FOREIGN KEY (relation_id)
        REFERENCES beta.work_process_relation(id),
    CONSTRAINT work_process_audit_action_check CHECK (action IN (
        'proposal_created', 'proposal_approved', 'proposal_rejected',
        'item_revision_created', 'item_confirmed', 'process_retired',
        'relation_created', 'relation_retired'
    )),
    CONSTRAINT work_process_audit_target_check CHECK (
        num_nonnulls(process_id, item_id, proposal_id, relation_id) >= 1
    ),
    CONSTRAINT work_process_audit_actor_user_id_check CHECK (length(btrim(actor_user_id)) BETWEEN 1 AND 200),
    CONSTRAINT work_process_audit_actor_email_check CHECK (length(btrim(actor_email)) BETWEEN 3 AND 320),
    CONSTRAINT work_process_audit_metadata_size_check CHECK (pg_column_size(metadata) <= 4096)
);

CREATE INDEX work_process_status_updated_idx
    ON beta.work_process (status, updated_at DESC);
CREATE INDEX work_process_item_process_idx
    ON beta.work_process_item (process_id, created_at);
CREATE INDEX work_process_audit_process_idx
    ON beta.work_process_audit (process_id, created_at DESC);
CREATE INDEX work_process_audit_proposal_idx
    ON beta.work_process_audit (proposal_id, created_at DESC);

ALTER TABLE beta.work_process ENABLE ROW LEVEL SECURITY;
ALTER TABLE beta.work_process_item ENABLE ROW LEVEL SECURITY;
ALTER TABLE beta.work_process_item_revision ENABLE ROW LEVEL SECURITY;
ALTER TABLE beta.work_process_proposal ENABLE ROW LEVEL SECURITY;
ALTER TABLE beta.work_process_proposal_change ENABLE ROW LEVEL SECURITY;
ALTER TABLE beta.work_process_relation ENABLE ROW LEVEL SECURITY;
ALTER TABLE beta.work_process_audit ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE
    beta.work_process,
    beta.work_process_item,
    beta.work_process_item_revision,
    beta.work_process_proposal,
    beta.work_process_proposal_change,
    beta.work_process_relation,
    beta.work_process_audit
FROM PUBLIC, anon, authenticated, service_role;

COMMIT;
