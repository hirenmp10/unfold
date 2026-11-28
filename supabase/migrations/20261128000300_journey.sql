alter table public.journey_participants add column consented_version uuid;
create table public.message_attempts (
  user_id uuid primary key references public.profiles on delete cascade,
  window_start timestamptz not null,
  sent int not null
);
alter table public.message_attempts enable row level security;
revoke all on public.message_attempts from public, anon, authenticated;

create function unfold_private.live_pair(a uuid,b uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists(select from profiles p join profiles q on q.id=b where p.id=a
    and p.is_demo=q.is_demo and not (p.suspended or q.suspended or p.deleting or q.deleting)
    and not unfold_private.is_blocked(a,b));
$$;

create function unfold_private.connection(mid uuid,who uuid) returns public.matches
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare m matches;
begin
  select * into m from matches where id=mid and who in (low_id,high_id) and ended_at is null;
  if not found or not unfold_private.live_pair(m.low_id,m.high_id) then
    raise exception 'This connection is unavailable' using errcode='42501';
  end if;
  return m;
end
$$;

create function unfold_private.chat_open(mid uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select count(*)=2 and (bool_and(scenario_answer is not null) or bool_and(skipped))
  from journey_participants where match_id=mid;
$$;

create function public.u_can_read_messages(p_match uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists(select from matches m where m.id=p_match and m.ended_at is null and auth.uid() in (m.low_id,m.high_id)
    and unfold_private.live_pair(m.low_id,m.high_id) and unfold_private.chat_open(m.id));
$$;

grant select on public.messages to authenticated;
create policy chat_member_select on public.messages for select to authenticated using (public.u_can_read_messages(match_id));

create function unfold_private.photos_open(mid uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select count(*)=2 and bool_and(j.icebreaker is not null and j.scenario_answer is not null and
    coalesce(j.photo_choice,false) and coalesce(j.consented_version=pm.version,false) and p.photo_enabled)
  from journey_participants j join profiles p on p.id=j.user_id
  left join profile_media pm on pm.user_id=j.user_id
  where j.match_id=mid;
$$;

create function public.u_connections() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare me profiles := unfold_private.actor(); pref preferences;
begin
  select * into pref from preferences where user_id=me.id;
  return jsonb_build_object(
    'incoming',coalesce((select jsonb_agg(unfold_private.card(p) order by a.created_at desc)
      from (select * from recommendation_actions where candidate=me.id and decision='interest'
        order by created_at desc limit 100) a
      join profiles p on p.id=a.viewer join preferences b on b.user_id=p.id
      where unfold_private.eligible(me,pref,p,b)
      and not exists(select from recommendation_actions r where r.viewer=me.id and r.candidate=p.id)), '[]'::jsonb),
    'outgoing',coalesce((select jsonb_agg(jsonb_build_object('name',p.name,'id',p.id) order by a.created_at desc)
      from (select * from recommendation_actions where viewer=me.id and decision='interest' order by created_at desc limit 100) a
      join profiles p on p.id=a.candidate
      where unfold_private.live_pair(me.id,p.id)
        and not exists(select from recommendation_actions r where r.viewer=p.id and r.candidate=me.id)
        and not exists(select from matches m where (m.low_id,m.high_id)=(least(me.id,p.id),greatest(me.id,p.id)))), '[]'::jsonb),
    'matches',coalesce((select jsonb_agg(x.payload order by x.created_at desc)
      from (
        select m.created_at,jsonb_build_object('id',m.id,'name',p.name,'other_id',p.id,
          'ended',m.ended_at is not null or not unfold_private.live_pair(m.low_id,m.high_id),
          'chat',unfold_private.chat_open(m.id) and m.ended_at is null and unfold_private.live_pair(m.low_id,m.high_id),
          'stage',case when (j.scenario_answer is not null and k.scenario_answer is not null) or (j.skipped and k.skipped) then 'Conversation'
            when j.icebreaker is not null and k.icebreaker is not null then 'Shared scenario' else 'Icebreaker' end,
          'unread',case when me.notifications and m.ended_at is null and unfold_private.live_pair(m.low_id,m.high_id)
            then (select count(*) from messages msg where msg.match_id=m.id and msg.sender<>me.id and msg.id>j.read_through) else 0 end
        ) payload
        from matches m join journey_participants j on j.match_id=m.id and j.user_id=me.id
        join profiles p on p.id=case when m.low_id=me.id then m.high_id else m.low_id end
        join journey_participants k on k.match_id=m.id and k.user_id=p.id
        order by m.created_at desc limit 100
      ) x), '[]'::jsonb));
end
$$;

create function public.u_journey(p_match uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare me profiles := unfold_private.actor(); m matches := unfold_private.connection(p_match,me.id); other profiles;
  mine journey_participants; theirs journey_participants; s scenarios; own_version uuid;
begin
  select * into other from profiles where id=case when m.low_id=me.id then m.high_id else m.low_id end;
  select * into mine from journey_participants where match_id=m.id and user_id=me.id;
  select * into theirs from journey_participants where match_id=m.id and user_id=other.id;
  select * into s from scenarios where id=m.scenario_id;
  select version into own_version from profile_media where user_id=me.id;
  return jsonb_build_object('id',m.id,'me',me.id,'other',unfold_private.card(other),
    'question',s.question,'options',s.options,
    'my_icebreaker',mine.icebreaker,
    'their_icebreaker',case when mine.icebreaker is not null then theirs.icebreaker else null end,
    'my_answer',mine.scenario_answer,
    'their_answer',case when mine.scenario_answer is not null then theirs.scenario_answer else null end,
    'skipped',mine.skipped,'chat',unfold_private.chat_open(m.id),
    'my_photo',case when mine.photo_choice=false then false when mine.consented_version=own_version then mine.photo_choice else null end,
    'photo_enabled',me.photo_enabled,'has_photo',own_version is not null,'photos',unfold_private.photos_open(m.id));
end
$$;

create function public.u_progress(p_match uuid,p_step text,p_value text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare me profiles := unfold_private.actor(); m matches; mine journey_participants; their_ice text; version_id uuid;
begin
  m := unfold_private.connection(p_match,me.id);
  perform unfold_private.lock_pair(m.low_id,m.high_id);
  me := unfold_private.actor();
  m := unfold_private.connection(p_match,me.id);
  select * into mine from journey_participants where match_id=m.id and user_id=me.id;
  case p_step
    when 'icebreaker' then
      if mine.icebreaker is not null or coalesce(length(trim(p_value)),0) not between 2 and 400 then raise exception 'Invalid icebreaker response' using errcode='22023'; end if;
      update journey_participants set icebreaker=trim(p_value) where match_id=m.id and user_id=me.id;
      perform unfold_private.log_event(me.id,'first_interaction',m.id);
    when 'scenario' then
      select icebreaker into their_ice from journey_participants where match_id=m.id and user_id<>me.id;
      if mine.icebreaker is null or their_ice is null or mine.scenario_answer is not null or not coalesce(p_value=any((select options from scenarios where id=m.scenario_id)::text[]),false) then
        raise exception 'This scenario is not ready for that response' using errcode='22023';
      end if;
      update journey_participants set scenario_answer=p_value where match_id=m.id and user_id=me.id;
      perform unfold_private.log_event(me.id,'scenario',m.id);
    when 'skip' then
      update journey_participants set skipped=true where match_id=m.id and user_id=me.id;
    when 'photo' then
      if p_value is null or p_value not in ('yes','no') or
        (p_value='yes' and (not me.photo_enabled or exists(select from journey_participants where match_id=m.id and scenario_answer is null))) then
        raise exception 'Photo sharing is not available yet' using errcode='22023';
      end if;
      if p_value='yes' then
        select version into version_id from profile_media where user_id=me.id;
        if version_id is null then raise exception 'Upload a photo before sharing' using errcode='22023'; end if;
      end if;
      update journey_participants set photo_choice=(p_value='yes'),photo_choice_at=now(),consented_version=version_id
        where match_id=m.id and user_id=me.id;
      perform unfold_private.log_event(me.id,'photo_choice',m.id);
    when 'end' then
      update matches set ended_at=now() where id=m.id;
      perform unfold_private.log_event(me.id,'connection_ended',m.id);
      return '{}'::jsonb;
    else raise exception 'Unknown journey action' using errcode='22023';
  end case;
  return public.u_journey(p_match);
end
$$;

create function public.u_messages(p_match uuid,p_before bigint default null) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.u_can_read_messages(p_match) then raise exception 'Conversation unavailable' using errcode='42501'; end if;
  return coalesce((select jsonb_agg(to_jsonb(m) order by m.id) from (
    select * from messages where match_id=p_match and (p_before is null or id<p_before)
    order by id desc limit 40) m),'[]'::jsonb);
end
$$;

create function public.u_send(p_match uuid,p_body text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare me profiles := unfold_private.actor(); m matches; msg messages; used int;
begin
  if coalesce(length(trim(p_body)),0) not between 1 and 1500 then raise exception 'Write a message between 1 and 1,500 characters' using errcode='22023'; end if;
  m := unfold_private.connection(p_match,me.id);
  perform unfold_private.lock_pair(m.low_id,m.high_id);
  if not public.u_can_read_messages(p_match) then raise exception 'Conversation unavailable' using errcode='42501'; end if;
  insert into message_attempts (user_id,window_start,sent) values(me.id,now(),1)
  on conflict (user_id) do update set
    sent=case when message_attempts.window_start < now()-interval '30 seconds' then 1 else message_attempts.sent+1 end,
    window_start=case when message_attempts.window_start < now()-interval '30 seconds' then now() else message_attempts.window_start end
  returning sent into used;
  if used>8 then raise exception 'Wait before sending another message' using errcode='P0429'; end if;

  insert into messages (match_id,sender,body) values(p_match,me.id,trim(p_body)) returning * into msg;
  if not exists(select from messages where match_id=p_match and sender=me.id and id<msg.id)
    and exists(select from messages where match_id=p_match and sender<>me.id) then
    perform unfold_private.log_event(me.id,'mutual_conversation',p_match);
  end if;
  return to_jsonb(msg);
end
$$;

create function public.u_read(p_match uuid,p_through bigint) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.u_can_read_messages(p_match) then raise exception 'Conversation unavailable' using errcode='42501'; end if;
  update journey_participants set read_through=greatest(read_through,
    coalesce((select max(id) from messages where match_id=p_match and id<=p_through),0))
    where match_id=p_match and user_id=auth.uid();
end
$$;

create function public.u_photo_key(p_target uuid,p_match uuid default null) returns text
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare me profiles := unfold_private.actor(); m matches; v uuid;
begin
  if p_target is distinct from me.id then
    m := unfold_private.connection(p_match,me.id);
    if not coalesce(p_target in (m.low_id,m.high_id),false) or not unfold_private.photos_open(m.id)
      then raise exception 'Photo unavailable' using errcode='42501'; end if;
  end if;
  select version into v from profile_media where user_id=p_target;
  return p_target::text || '/' || v::text || '.webp';
end
$$;

-- Called only after the server has normalized and stored an image.
create function public.u_set_media(p_user uuid,p_version uuid) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare old_version uuid;
begin
  perform 1 from profiles where id=p_user and not deleting and not suspended and not moderator for update;
  if not found then raise exception 'Account unavailable' using errcode='42501'; end if;
  select version into old_version from profile_media where user_id=p_user;
  if p_version is null then
    delete from profile_media where user_id=p_user;
  else
    insert into profile_media (user_id,version) values(p_user,p_version)
    on conflict(user_id) do update set version=excluded.version,updated_at=now();
  end if;
  return old_version;
end
$$;
