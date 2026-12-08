-- Keep the project-scoped plot-thread list ordered without scanning every thread.
create index if not exists plot_threads_project_updated_idx on plot_threads(project_id,updated_at desc);
