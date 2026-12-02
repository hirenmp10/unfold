\set ON_ERROR_STOP on
-- Run against a disposable beta database. All fixtures roll back.
begin;
update unfold_private.beta_state set active=false;
insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data)
select id,id::text||'@example.com',now(),'{"birth_date":"1994-05-02","adult":true,"privacy":true}'::jsonb
from unnest(array[
 '17000000-0000-4000-8000-000000000001','17000000-0000-4000-8000-000000000002',
 '17000000-0000-4000-8000-000000000003','17000000-0000-4000-8000-000000000004']::uuid[]) id;
set constraints auth.unfold_beta_admit immediate;
insert into unfold_private.beta_entitlements(user_id)
select id from public.profiles where id::text like '17000000-%';
update unfold_private.beta_state set active=true;
update public.profiles set name='Synthetic '||right(id::text,1),gender='Nonbinary',
  city=case when right(id::text,1)='4' then 'Pune' else 'Delhi NCR' end,
  completed=true,discovery=true,notifications=true,moderator=right(id::text,1)='3'
where id::text like '17000000-%';
insert into public.preferences(user_id,looking_for,min_age,max_age,intention,interests,personal_values,lifestyle,communication,availability)
select id,array['Nonbinary'],18,65,'Open to exploring',array['Reading'],array['Kindness'],2,'Prefer a call',array['Sunday']
from public.profiles where id::text like '17000000-%';

set local role service_role;
do $$
begin
  begin
    perform u_beta_signup_ticket('synthetic@example.com',repeat('a',64));
    raise exception 'Public signup policy should be closed';
  exception when insufficient_privilege then null;
  end;
  perform u_beta_push_bind('17000000-0000-4000-8000-000000000002','https://fcm.googleapis.com/fcm/send/synthetic','fixture','fixture');
  begin
    perform u_beta_push_bind('17000000-0000-4000-8000-000000000001','https://fcm.googleapis.com/fcm/send/synthetic','fixture','fixture');
    raise exception 'Cross-member push binding';
  exception when insufficient_privilege then null;
  end;
  for idx in 1..4 loop
    if not u_beta_auth_limit('recover',repeat('f',64)) then raise exception 'Rate limit rejected early'; end if;
  end loop;
  if u_beta_auth_limit('recover',repeat('f',64)) then raise exception 'Rate limit missed'; end if;
end $$;

set local role authenticated;
select set_config('request.jwt.claim.sub','17000000-0000-4000-8000-000000000001',true);
do $$
declare a uuid:='17000000-0000-4000-8000-000000000001'; b uuid:='17000000-0000-4000-8000-000000000002';
  staff uuid:='17000000-0000-4000-8000-000000000003'; outsider uuid:='17000000-0000-4000-8000-000000000004';
  match uuid; review bigint; decision bigint; appeal bigint;
begin
  if (select array_agg(city) from beta_discovery_updates) is distinct from array['Delhi NCR'] then
    raise exception 'Realtime city RLS leaked or withheld the wrong signal';
  end if;
  begin perform u_beta_trust_queue(); raise exception 'Member read the moderation queue';
  exception when insufficient_privilege then null; end;
  begin perform u_beta_push_claim(); raise exception 'Member claimed the push queue';
  exception when insufficient_privilege then null; end;
  begin perform u_beta_waitlist_add('synthetic@example.com'); raise exception 'Member wrote directly to the waitlist';
  exception when insufficient_privilege then null; end;
  raise notice 'member access and feedback';
  perform u_beta_feedback('Journey',4,'Synthetic voluntary feedback.');
  perform u_beta_discovery();
  raise notice 'matched activity privacy';
  perform u_decide(b,'interest');
  perform set_config('request.jwt.claim.sub',b::text,true);
  match:=(u_decide(a,'interest')->>'match_id')::uuid;
  if match is null then raise exception 'No synthetic match'; end if;
  if u_beta_activity(match,'this-or-that',1)<>jsonb_build_object('mine',1,'theirs',null) then raise exception 'First choice exposed'; end if;
  perform set_config('request.jwt.claim.sub',a::text,true);
  if u_beta_activity(match,'this-or-that')<>jsonb_build_object('mine',null,'theirs',null) then raise exception 'Unanswered choice exposed'; end if;
  if u_beta_activity(match,'this-or-that',0)<>jsonb_build_object('mine',0,'theirs',1) then raise exception 'Mutual choices were not visible'; end if;
  if u_beta_activity(match,'guess',7)<>jsonb_build_object('mine',7,'theirs',null) then raise exception 'Guess was not kept independent'; end if;
  perform set_config('request.jwt.claim.sub',b::text,true);
  if u_beta_activity(match,'guess',5)<>jsonb_build_object('mine',5,'theirs',7) then raise exception 'Mutual guesses were not visible'; end if;
  begin perform u_beta_activity(match,'ideal-weekend',7); raise exception 'Guess encoding used for an ordinary card';
  exception when invalid_parameter_value then null; end;
  perform set_config('request.jwt.claim.sub',outsider::text,true);
  begin perform u_beta_activity(match,'this-or-that'); raise exception 'Cross-match activity access';
  exception when insufficient_privilege then null; end;

  perform set_config('request.jwt.claim.sub',a::text,true);
  raise notice 'moderation report and staff access';
  perform u_report(b,'Harassment','Synthetic report',null);
  perform set_config('request.jwt.claim.sub',staff::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',staff,'aal','aal1')::text,true);
  begin perform u_beta_trust_queue(); raise exception 'AAL1 staff opened the queue';
  exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',staff,'aal','aal2')::text,true);
  review:=(u_beta_trust_queue()->'reports'->0->>'id')::bigint;
  if review is null or (u_beta_trust_queue()->'reports'->0) ? 'reporter' then raise exception 'Broken report scope'; end if;
  raise notice 'moderation action and audit';
  perform u_beta_trust_act(review,'assign','Assign a synthetic report');
  perform u_beta_trust_act(review,'classify','Classify synthetic report','high');
  perform u_beta_trust_act(review,'restrict','Synthetic report discovery action');
  if jsonb_array_length(u_beta_trust_evidence(review)->'actions')<>3 then raise exception 'Missing audit actions'; end if;
  if (u_beta_feedback_queue()->0) ? 'member' then raise exception 'Feedback exposes identity'; end if;

  perform set_config('request.jwt.claim.sub',b::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',b,'aal','aal1')::text,true);
  decision:=(u_beta_my_safety()->0->>'id')::bigint;
  if decision is null or u_beta_my_safety()->0->>'action'<>'restrict' then raise exception 'Missing member decision'; end if;
  raise notice 'member appeal and staff review';
  perform u_beta_appeal(decision,'Consider this synthetic appeal.');
  perform set_config('request.jwt.claim.sub',staff::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',staff,'aal','aal2')::text,true);
  raise notice 'staff appeal verdict';
  appeal:=(u_beta_trust_queue()->'appeals'->0->>'id')::bigint;
  perform u_beta_review_appeal(appeal,true,'Synthetic approval after review');
  perform set_config('request.jwt.claim.sub',b::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',b,'aal','aal1')::text,true);
  if u_beta_my_safety()->1->>'appeal'<>'approved' then raise exception 'Appeal result not visible'; end if;
  perform u_beta_push_preferences(array['message'],null,null,'Asia/Kolkata');
end $$;

set local role service_role;
do $$
declare batch jsonb:=u_beta_push_claim(); item jsonb;
begin
  if jsonb_array_length(batch)=0 then raise exception 'Triggers did not enqueue push jobs'; end if;
  for item in select value from jsonb_array_elements(batch) loop
    if item->'devices'<>'[]'::jsonb then raise exception 'Disabled notification kind reached a device'; end if;
    perform u_beta_push_finish((item->>'id')::bigint,(item->>'attempt')::int,array[]::text[]);
  end loop;
end $$;

reset role;
-- Supabase provider-side authorization requires a ticket, an unconfirmed identity and adult consent.
set constraints auth.unfold_beta_admit deferred;
update unfold_private.beta_launch_policy set public_email_enabled=true;
select u_beta_signup_ticket('synthetic-email@example.com',encode(sha256(convert_to(repeat('b',43),'UTF8')),'hex'));
insert into auth.users(id,email,raw_user_meta_data) values(
 '17000000-0000-4000-8000-000000000010','synthetic-email@example.com',
 jsonb_build_object('birth_date','1994-05-02','adult',true,'privacy',true,'community',true,
 'unfold_registration_ticket',repeat('b',43))
);
set constraints auth.unfold_beta_admit immediate;
set local role authenticated;
select set_config('request.jwt.claim.sub','17000000-0000-4000-8000-000000000010',true);
do $$
begin
  begin perform u_beta_discovery(); raise exception 'Unverified identity accessed Discovery';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
do $$
begin
  if exists(select from unfold_private.beta_signup_tickets where email='synthetic-email@example.com') then raise exception 'Ticket was not consumed'; end if;
  if exists(select from auth.users where email='synthetic-email@example.com' and raw_user_meta_data?'unfold_registration_ticket') then raise exception 'Ticket remained on user metadata'; end if;
end $$;
rollback;
