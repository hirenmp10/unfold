-- Reserve up to three hybrid-ranked picks per member per Bengaluru calendar day.
-- The beta ledger is separate from the evaluator's existing daily recommendations.
create table unfold_private.beta_daily_picks (
  viewer uuid not null references public.profiles on delete cascade,
  day date not null,
  slot smallint not null check(slot between 1 and 3),
  candidate uuid references public.profiles on delete set null,
  primary key(viewer,day,slot),
  unique(viewer,day,candidate)
);
create index beta_daily_picks_candidate on unfold_private.beta_daily_picks(candidate);
alter table unfold_private.beta_daily_picks enable row level security;

create or replace function public.u_beta_discovery(
  p_mode text default 'for-you', p_search text default '', p_intention text default null,
  p_before timestamptz default null, p_after uuid default null
) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare me profiles:=unfold_private.beta_actor(false);
  pref preferences;
  result jsonb;
  held integer:=0;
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
  if p_mode='for-you' then
    perform pg_advisory_xact_lock(hashtextextended('beta-picks:'||me.id::text,0));
    select count(*) into held from unfold_private.beta_daily_picks where viewer=me.id and day=moment;
  end if;
  select * into pref from preferences where user_id=me.id;

  with candidates as materialized (
    select b.id,b.created_at,p.intention,p.interests,
      unfold_private.jaccard(unfold_private.interest_concepts(pref.interests),unfold_private.interest_concepts(p.interests)) as affinity,
      case when p_mode='reconsider' then a.created_at else b.created_at end as sort_at,
      unfold_private.compatibility(pref,p) as quality
    from profiles b join preferences p on p.user_id=b.id
    left join recommendation_actions a on a.viewer=me.id and a.candidate=b.id
    where b.is_demo=me.is_demo and b.city=me.city and b.completed and b.discovery
      and not b.suspended and not b.deleting and not b.moderator and b.gender=any(pref.looking_for)
      and unfold_private.eligible(me,pref,b,p)
      and (case when p_mode='reconsider' then a.decision='pass' and a.revoked_at is null else a.viewer is null end)
      and (p_mode='for-you' or p_intention is null or p.intention=p_intention)
      and (p_mode<>'for-you' or not exists(select from unfold_private.beta_daily_picks d
        where d.viewer=me.id and d.day=moment and d.candidate=b.id))
      and (p_mode<>'search' or left(lower(b.name),length(btrim(p_search)))=lower(btrim(p_search)))
      and (p_mode not in ('search','new') or b.created_at>now()-case when p_mode='new' then interval '30 days' else interval '100 years' end)
      and (p_before is null or ((case when p_mode='reconsider' then a.created_at else b.created_at end),b.id)<(p_before,p_after))
      and not exists(select from matches m where (m.low_id,m.high_id)=(least(me.id,b.id),greatest(me.id,b.id)))
    order by sort_at desc,b.id desc
    limit case when p_mode<>'for-you' then 13 when held<3 then 160 else 0 end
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
        + 25*c.affinity
        + coalesce((select 8*avg((case h.decision when 'interest' then 1 else -1 end)
          *unfold_private.jaccard(h.interests,c.interests)) from history h),0)
      end desc nulls last,
      case when p_mode='for-you' then md5(me.id::text||moment::text||c.id::text) end,
      c.sort_at desc,c.id desc) as slot from candidates c
  ), filled as (
    insert into unfold_private.beta_daily_picks(viewer,day,slot,candidate)
    select me.id,moment,(held+r.slot)::smallint,r.id from ranked r where p_mode='for-you' and r.slot<=3-held
    returning candidate,slot
  ), picks as (
    select d.candidate,d.slot from unfold_private.beta_daily_picks d where p_mode='for-you' and d.viewer=me.id and d.day=moment
    union all select candidate,slot from filled
  ), shown as materialized (
    select r.id,r.sort_at,r.slot,r.quality,r.affinity from ranked r
      where p_mode<>'for-you' and r.slot<=case when p_mode='search' then 8 else 12 end
    union all
    select d.candidate,b.created_at,d.slot,unfold_private.compatibility(pref,p),
      unfold_private.jaccard(unfold_private.interest_concepts(pref.interests),unfold_private.interest_concepts(p.interests))
    from picks d join profiles b on b.id=d.candidate join preferences p on p.user_id=b.id
      where unfold_private.eligible(me,pref,b,p) and (p_intention is null or p.intention=p_intention)
      and not exists(select from recommendation_actions a where a.viewer=me.id and a.candidate=b.id)
      and not exists(select from matches m where (m.low_id,m.high_id)=(least(me.id,b.id),greatest(me.id,b.id)))
  ), served as (
    insert into unfold_private.beta_discovery_views(viewer,candidate,day)
    select me.id,id,moment from shown where p_mode<>'reconsider'
    on conflict(viewer,candidate) do update set day=excluded.day
      where beta_discovery_views.day<excluded.day
  )
  select jsonb_build_object('ranking','hybrid-v2',
    'cards',coalesce((select jsonb_agg(unfold_private.card(b)||jsonb_build_object('compatibility',s.quality,'slot',s.slot,'related_interests',s.affinity>0 and jsonb_array_length(s.quality->'shared_interests')=0) order by s.slot)
      from shown s join profiles b on b.id=s.id),'[]'::jsonb),
    'next',case when p_mode in ('explore','new','reconsider') and exists(select from ranked where slot=13) then
      (select jsonb_build_object('before',s.sort_at,'after',s.id) from shown s where s.slot=12) end
  ) into result;
  return result;
end $$;
