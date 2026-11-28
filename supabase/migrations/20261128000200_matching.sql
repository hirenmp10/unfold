create function unfold_private.jaccard(a text[], b text[]) returns numeric
language sql immutable set search_path = public, pg_temp as $$
  select coalesce(
    (select count(*)::numeric from (select unnest(a) intersect select unnest(b)) s) /
    nullif((select count(*) from (select unnest(a) union select unnest(b)) s),0),0);
$$;

create function unfold_private.intention_score(a text,b text) returns numeric
language sql immutable set search_path = public, pg_temp as $$
  select case when a is null or b is null then 0 when a=b then 1
    when 'Open to exploring' in (a,b) then 0.5 else 0 end;
$$;

create function unfold_private.eligible(a profiles, ap preferences, b profiles, bp preferences) returns boolean
language sql stable set search_path = public, pg_temp as $$
  select coalesce(a.id<>b.id and a.is_demo=b.is_demo and a.completed and b.completed and a.discovery and b.discovery
    and not (a.suspended or b.suspended or a.deleting or b.deleting or a.moderator or b.moderator)
    and a.city=b.city and a.gender=any(bp.looking_for) and b.gender=any(ap.looking_for)
    and unfold_private.adult_age(a.birth_date) between bp.min_age and bp.max_age
    and unfold_private.adult_age(b.birth_date) between ap.min_age and ap.max_age
    and (not (ap.strict_intention or bp.strict_intention) or ap.intention=bp.intention)
    and not unfold_private.is_blocked(a.id,b.id),false);
$$;

create function unfold_private.compatibility(a preferences,b preferences) returns jsonb
language sql immutable set search_path = public, pg_temp as $$
  with factors as (
    select unfold_private.jaccard(a.personal_values,b.personal_values) as vals,
      unfold_private.intention_score(a.intention,b.intention) as intent,
      coalesce(1 - abs(a.lifestyle-b.lifestyle)/4.0,0) as life,
      case when a.communication is null or b.communication is null then 0 when a.communication=b.communication then 1 else 0.25 end as comm,
      unfold_private.jaccard(a.interests,b.interests) as interests,
      unfold_private.jaccard(a.availability,b.availability) as schedule
  )
  select jsonb_build_object('score',round(100*(vals*0.25+intent*0.20+life*0.20+comm*0.15+interests*0.10+schedule*0.10)),
    'factors',jsonb_build_object('Values',round(vals*100),'Intentions',round(intent*100),'Lifestyle',round(life*100),
      'Communication',round(comm*100),'Interests',round(interests*100),'Availability',round(schedule*100)),
    'shared_values',array(select unnest(a.personal_values) intersect select unnest(b.personal_values) order by 1),
    'shared_interests',array(select unnest(a.interests) intersect select unnest(b.interests) order by 1),
    'shared_availability',array(select unnest(a.availability) intersect select unnest(b.availability) order by 1),
    'shared_intention',case when a.intention=b.intention then a.intention else null end,
    'shared_communication',case when a.communication=b.communication then a.communication else null end)
  from factors;
$$;

create function public.u_discover() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare me profiles := unfold_private.actor(); pref preferences; local_day date := timezone('Asia/Kolkata',now())::date;
begin
  if not me.discovery or not me.completed or me.moderator then return '[]'::jsonb; end if;
  select * into pref from preferences where user_id=me.id;
  insert into daily_sets (viewer,day) values (me.id,local_day) on conflict do nothing;
  if found then
    insert into daily_recommendations (viewer,day,slot,candidate,compatibility)
    select me.id,local_day,row_number() over(order by (ranked.factors->>'score')::int desc,ranked.id)::int, ranked.id, ranked.factors
    from (
      select b.id, unfold_private.compatibility(pref,bp) as factors
      from profiles b join preferences bp on bp.user_id=b.id
      where b.is_demo=me.is_demo and b.city=me.city and b.completed and b.discovery and not b.suspended and not b.deleting and not b.moderator
        and unfold_private.eligible(me,pref,b,bp)
        and not exists (select from recommendation_actions d where d.viewer=me.id and d.candidate=b.id)
        and not exists (select from matches m where (m.low_id,m.high_id)=(least(me.id,b.id),greatest(me.id,b.id)))
      order by (unfold_private.compatibility(pref,bp)->>'score')::int desc, b.id limit 3
    ) ranked;
    perform unfold_private.log_event(me.id,'recommendations_viewed');
  end if;
  return coalesce((
    select jsonb_agg(unfold_private.card(b) || jsonb_build_object('compatibility',r.compatibility,'slot',r.slot) order by r.slot)
    from daily_recommendations r join profiles b on b.id=r.candidate join preferences bp on bp.user_id=b.id
    where r.viewer=me.id and r.day=local_day and unfold_private.eligible(me,pref,b,bp)
      and not exists(select from recommendation_actions a where a.viewer=me.id and a.candidate=b.id)
  ), '[]'::jsonb);
end
$$;

create function public.u_decide(p_target uuid,p_decision text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare me profiles := unfold_private.actor(); other profiles; a preferences; b preferences; new_match uuid;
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
    or exists(select from recommendation_actions where viewer=p_target and candidate=me.id and decision='interest')
  ) then raise exception 'This recommendation is unavailable' using errcode='42501'; end if;
  insert into recommendation_actions (viewer,candidate,decision) values (me.id,p_target,p_decision) on conflict do nothing;
  if found and p_decision='interest' then perform unfold_private.log_event(me.id,'interest'); end if;
  if exists(select from recommendation_actions where viewer=me.id and candidate=p_target and decision='interest')
    and exists(select from recommendation_actions where viewer=p_target and candidate=me.id and decision='interest') then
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
