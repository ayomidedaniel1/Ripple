CREATE TABLE impact_canvases (
    project_id uuid PRIMARY KEY REFERENCES projects(id),
    version bigint NOT NULL CHECK (version > 0),
    schema_version integer NOT NULL CHECK (schema_version = 1),
    pins jsonb NOT NULL CHECK (jsonb_typeof(pins) = 'array' AND jsonb_array_length(pins) <= 12),
    updated_at timestamptz NOT NULL DEFAULT now()
);
