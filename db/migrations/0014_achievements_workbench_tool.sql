ALTER TABLE workbench_tool_data
  DROP CONSTRAINT IF EXISTS workbench_tool_data_tool_key_check;

ALTER TABLE workbench_tool_data
  ADD CONSTRAINT workbench_tool_data_tool_key_check
  CHECK (tool_key IN ('production','pitch','achievements'));
