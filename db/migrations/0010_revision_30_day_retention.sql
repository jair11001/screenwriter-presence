DELETE FROM document_revisions
WHERE created_at < now() - interval '30 days';
