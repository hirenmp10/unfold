create schema if not exists unfold_private;
revoke all on schema unfold_private from public, anon, authenticated;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  birth_date date not null,
  name text not null default '' check (length(name) <= 40),
  city text not null default 'Bengaluru' check (city in ('Bengaluru','Hyderabad','Pune','Chennai','Mumbai','Delhi NCR')),
  gender text not null default '' check (gender in ('','Woman','Man','Nonbinary','Self-described')),
  pronouns text not null default '' check (length(pronouns) <= 30),
  prompt text not null default '' check (length(prompt) <= 280),
  prompt_kind text not null default 'A little thing I love' check (prompt_kind in ('A little thing I love','My ideal Sunday','The best way to get to know me')),
  completed boolean not null default false,
  discovery boolean not null default true,
  photo_enabled boolean not null default true,
  notifications boolean not null default true,
  suspended boolean not null default false,
  deleting boolean not null default false,
  is_demo boolean not null default false,
  moderator boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index profiles_discovery on public.profiles (is_demo, city, gender, birth_date)
where completed and discovery and not suspended and not deleting and not moderator;

create table public.preferences (
  user_id uuid primary key references public.profiles on delete cascade,
  looking_for text[] not null check (cardinality(looking_for) between 1 and 4 and looking_for <@ array['Woman','Man','Nonbinary','Self-described']),
  min_age int not null check (min_age between 18 and 99),
  max_age int not null check (max_age between min_age and 99),
  intention text not null check (intention in ('Long-term relationship','Open to exploring','Casual dating')),
  strict_intention boolean not null default false,
  interests text[] not null check (cardinality(interests) between 1 and 6 and interests <@ array['Coffee walks','Reading','Live music','Cooking','Hiking','Films','Art','Fitness','Travel','Board games','Photography','Volunteering']),
  personal_values text[] not null check (cardinality(personal_values) between 1 and 5 and personal_values <@ array['Kindness','Curiosity','Personal growth','Family','Independence','Creativity','Stability','Community']),
  lifestyle int not null check (lifestyle between 1 and 5),
  communication text not null check (communication in ('Regular check-ins','Thoughtful messages','Prefer a call')),
  availability text[] not null check (cardinality(availability) between 1 and 3 and availability <@ array['Weekday evenings','Saturday','Sunday'])
);
create table public.consent_records (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles on delete cascade,
  purpose text not null check (purpose in ('privacy-v1','photo-participation')),
  granted boolean not null,
  created_at timestamptz not null default now()
);
create index consent_user on public.consent_records (user_id, id);
create table public.profile_media (
  user_id uuid primary key references public.profiles on delete cascade,
  version uuid not null,
  updated_at timestamptz not null default now()
);
create table public.daily_sets (
  viewer uuid references public.profiles on delete cascade,
  day date not null,
  primary key (viewer, day)
);
create table public.daily_recommendations (
  viewer uuid not null,
  day date not null,
  slot int not null check (slot between 1 and 3),
  candidate uuid not null references public.profiles on delete cascade,
  compatibility jsonb not null,
  primary key (viewer, day, slot),
  unique (viewer, day, candidate),
  foreign key (viewer, day) references public.daily_sets on delete cascade,
  check (viewer <> candidate)
);
create table public.recommendation_actions (
  viewer uuid references public.profiles on delete cascade,
  candidate uuid references public.profiles on delete cascade,
  decision text not null check (decision in ('interest','pass')),
  created_at timestamptz not null default now(),
  primary key (viewer, candidate),
  check (viewer <> candidate)
);
create index incoming_action on public.recommendation_actions (candidate, created_at desc) where decision = 'interest';

create table public.scenarios (
  id int primary key,
  question text not null,
  options text[] not null check (cardinality(options) between 2 and 5)
);
insert into public.scenarios values
 (1, 'You both have a clear Sunday. What sounds like a good plan?', array['Explore a neighbourhood café','Spend a quiet day at home','Head out of the city']),
 (2, 'A difficult week is coming up. What support would you appreciate?', array['A short daily check-in','Space until things settle','A call when there is time']),
 (3, 'How would you plan a date after a busy month?', array['Pick a time well in advance','Leave the afternoon open','Agree on a plan the day before']),
 (4, 'You disagree about plans. How do you like to work it out?', array['Talk it through now','Take a breather and return to it','Write it down first']),
 (5, 'What feels like the right amount of personal space?', array['Regular solo time','A flexible balance','Lots of shared time']);

create table public.matches (
  id uuid primary key default gen_random_uuid(),
  low_id uuid not null references public.profiles on delete cascade,
  high_id uuid not null references public.profiles on delete cascade,
  scenario_id int not null references public.scenarios,
  created_at timestamptz not null default now(),
  ended_at timestamptz,
  unique (low_id, high_id),
  check (low_id < high_id)
);
create index matches_high on public.matches (high_id, created_at desc);

create table public.journey_participants (
  match_id uuid references public.matches on delete cascade,
  user_id uuid references public.profiles on delete cascade,
  icebreaker text check (length(icebreaker) between 2 and 400),
  scenario_answer text,
  skipped boolean not null default false,
  photo_choice boolean,
  photo_choice_at timestamptz,
  read_through bigint not null default 0,
  primary key (match_id, user_id)
);

create table public.messages (
  id bigint generated always as identity primary key,
  match_id uuid not null references public.matches on delete cascade,
  sender uuid not null references public.profiles on delete cascade,
  body text not null check (length(body) between 1 and 1500),
  created_at timestamptz not null default now()
);
create index messages_history on public.messages (match_id, id desc);
create index messages_throttle on public.messages (sender, created_at desc);
create table public.blocked_users (
  blocker uuid references public.profiles on delete cascade,
  blocked uuid references public.profiles on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker, blocked),
  check (blocker <> blocked)
);
create index blocked_reverse on public.blocked_users (blocked, blocker);

create table public.reports (
  id bigint generated always as identity primary key,
  reporter uuid references public.profiles on delete set null,
  target uuid references public.profiles on delete set null,
  is_demo boolean not null,
  reason text not null check (reason in ('Harassment','Impersonation','Underage account','Spam','Other')),
  notes text not null default '' check (length(notes) <= 500),
  evidence text,
  status text not null default 'open' check (status in ('open','reviewing','resolved')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index reports_queue on public.reports (is_demo, status, created_at desc);
create index reports_throttle on public.reports (reporter, created_at desc);
create table public.moderation_actions (
  id bigint generated always as identity primary key,
  moderator uuid references public.profiles on delete set null,
  report_id bigint not null references public.reports on delete cascade,
  action text not null,
  created_at timestamptz not null default now()
);
create index moderation_report on public.moderation_actions (report_id, id desc);

create table public.subscriptions (
  user_id uuid primary key references public.profiles on delete cascade,
  plan text not null check (plan in ('monthly','quarterly')),
  updated_at timestamptz not null default now()
);
create table public.product_events (
  id bigint generated always as identity primary key,
  actor uuid references public.profiles on delete cascade,
  match_id uuid references public.matches on delete cascade,
  event text not null,
  created_at timestamptz not null default now(),
  is_demo boolean not null
);
create index product_events_metrics on public.product_events (is_demo, created_at desc, event);

do $$
declare t text;
begin
  foreach t in array array['profiles','preferences','consent_records','profile_media','daily_sets','daily_recommendations','recommendation_actions','scenarios','matches','journey_participants','messages','blocked_users','reports','moderation_actions','subscriptions','product_events'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
  end loop;
end
$$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('private-profile-media','private-profile-media',false,5242880,array['image/webp']);
-- No storage.objects policies are granted for this bucket. The Next.js service
-- streams bytes only after the caller-scoped photo authorization RPC succeeds.
alter publication supabase_realtime add table public.messages;

create function unfold_private.register_user() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare dob date;
begin
  dob := (new.raw_user_meta_data->>'birth_date')::date;
  if dob is null or dob > (timezone('Asia/Kolkata',now())::date - interval '18 years')::date or dob < date '1900-01-01'
     or new.raw_user_meta_data->>'adult' is distinct from 'true'
     or new.raw_user_meta_data->>'privacy' is distinct from 'true' then
    raise exception 'An adult age and privacy declaration are required' using errcode = '23514';
  end if;
  insert into profiles (id,birth_date,is_demo,moderator) values (
    new.id,dob,coalesce(new.raw_app_meta_data->>'unfold_demo' = 'true',false),coalesce(new.raw_app_meta_data->>'unfold_moderator' = 'true',false)
  );
  insert into consent_records (user_id,purpose,granted) values (new.id,'privacy-v1',true);
  insert into product_events (actor,event,is_demo) values (new.id,'registration',coalesce(new.raw_app_meta_data->>'unfold_demo' = 'true',false));
  return new;
end
$$;
create trigger unfold_register after insert on auth.users
for each row execute function unfold_private.register_user();

create function unfold_private.actor() returns public.profiles
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare me profiles;
begin
  select * into me from profiles where id = auth.uid() and not suspended and not deleting;
  if not found then raise exception 'Account access is unavailable' using errcode = '42501'; end if;
  return me;
end
$$;

create function unfold_private.log_event(who uuid, label text, connection uuid default null) returns void
language sql security definer set search_path = public, pg_temp as $$
  insert into product_events (actor,event,match_id,is_demo) select id,label,connection,is_demo from profiles where id = who;
$$;

create function unfold_private.is_blocked(a uuid,b uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists(select from blocked_users where (blocker,blocked) in ((a,b),(b,a)));
$$;

create function unfold_private.lock_pair(a uuid,b uuid) returns void
language plpgsql volatile security definer set search_path = public, pg_temp as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(least(a,b)::text || greatest(a,b)::text, 0));
  perform 1 from profiles p where p.id in (a,b) order by p.id for share;
end
$$;

create function unfold_private.adult_age(d date) returns int
language sql stable set search_path = public, pg_temp as $$
  select extract(year from age(timezone('Asia/Kolkata',now())::date,d))::int;
$$;

create function unfold_private.card(a profiles) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('id',a.id,'name',a.name,'age',unfold_private.adult_age(a.birth_date),'city',a.city,
    'pronouns',a.pronouns,'prompt',a.prompt,'prompt_kind',a.prompt_kind,'interests',p.interests,'intention',p.intention)
  from preferences p where p.user_id=a.id;
$$;
