-- Preserve the existing Realtime authorization and enforce the sender-to-member
-- relation even for writes made by a maintainer.
alter table public.messages add constraint messages_sender_membership
  foreign key (match_id,sender) references public.journey_participants(match_id,user_id)
  on delete cascade;

alter table public.recommendation_actions add column revoked_at timestamptz;

alter table public.blocked_users add column display_name text;
update public.blocked_users b set display_name=p.name from public.profiles p where p.id=b.blocked;
alter table public.blocked_users alter column display_name set not null;

create or replace function public.u_journey(p_match uuid) returns jsonb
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
    'photo_enabled',me.photo_enabled,'has_photo',own_version is not null,'own_photo_version',own_version,'photos',unfold_private.photos_open(m.id));
end
$$;

drop function public.u_progress(uuid,text,text);
create or replace function public.u_progress(p_match uuid,p_step text,p_value text,p_photo_version uuid default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare me profiles := unfold_private.actor(); m matches; mine journey_participants; their_ice text; version_id uuid;
begin
  m := unfold_private.connection(p_match,me.id);
  perform unfold_private.lock_pair(m.low_id,m.high_id);
  me := unfold_private.actor();
  m := unfold_private.connection(p_match,me.id);
  select * into mine from journey_participants where match_id=m.id and user_id=me.id;
  if not found then raise exception 'Connection membership unavailable' using errcode='42501'; end if;
  case p_step
    when 'icebreaker' then
      if mine.icebreaker is not null and mine.icebreaker=trim(p_value) then return public.u_journey(p_match); end if;
      if mine.icebreaker is not null or coalesce(length(btrim(p_value,E' \t\n\r')),0) not between 2 and 400 then
        raise exception 'Invalid icebreaker response' using errcode='22023';
      end if;
      update journey_participants set icebreaker=trim(p_value) where match_id=m.id and user_id=me.id;
      perform unfold_private.log_event(me.id,'first_interaction',m.id);
    when 'scenario' then
      if mine.scenario_answer is not null and mine.scenario_answer=p_value then return public.u_journey(p_match); end if;
      select icebreaker into their_ice from journey_participants where match_id=m.id and user_id<>me.id;
      if mine.icebreaker is null or their_ice is null or mine.scenario_answer is not null or not coalesce(p_value=any((select options from scenarios where id=m.scenario_id)::text[]),false) then
        raise exception 'This scenario is not ready for that response' using errcode='22023';
      end if;
      update journey_participants set scenario_answer=p_value where match_id=m.id and user_id=me.id;
      perform unfold_private.log_event(me.id,'scenario',m.id);
    when 'skip' then
      if coalesce(p_value,'') not in ('','no') then raise exception 'Invalid chat choice' using errcode='22023'; end if;
      if p_value='no' and unfold_private.chat_open(m.id) then
        raise exception 'Chat is open. End the connection to close it.' using errcode='22023';
      end if;
      update journey_participants set skipped=p_value is distinct from 'no' where match_id=m.id and user_id=me.id;
    when 'photo' then
      if p_value is null or p_value not in ('yes','no') or
        (p_value='yes' and (not me.photo_enabled or exists(select from journey_participants where match_id=m.id and scenario_answer is null))) then
        raise exception 'Photo sharing is not available yet' using errcode='22023';
      end if;
      if p_value='yes' then
        select version into version_id from profile_media where user_id=me.id;
        if version_id is null then raise exception 'Upload a photo before sharing' using errcode='22023'; end if;
        if version_id is distinct from p_photo_version then
          raise exception 'Your photo changed. Refresh the journey and review the current photo.' using errcode='22023';
        end if;
      end if;
      if mine.photo_choice is not distinct from (p_value='yes') and mine.consented_version is not distinct from version_id then
        return public.u_journey(p_match);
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
revoke all on function public.u_progress(uuid,text,text,uuid) from public, anon, authenticated;
grant execute on function public.u_progress(uuid,text,text,uuid) to authenticated;

create or replace function public.u_photo_key(p_target uuid,p_match uuid default null) returns text
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare me profiles := unfold_private.actor(); m matches; v uuid;
begin
  if p_match is not null then
    m := unfold_private.connection(p_match,me.id);
    if not coalesce(p_target in (m.low_id,m.high_id),false) or not unfold_private.photos_open(m.id)
      then raise exception 'Photo unavailable' using errcode='42501'; end if;
  elsif p_target is distinct from me.id then
    raise exception 'Photo unavailable' using errcode='42501';
  end if;
  select version into v from profile_media where user_id=p_target;
  return p_target::text || '/' || v::text || '.webp';
end
$$;

create or replace function public.u_set_media(p_user uuid,p_version uuid) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare old_version uuid;
begin
  perform 1 from profiles where id=p_user and not deleting and not suspended and not moderator and not is_demo for update;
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

create or replace function public.u_decide(p_target uuid,p_decision text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare me profiles := unfold_private.actor(); other profiles; a preferences; b preferences; new_match uuid; stored_decision text; revoked timestamptz;
begin
  if p_target is null or p_target=me.id or p_decision not in ('interest','pass') or p_decision is null then
    raise exception 'Invalid recommendation decision' using errcode='22023';
  end if;
  perform unfold_private.lock_pair(me.id,p_target);
  me := unfold_private.actor();
  select * into other from profiles where id=p_target;
  select * into a from preferences where user_id=me.id;
  select * into b from preferences where user_id=p_target;
  if not unfold_private.eligible(me,a,other,b) or not (
    exists(select from daily_recommendations where viewer=me.id and candidate=p_target and day=timezone('Asia/Kolkata',now())::date)
    or exists(select from recommendation_actions where viewer=p_target and candidate=me.id and decision='interest' and revoked_at is null)
  ) then raise exception 'This recommendation is unavailable' using errcode='42501'; end if;
  insert into recommendation_actions (viewer,candidate,decision) values (me.id,p_target,p_decision) on conflict do nothing;
  if found and p_decision='interest' then perform unfold_private.log_event(me.id,'interest'); end if;
  select decision,revoked_at into stored_decision,revoked from recommendation_actions where viewer=me.id and candidate=p_target;
  if revoked is not null then
    raise exception 'That interest expired when the profile was blocked.' using errcode='22023';
  end if;
  if stored_decision is distinct from p_decision then
    raise exception 'A different choice is already saved for this recommendation.' using errcode='22023';
  end if;
  if exists(select from recommendation_actions where viewer=me.id and candidate=p_target and decision='interest' and revoked_at is null)
    and exists(select from recommendation_actions where viewer=p_target and candidate=me.id and decision='interest' and revoked_at is null) then
    insert into matches (low_id,high_id,scenario_id) values (least(me.id,p_target),greatest(me.id,p_target),
      (select id from scenarios order by md5(id::text || least(me.id,p_target)::text || greatest(me.id,p_target)::text) limit 1))
    on conflict (low_id,high_id) do nothing returning id into new_match;
    if new_match is not null then
      insert into journey_participants (match_id,user_id) values (new_match,me.id),(new_match,p_target);
      perform unfold_private.log_event(me.id,'match',new_match);
    else
      select id into new_match from matches where low_id=least(me.id,p_target) and high_id=greatest(me.id,p_target) and ended_at is null;
    end if;
  end if;
  return jsonb_build_object('match_id',new_match);
end
$$;

create or replace function public.u_block(p_target uuid,p_enabled boolean) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me profiles := unfold_private.actor();
begin
  if p_enabled is null or not coalesce(unfold_private.known(me.id,p_target),false) then
    raise exception 'This profile is unavailable' using errcode='42501';
  end if;
  perform unfold_private.lock_pair(me.id,p_target);
  perform unfold_private.actor();
  if p_enabled then
    insert into blocked_users (blocker,blocked,display_name)
    select me.id,p.id,p.name from profiles p where p.id=p_target on conflict do nothing;
    update recommendation_actions set revoked_at=now()
      where (viewer,candidate) in ((me.id,p_target),(p_target,me.id)) and decision='interest' and revoked_at is null;
    update matches set ended_at=now() where (low_id,high_id)=(least(me.id,p_target),greatest(me.id,p_target)) and ended_at is null;
  else
    delete from blocked_users where blocker=me.id and blocked=p_target;
  end if;
end
$$;

create or replace function public.u_connections() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare me profiles := unfold_private.actor(); pref preferences;
begin
  select * into pref from preferences where user_id=me.id;
  return jsonb_build_object(
    'incoming',coalesce((select jsonb_agg(unfold_private.card(p) order by a.created_at desc)
      from (select * from recommendation_actions where candidate=me.id and decision='interest' and revoked_at is null
        order by created_at desc limit 100) a
      join profiles p on p.id=a.viewer join preferences b on b.user_id=p.id
      where unfold_private.eligible(me,pref,p,b)
      and not exists(select from recommendation_actions r where r.viewer=me.id and r.candidate=p.id)), '[]'::jsonb),
    'outgoing',coalesce((select jsonb_agg(jsonb_build_object('name',p.name,'id',p.id) order by a.created_at desc)
      from (select * from recommendation_actions where viewer=me.id and decision='interest' and revoked_at is null order by created_at desc limit 100) a
      join profiles p on p.id=a.candidate
      where unfold_private.live_pair(me.id,p.id)
        and not exists(select from recommendation_actions r where r.viewer=p.id and r.candidate=me.id)
        and not exists(select from matches m where (m.low_id,m.high_id)=(least(me.id,p.id),greatest(me.id,p.id)))), '[]'::jsonb),
    'matches',coalesce((select jsonb_agg(x.payload order by x.created_at desc)
      from (
        select m.created_at,jsonb_build_object('id',m.id,
          'name',case when visible.open then p.name else 'Previous connection' end,
          'other_id',case when visible.open then p.id else null end,
          'ended',not visible.open,
          'chat',unfold_private.chat_open(m.id) and visible.open,
          'stage',case when not visible.open then 'Unavailable'
            when (j.scenario_answer is not null and k.scenario_answer is not null) or (j.skipped and k.skipped) then 'Conversation'
            when j.icebreaker is not null and k.icebreaker is not null then 'Shared scenario' else 'Icebreaker' end,
          'unread',case when me.notifications and visible.open
            then (select count(*) from messages msg where msg.match_id=m.id and msg.sender<>me.id and msg.id>j.read_through) else 0 end
        ) payload
        from matches m join journey_participants j on j.match_id=m.id and j.user_id=me.id
        join profiles p on p.id=case when m.low_id=me.id then m.high_id else m.low_id end
        join journey_participants k on k.match_id=m.id and k.user_id=p.id
        cross join lateral (select m.ended_at is null and unfold_private.live_pair(m.low_id,m.high_id) as open) visible
        order by m.created_at desc limit 100
      ) x), '[]'::jsonb));
end
$$;


create or replace function public.u_blocks() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare me profiles := unfold_private.actor();
begin
  return coalesce((select jsonb_agg(jsonb_build_object('id',b.blocked,'name',b.display_name) order by b.created_at desc)
    from blocked_users b where b.blocker=me.id),'[]'::jsonb);
end
$$;
