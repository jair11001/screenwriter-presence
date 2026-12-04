create table if not exists user_presence (
  user_id uuid primary key references users(id) on delete cascade,
  last_seen_at timestamptz not null default now()
);
create index if not exists user_presence_last_seen_idx on user_presence(last_seen_at desc);
