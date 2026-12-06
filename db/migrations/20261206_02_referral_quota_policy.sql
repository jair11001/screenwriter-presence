-- Normalize every existing account to the new quota policy without touching projects or content.
-- Ordinary users start at 3; the platform administrator remains at 6.
alter table users add column if not exists referral_code text;
alter table users add column if not exists referred_by_user_id uuid references users(id) on delete set null;
alter table users add column if not exists referral_reward_count smallint not null default 0;
alter table users add column if not exists admin_bonus smallint not null default 0;

update users
set referral_code=upper(substr(encode(gen_random_bytes(9),'hex'),1,12))
where referral_code is null;

alter table users alter column referral_code set default upper(substr(encode(gen_random_bytes(9),'hex'),1,12));
alter table users alter column referral_code set not null;

-- Preserve the administrator's fixed six-project quota; normalize every ordinary account to three.
update users
set referral_reward_count=coalesce(referral_reward_count,0),
    admin_bonus=coalesce(admin_bonus,0),
    project_limit=case when role='admin' then 6 else least(10,3+coalesce(referral_reward_count,0)+coalesce(admin_bonus,0)) end,
    updated_at=now();

alter table users drop constraint if exists users_project_limit_check;
alter table users drop constraint if exists users_referral_reward_count_check;
alter table users drop constraint if exists users_admin_bonus_check;
alter table users add constraint users_project_limit_check check (project_limit between 3 and 10);
alter table users add constraint users_referral_reward_count_check check (referral_reward_count between 0 and 3);
alter table users add constraint users_admin_bonus_check check (admin_bonus between 0 and 7);
alter table users drop constraint if exists users_quota_policy_check;
alter table users add constraint users_quota_policy_check check (
  (role='admin' and project_limit=6 and referral_reward_count=0 and admin_bonus=0)
  or
  (role='user' and project_limit=least(10,3+referral_reward_count+admin_bonus))
);

create unique index if not exists users_referral_code_uidx on users(referral_code);
create index if not exists users_referred_by_idx on users(referred_by_user_id);

create table if not exists user_referrals (
  id uuid primary key default gen_random_uuid(),
  inviter_id uuid not null references users(id) on delete cascade,
  invitee_id uuid not null unique references users(id) on delete cascade,
  reward_granted boolean not null default false,
  created_at timestamptz not null default now(),
  check (inviter_id <> invitee_id)
);
create index if not exists user_referrals_inviter_created_idx on user_referrals(inviter_id,created_at desc);
