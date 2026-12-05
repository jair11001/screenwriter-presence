-- Exactly one immutable platform administrator identity.
UPDATE users
SET role = CASE WHEN lower(email) = '2301659986@qq.com' THEN 'admin' ELSE 'user' END,
    updated_at = now()
WHERE role <> CASE WHEN lower(email) = '2301659986@qq.com' THEN 'admin' ELSE 'user' END;

-- One restorable snapshot per production/pitch workspace, expiring 30 days after creation.
CREATE TABLE IF NOT EXISTS workbench_tool_revisions (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  tool_key varchar(32) NOT NULL CHECK (tool_key IN ('production','pitch')),
  payload jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '30 days'),
  PRIMARY KEY (user_id, tool_key),
  CHECK (expires_at > created_at)
);
CREATE INDEX IF NOT EXISTS workbench_tool_revisions_expiry_idx ON workbench_tool_revisions(expires_at);
