create function public.u_me() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare me profiles;
begin
  select * into me from profiles where id=auth.uid() and not suspended;
  if not found then raise exception 'Account access is unavailable' using errcode='42501'; end if;
  return (to_jsonb(me)-'suspended'-'updated_at') || jsonb_build_object(
    'preferences',(select to_jsonb(p)-'user_id' from preferences p where p.user_id=me.id),
    'has_photo',exists(select from profile_media where user_id=me.id),
    'plan',(select plan from subscriptions where user_id=me.id));
end
$$;

create function public.u_save_profile(p_data jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare me profiles := unfold_private.actor(); data preferences;
begin
  if me.moderator then raise exception 'Dating profile unavailable' using errcode='42501'; end if;
  if coalesce(length(trim(p_data->>'name')),0) not between 2 and 40 or
     coalesce(length(trim(p_data->>'prompt')),0) not between 10 and 280 or
     coalesce(p_data->>'gender','')='' then raise exception 'Complete your public profile' using errcode='22023'; end if;
  data := jsonb_populate_record(null::preferences,p_data);
  update profiles set name=trim(p_data->>'name'),city=p_data->>'city',gender=p_data->>'gender',
    pronouns=coalesce(trim(p_data->>'pronouns'),''),prompt_kind=p_data->>'prompt_kind',prompt=trim(p_data->>'prompt'),
    completed=true,updated_at=now()
  where id=me.id and not suspended and not deleting returning * into me;
  if not found then raise exception 'Profile unavailable' using errcode='42501'; end if;
  insert into preferences (user_id,looking_for,min_age,max_age,intention,strict_intention,interests,personal_values,lifestyle,communication,availability)
  values(me.id,data.looking_for,data.min_age,data.max_age,data.intention,data.strict_intention,data.interests,data.personal_values,data.lifestyle,data.communication,data.availability)
  on conflict(user_id) do update set looking_for=excluded.looking_for,min_age=excluded.min_age,max_age=excluded.max_age,
    intention=excluded.intention,strict_intention=excluded.strict_intention,interests=excluded.interests,
    personal_values=excluded.personal_values,lifestyle=excluded.lifestyle,communication=excluded.communication,availability=excluded.availability;
  if not exists(select from product_events where actor=me.id and event='onboarding') then
    perform unfold_private.log_event(me.id,'onboarding');
  end if;
  return public.u_settings((p_data->>'discovery')::boolean,(p_data->>'photo_enabled')::boolean,null);
end
$$;

create function public.u_settings(p_discovery boolean default null,p_photo boolean default null,p_notifications boolean default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare me profiles := unfold_private.actor();
begin
  select * into me from profiles where id=me.id and not suspended and not deleting for update;
  if not found then raise exception 'Account unavailable' using errcode='42501'; end if;
  update profiles set discovery=coalesce(p_discovery,discovery),photo_enabled=coalesce(p_photo,photo_enabled),
    notifications=coalesce(p_notifications,notifications),updated_at=now() where id=me.id;
  if p_photo is not null and p_photo<>me.photo_enabled then
    insert into consent_records (user_id,purpose,granted) values(me.id,'photo-participation',p_photo);
    if not p_photo then
      update journey_participants set photo_choice=false,photo_choice_at=now(),consented_version=null where user_id=me.id and photo_choice;
    end if;
  end if;
  return public.u_me();
end
$$;

create function unfold_private.known(who uuid,target uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select who<>target and exists(select from profiles p join profiles q on q.id=target where p.id=who and p.is_demo=q.is_demo)
    and (exists(select from daily_recommendations where viewer=who and candidate=target)
      or exists(select from recommendation_actions where (viewer,candidate) in ((who,target),(target,who)))
      or exists(select from matches where (low_id,high_id)=(least(who,target),greatest(who,target))));
$$;

create function public.u_block(p_target uuid,p_enabled boolean) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me profiles := unfold_private.actor();
begin
  if p_enabled is null or not coalesce(unfold_private.known(me.id,p_target),false) then
    raise exception 'This profile is unavailable' using errcode='42501';
  end if;
  perform unfold_private.lock_pair(me.id,p_target);
  perform unfold_private.actor();
  if p_enabled then
    insert into blocked_users (blocker,blocked) values(me.id,p_target) on conflict do nothing;
    update matches set ended_at=now() where (low_id,high_id)=(least(me.id,p_target),greatest(me.id,p_target)) and ended_at is null;
  else
    delete from blocked_users where blocker=me.id and blocked=p_target;
  end if;
end
$$;

create function public.u_blocks() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare me profiles := unfold_private.actor();
begin
  return coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'name',p.name) order by b.created_at desc)
    from blocked_users b join profiles p on p.id=b.blocked where b.blocker=me.id),'[]'::jsonb);
end
$$;

create function public.u_report(p_target uuid,p_reason text,p_notes text,p_message bigint default null) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me profiles := unfold_private.actor(); reported text;
begin
  if not coalesce(unfold_private.known(me.id,p_target),false) then raise exception 'This profile is unavailable' using errcode='42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended('report:'||me.id::text,0));
  if (select count(*) from reports where reporter=me.id and created_at>now()-interval '1 hour')>=5 then
    raise exception 'Wait before submitting another report' using errcode='P0429';
  end if;
  if p_message is not null then
    select msg.body into reported from messages msg join matches m on m.id=msg.match_id
    where msg.id=p_message and msg.sender=p_target and me.id in (m.low_id,m.high_id);
    if not found then raise exception 'This message is unavailable' using errcode='42501'; end if;
  end if;
  insert into reports (reporter,target,is_demo,reason,notes,evidence) values(me.id,p_target,me.is_demo,p_reason,p_notes,reported);
  perform unfold_private.log_event(me.id,'report');
end
$$;

create function public.u_plan(p_plan text default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare me profiles := unfold_private.actor();
begin
  if p_plan is null then
    delete from subscriptions where user_id=me.id;
  else
    insert into subscriptions (user_id,plan) values(me.id,p_plan)
    on conflict (user_id) do update set plan=excluded.plan,updated_at=now();
    perform unfold_private.log_event(me.id,'premium_demo');
  end if;
  return public.u_me();
end
$$;

create function unfold_private.moderator() returns public.profiles
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare admin profiles := unfold_private.actor();
begin
  if not admin.moderator then raise exception 'Moderator access required' using errcode='42501'; end if;
  return admin;
end
$$;

create function public.u_admin() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare admin profiles := unfold_private.moderator();
begin
  return jsonb_build_object(
    'demo',admin.is_demo,
    'reports',coalesce((select jsonb_agg(to_jsonb(r)) from (
      select r.id,r.reason,r.notes,r.evidence,r.status,r.created_at, p.name as subject,
        coalesce(p.suspended,false) as suspended,p.id is not null and not p.moderator as modifiable,
        coalesce((select jsonb_agg(jsonb_build_object('action',a.action,'created_at',a.created_at) order by a.id desc)
        from (select * from moderation_actions where report_id=r.id order by id desc limit 10) a),'[]'::jsonb) as history
      from reports r left join profiles p on p.id=r.target
      where r.is_demo=admin.is_demo order by (r.status='resolved'),r.created_at desc limit 100
    ) r),'[]'::jsonb),
    'metrics',jsonb_build_object(
      'Profiles',(select count(*) from profiles where is_demo=admin.is_demo and completed and not moderator and not deleting),
      'Open reports',(select count(*) from reports where is_demo=admin.is_demo and status<>'resolved'),
      'Weekly mutually engaged connections',(
        select count(*) from (
          select e.match_id from product_events e where e.is_demo=admin.is_demo and e.event='scenario'
            and e.created_at>now()-interval '7 days' group by e.match_id having count(distinct e.actor)=2
          union
          select msg.match_id from messages msg join profiles p on p.id=msg.sender and p.is_demo=admin.is_demo
            where msg.created_at>now()-interval '7 days' group by msg.match_id having count(distinct msg.sender)=2
        ) pairs
      )
    ));
end
$$;

create function public.u_moderate(p_report bigint,p_action text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare admin profiles := unfold_private.moderator(); subject reports;
begin
  select * into subject from reports where id=p_report and is_demo=admin.is_demo for update;
  if not found then raise exception 'Report unavailable' using errcode='42501'; end if;
  if p_action in ('open','reviewing','resolved') then
    update reports set status=p_action,updated_at=now() where id=subject.id;
  elsif p_action in ('suspend','restore') then
    update profiles set suspended=p_action='suspend' where id=subject.target and not moderator and not deleting and is_demo=admin.is_demo;
    if not found then raise exception 'Account unavailable' using errcode='42501'; end if;
  else raise exception 'Unknown moderation action' using errcode='22023';
  end if;
  insert into moderation_actions (moderator,report_id,action) values(admin.id,subject.id,p_action);
end
$$;

create function public.u_export() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare me profiles := unfold_private.actor();
begin
  return jsonb_build_object(
    'profile',public.u_me(),
    'consents',coalesce((select jsonb_agg(to_jsonb(r)-'user_id' order by r.id) from consent_records r where user_id=me.id),'[]'),
    'actions',coalesce((select jsonb_agg(to_jsonb(a)-'viewer') from recommendation_actions a where viewer=me.id),'[]'),
    'answers',coalesce((select jsonb_agg(to_jsonb(j)-'user_id'-'consented_version') from journey_participants j where user_id=me.id),'[]'),
    'messages',coalesce((select jsonb_agg(to_jsonb(m)-'sender' order by m.id) from messages m where sender=me.id),'[]'),
    'blocks',public.u_blocks(),
    'reports',coalesce((select jsonb_agg(to_jsonb(r)-'reporter'-'evidence'-'is_demo') from reports r where reporter=me.id),'[]')
  );
end
$$;

create function public.u_prepare_delete() returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare who uuid := auth.uid();
begin
  update profiles set deleting=true,discovery=false where id=who and not moderator and not is_demo;
  if not found then raise exception 'Account deletion is unavailable for this account' using errcode='42501'; end if;
  update reports set notes='',evidence=null where reporter=who or target=who;
end
$$;

do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and left(p.proname,2)='u_' loop
    execute format('revoke all on function %s from public, anon, authenticated',f);
    if f::text like 'u_set_media(%' then
      execute format('grant execute on function %s to service_role',f);
    else
      execute format('grant execute on function %s to authenticated',f);
    end if;
  end loop;
end
$$;
