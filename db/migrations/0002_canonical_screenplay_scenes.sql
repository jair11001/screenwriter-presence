-- Canonical screenplay scene ordering and query support.
-- Scene rows are the source of truth for the literary screenplay body.
-- creative_materials remains the source for outlines, synopses and other development documents.
create index if not exists scenes_project_episode_order_idx
  on scenes(project_id, episode_id, sort_order, created_at, id);

create index if not exists scenes_episode_updated_idx
  on scenes(episode_id, updated_at desc)
  where episode_id is not null;

-- Normalize legacy ordering without changing any scene content or IDs.
with ranked as (
  select id,
         row_number() over (
           partition by project_id, episode_id
           order by sort_order, created_at, id
         ) - 1 as next_order
  from scenes
)
update scenes s
set sort_order=ranked.next_order
from ranked
where s.id=ranked.id
  and s.sort_order<>ranked.next_order;
