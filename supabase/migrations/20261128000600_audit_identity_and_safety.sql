-- Protect versioned public credentials at the provider boundary. Normal Auth
-- bookkeeping (including sign-in and token rotation) still updates the row.
create function unfold_private.protect_fixture_credentials() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if old.raw_app_meta_data->>'unfold_seed' = 'v1' and (
    new.encrypted_password is distinct from old.encrypted_password
    or new.email is distinct from old.email
    or new.phone is distinct from old.phone
    or new.email_change is distinct from old.email_change
    or new.phone_change is distinct from old.phone_change
  ) then
    raise exception 'Shared evaluator credentials are managed by the operator' using errcode='42501';
  end if;
  return new;
end
$$;
create trigger unfold_protect_fixture_credentials before update on auth.users
for each row execute function unfold_private.protect_fixture_credentials();

-- A direct member RPC cannot put an account into permanent deletion limbo.
drop function public.u_prepare_delete();
create function public.u_prepare_delete(p_user uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update profiles set deleting=true,discovery=false where id=p_user and not moderator and not is_demo;
  if not found then raise exception 'Account deletion is unavailable for this account' using errcode='42501'; end if;
  update reports set notes='',evidence=null where reporter=p_user or target=p_user;
end
$$;
revoke all on function public.u_prepare_delete(uuid) from public, anon, authenticated;
grant execute on function public.u_prepare_delete(uuid) to service_role;

-- A suspend action is reversible. The owner can still sign out and manage deletion.
create or replace function public.u_me() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare me profiles;
begin
  select * into me from profiles where id=auth.uid();
  if not found then raise exception 'Account access is unavailable' using errcode='42501'; end if;
  return (to_jsonb(me)-'updated_at') || jsonb_build_object(
    'preferences',(select to_jsonb(p)-'user_id' from preferences p where p.user_id=me.id),
    'has_photo',exists(select from profile_media where user_id=me.id),
    'plan',(select plan from subscriptions where user_id=me.id));
end
$$;

create or replace function public.u_report(p_target uuid,p_reason text,p_notes text,p_message bigint default null) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me profiles := unfold_private.actor(); reported text;
begin
  if not coalesce(unfold_private.known(me.id,p_target),false) then raise exception 'This profile is unavailable' using errcode='42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended('report:'||me.id::text,0));
  -- Hold both profile rows across insertion so concurrent deletion either
  -- redacts this report or closes the subject before evidence is captured.
  perform unfold_private.lock_pair(me.id,p_target);
  me := unfold_private.actor();
  if not exists(select from profiles where id=p_target and not deleting) then
    raise exception 'This profile is unavailable' using errcode='42501';
  end if;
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

create or replace function public.u_moderate(p_report bigint,p_action text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare admin profiles := unfold_private.moderator(); subject reports; target_id uuid;
begin
  if p_action in ('suspend','restore') then
    select target into target_id from reports where id=p_report and is_demo=admin.is_demo;
    if not found then raise exception 'Report unavailable' using errcode='42501'; end if;
    -- Deletion uses the same profile-before-report lock order.
    perform 1 from profiles where id=target_id for update;
  end if;
  select * into subject from reports where id=p_report and is_demo=admin.is_demo for update;
  if not found then raise exception 'Report unavailable' using errcode='42501'; end if;
  if p_action in ('open','reviewing','resolved') then
    update reports set status=p_action,updated_at=now() where id=subject.id;
  elsif p_action in ('suspend','restore') then
    update profiles set suspended=p_action='suspend' where id=target_id and id=subject.target
      and not moderator and not deleting and is_demo=admin.is_demo
      and (not is_demo or not exists(
        select from auth.users u where u.id=target_id and u.raw_app_meta_data->>'unfold_public_login'='true'
      ));
    if not found then raise exception 'Account unavailable for a suspension change' using errcode='42501'; end if;
  else raise exception 'Unknown moderation action' using errcode='22023';
  end if;
  insert into moderation_actions (moderator,report_id,action) values(admin.id,subject.id,p_action);
end
$$;


-- Mark previously provisioned public logins in existing evaluation databases.
update auth.users u
set raw_app_meta_data=u.raw_app_meta_data || '{"unfold_public_login":true}'::jsonb
where u.raw_app_meta_data->>'unfold_seed'='v1'
  and u.email in ('aanya.unfold@example.com','kabir.unfold@example.com','moderator.unfold@example.com');

create or replace function public.u_admin() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare admin profiles := unfold_private.moderator();
begin
  return jsonb_build_object(
    'demo',admin.is_demo,
    'reports',coalesce((select jsonb_agg(to_jsonb(r)) from (
      select r.id,r.reason,r.notes,r.evidence,r.status,r.created_at, p.name as subject,
        coalesce(p.suspended,false) as suspended,p.id is not null and not p.moderator and not p.deleting and not exists(
          select from auth.users u where u.id=p.id and u.raw_app_meta_data->>'unfold_public_login'='true'
        ) as modifiable,
        coalesce((select jsonb_agg(jsonb_build_object('action',a.action,'created_at',a.created_at) order by a.id desc)
        from (select * from moderation_actions where report_id=r.id order by id desc limit 10) a),'[]'::jsonb) as history
      from reports r left join profiles p on p.id=r.target
      where r.is_demo=admin.is_demo order by (r.status='resolved'),r.created_at desc limit 100
    ) r),'[]'::jsonb),
    'metrics',jsonb_build_object(
      'Profiles',(select count(*) from profiles where is_demo=admin.is_demo and completed and not moderator and not deleting and not suspended),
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
