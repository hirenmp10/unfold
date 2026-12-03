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


create function pg_temp.feature_assert(ok boolean,message text) returns void language plpgsql as $$
begin
  if ok is not true then raise exception 'Assertion failed: %',message; end if;
end $$;
create function pg_temp.feature_denied(query text,expected text default '42501') returns void language plpgsql as $$
begin
  execute query;
  raise exception 'Expected denial: %',query;
exception when others then
  if sqlstate<>expected then raise; end if;
end $$;
\set member_a '17000000-0000-4000-8000-000000000001'
\set member_b '17000000-0000-4000-8000-000000000002'
\set staff '17000000-0000-4000-8000-000000000003'
\set outsider '17000000-0000-4000-8000-000000000004'

set local role authenticated;
select set_config('request.jwt.claim.sub',:'member_a',true);
\echo City, queue and service privilege assertions
select pg_temp.feature_assert((select array_agg(city) from beta_discovery_updates)=array['Delhi NCR'],'own city revision');
select pg_temp.feature_denied('select u_beta_trust_queue()');
-- Supabase's Postgres image crashed inside nested EXECUTE on a revoked RPC.
-- Verify the database ACL directly and exercise the allowed queue call below.
select pg_temp.feature_assert(not has_function_privilege(current_user,'public.u_beta_push_claim()','EXECUTE'),'member cannot claim a push job');
select pg_temp.feature_assert(not has_function_privilege(current_user,'public.u_beta_waitlist_add(text)','EXECUTE'),'member cannot write directly to waitlist');
select pg_temp.feature_assert(not has_function_privilege('anon','public.u_beta_signup_ticket(text,text)','EXECUTE'),'anonymous role cannot issue a registration ticket');
select u_beta_feedback('Journey',4,'Synthetic voluntary feedback.');
select u_beta_discovery();
select u_decide(:'member_b','interest');
select set_config('request.jwt.claim.sub',:'member_b',true);
select u_decide(:'member_a','interest')->>'match_id' as match_id \gset

\echo Mutual activity privacy assertions
select pg_temp.feature_assert(u_beta_activity(:'match_id','this-or-that',1)=jsonb_build_object('mine',1,'theirs',null),'first choice remains private');
select set_config('request.jwt.claim.sub',:'member_a',true);
select pg_temp.feature_assert(u_beta_activity(:'match_id','this-or-that')=jsonb_build_object('mine',null,'theirs',null),'unanswered choice remains private');
select pg_temp.feature_assert(u_beta_activity(:'match_id','this-or-that',0)=jsonb_build_object('mine',0,'theirs',1),'mutual choices appear');
select pg_temp.feature_assert(u_beta_activity(:'match_id','guess',7)=jsonb_build_object('mine',7,'theirs',null),'first guess remains private');
select set_config('request.jwt.claim.sub',:'member_b',true);
select pg_temp.feature_assert(u_beta_activity(:'match_id','guess',5)=jsonb_build_object('mine',5,'theirs',7),'mutual guesses are visible');
select pg_temp.feature_denied(format('select u_beta_activity(%L,%L,7)',:'match_id','ideal-weekend'),'22023');
select set_config('request.jwt.claim.sub',:'outsider',true);
select pg_temp.feature_denied(format('select u_beta_activity(%L,%L)',:'match_id','this-or-that'));
select pg_temp.feature_denied(format('select u_beta_chat_snapshot(%L)',:'match_id'));

\echo Chat snapshot authorization and transient state
select set_config('request.jwt.claim.sub',:'member_a',true);
select pg_temp.feature_denied(format('select u_beta_chat_snapshot(%L)',:'match_id'));
select u_progress(:'match_id','skip','');
select set_config('request.jwt.claim.sub',:'member_b',true);
select u_progress(:'match_id','skip','');
select u_beta_typing(:'match_id');
select pg_temp.feature_assert((u_beta_chat_snapshot(:'match_id')->>'typing_ms')::int=0,'own pulse is invisible');
select set_config('request.jwt.claim.sub',:'member_a',true);
select pg_temp.feature_assert((u_beta_chat_snapshot(:'match_id')->>'typing_ms')::int between 1 and 7000,'partner pulse is reconciled');
reset role;
update public.beta_typing set pulse_at=clock_timestamp()-interval '8 seconds' where match_id=:'match_id';
set local role authenticated;
select pg_temp.feature_assert(u_beta_chat_snapshot(:'match_id')=jsonb_build_object('typing_ms',0,'messages','[]'::jsonb),'expired pulse is hidden');

\echo Staff and member appeal assertions
select set_config('request.jwt.claim.sub',:'member_a',true);
select u_report(:'member_b','Harassment','Synthetic report',null);
select set_config('request.jwt.claim.sub',:'staff',true);
select set_config('request.jwt.claims',jsonb_build_object('sub',:'staff','aal','aal1')::text,true);
select pg_temp.feature_denied('select u_beta_trust_queue()');
select set_config('request.jwt.claims',jsonb_build_object('sub',:'staff','aal','aal2')::text,true);
select (report->>'id')::bigint as report_id from jsonb_array_elements(u_beta_trust_queue()->'reports') report
where report->>'notes'='Synthetic report' and not(report ? 'reporter') \gset
select u_beta_trust_act(:report_id,'assign','Assign a synthetic report');
select u_beta_trust_act(:report_id,'classify','Classify synthetic report','high');
select u_beta_trust_act(:report_id,'restrict','Synthetic report discovery action');
select pg_temp.feature_assert(jsonb_array_length(u_beta_trust_evidence(:report_id)->'actions')=3,'audit actions recorded');
select pg_temp.feature_assert(not(u_beta_feedback_queue()->0 ? 'member'),'feedback queue omits member identity');

select set_config('request.jwt.claim.sub',:'member_b',true);
select set_config('request.jwt.claims',jsonb_build_object('sub',:'member_b','aal','aal1')::text,true);
select (item->>'id')::bigint as decision from jsonb_array_elements(u_beta_my_safety()) item where item->>'action'='restrict' \gset
select u_beta_appeal(:decision,'Consider this synthetic appeal.');
select set_config('request.jwt.claim.sub',:'staff',true);
select set_config('request.jwt.claims',jsonb_build_object('sub',:'staff','aal','aal2')::text,true);
select (item->>'id')::bigint as appeal from jsonb_array_elements(u_beta_trust_queue()->'appeals') item where item->>'report_id'=:'report_id' \gset
select u_beta_review_appeal(:appeal,true,'Synthetic approval after review');
select set_config('request.jwt.claim.sub',:'member_b',true);
select set_config('request.jwt.claims',jsonb_build_object('sub',:'member_b','aal','aal1')::text,true);
select pg_temp.feature_assert(u_beta_my_safety()->1->>'appeal'='approved','approved appeal is visible to the member');
select u_beta_push_preferences(array['message'],null,null,'Asia/Kolkata');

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
