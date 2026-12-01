CREATE TABLE scenarios (
 id uuid PRIMARY KEY,
 project_id uuid NOT NULL,
 base_revision_id uuid NOT NULL,
 name varchar(120) NOT NULL CHECK(length(trim(name)) > 0),
 version bigint NOT NULL DEFAULT 0,
 snapshot jsonb NOT NULL,
 status varchar(12) NOT NULL CHECK(status IN ('OPEN','DISCARDED','APPLIED')),
 applied_revision_id uuid UNIQUE,
 CHECK ((status = 'APPLIED') = (applied_revision_id IS NOT NULL)),
 FOREIGN KEY(project_id,base_revision_id) REFERENCES workbook_revisions(project_id,id),
 FOREIGN KEY(project_id,applied_revision_id) REFERENCES workbook_revisions(project_id,id)
);
CREATE INDEX scenario_project ON scenarios(project_id,status);
