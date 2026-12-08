DELETE FROM document_revisions
WHERE created_at < now() - interval '30 days';

DELETE FROM document_revisions
WHERE id IN (
  SELECT id FROM (
    SELECT id, row_number() OVER (PARTITION BY project_id ORDER BY created_at DESC, revision_number DESC, id DESC) AS version_rank
    FROM document_revisions
    WHERE created_at >= now() - interval '30 days'
  ) ranked
  WHERE version_rank > 2
);

CREATE INDEX IF NOT EXISTS revisions_expiry_idx ON document_revisions(created_at);
