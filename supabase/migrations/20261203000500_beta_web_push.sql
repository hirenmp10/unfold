create table unfold_private.beta_push_preferences (
  member uuid primary key references public.profiles on delete cascade,
  kinds text[] not null default array['message','interest','match','scenario'],
  quiet_start smallint check(quiet_start between 0 and 1439),
  quiet_end smallint check(quiet_end between 0 and 1439),
  zone text not null default 'Asia/Kolkata',
  check ((quiet_start is null and quiet_end is null) or
         (quiet_start is not null and quiet_end is not null and quiet_start<>quiet_end)),
  check (kinds <@ array['message','interest','match','scenario'])
);
create table unfold_private.beta_push_devices (
  endpoint text primary key,
  member uuid not null references public.profiles on delete cascade,
  p256dh text not null,
  auth_key text not null,
  seen_at timestamptz not null default now()
);
create index beta_push_devices_member on unfold_private.beta_push_devices(member);
create table unfold_private.beta_push_outbox (
  id bigint generated always as identity primary key,
  recipient uuid not null references public.profiles on delete cascade,
  actor uuid not null references public.profiles on delete cascade,
  match_id uuid references public.matches on delete cascade,
  kind text not null check(kind in ('message','interest','match','scenario')),
  created_at timestamptz not null default now(),
  ready_at timestamptz not null default now(),
  attempts smallint not null default 0
);
create index beta_push_outbox_due on unfold_private.beta_push_outbox(ready_at,id);
alter table unfold_private.beta_push_preferences enable row level security;
alter table unfold_private.beta_push_devices enable row level security;
alter table unfold_private.beta_push_outbox enable row level security;

create function public.u_beta_push_preferences(p_kinds text[] default null,p_start int default null,p_end int default null,p_zone text default null)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare who profiles:=unfold_private.beta_actor(false); pref unfold_private.beta_push_preferences;
begin
  if p_kinds is not null then
    if p_zone is null or not exists(select from pg_timezone_names where name=p_zone) or cardinality(p_kinds)>4 then
      raise exception 'Choose a valid time zone and notifications' using errcode='22023'; end if;
    insert into unfold_private.beta_push_preferences(member,kinds,quiet_start,quiet_end,zone)
      values(who.id,p_kinds,p_start,p_end,p_zone)
    on conflict(member) do update set kinds=excluded.kinds,quiet_start=excluded.quiet_start,quiet_end=excluded.quiet_end,zone=excluded.zone;
  end if;
  select * into pref from unfold_private.beta_push_preferences where member=who.id;
  return jsonb_build_object('kinds',coalesce(pref.kinds,array['message','interest','match','scenario']),
    'start',pref.quiet_start,'end',pref.quiet_end,'zone',coalesce(pref.zone,'Asia/Kolkata'));
end $$;

-- Only the server can bind an endpoint after validating the provider's host and key format.
create function public.u_beta_push_bind(p_member uuid,p_endpoint text,p_p256dh text,p_auth text) returns void
language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if not exists(select from profiles p join unfold_private.beta_entitlements e on e.user_id=p.id
    where p.id=p_member and not (p.moderator or p.is_demo or p.suspended or p.deleting))
    or not (select active from unfold_private.beta_state)
    or length(p_endpoint)>600 or p_endpoint !~ '^https://' then
    raise exception 'This device cannot be registered' using errcode='42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended('beta-push:'||p_member::text,0));
  if not exists(select from unfold_private.beta_push_devices where endpoint=p_endpoint and member=p_member)
    and (select count(*) from unfold_private.beta_push_devices where member=p_member)>=4 then
    raise exception 'Remove a device before adding another' using errcode='P0429'; end if;
  insert into unfold_private.beta_push_devices values(p_endpoint,p_member,p_p256dh,p_auth,now())
    on conflict(endpoint) do update set p256dh=excluded.p256dh,auth_key=excluded.auth_key,seen_at=excluded.seen_at
      where beta_push_devices.member=excluded.member;
  if not found then raise exception 'This browser is already registered to another account' using errcode='42501'; end if;
end $$;

create function public.u_beta_push_unbind(p_endpoint text) returns void
language sql security definer set search_path=public,pg_temp as $$
  delete from unfold_private.beta_push_devices where endpoint=p_endpoint and member=auth.uid();
$$;

create function unfold_private.push_enqueue(p_recipient uuid,p_actor uuid,p_match uuid,p_kind text) returns void
language sql security definer set search_path=public,pg_temp as $$
  insert into unfold_private.beta_push_outbox(recipient,actor,match_id,kind)
  select p.id,p_actor,p_match,p_kind from profiles p where p.id=p_recipient and p.notifications
    and not (p.is_demo or p.moderator or p.suspended or p.deleting)
    and exists(select from unfold_private.beta_push_devices d where d.member=p.id);
$$;
create function unfold_private.push_activity() returns trigger
language plpgsql security definer set search_path=public,pg_temp as $$
declare m matches;
begin
  if not (select active from unfold_private.beta_state) then return null; end if;
  case tg_table_name
    when 'messages' then
      select * into m from matches where id=new.match_id;
      perform unfold_private.push_enqueue(case when new.sender=m.low_id then m.high_id else m.low_id end,new.sender,m.id,'message');
    when 'recommendation_actions' then
      if new.decision='interest' and new.revoked_at is null and not exists(select from recommendation_actions r where r.viewer=new.candidate and r.candidate=new.viewer and r.decision='interest' and r.revoked_at is null) then
        perform unfold_private.push_enqueue(new.candidate,new.viewer,null,'interest');
      end if;
    when 'matches' then
      perform unfold_private.push_enqueue(new.low_id,new.high_id,new.id,'match');
      perform unfold_private.push_enqueue(new.high_id,new.low_id,new.id,'match');
    when 'journey_participants' then
      if (select count(*) from journey_participants where match_id=new.match_id and scenario_answer is not null)=2 then
        select * into m from matches where id=new.match_id;
        perform unfold_private.push_enqueue(case when new.user_id=m.low_id then m.high_id else m.low_id end,new.user_id,m.id,'scenario');
      end if;
  end case;
  return null;
end $$;
create trigger beta_push_message after insert on public.messages for each row execute function unfold_private.push_activity();
create trigger beta_push_interest after insert on public.recommendation_actions for each row execute function unfold_private.push_activity();
create trigger beta_push_match after insert on public.matches for each row execute function unfold_private.push_activity();
create trigger beta_push_scenario after update of scenario_answer on public.journey_participants for each row
  when(old.scenario_answer is null and new.scenario_answer is not null) execute function unfold_private.push_activity();

create function public.u_beta_push_claim() returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare batch jsonb;
begin
  delete from unfold_private.beta_push_outbox where created_at<now()-interval '30 minutes' or (attempts>=3 and ready_at<=now());
  with ready as (
      select id from unfold_private.beta_push_outbox where ready_at<=now() order by id limit 10 for update skip locked
    ), claimed as (
      update unfold_private.beta_push_outbox j set attempts=attempts+1,ready_at=now()+interval '90 seconds'
      from ready where j.id=ready.id returning j.*
    )
    select coalesce(jsonb_agg(jsonb_build_object('id',j.id,'kind',j.kind,'attempt',j.attempts,'devices',coalesce((
      select jsonb_agg(jsonb_build_object('endpoint',d.endpoint,'keys',jsonb_build_object('p256dh',d.p256dh,'auth',d.auth_key)))
      from unfold_private.beta_push_devices d
      join public.profiles p on p.id=d.member and p.notifications and not(p.deleting or p.suspended or p.is_demo or p.moderator)
      left join unfold_private.beta_push_preferences pref on pref.member=d.member
      cross join lateral (select extract(hour from timezone(coalesce(pref.zone,'Asia/Kolkata'),now()))*60 +
        extract(minute from timezone(coalesce(pref.zone,'Asia/Kolkata'),now())) minute_now) t
      where d.member=j.recipient and unfold_private.live_pair(j.recipient,j.actor)
        and (j.match_id is null or exists(select from matches m where m.id=j.match_id and m.ended_at is null))
        and (j.kind<>'interest' or exists(
          select from recommendation_actions a join profiles sender on sender.id=a.viewer
          where a.viewer=j.actor and a.candidate=j.recipient and a.decision='interest' and a.revoked_at is null
          and sender.discovery and p.discovery
        ))
        and (pref.member is null or j.kind=any(pref.kinds))
        and (pref.quiet_start is null or not (case when pref.quiet_start<pref.quiet_end
           then t.minute_now>=pref.quiet_start and t.minute_now<pref.quiet_end
           else t.minute_now>=pref.quiet_start or t.minute_now<pref.quiet_end end))
    ),'[]'::jsonb))),'[]'::jsonb) into batch from claimed j;
  return batch;
end $$;
create function public.u_beta_push_finish(p_id bigint,p_attempt int,p_expired text[]) returns void
language sql security definer set search_path=public,pg_temp as $$
  delete from unfold_private.beta_push_devices where endpoint=any(p_expired);
  delete from unfold_private.beta_push_outbox where id=p_id and attempts=p_attempt;
$$;
revoke all on function unfold_private.push_enqueue(uuid,uuid,uuid,text),unfold_private.push_activity(),
 public.u_beta_push_preferences(text[],int,int,text),public.u_beta_push_bind(uuid,text,text,text),public.u_beta_push_unbind(text),
 public.u_beta_push_claim(),public.u_beta_push_finish(bigint,int,text[]) from public,anon,authenticated,service_role;
grant execute on function public.u_beta_push_preferences(text[],int,int,text),public.u_beta_push_unbind(text) to authenticated;
grant execute on function public.u_beta_push_bind(uuid,text,text,text),public.u_beta_push_claim(),public.u_beta_push_finish(bigint,int,text[]) to service_role;
create function public.u_beta_push_expire(p_endpoints text[]) returns void
language sql security definer set search_path=public,pg_temp as $$
  delete from unfold_private.beta_push_devices where endpoint=any(p_endpoints);
$$;
revoke all on function public.u_beta_push_expire(text[]) from public,anon,authenticated,service_role;
grant execute on function public.u_beta_push_expire(text[]) to service_role;
