-- Additive discovery. The safety predicate and pair lock are shared with the evaluator.
create table unfold_private.beta_discovery_views (
  viewer uuid not null references public.profiles on delete cascade,
  candidate uuid not null references public.profiles on delete cascade,
  day date not null,
  primary key (viewer, candidate),
  check (viewer<>candidate)
);
alter table unfold_private.beta_discovery_views enable row level security;
create index beta_discovery_views_day on unfold_private.beta_discovery_views(day);
create index beta_profile_recency on public.profiles(is_demo,city,created_at desc,id)
where completed and discovery and not suspended and not deleting and not moderator;
create index beta_search_throttle on public.product_events(actor,created_at desc) where event='beta_search';
create index beta_action_history on public.recommendation_actions(viewer,created_at desc)
where revoked_at is null;

-- Catalog-only affinity. No private text, demographics or inferred traits are used.
create function unfold_private.interest_concepts(p_interests text[]) returns text[]
language sql immutable set search_path=pg_catalog,pg_temp as $$
  select array(select distinct concept from unnest(p_interests) as interests(interest)
    cross join lateral unnest(case interest
      when 'Coffee walks' then array['unhurried','local-exploration']
      when 'Reading' then array['unhurried','storytelling']
      when 'Live music' then array['live-events','performing-arts']
      when 'Cooking' then array['hands-on','unhurried']
      when 'Hiking' then array['outdoors','physical-activity','exploration']
      when 'Films' then array['storytelling','visual-arts']
      when 'Art' then array['hands-on','visual-arts','local-exploration']
      when 'Fitness' then array['physical-activity','routine']
      when 'Travel' then array['exploration','outdoors']
      when 'Board games' then array['hands-on','storytelling','social']
      when 'Photography' then array['visual-arts','outdoors','local-exploration']
      when 'Volunteering' then array['social','community','routine']
      else array[]::text[] end) as concepts(concept) order by concept)
$$;

create function public.u_beta_discovery(
  p_mode text default 'for-you', p_search text default '', p_intention text default null,
  p_before timestamptz default null, p_after uuid default null
) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare me profiles:=unfold_private.beta_actor(false);
  pref preferences;
  result jsonb;
  moment date:=timezone('Asia/Kolkata',now())::date;
begin
  if p_mode is null or p_mode not in ('for-you','explore','search','new','reconsider')
     or p_search is null or length(p_search)>40
     or (p_intention is not null and p_intention not in ('Long-term relationship','Open to exploring','Casual dating'))
     or ((p_before is null)<>(p_after is null)) then
    raise exception 'Invalid discovery filters' using errcode='22023';
  end if;
  if not me.discovery or not me.completed or (p_mode='search' and length(btrim(p_search))<3) then
    return jsonb_build_object('cards','[]'::jsonb,'next',null,'ranking','hybrid-v2');
  end if;
  -- Bound polling and prevent name probing outside the mutual eligibility set.
  if p_mode='search' then
    perform pg_advisory_xact_lock(hashtextextended('beta-search:'||me.id::text,0));
    if (select count(*) from (select from product_events where actor=me.id and event='beta_search'
      and created_at>now()-interval '1 minute' limit 12) attempts)>=12 then
      raise exception 'Wait before searching again' using errcode='P0429';
    end if;
    perform unfold_private.log_event(me.id,'beta_search');
  end if;
  select * into pref from preferences where user_id=me.id;

  with candidates as materialized (
    select b.id,b.created_at,p.intention,p.interests,
      case when p_mode='reconsider' then a.created_at else b.created_at end as sort_at,
      unfold_private.compatibility(pref,p) as quality
    from profiles b join preferences p on p.user_id=b.id
    left join recommendation_actions a on a.viewer=me.id and a.candidate=b.id
    where b.is_demo=me.is_demo and b.city=me.city and b.completed and b.discovery
      and not b.suspended and not b.deleting and not b.moderator and b.gender=any(pref.looking_for)
      and unfold_private.eligible(me,pref,b,p)
      and (case when p_mode='reconsider' then a.decision='pass' and a.revoked_at is null else a.viewer is null end)
      and (p_intention is null or p.intention=p_intention)
      and (p_mode<>'search' or left(lower(b.name),length(btrim(p_search)))=lower(btrim(p_search)))
      and (p_mode not in ('search','new') or b.created_at>now()-case when p_mode='new' then interval '30 days' else interval '100 years' end)
      and (p_before is null or ((case when p_mode='reconsider' then a.created_at else b.created_at end),b.id)<(p_before,p_after))
      and not exists(select from matches m where (m.low_id,m.high_id)=(least(me.id,b.id),greatest(me.id,b.id)))
    order by sort_at desc,b.id desc
    limit case when p_mode='for-you' then 160 else 13 end
  ), history as materialized (
    select a.decision,p.interests from recommendation_actions a join preferences p on p.user_id=a.candidate
    where p_mode='for-you' and a.viewer=me.id and a.revoked_at is null
      and a.created_at>now()-interval '60 days'
      and not unfold_private.is_blocked(me.id,a.candidate)
    order by a.created_at desc limit 20
  ), ranked as (
    select c.*, row_number() over(order by
      case when p_mode='for-you' then
        (quality->>'score')::numeric * 0.75
        + 25*unfold_private.jaccard(unfold_private.interest_concepts(pref.interests),unfold_private.interest_concepts(c.interests))
        + coalesce((select 8*avg((case h.decision when 'interest' then 1 else -1 end)
          *unfold_private.jaccard(h.interests,c.interests)) from history h),0)
      end desc nulls last,
      case when p_mode='for-you' then md5(me.id::text||moment::text||c.id::text) end,
      c.sort_at desc,c.id desc) as slot from candidates c
  ), shown as materialized (
    select * from ranked where slot<=case when p_mode='for-you' then 3 when p_mode='search' then 8 else 12 end
  ), served as (
    insert into unfold_private.beta_discovery_views(viewer,candidate,day)
    select me.id,id,moment from shown where p_mode<>'reconsider'
    on conflict(viewer,candidate) do update set day=excluded.day
      where beta_discovery_views.day<excluded.day
  )
  select jsonb_build_object('ranking','hybrid-v2',
    'cards',coalesce((select jsonb_agg(unfold_private.card(b)||jsonb_build_object('compatibility',s.quality,'slot',s.slot) order by s.slot)
      from shown s join profiles b on b.id=s.id),'[]'::jsonb),
    'next',case when p_mode in ('explore','new','reconsider') and exists(select from ranked where slot=13) then
      (select jsonb_build_object('before',s.sort_at,'after',s.id) from shown s where s.slot=12) end
  ) into result;
  return result;
end $$;
revoke all on function public.u_beta_discovery(text,text,text,timestamptz,uuid) from public,anon,authenticated,service_role;
grant execute on function public.u_beta_discovery(text,text,text,timestamptz,uuid) to authenticated;

create function public.u_beta_undo_pass(p_target uuid) returns void
language plpgsql security definer set search_path=public,pg_temp as $$
declare me profiles:=unfold_private.beta_actor(false);
begin
  if p_target is null or p_target=me.id then raise exception 'Invalid profile' using errcode='22023'; end if;
  perform unfold_private.lock_pair(me.id,p_target);
  perform unfold_private.beta_actor(false);
  delete from recommendation_actions where viewer=me.id and candidate=p_target and decision='pass' and revoked_at is null;
end $$;
revoke all on function public.u_beta_undo_pass(uuid) from public,anon,authenticated,service_role;
grant execute on function public.u_beta_undo_pass(uuid) to authenticated;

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
    or (not me.is_demo and (select active from unfold_private.beta_state) and
      exists(select from unfold_private.beta_discovery_views where viewer=me.id and candidate=p_target
        and day>=timezone('Asia/Kolkata',now())::date-1))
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
      (select id from scenarios where id<=5 or (not me.is_demo and (select active from unfold_private.beta_state)) order by md5(id::text || least(me.id,p_target)::text || greatest(me.id,p_target)::text) limit 1))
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

-- Preserve the three-slot daily contract and fill slots that were empty at first visit.
create or replace function public.u_discover() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare me profiles := unfold_private.actor(); pref preferences; local_day date := timezone('Asia/Kolkata',now())::date;
  new_day boolean; next_slot integer;
  beta boolean := not me.is_demo and (select active from unfold_private.beta_state);
begin
  if not me.discovery or not me.completed or me.moderator then return '[]'::jsonb; end if;
  select * into pref from preferences where user_id=me.id;
  insert into daily_sets (viewer,day) values (me.id,local_day) on conflict do nothing;
  new_day:=found;
  if beta then
    perform pg_advisory_xact_lock(hashtextextended('beta-curation:'||me.id::text,0));
  end if;
  select coalesce(max(slot),0)+1 into next_slot from daily_recommendations
    where viewer=me.id and day=local_day;
  if (new_day or beta) and next_slot<=3 then
    insert into daily_recommendations (viewer,day,slot,candidate,compatibility)
    select me.id,local_day,row_number() over(order by (ranked.factors->>'score')::int desc,ranked.id)::int+next_slot-1, ranked.id, ranked.factors
    from (
      select b.id, unfold_private.compatibility(pref,bp) as factors
      from profiles b join preferences bp on bp.user_id=b.id
      where b.is_demo=me.is_demo and b.city=me.city and b.completed and b.discovery and not b.suspended and not b.deleting and not b.moderator
        and unfold_private.eligible(me,pref,b,bp)
        and not exists (select from recommendation_actions d where d.viewer=me.id and d.candidate=b.id)
        and not exists (select from matches m where (m.low_id,m.high_id)=(least(me.id,b.id),greatest(me.id,b.id)))
        and not exists(select from daily_recommendations r where r.viewer=me.id and r.day=local_day and r.candidate=b.id)
      order by (unfold_private.compatibility(pref,bp)->>'score')::int desc, b.id limit (4-next_slot)
    ) ranked;
    if new_day then perform unfold_private.log_event(me.id,'recommendations_viewed'); end if;
  end if;
  return coalesce((
    select jsonb_agg(unfold_private.card(b) || jsonb_build_object('compatibility',r.compatibility,'slot',r.slot) order by r.slot)
    from daily_recommendations r join profiles b on b.id=r.candidate join preferences bp on bp.user_id=b.id
    where r.viewer=me.id and r.day=local_day and unfold_private.eligible(me,pref,b,bp)
      and not exists(select from recommendation_actions a where a.viewer=me.id and a.candidate=b.id)
  ), '[]'::jsonb);
end
$$;
