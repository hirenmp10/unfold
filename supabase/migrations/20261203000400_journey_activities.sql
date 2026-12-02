create table unfold_private.beta_activity_answers (
  match_id uuid not null,
  member uuid not null,
  card text not null check(card in ('this-or-that','would-you-rather','ideal-weekend','first-date','shared-story','guess','conversation','challenge')),
  answer smallint not null check(answer between 0 and (case when card='guess' then 8 else 2 end)),
  primary key(match_id,member,card),
  foreign key(match_id,member) references public.journey_participants(match_id,user_id) on delete cascade
);
alter table unfold_private.beta_activity_answers enable row level security;

create function public.u_beta_activity(p_match uuid,p_card text,p_answer integer default null) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare member profiles:=unfold_private.beta_actor(false); m matches; own smallint; peer smallint;
begin
  if p_card is null or p_card not in ('this-or-that','would-you-rather','ideal-weekend','first-date','shared-story','guess','conversation','challenge')
    or p_answer not between 0 and (case when p_card='guess' then 8 else 2 end) then raise exception 'Choose a valid activity option' using errcode='22023'; end if;
  m:=unfold_private.connection(p_match,member.id);
  if p_answer is not null then
    perform unfold_private.lock_pair(m.low_id,m.high_id);
    m:=unfold_private.connection(p_match,member.id);
    insert into unfold_private.beta_activity_answers(match_id,member,card,answer)
      values(p_match,member.id,p_card,p_answer)
    on conflict on constraint beta_activity_answers_pkey do nothing;
    if found then perform unfold_private.beta_touch(array[m.low_id,m.high_id]); end if;
  end if;
  select answer into own from unfold_private.beta_activity_answers a where a.match_id=p_match and a.member=member.id and a.card=p_card;
  if own is not null then
    select answer into peer from unfold_private.beta_activity_answers a where a.match_id=p_match and a.member<>member.id and a.card=p_card;
  end if;
  return jsonb_build_object('mine',own,'theirs',peer);
end $$;
revoke all on function public.u_beta_activity(uuid,text,integer) from public,anon,authenticated,service_role;
grant execute on function public.u_beta_activity(uuid,text,integer) to authenticated;
