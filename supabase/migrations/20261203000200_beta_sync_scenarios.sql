-- Send only an opaque revision to the signed-in member. All detail is re-read
-- through the independently authorized application RPC.
create table public.beta_refresh (
  member uuid primary key references public.profiles on delete cascade,
  revision bigint not null default 0
);
alter table public.beta_refresh enable row level security;
revoke all on public.beta_refresh from public,anon,authenticated,service_role;
grant select on public.beta_refresh to authenticated;
create policy beta_refresh_own on public.beta_refresh for select to authenticated using(member=(select auth.uid()));
alter publication supabase_realtime add table public.beta_refresh;

create function unfold_private.beta_touch(who uuid[]) returns void
language sql security definer set search_path=public,pg_temp as $$
  insert into beta_refresh(member,revision)
  select id,1 from profiles where id=any(who) and not is_demo
    and (select active from unfold_private.beta_state)
  order by id
  on conflict(member) do update set revision=beta_refresh.revision+1;
$$;

create function unfold_private.beta_refresh_event() returns trigger
language plpgsql security definer set search_path=public,pg_temp as $$
declare affected uuid[]; owner_id uuid;
begin
  case tg_table_name
    when 'recommendation_actions' then
      affected:=array[new.viewer,new.candidate];
    when 'matches' then
      affected:=array[new.low_id,new.high_id];
    when 'journey_participants', 'messages' then
      select array[m.low_id,m.high_id] into affected from matches m where m.id=new.match_id;
    when 'blocked_users' then
      affected:=array[coalesce(new.blocker,old.blocker),coalesce(new.blocked,old.blocked)];
    when 'profile_media','profiles' then
      if tg_table_name='profiles' then owner_id:=new.id;
      else owner_id:=coalesce(new.user_id,old.user_id); end if;
      select coalesce(array_agg(other_id),array[]::uuid[])||owner_id into affected from (
        select case when m.low_id=owner_id then m.high_id else m.low_id end other_id
        from matches m where owner_id in (m.low_id,m.high_id) and m.ended_at is null
      ) active_connections;
  end case;
  if affected is not null then perform unfold_private.beta_touch(affected); end if;
  return null;
end $$;
create trigger beta_refresh_interest after insert or update of revoked_at on public.recommendation_actions
for each row execute function unfold_private.beta_refresh_event();
create trigger beta_refresh_match after insert or update of ended_at on public.matches
for each row execute function unfold_private.beta_refresh_event();
create trigger beta_refresh_progress after update on public.journey_participants
for each row when (old.* is distinct from new.*) execute function unfold_private.beta_refresh_event();
create trigger beta_refresh_message after insert on public.messages for each row execute function unfold_private.beta_refresh_event();
create trigger beta_refresh_block after insert or delete on public.blocked_users for each row execute function unfold_private.beta_refresh_event();
create trigger beta_refresh_media after insert or update or delete on public.profile_media for each row execute function unfold_private.beta_refresh_event();
create trigger beta_refresh_profile after update on public.profiles for each row
when ((old.discovery,old.suspended,old.deleting,old.photo_enabled,old.notifications)
  is distinct from (new.discovery,new.suspended,new.deleting,new.photo_enabled,new.notifications))
execute function unfold_private.beta_refresh_event();
revoke all on function unfold_private.beta_touch(uuid[]),unfold_private.beta_refresh_event() from public,anon,authenticated,service_role;

-- Existing journeys retain their assigned questions. Only new beta matches use
-- the expanded library. The evaluator continues to draw from scenarios 1–5.
insert into public.scenarios(id,question,options) values
(101,'This or That · You have a free evening. Which kind of recharge feels like you?',array['A familiar routine and some quiet','An unplanned outing with good company','A creative project I can get absorbed in']),
(102,'Would You Rather · You can turn one small moment into a running joke. Which do you pick?',array['A truly terrible pun','A surprisingly specific shared observation','An absurd story we make up together']),
(103,'Ideal Weekend · Your rhythms are different. How would you make a weekend work for both of you?',array['Plan one shared thing and leave room for solo time','Take turns planning the day','Decide together as the day unfolds']),
(104,'Conversation Cards · A message lands differently than it was meant. How would you bring it up?',array['Ask what they meant in a short message','Bring it up next time we talk','Pause and write down what bothered me first']),
(105,'Compatibility Challenge · A friend needs help on a day you had set aside together. What feels fair?',array['Discuss what each of us can offer and reschedule','Keep some time together and make room for both','Help the friend and set a specific time to reconnect']),
(106,'This or That · Someone asks for a little space after a good date. What feels respectful?',array['Agree on when to check in next','Send one warm message and give them space','Ask them what kind of space would feel helpful']),
(107,'Shared Story · Imagine one ordinary day together a few years from now. What anchors it?',array['A shared ritual that leaves room for independence','A home base and a strong circle of friends','Something new we are learning together']),
(108,'Compatibility Challenge · A small disagreement keeps coming up. What would you try next?',array['Name the pattern and ask what each of us needs','Try a small change for a week and compare notes','Take a breather and revisit it at a calmer time']),
(109,'Guess Their Answer · What do you hope a person you date will make room for from the start?',array['Honest check-ins about expectations','An independent life outside the relationship','A rhythm for making everyday plans together']),
(110,'First Date Choices · You are picking a public place for a first date. What matters most?',array['Somewhere relaxed where conversation is easy','An activity with time to talk afterward','Easy travel and a clear end time']),
(111,'Shared Story · One of you gets an opportunity in another city. Where would you start?',array['Talk about what the opportunity means to each of us','List practical options and what each would cost','Take time separately, then choose what to discuss together']),
(112,'Conversation Cards · What makes it easiest for you to say no to a plan?',array['A clear invitation that already makes no an option','Time to think without an immediate answer','Knowing we can suggest a different time without friction']);

-- App badge value is independent of the bounded notification history.
create function public.u_beta_unread() returns jsonb
language plpgsql stable security definer set search_path=public,pg_temp as $$
declare member profiles;
begin
  select * into member from profiles where id=auth.uid() and not is_demo;
  if not found or not (select active from unfold_private.beta_state) or not
    exists(select from unfold_private.beta_entitlements where user_id=member.id) then
    raise exception 'Beta access unavailable' using errcode='42501';
  end if;
  return jsonb_build_object('restricted',member.suspended or member.deleting,
    'unread',case when member.notifications and not (member.suspended or member.deleting or member.moderator) then (
      select count(*) from journey_participants j join matches m on m.id=j.match_id
      join messages msg on msg.match_id=m.id and msg.id>j.read_through and msg.sender<>member.id
      where j.user_id=member.id and m.ended_at is null and unfold_private.live_pair(m.low_id,m.high_id)
        and unfold_private.chat_open(m.id)
    ) else 0 end);
end $$;
revoke all on function public.u_beta_unread() from public,anon,authenticated,service_role;
grant execute on function public.u_beta_unread() to authenticated;
create index journey_member_matches on public.journey_participants(user_id,match_id);

alter table public.journey_participants add column scenario_answered_at timestamptz;
create function unfold_private.beta_stamp_answer() returns trigger
language plpgsql set search_path=pg_catalog,pg_temp as $$
begin
  if old.scenario_answer is distinct from new.scenario_answer then
    new.scenario_answered_at:=case when new.scenario_answer is not null then clock_timestamp() end;
  end if;
  return new;
end $$;
create trigger beta_stamp_answer before update of scenario_answer on public.journey_participants
for each row execute function unfold_private.beta_stamp_answer();
revoke all on function unfold_private.beta_stamp_answer() from public,anon,authenticated,service_role;

create or replace function public.u_beta_notices() returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,pg_temp as $$
declare member public.profiles := unfold_private.beta_actor(false);
begin
  if not member.notifications then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(notice order by at desc,kind,match_id) from (
    select n.at,n.kind,m.id match_id,jsonb_build_object('match',m.id,'name',p.name,'kind',n.kind,'at',n.at,
      'unread',coalesce(n.unread,0),'seen',r.match_id is not null) notice
    from public.journey_participants own
    join public.matches m on m.id=own.match_id
    join public.profiles p on p.id=case when m.low_id=member.id then m.high_id else m.low_id end
    join public.journey_participants peer on peer.match_id=m.id and peer.user_id=p.id
    cross join lateral (
      select 'match'::text kind,null::bigint unread,m.created_at at
      union all
      select 'scenario',null,greatest(m.created_at,own.scenario_answered_at,peer.scenario_answered_at)
        where own.scenario_answer is not null and peer.scenario_answer is not null
      union all
      select 'messages',count(*),max(msg.created_at) from public.messages msg
      where msg.match_id=m.id and msg.sender=p.id and msg.id>own.read_through
        and unfold_private.chat_open(m.id)
      having count(*)>0
    ) n
    left join unfold_private.beta_notice_reads r on r.match_id=m.id and r.kind=n.kind and r.user_id=member.id
    where own.user_id=member.id and m.ended_at is null and unfold_private.live_pair(m.low_id,m.high_id)
    order by n.at desc,n.kind,m.id limit 60
  ) latest),'[]'::jsonb);
end $$;
