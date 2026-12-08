CREATE TABLE IF NOT EXISTS workbench_tool_data (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  tool_key varchar(32) NOT NULL CHECK (tool_key IN ('production','pitch')),
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, tool_key)
);
CREATE INDEX IF NOT EXISTS workbench_tool_data_updated_idx ON workbench_tool_data(updated_at DESC);
