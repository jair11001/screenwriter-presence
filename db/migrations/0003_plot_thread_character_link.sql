-- Add explicit character linkage to project plot threads.
-- Scene linkage already exists in the original schema.
alter table plot_threads
  add column if not exists character_id uuid references characters(id) on delete set null;

create index if not exists plot_threads_project_character_idx
  on plot_threads(project_id, character_id)
  where character_id is not null;
