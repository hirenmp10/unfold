create table unfold_private.beta_trust_policy (
  singleton boolean primary key default true check(singleton),
  enforce_legacy_mfa boolean not null default false
);
insert into unfold_private.beta_trust_policy default values;
create table unfold_private.beta_report_reviews (
  report_id bigint primary key references public.reports on delete cascade,
  severity text not null default 'normal' check(severity in ('low','normal','high','urgent')),
  assignee uuid references public.profiles on delete set null
);
create table unfold_private.beta_trust_actions (
  id bigint generated always as identity primary key,
  report_id bigint not null references public.reports on delete cascade,
  staff uuid references public.profiles on delete set null,
  subject uuid references public.profiles on delete set null,
  action text not null check(action in ('classify','assign','open','reviewing','resolved','warn','restrict','lift_restriction','suspend','restore','appeal-approved','appeal-denied')),
  reason text not null check(length(reason) between 8 and 400),
  at timestamptz not null default now()
);
create index beta_trust_by_report on unfold_private.beta_trust_actions(report_id,id desc);
create index beta_trust_by_subject on unfold_private.beta_trust_actions(subject,id desc);
create table unfold_private.beta_appeals (
  id bigint generated always as identity primary key,
  action_id bigint unique not null references unfold_private.beta_trust_actions on delete cascade,
  member uuid not null references public.profiles on delete cascade,
  statement text not null check(length(statement) between 10 and 800),
  status text not null default 'pending' check(status in ('pending','approved','denied')),
  at timestamptz not null default now()
);
alter table unfold_private.beta_trust_policy enable row level security;
alter table unfold_private.beta_report_reviews enable row level security;
alter table unfold_private.beta_trust_actions enable row level security;
alter table unfold_private.beta_appeals enable row level security;

alter table public.profiles add column discovery_restricted boolean not null default false;
create function unfold_private.keep_discovery_restricted() returns trigger
language plpgsql set search_path=pg_catalog,pg_temp as $$
begin
  if new.discovery_restricted then new.discovery:=false; end if;
  return new;
end $$;
create trigger beta_discovery_restriction before update of discovery,discovery_restricted on public.profiles
for each row execute function unfold_private.keep_discovery_restricted();

create function unfold_private.trust_staff() returns public.profiles
language plpgsql stable security definer set search_path=public,pg_temp as $$
declare staff profiles:=unfold_private.beta_actor(true);
begin
  if coalesce(auth.jwt()->>'aal','')<>'aal2' then
    raise exception 'Verify your administrator second factor' using errcode='42501'; end if;
  return staff;
end $$;
create function public.u_beta_require_admin_mfa() returns void
language plpgsql security definer set search_path=public,pg_temp as $$
begin
  perform unfold_private.trust_staff();
  if exists(select from profiles p where p.moderator and not p.is_demo and not p.deleting
    and not exists(select from auth.mfa_factors f where f.user_id=p.id and f.status::text='verified')) then
    raise exception 'Enroll every beta administrator before protecting the legacy console' using errcode='22023';
  end if;
  update unfold_private.beta_trust_policy set enforce_legacy_mfa=true;
end $$;
create function public.u_beta_admin_security() returns jsonb
language plpgsql stable security definer set search_path=public,pg_temp as $$
declare staff profiles:=unfold_private.actor();
begin
  if not staff.moderator or staff.is_demo or not (select active from unfold_private.beta_state) then raise exception 'Beta administrator required' using errcode='42501'; end if;
  return jsonb_build_object('verified',coalesce(auth.jwt()->>'aal','')='aal2',
    'required',(select enforce_legacy_mfa from unfold_private.beta_trust_policy));
end $$;

create function public.u_beta_trust_queue(p_status text default null,p_kind text default null,p_before bigint default null) returns jsonb
language plpgsql stable security definer set search_path=public,pg_temp as $$
declare who profiles:=unfold_private.trust_staff();
begin
  return jsonb_build_object(
    'reports',coalesce((select jsonb_agg(to_jsonb(q)) from (
      select r.id,r.reason,r.status,r.notes,r.created_at,coalesce(rv.severity,'normal') severity,
        p.name subject, coalesce(p.suspended,false) suspended,coalesce(p.discovery_restricted,false) restricted,
        (rv.assignee is not null) assigned,coalesce(rv.assignee=who.id,false) assigned_to_me,
        (p.id is not null and not p.moderator and not p.deleting and not p.is_demo) actionable
      from reports r left join unfold_private.beta_report_reviews rv on rv.report_id=r.id
      left join profiles p on p.id=r.target where not r.is_demo
        and (p_status is null or r.status=p_status) and (p_kind is null or r.reason=p_kind) and (p_before is null or r.id<p_before)
      order by r.id desc limit 40
    ) q),'[]'::jsonb),
    'appeals',coalesce((select jsonb_agg(to_jsonb(a)) from (
      select a.id,a.statement,a.status,a.at,t.action,t.report_id from unfold_private.beta_appeals a
      join unfold_private.beta_trust_actions t on t.id=a.action_id
      order by (a.status='pending') desc,a.id desc limit 40
    ) a),'[]'::jsonb));
end $$;

create function public.u_beta_trust_evidence(p_report bigint) returns jsonb
language plpgsql stable security definer set search_path=public,pg_temp as $$
declare who profiles:=unfold_private.trust_staff(); item reports;
begin
  select * into item from reports where id=p_report and not is_demo;
  if not found then raise exception 'Report unavailable' using errcode='42501'; end if;
  return jsonb_build_object('evidence',item.evidence,'actions',coalesce((
    select jsonb_agg(to_jsonb(q)) from (select a.action,a.reason,a.at from unfold_private.beta_trust_actions a
      where a.report_id=p_report order by a.id desc limit 20) q
  ),'[]'::jsonb));
end $$;

create function public.u_beta_trust_act(p_report bigint,p_action text,p_reason text,p_severity text default null) returns void
language plpgsql security definer set search_path=public,pg_temp as $$
declare who profiles:=unfold_private.trust_staff(); report reports; subject uuid;
begin
  if p_action is null or p_action not in ('classify','assign','open','reviewing','resolved','warn','restrict','lift_restriction','suspend','restore')
    or coalesce(length(btrim(p_reason)),0) not between 8 and 400 then
    raise exception 'Provide a valid action and reason' using errcode='22023'; end if;
  -- Account deletion and legacy moderation use the same profile-before-report lock order.
  select target into subject from reports where id=p_report and not is_demo;
  perform 1 from profiles where id=subject for update;
  select * into report from reports where id=p_report and not is_demo for update;
  if not found then raise exception 'Report unavailable' using errcode='42501'; end if;
  case p_action
    when 'classify' then
      if p_severity is null or p_severity not in ('low','normal','high','urgent') then raise exception 'Select severity' using errcode='22023'; end if;
      insert into unfold_private.beta_report_reviews(report_id,severity) values(report.id,p_severity)
        on conflict(report_id) do update set severity=excluded.severity;
    when 'assign' then
      insert into unfold_private.beta_report_reviews(report_id,assignee) values(report.id,who.id)
        on conflict(report_id) do update set assignee=excluded.assignee;
    when 'open','reviewing','resolved' then
      update reports set status=p_action,updated_at=now() where id=report.id;
    else
      if not exists(select from profiles where id=report.target and id=subject and not(moderator or deleting or is_demo)) then
        raise exception 'Member unavailable' using errcode='42501'; end if;
      if p_action in ('suspend','restore') then perform public.u_beta_suspend(subject,p_action='suspend'); end if;
      if p_action in ('restrict','lift_restriction') then
        update profiles set discovery_restricted=p_action='restrict',discovery=false,updated_at=now() where id=subject;
      end if;
  end case;
  insert into unfold_private.beta_trust_actions(report_id,staff,subject,action,reason)
    values(report.id,who.id,report.target,p_action,btrim(p_reason));
end $$;

create function public.u_beta_my_safety() returns jsonb
language sql stable security definer set search_path=public,pg_temp as $$
  select coalesce(jsonb_agg(to_jsonb(q)),'[]'::jsonb) from (
    select t.id,t.action,t.reason,t.at,a.status appeal
    from unfold_private.beta_trust_actions t left join unfold_private.beta_appeals a on a.action_id=t.id
    where t.subject=auth.uid() and t.action in ('warn','restrict','lift_restriction','suspend','restore')
    order by t.id desc limit 15
  ) q;
$$;

create function public.u_beta_appeal(p_action bigint,p_statement text) returns void
language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if coalesce(length(btrim(p_statement)),0) not between 10 and 800 then
    raise exception 'Provide 10 to 800 characters' using errcode='22023'; end if;
  insert into unfold_private.beta_appeals(action_id,member,statement)
    select t.id,t.subject,btrim(p_statement) from unfold_private.beta_trust_actions t
    join profiles p on p.id=t.subject and not p.deleting
    where t.id=p_action and t.subject=auth.uid() and t.action in ('warn','restrict','suspend')
    on conflict(action_id) do nothing;
  if not found then raise exception 'This decision cannot be appealed again' using errcode='42501'; end if;
end $$;

create function public.u_beta_review_appeal(p_appeal bigint,p_approve boolean,p_reason text) returns void
language plpgsql security definer set search_path=public,pg_temp as $$
declare who profiles:=unfold_private.trust_staff(); item unfold_private.beta_appeals; previous unfold_private.beta_trust_actions; verdict text;
begin
  if p_approve is null or coalesce(length(btrim(p_reason)),0) not between 8 and 400 then
    raise exception 'Record the review reason' using errcode='22023'; end if;
  select * into item from unfold_private.beta_appeals where id=p_appeal;
  if not found then raise exception 'Appeal unavailable' using errcode='42501'; end if;
  perform 1 from profiles where id=item.member for update;
  select * into item from unfold_private.beta_appeals where id=p_appeal and status='pending' for update;
  if not found then raise exception 'Appeal unavailable' using errcode='42501'; end if;
  select * into previous from unfold_private.beta_trust_actions where id=item.action_id;
  if p_approve and previous.action in ('restrict','suspend') and exists(
    select from unfold_private.beta_trust_actions t where t.subject=item.member and t.id>previous.id
      and t.action in ('restrict','lift_restriction','suspend','restore')
  ) then raise exception 'Review the newer account decision before restoring access' using errcode='22023'; end if;
  if p_approve and previous.action='restrict' then
    perform public.u_beta_trust_act(previous.report_id,'lift_restriction',p_reason);
  elsif p_approve and previous.action='suspend' then
    perform public.u_beta_trust_act(previous.report_id,'restore',p_reason);
  end if;
  verdict:=case when p_approve then 'approved' else 'denied' end;
  update unfold_private.beta_appeals set status=verdict where id=item.id;
  insert into unfold_private.beta_trust_actions(report_id,staff,subject,action,reason)
    values(previous.report_id,who.id,item.member,'appeal-'||verdict,btrim(p_reason));
end $$;

revoke all on function unfold_private.keep_discovery_restricted(),unfold_private.trust_staff(),
 public.u_beta_require_admin_mfa(),public.u_beta_admin_security(),public.u_beta_trust_queue(text,text,bigint),
 public.u_beta_trust_evidence(bigint),public.u_beta_trust_act(bigint,text,text,text),public.u_beta_my_safety(),
 public.u_beta_appeal(bigint,text),public.u_beta_review_appeal(bigint,boolean,text) from public,anon,authenticated,service_role;
grant execute on function public.u_beta_require_admin_mfa(),public.u_beta_admin_security(),public.u_beta_trust_queue(text,text,bigint),
 public.u_beta_trust_evidence(bigint),public.u_beta_trust_act(bigint,text,text,text),public.u_beta_my_safety(),
 public.u_beta_appeal(bigint,text),public.u_beta_review_appeal(bigint,boolean,text) to authenticated;

create or replace function unfold_private.beta_actor(require_admin boolean default false) returns public.profiles
language plpgsql stable set search_path=pg_catalog,pg_temp as $$
declare member public.profiles := unfold_private.actor();
begin
  if not (select active from unfold_private.beta_state) or member.is_demo
     or not exists(select from unfold_private.beta_entitlements where user_id=member.id)
     or member.moderator is distinct from require_admin then
    raise exception 'Beta access unavailable' using errcode='42501';
  end if;
  if require_admin and (select enforce_legacy_mfa from unfold_private.beta_trust_policy)
     and coalesce(auth.jwt()->>'aal','')<>'aal2' then
    raise exception 'Verify your administrator second factor' using errcode='42501';
  end if;
  return member;
end $$;

create or replace function unfold_private.moderator() returns public.profiles
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare admin profiles := unfold_private.actor();
begin
  if not admin.moderator then raise exception 'Moderator access required' using errcode='42501'; end if;
  if not admin.is_demo and (select active from unfold_private.beta_state)
     and (select enforce_legacy_mfa from unfold_private.beta_trust_policy)
     and coalesce(auth.jwt()->>'aal','')<>'aal2' then
    raise exception 'Verify your administrator second factor' using errcode='42501'; end if;
  return admin;
end
$$;
