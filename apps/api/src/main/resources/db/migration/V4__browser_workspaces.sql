-- Keep existing private installations in their original, local-only workspace.
ALTER TABLE projects ADD COLUMN workspace_hash varchar(64) NOT NULL DEFAULT 'local';
CREATE INDEX projects_workspace_updated ON projects(workspace_hash, updated_at DESC, id);
