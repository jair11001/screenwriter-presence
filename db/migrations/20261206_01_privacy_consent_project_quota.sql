-- Require auditable acceptance records for new registrations and lower only the default quota.
-- Existing accounts keep their current project_limit; no user quota or content is rewritten.
alter table users alter column project_limit set default 3;

create table if not exists user_consents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  terms_version varchar(80) not null,
  privacy_version varchar(80) not null,
  source varchar(24) not null default 'registration' check (source in ('registration','policy_update')),
  accepted_at timestamptz not null default now()
);

create index if not exists user_consents_user_accepted_idx
  on user_consents(user_id, accepted_at desc);
