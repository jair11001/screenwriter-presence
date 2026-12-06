-- Keep human-readable version numbering stable even when older snapshots are pruned.
ALTER TABLE creative_materials
  ADD COLUMN IF NOT EXISTS revision_counter integer NOT NULL DEFAULT 0;

UPDATE creative_materials m
SET revision_counter = COALESCE((
  SELECT MAX(r.revision_number)
  FROM document_revisions r
  WHERE r.material_id = m.id
), 0)
WHERE revision_counter = 0;

-- Workbench history stores one read-only backup per tool; increment its version number on replacement.
ALTER TABLE workbench_tool_revisions
  ADD COLUMN IF NOT EXISTS revision_number integer NOT NULL DEFAULT 1;

ALTER TABLE workbench_tool_revisions
  DROP CONSTRAINT IF EXISTS workbench_tool_revisions_revision_number_check;
ALTER TABLE workbench_tool_revisions
  ADD CONSTRAINT workbench_tool_revisions_revision_number_check CHECK (revision_number >= 1);

-- Standardized names include a material title and category, so allow the full display name.
ALTER TABLE document_revisions
  ALTER COLUMN version_label TYPE varchar(320);

-- Preserve workbench version numbering after an expired backup is cleaned up.
ALTER TABLE workbench_tool_data
  ADD COLUMN IF NOT EXISTS history_counter integer NOT NULL DEFAULT 0;

UPDATE workbench_tool_data d
SET history_counter = COALESCE((
  SELECT MAX(r.revision_number)
  FROM workbench_tool_revisions r
  WHERE r.user_id = d.user_id AND r.tool_key = d.tool_key
), 0)
WHERE history_counter = 0;
