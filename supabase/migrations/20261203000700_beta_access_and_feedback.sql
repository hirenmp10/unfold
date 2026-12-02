create table unfold_private.beta_launch_policy (
  singleton boolean primary key default true check(singleton),
  public_email_enabled boolean not null default false
);
insert into unfold_private.beta_launch_policy default values;
create table unfold_private.beta_signup_tickets (
  digest text primary key check(digest~'^[0-9a-f]{64}$'),
  email text not null check(length(email) between 3 and 254),
  expires_at timestamptz not null
);
create table unfold_private.beta_waitlist (
  email text primary key check(length(email) between 3 and 254),
  requested_at timestamptz not null default now()
);
create table unfold_private.beta_auth_throttle (
  action text not null,
  hash text not null check(hash~'^[0-9a-f]{64}$'),
  bucket bigint not null,
  hits smallint not null,
  primary key(action,hash,bucket)
);
alter table unfold_private.beta_launch_policy enable row level security;
alter table unfold_private.beta_signup_tickets enable row level security;
alter table unfold_private.beta_waitlist enable row level security;
alter table unfold_private.beta_auth_throttle enable row level security;

create function public.u_beta_signup_ticket(p_email text,p_digest text) returns void
language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if not (select active from unfold_private.beta_state) or not (select public_email_enabled from unfold_private.beta_launch_policy) then
    raise exception 'Public registration is closed' using errcode='42501'; end if;
  delete from unfold_private.beta_signup_tickets where expires_at<now();
  insert into unfold_private.beta_signup_tickets values(p_digest,lower(trim(p_email)),now()+interval '10 minutes');
end $$;
create function public.u_beta_waitlist_add(p_email text) returns void
language sql security definer set search_path=public,pg_temp as $$
  insert into unfold_private.beta_waitlist(email) select lower(trim(p_email))
    where (select active from unfold_private.beta_state)
  on conflict(email) do nothing;
$$;
create function public.u_beta_auth_limit(p_action text,p_hash text) returns boolean
language plpgsql security definer set search_path=public,pg_temp as $$
declare current_bucket bigint:=floor(extract(epoch from now())/900); max_hits int; used int;
begin
  max_hits:=case p_action when 'login' then 16 when 'login-network' then 85
    when 'recover' then 4 when 'signup' then 8 when 'waitlist' then 8 when 'oauth' then 12 end;
  if max_hits is null then raise exception 'Unknown limit' using errcode='22023'; end if;
  delete from unfold_private.beta_auth_throttle where bucket<current_bucket-4;
  insert into unfold_private.beta_auth_throttle values(p_action,p_hash,current_bucket,1)
  on conflict(action,hash,bucket) do update set hits=least(beta_auth_throttle.hits+1,1000)
  returning hits into used;
  return used<=max_hits;
end $$;
revoke all on function public.u_beta_signup_ticket(text,text),public.u_beta_waitlist_add(text),public.u_beta_auth_limit(text,text) from public,anon,authenticated,service_role;
grant execute on function public.u_beta_signup_ticket(text,text),public.u_beta_waitlist_add(text),public.u_beta_auth_limit(text,text) to service_role;

-- Preserve the existing email-bound invitation path. Public email signup must
-- consume a short-lived server-issued ticket and start unconfirmed.
create or replace function unfold_private.beta_admission() returns trigger
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare identity auth.users; invitation unfold_private.beta_invites; ticket text;
begin
  if not (select active from unfold_private.beta_state) then return null; end if;
  select * into identity from auth.users where id=new.id;
  if identity.email is null or not exists(select from public.profiles where id=identity.id and not is_demo)
     or coalesce(identity.raw_app_meta_data->>'unfold_demo','false')='true' then
    raise exception 'Invitation required' using errcode='42501'; end if;

  ticket:=identity.raw_user_meta_data->>'unfold_registration_ticket';
  if ticket is not null then
    if not (select public_email_enabled from unfold_private.beta_launch_policy)
       or identity.raw_user_meta_data->'community' is distinct from 'true'::jsonb
       or identity.email_confirmed_at is not null or ticket !~ '^[A-Za-z0-9_-]{43}$' then
      raise exception 'Email verification is required' using errcode='42501'; end if;
    delete from unfold_private.beta_signup_tickets
      where digest=encode(sha256(convert_to(ticket,'UTF8')),'hex') and email=lower(identity.email) and expires_at>clock_timestamp();
    if not found then raise exception 'Registration unavailable' using errcode='42501'; end if;
    update auth.users set raw_user_meta_data=coalesce(raw_user_meta_data,'{}'::jsonb)-'unfold_registration_ticket',
      raw_app_meta_data=(coalesce(raw_app_meta_data,'{}'::jsonb)-'unfold_moderator')
        ||'{"unfold_beta":true,"unfold_public_email":true,"unfold_moderator":false}'::jsonb
      where id=identity.id;
    update public.profiles set moderator=false,discovery=false where id=identity.id;
    insert into unfold_private.beta_entitlements(user_id,complimentary) values(identity.id,false);
    return null;
  end if;

  if identity.email_confirmed_at is null then raise exception 'Invitation required' using errcode='42501'; end if;
  update unfold_private.beta_invites set redeemed_at=clock_timestamp(),redeemed_by=identity.id
    where digest=identity.raw_app_meta_data->>'unfold_beta_invite_digest'
      and email=lower(identity.email) and not revoked and redeemed_at is null and expires_at>clock_timestamp()
    returning * into invitation;
  if not found then raise exception 'Invitation unavailable' using errcode='42501'; end if;
  update auth.users set raw_app_meta_data=
    (coalesce(identity.raw_app_meta_data,'{}'::jsonb)-'unfold_beta_invite_digest'-'unfold_moderator')
      ||jsonb_build_object('unfold_beta',true,'unfold_moderator',invitation.administrator)
    where id=identity.id;
  update public.profiles set moderator=invitation.administrator,discovery=false where id=identity.id;
  insert into unfold_private.beta_entitlements(user_id,complimentary) values(identity.id,not invitation.administrator);
  return null;
end $$;

create or replace function unfold_private.actor() returns public.profiles
language plpgsql stable security definer set search_path=public,pg_temp as $$
declare me profiles;
begin
  select * into me from profiles where id=auth.uid() and not suspended and not deleting;
  if not found or exists(select from auth.users u where u.id=me.id and u.email_confirmed_at is null
      and u.raw_app_meta_data->>'unfold_public_email'='true') then
    raise exception 'Account access is unavailable' using errcode='42501'; end if;
  return me;
end $$;

create table unfold_private.beta_feedback (
  id bigint generated always as identity primary key,
  member uuid references public.profiles on delete set null,
  category text not null check(category in ('Discovery','Journey','Messages','Profile','Accessibility','Reliability','Other')),
  rating smallint not null check(rating between 1 and 5),
  body text not null check(length(body) between 10 and 800),
  reviewed boolean not null default false,
  wrote_at timestamptz not null default now()
);
create index beta_feedback_member_date on unfold_private.beta_feedback(member,wrote_at desc);
alter table unfold_private.beta_feedback enable row level security;
create function public.u_beta_feedback(p_category text,p_rating int,p_body text) returns void
language plpgsql security definer set search_path=public,pg_temp as $$
declare member profiles:=unfold_private.beta_actor(false);
begin
  perform pg_advisory_xact_lock(hashtextextended('beta-feedback:'||member.id::text,0));
  if (select count(*) from unfold_private.beta_feedback f where f.member=member.id and f.wrote_at>now()-interval '1 day')>=3 then
    raise exception 'Please wait before sharing more feedback' using errcode='P0429'; end if;
  insert into unfold_private.beta_feedback(member,category,rating,body) values(member.id,p_category,p_rating,btrim(p_body));
end $$;
create function public.u_beta_feedback_queue(p_id bigint default null) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
begin
  perform unfold_private.trust_staff();
  if p_id is not null then update unfold_private.beta_feedback set reviewed=true where id=p_id; end if;
  return coalesce((select jsonb_agg(to_jsonb(q)) from (
    select id,category,rating,body,reviewed,wrote_at from unfold_private.beta_feedback order by reviewed,id desc limit 50
  ) q),'[]'::jsonb);
end $$;
revoke all on function public.u_beta_feedback(text,int,text), public.u_beta_feedback_queue(bigint) from public,anon,authenticated,service_role;
grant execute on function public.u_beta_feedback(text,int,text), public.u_beta_feedback_queue(bigint) to authenticated;
