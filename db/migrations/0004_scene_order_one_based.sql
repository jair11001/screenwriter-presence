-- Keep persisted scene sort_order aligned with new-scene creation and reorder APIs.
-- Both assign one-based positions; normalize existing rows without changing scene identity or content.
with ranked as (
  select id,
         row_number() over (
           partition by project_id, episode_id
           order by sort_order, created_at, id
         ) as next_order
  from scenes
)
update scenes s
set sort_order=ranked.next_order
from ranked
where s.id=ranked.id
  and s.sort_order<>ranked.next_order;
