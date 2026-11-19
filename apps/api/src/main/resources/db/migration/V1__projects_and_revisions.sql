CREATE TABLE projects (
    id uuid PRIMARY KEY,
    name varchar(120) NOT NULL CHECK (length(trim(name)) > 0),
    head_revision_id uuid,
    revision_number bigint NOT NULL DEFAULT 0 CHECK (revision_number >= 0),
    created_at timestamptz NOT NULL,
    updated_at timestamptz NOT NULL,
    CHECK ((head_revision_id IS NULL) = (revision_number = 0))
);

CREATE TABLE workbook_revisions (
    id uuid PRIMARY KEY,
    project_id uuid NOT NULL REFERENCES projects(id),
    parent_revision_id uuid,
    revision_number bigint NOT NULL CHECK (revision_number > 0),
    schema_version integer NOT NULL CHECK (schema_version = 1),
    univer_version varchar(32) NOT NULL,
    workbook jsonb NOT NULL CHECK (jsonb_typeof(workbook) = 'object'),
    created_at timestamptz NOT NULL,
    UNIQUE (project_id, revision_number),
    UNIQUE (project_id, id),
    FOREIGN KEY (project_id, parent_revision_id) REFERENCES workbook_revisions(project_id, id)
);

ALTER TABLE projects ADD CONSTRAINT project_head_same_project
    FOREIGN KEY (id, head_revision_id) REFERENCES workbook_revisions(project_id, id);
CREATE INDEX projects_updated ON projects(updated_at DESC, id);
