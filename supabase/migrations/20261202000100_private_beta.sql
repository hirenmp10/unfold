-- Inactive by default. Enable only on a newly provisioned, separate beta project.
create table unfold_private.beta_state (
  singleton boolean primary key default true check(singleton),
  active boolean not null default false
);
insert into unfold_private.beta_state default values;

create table unfold_private.beta_invites (
  id uuid primary key default gen_random_uuid(),
  email text not null check(email=lower(trim(email)) and length(email) between 3 and 254),
  digest text not null unique check(digest ~ '^[0-9a-f]{64}$'),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  redeemed_at timestamptz,
  redeemed_by uuid references auth.users(id) on delete set null,
  revoked boolean not null default false,
  administrator boolean not null default false
);
create index beta_invites_email on unfold_private.beta_invites(email);

create table unfold_private.beta_entitlements (
  user_id uuid primary key references auth.users(id) on delete cascade,
  complimentary boolean not null default true
);
create table unfold_private.beta_ai_usage (
  day date not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  requests integer not null check(requests>0),
  primary key(day,user_id)
);
create table unfold_private.beta_ai_daily (
  day date primary key,
  requests integer not null check(requests>0)
);
create table unfold_private.beta_notice_reads (
  user_id uuid not null references auth.users(id) on delete cascade,
  match_id uuid not null references public.matches(id) on delete cascade,
  kind text not null check(kind in ('match','scenario')),
  primary key(user_id,match_id,kind)
);
create table unfold_private.beta_bios (
  user_id uuid primary key references auth.users(id) on delete cascade,
  body text not null check(length(body)<=450)
);
alter table unfold_private.beta_state enable row level security;
alter table unfold_private.beta_invites enable row level security;
alter table unfold_private.beta_entitlements enable row level security;
alter table unfold_private.beta_ai_usage enable row level security;
alter table unfold_private.beta_ai_daily enable row level security;
alter table unfold_private.beta_notice_reads enable row level security;
alter table unfold_private.beta_bios enable row level security;

-- Auth admin creation sets app metadata and confirms email after its INSERT.
-- Inspect the final identity within the same transaction and fail it atomically.
create function unfold_private.beta_admission() returns trigger
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare identity auth.users; invitation unfold_private.beta_invites;
begin
  if not (select active from unfold_private.beta_state) then return null; end if;
  select * into identity from auth.users where id=new.id;
  if identity.email is null or identity.email_confirmed_at is null
      or not exists(select from public.profiles where id=identity.id and not is_demo)
      or coalesce(identity.raw_app_meta_data->>'unfold_demo','false')='true' then
    raise exception 'Invitation required' using errcode='42501';
  end if;
  update unfold_private.beta_invites
      set redeemed_at=clock_timestamp(),redeemed_by=identity.id
    where digest=identity.raw_app_meta_data->>'unfold_beta_invite_digest'
      and email=lower(identity.email) and not revoked
      and redeemed_at is null and expires_at>clock_timestamp()
    returning * into invitation;
  if not found then raise exception 'Invitation unavailable' using errcode='42501'; end if;
  update auth.users
    set raw_app_meta_data=
      (coalesce(identity.raw_app_meta_data,'{}'::jsonb)-'unfold_beta_invite_digest'-'unfold_moderator')
      || jsonb_build_object('unfold_beta',true,'unfold_moderator',invitation.administrator)
    where id=identity.id;
  update public.profiles set moderator=invitation.administrator,discovery=false where id=identity.id;
  insert into unfold_private.beta_entitlements(user_id,complimentary) values(identity.id,not invitation.administrator);
  return null;
end $$;
create constraint trigger unfold_beta_admit after insert on auth.users
deferrable initially deferred for each row execute function unfold_private.beta_admission();

create function unfold_private.beta_actor(require_admin boolean default false) returns public.profiles
language plpgsql stable set search_path=pg_catalog,pg_temp as $$
declare member public.profiles := unfold_private.actor();
begin
  if not (select active from unfold_private.beta_state) or member.is_demo
     or not exists(select from unfold_private.beta_entitlements where user_id=member.id)
     or member.moderator is distinct from require_admin then
    raise exception 'Beta access unavailable' using errcode='42501';
  end if;
  return member;
end $$;

create function public.u_beta_invite_pending(p_digest text,p_email text) returns boolean
language sql stable security definer set search_path=pg_catalog,pg_temp as $$
  select (select active from unfold_private.beta_state) and exists(
    select from unfold_private.beta_invites where digest=p_digest and email=p_email
      and not revoked and redeemed_at is null and expires_at>now()
  );
$$;

create function public.u_beta_invite_create(p_email text,p_digest text) returns void
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare actor public.profiles := unfold_private.beta_actor(true);
begin
  perform pg_advisory_xact_lock(hashtextextended('beta-invite:'||actor.id::text,0));
  if (select count(*) from unfold_private.beta_invites where created_by=actor.id and created_at>now()-interval '1 day')>=20 then
    raise exception 'Invitation limit reached' using errcode='P0429';
  end if;
  insert into unfold_private.beta_invites(email,digest,created_by,expires_at)
    values(lower(trim(p_email)),p_digest,actor.id,now()+interval '48 hours');
end $$;

create function public.u_beta_invite_revoke(p_id uuid) returns void
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
begin
  perform unfold_private.beta_actor(true);
  update unfold_private.beta_invites set revoked=true where id=p_id and redeemed_at is null;
end $$;

create function public.u_beta_admin() returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,pg_temp as $$
begin
  perform unfold_private.beta_actor(true);
  return jsonb_build_object(
    'invites',coalesce((select jsonb_agg(to_jsonb(i)) from (
      select id,email,expires_at,redeemed_at,revoked,expires_at<=now() as expired from unfold_private.beta_invites order by created_at desc limit 60
    ) i),'[]'::jsonb),
    'members',coalesce((select jsonb_agg(to_jsonb(m)) from (
      select p.id,p.name,p.suspended,e.complimentary from unfold_private.beta_entitlements e
        join public.profiles p on p.id=e.user_id where not p.moderator and not p.deleting order by p.name limit 60
    ) m),'[]'::jsonb),
    'ai_used',coalesce((select requests from unfold_private.beta_ai_daily where day=(now() at time zone 'UTC')::date),0)
  );
end $$;

create function public.u_beta_entitlement(p_member uuid,p_enabled boolean) returns void
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
begin
  perform unfold_private.beta_actor(true);
  update unfold_private.beta_entitlements e set complimentary=p_enabled
    from public.profiles p where p.id=e.user_id and e.user_id=p_member and not p.moderator and not p.deleting;
end $$;

create function public.u_beta_plus() returns boolean
language plpgsql stable security definer set search_path=pg_catalog,pg_temp as $$
declare member public.profiles := unfold_private.beta_actor(false);
begin
  return (select complimentary from unfold_private.beta_entitlements where user_id=member.id);
end $$;

-- Account-local AI entitlement and an atomic project-wide ceiling. No prompts are stored.
create function public.u_beta_ai_reserve(p_member uuid) returns void
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare today date := (now() at time zone 'UTC')::date;
begin
  if not (select active from unfold_private.beta_state) or not exists(
    select from public.profiles p join unfold_private.beta_entitlements e on e.user_id=p.id
    where p.id=p_member and e.complimentary and p.completed and not p.moderator
      and not p.is_demo and not p.suspended and not p.deleting
  ) then raise exception 'AI unavailable' using errcode='42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended('unfold-beta-ai:'||today,0));
  if coalesce((select requests from unfold_private.beta_ai_daily where day=today),0)>=30
      or coalesce((select requests from unfold_private.beta_ai_usage where day=today and user_id=p_member),0)>=4 then
    raise exception 'AI quota reached' using errcode='P0429';
  end if;
  insert into unfold_private.beta_ai_usage values(today,p_member,1)
    on conflict(day,user_id) do update set requests=beta_ai_usage.requests+1;
  insert into unfold_private.beta_ai_daily values(today,1)
    on conflict(day) do update set requests=beta_ai_daily.requests+1;
end $$;

create function public.u_beta_bio(p_body text default null) returns text
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare member public.profiles := unfold_private.beta_actor(false);
begin
  if p_body is not null then
    insert into unfold_private.beta_bios values(member.id,trim(p_body))
      on conflict(user_id) do update set body=excluded.body;
  end if;
  return coalesce((select body from unfold_private.beta_bios where user_id=member.id),'');
end $$;

revoke all on function public.u_beta_invite_create(text,text),public.u_beta_invite_revoke(uuid),
  public.u_beta_admin(),public.u_beta_entitlement(uuid,boolean),public.u_beta_plus(),
  public.u_beta_ai_reserve(uuid),public.u_beta_bio(text) from public,anon,authenticated,service_role;
grant execute on function public.u_beta_invite_create(text,text),public.u_beta_invite_revoke(uuid),
  public.u_beta_admin(),public.u_beta_entitlement(uuid,boolean),public.u_beta_plus(),
  public.u_beta_bio(text) to authenticated;
grant execute on function public.u_beta_ai_reserve(uuid) to service_role;

revoke all on function public.u_beta_invite_pending(text,text) from public,anon,authenticated,service_role;
grant execute on function public.u_beta_invite_pending(text,text) to service_role;

create function public.u_beta_notices() returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,pg_temp as $$
declare member public.profiles := unfold_private.beta_actor(false);
begin
  if not member.notifications then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(notice order by notice->>'at' desc) from (
    select jsonb_build_object('match',m.id,'name',p.name,'kind',n.kind,'at',m.created_at,
      'unread',coalesce(n.unread,0),'seen',r.match_id is not null) notice
      from public.matches m
      join public.profiles p on p.id=case when m.low_id=member.id then m.high_id else m.low_id end
      cross join lateral (
        select 'match'::text kind,null::bigint unread
        union all
        select 'scenario',null where (select count(*) from public.journey_participants
          where match_id=m.id and scenario_answer is not null)=2
        union all
        select 'messages',count(*) from public.messages msg
          join public.journey_participants jp on jp.match_id=msg.match_id and jp.user_id=member.id
          where msg.match_id=m.id and msg.sender=p.id and msg.id>jp.read_through
            and unfold_private.chat_open(m.id)
          having count(*)>0
      ) n
      left join unfold_private.beta_notice_reads r on r.match_id=m.id and r.kind=n.kind and r.user_id=member.id
      where member.id in (m.low_id,m.high_id) and m.ended_at is null and unfold_private.live_pair(m.low_id,m.high_id)
      order by m.created_at desc limit 60
  ) data),'[]'::jsonb);
end $$;

create function public.u_beta_notice_read(p_match uuid,p_kind text) returns void
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare member public.profiles := unfold_private.beta_actor(false);
begin
  perform unfold_private.connection(p_match,member.id);
  insert into unfold_private.beta_notice_reads values(member.id,p_match,p_kind) on conflict do nothing;
end $$;

revoke all on function public.u_beta_notices(),public.u_beta_notice_read(uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.u_beta_notices(),public.u_beta_notice_read(uuid,text) to authenticated;

create table public.beta_typing (
  match_id uuid not null references public.matches(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  pulse_at timestamptz not null default clock_timestamp(),
  primary key(match_id,user_id)
);
alter table public.beta_typing enable row level security;
revoke all on public.beta_typing from public,anon,authenticated;
grant select on public.beta_typing to authenticated;
create policy beta_typing_read on public.beta_typing for select to authenticated
using (pulse_at>clock_timestamp()-interval '7 seconds' and public.u_can_read_messages(match_id));
alter publication supabase_realtime add table public.beta_typing;

create function public.u_beta_typing(p_match uuid) returns void
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare member public.profiles := unfold_private.beta_actor(false);
begin
  perform unfold_private.connection(p_match,member.id);
  if not unfold_private.chat_open(p_match) then return; end if;
  insert into public.beta_typing(match_id,user_id) values(p_match,member.id)
    on conflict(match_id,user_id) do update set pulse_at=clock_timestamp()
    where beta_typing.pulse_at<clock_timestamp()-interval '2 seconds';
end $$;
revoke all on function public.u_beta_typing(uuid) from public,anon,authenticated;
grant execute on function public.u_beta_typing(uuid) to authenticated;

create table unfold_private.beta_gallery (
  user_id uuid not null references auth.users(id) on delete cascade,
  id uuid not null,
  created_at timestamptz not null default now(),
  primary key(user_id,id)
);
alter table unfold_private.beta_gallery enable row level security;

create function public.u_beta_gallery_list() returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,pg_temp as $$
declare member public.profiles := unfold_private.beta_actor(false);
begin
  return coalesce((select jsonb_agg(id order by created_at desc) from unfold_private.beta_gallery where user_id=member.id),'[]'::jsonb);
end $$;

create function public.u_beta_gallery_has(p_id uuid) returns boolean
language plpgsql stable security definer set search_path=pg_catalog,pg_temp as $$
declare member public.profiles := unfold_private.beta_actor(false);
begin
  return exists(select from unfold_private.beta_gallery where user_id=member.id and id=p_id);
end $$;

create function public.u_beta_gallery_write(p_member uuid,p_id uuid,p_add boolean) returns void
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
begin
  perform 1 from public.profiles where id=p_member and not deleting and not suspended
    and not moderator and not is_demo and (select active from unfold_private.beta_state)
    and exists(select from unfold_private.beta_entitlements where user_id=p_member) for update;
  if not found then raise exception 'Account unavailable' using errcode='42501'; end if;
  if p_add then
    if (select count(*) from unfold_private.beta_gallery where user_id=p_member)>=4 then
      raise exception 'The gallery can hold up to four photos.' using errcode='22023';
    end if;
    insert into unfold_private.beta_gallery(user_id,id) values(p_member,p_id);
  else
    delete from unfold_private.beta_gallery where user_id=p_member and id=p_id;
  end if;
end $$;
revoke all on function public.u_beta_gallery_list(),public.u_beta_gallery_has(uuid),public.u_beta_gallery_write(uuid,uuid,boolean)
  from public,anon,authenticated;
grant execute on function public.u_beta_gallery_list(),public.u_beta_gallery_has(uuid) to authenticated;
grant execute on function public.u_beta_gallery_write(uuid,uuid,boolean) to service_role;

create table unfold_private.beta_staff_actions (
  id bigint generated always as identity primary key,
  actor uuid references auth.users(id) on delete set null,
  subject uuid references auth.users(id) on delete set null,
  action text not null check(action in ('suspend','restore')),
  acted_at timestamptz not null default now()
);
alter table unfold_private.beta_staff_actions enable row level security;

create function public.u_beta_suspend(p_member uuid,p_suspended boolean) returns void
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare staff public.profiles := unfold_private.beta_actor(true);
begin
  update public.profiles p set suspended=p_suspended,discovery=false,updated_at=now()
    where p.id=p_member and not p.moderator and not p.deleting and not p.is_demo
      and exists(select from unfold_private.beta_entitlements where user_id=p.id);
  if not found then raise exception 'Member unavailable' using errcode='42501'; end if;
  insert into unfold_private.beta_staff_actions(actor,subject,action)
    values(staff.id,p_member,case when p_suspended then 'suspend' else 'restore' end);
end $$;
revoke all on function public.u_beta_suspend(uuid,boolean) from public,anon,authenticated;
grant execute on function public.u_beta_suspend(uuid,boolean) to authenticated;
