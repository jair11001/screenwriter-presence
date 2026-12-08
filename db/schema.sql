create extension if not exists pgcrypto;

create table if not exists users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  password_hash text not null,
  password_salt text not null,
  role varchar(16) not null default 'user' check (role in ('user','admin')),
  professional_identity varchar(24) check (professional_identity in ('在职编剧','老师','学生')),
  status varchar(16) not null default 'active' check (status in ('active','disabled')),
  token_version integer not null default 0,
  project_limit integer not null default 3 check (project_limit between 3 and 10),
  referral_code text not null unique default upper(substr(encode(gen_random_bytes(9),'hex'),1,12)),
  referred_by_user_id uuid references users(id) on delete set null,
  referral_reward_count smallint not null default 0 check (referral_reward_count between 0 and 3),
  admin_bonus smallint not null default 0 check (admin_bonus between 0 and 7),
  check ((role='admin' and project_limit=6 and referral_reward_count=0 and admin_bonus=0) or (role='user' and project_limit=least(10,3+referral_reward_count+admin_bonus))),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table if not exists projects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references users(id) on delete cascade,
  title varchar(120) not null,
  project_type varchar(40) not null check (project_type in ('电影','电视剧','网络剧','网络微短剧','纪录片','短片','动画','综艺','Vlog','广告短片','话剧','戏曲剧本','音乐剧','广播剧','其他视听项目','分镜头创作','分镜头项目')),
  status varchar(24) not null default '创作中',
  target_words integer not null default 0 check (target_words >= 0),
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index if not exists projects_owner_updated_idx on projects(owner_id,updated_at desc) where deleted_at is null;

create table if not exists creative_materials (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  parent_id uuid references creative_materials(id) on delete set null,
  material_type varchar(48) not null,
  title varchar(200) not null,
  content_json jsonb not null default '{}'::jsonb,
  plain_text text not null default '',
  revision_counter integer not null default 0,
  target_min_words integer,
  target_max_words integer,
  sort_order integer not null default 0,
  status varchar(24) not null default '创作中',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index if not exists materials_project_order_idx on creative_materials(project_id,sort_order) where deleted_at is null;

create table if not exists episodes (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  episode_number integer not null,
  title varchar(200) not null default '',
  synopsis text not null default '',
  outline text not null default '',
  target_words integer not null default 0,
  duration_seconds integer,
  core_conflict text not null default '',
  ending_hook text not null default '',
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(project_id,episode_number)
);
create index if not exists episodes_project_order_idx on episodes(project_id,sort_order);

create table if not exists scenes (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  episode_id uuid references episodes(id) on delete cascade,
  scene_number varchar(32) not null,
  heading text not null default '',
  interior_exterior varchar(16),
  time_of_day varchar(16),
  location text not null default '',
  characters text[] not null default '{}',
  content_json jsonb not null default '{}'::jsonb,
  plain_text text not null default '',
  dramatic_goal text not null default '',
  conflict text not null default '',
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists scenes_project_order_idx on scenes(project_id,episode_id,sort_order);
create index if not exists scenes_project_episode_order_idx on scenes(project_id,episode_id,sort_order,created_at,id);
create index if not exists scenes_episode_updated_idx on scenes(episode_id,updated_at desc) where episode_id is not null;

create table if not exists characters (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  name varchar(120) not null,
  aliases text[] not null default '{}',
  age_text varchar(60) not null default '',
  identity text not null default '',
  occupation text not null default '',
  appearance text not null default '',
  personality text not null default '',
  background text not null default '',
  desire text not null default '',
  need text not null default '',
  flaw text not null default '',
  secret text not null default '',
  arc text not null default '',
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists characters_project_name_idx on characters(project_id,name);

create table if not exists character_relations (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  from_character_id uuid not null references characters(id) on delete cascade,
  to_character_id uuid not null references characters(id) on delete cascade,
  relation_type varchar(80) not null,
  description text not null default '',
  unique(project_id,from_character_id,to_character_id,relation_type)
);

create table if not exists plot_threads (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  title varchar(200) not null,
  description text not null default '',
  character_id uuid references characters(id) on delete set null,
  planted_scene_id uuid references scenes(id) on delete set null,
  expected_payoff_scene_id uuid references scenes(id) on delete set null,
  actual_payoff_scene_id uuid references scenes(id) on delete set null,
  status varchar(24) not null default '待回收' check (status in ('已埋设','待回收','已回收','已废弃')),
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists plot_threads_project_updated_idx on plot_threads(project_id,updated_at desc);

create table if not exists story_structures (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  scope_type varchar(24) not null default 'project',
  scope_id uuid,
  model_name varchar(80) not null default '自定义',
  stages jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists document_revisions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  material_id uuid references creative_materials(id) on delete cascade,
  scene_id uuid references scenes(id) on delete cascade,
  version_label varchar(320) not null default '自动保存',
  revision_number integer not null,
  content_json jsonb not null,
  plain_text text not null default '',
  change_note text not null default '',
  created_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique(project_id,material_id,scene_id,revision_number)
);
create index if not exists revisions_project_time_idx on document_revisions(project_id,created_at desc);
-- Historical document versions expire 30 days after creation; the Worker cron purges expired rows.
create index if not exists revisions_expiry_idx on document_revisions(created_at);

create table if not exists policy_templates (
  id uuid primary key default gen_random_uuid(),
  project_type varchar(40) not null,
  title varchar(200) not null,
  version varchar(40) not null,
  source_name text not null default '',
  source_url text not null default '',
  effective_date date,
  reviewed_at timestamptz,
  checklist jsonb not null default '[]'::jsonb,
  is_active boolean not null default false,
  created_at timestamptz not null default now(),
  unique(project_type,title,version)
);


create table if not exists user_presence (
  user_id uuid primary key references users(id) on delete cascade,
  last_seen_at timestamptz not null default now()
);
create index if not exists user_presence_last_seen_idx on user_presence(last_seen_at desc);


create table if not exists workbench_tool_data (
  user_id uuid not null references users(id) on delete cascade,
  tool_key varchar(32) not null check (tool_key in ('production','pitch','achievements')),
  payload jsonb not null default '{}'::jsonb,
  history_counter integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (user_id,tool_key)
);
create index if not exists workbench_tool_data_updated_idx on workbench_tool_data(updated_at desc);


create table if not exists workbench_tool_revisions (
  user_id uuid not null references users(id) on delete cascade,
  tool_key varchar(32) not null check (tool_key in ('production','pitch')),
  payload jsonb not null,
  revision_number integer not null default 1 check (revision_number >= 1),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '30 days'),
  primary key (user_id,tool_key),
  check (expires_at > created_at)
);
create index if not exists workbench_tool_revisions_expiry_idx on workbench_tool_revisions(expires_at);


create table if not exists user_consents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  terms_version varchar(80) not null,
  privacy_version varchar(80) not null,
  source varchar(24) not null default 'registration' check (source in ('registration','policy_update')),
  accepted_at timestamptz not null default now()
);
create index if not exists user_consents_user_accepted_idx on user_consents(user_id,accepted_at desc);


create table if not exists user_referrals (
  id uuid primary key default gen_random_uuid(),
  inviter_id uuid not null references users(id) on delete cascade,
  invitee_id uuid not null unique references users(id) on delete cascade,
  reward_granted boolean not null default false,
  created_at timestamptz not null default now(),
  check (inviter_id <> invitee_id)
);
create index if not exists user_referrals_inviter_created_idx on user_referrals(inviter_id,created_at desc);
