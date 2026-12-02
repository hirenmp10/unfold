\set ON_ERROR_STOP on
begin;

create function pg_temp.assert(ok boolean, label text) returns void language plpgsql as $$
begin
  if not coalesce(ok,false) then raise exception 'Assertion failed: %',label; end if;
end $$;
create function pg_temp.denied(command text, label text) returns void language plpgsql as $$
begin
  execute command;
  raise exception 'Expected authorization denial: %',label;
exception when insufficient_privilege then null;
end $$;
create function pg_temp.invalid(command text, label text) returns void language plpgsql as $$
begin
  execute command;
  raise exception 'Expected invalid operation: %',label;
exception when invalid_parameter_value then null;
end $$;

-- Test data is rolled back. Auth trigger and RLS run just as they do for API identities.
insert into auth.users (id,email,raw_user_meta_data,raw_app_meta_data)
values
 ('10000000-0000-4000-8000-000000000001','a-db@example.com','{"birth_date":"1998-04-12","adult":true,"privacy":true}','{}'),
 ('10000000-0000-4000-8000-000000000002','b-db@example.com','{"birth_date":"1997-04-12","adult":true,"privacy":true}','{}'),
 ('10000000-0000-4000-8000-000000000003','c-db@example.com','{"birth_date":"1998-04-12","adult":true,"privacy":true}','{"unfold_demo":true,"unfold_seed":"v1"}'),
 ('10000000-0000-4000-8000-000000000004','d-db@example.com','{"birth_date":"1998-04-12","adult":true,"privacy":true}','{}');
do $$ begin
  insert into auth.users (id,email,raw_user_meta_data)
  values(gen_random_uuid(),'child-db@example.com',jsonb_build_object('birth_date',current_date-interval '17 years','adult',true,'privacy',true));
  raise exception 'Underage auth trigger unexpectedly accepted';
exception when check_violation then null; end $$;

select pg_temp.denied($q$update auth.users set encrypted_password='rejected' where email='c-db@example.com'$q$,'demo credential changes denied at Auth storage');
select pg_temp.denied($q$update auth.users set email_change='changed@example.com' where email='c-db@example.com'$q$,'demo email change cannot be staged');
update auth.users set last_sign_in_at=now() where email='c-db@example.com';
update profiles set completed=true,name='DB fixture',gender='Woman',prompt='A quiet day at the park.' where id::text like '10000000-0000-4000-8000-%';
insert into preferences(user_id,looking_for,min_age,max_age,intention,interests,personal_values,lifestyle,communication,availability)
select id,array['Woman'],18,70,'Long-term relationship',array['Reading','Films'],array['Kindness','Curiosity'],2,'Thoughtful messages',array['Sunday']
from profiles where id::text like '10000000-0000-4000-8000-%';
insert into profile_media (user_id,version)
select id,gen_random_uuid() from profiles where id::text like '10000000-0000-4000-8000-%';
update profiles set city='Pune' where id='10000000-0000-4000-8000-000000000004';

select pg_temp.assert(unfold_private.jaccard(array['a','b','b'],array['a','c']) between 0.333 and 0.334,'Jaccard distinct union');
select pg_temp.assert(unfold_private.jaccard('{}','{}')=0,'missing Jaccard earns zero');
select pg_temp.assert(unfold_private.intention_score('Open to exploring','Casual dating')=0.5,'open intention');
select pg_temp.assert(unfold_private.intention_score(null,'Casual dating')=0,'unknown intention');
select pg_temp.assert((unfold_private.compatibility(p,p)->>'score')::int=100,'fully aligned weights') from preferences p where user_id='10000000-0000-4000-8000-000000000001';
select pg_temp.assert((unfold_private.compatibility(null,null)->>'score')::int=0,'missing data remains zero');
select pg_temp.assert((unfold_private.compatibility(a,x.data)->>'score')::int=59,'weighted ordinal and categorical differences')
from preferences a cross join lateral (select row(a.user_id,a.looking_for,a.min_age,a.max_age,'Casual dating',a.strict_intention,a.interests,a.personal_values,6-a.lifestyle,'Prefer a call',a.availability)::preferences as data) x
where a.user_id='10000000-0000-4000-8000-000000000001';

set local role authenticated;
set local "request.jwt.claim.sub" = '10000000-0000-4000-8000-000000000001';
select pg_temp.denied('select * from public.profiles','raw profile read');
select pg_temp.denied('select * from public.preferences','raw preferences read');
select pg_temp.denied('select * from public.journey_participants','raw answer read');
select pg_temp.denied('select public.u_admin()','moderation route');
-- The Supabase CI image crashes when these revoked functions are invoked via
-- dynamic PL/pgSQL. Check effective privileges and exercise the authorized
-- operations later in this transaction.
select pg_temp.assert(not has_function_privilege(current_user,'public.u_prepare_delete(uuid)','EXECUTE')
  and not has_function_privilege('anon','public.u_prepare_delete(uuid)','EXECUTE')
  and has_function_privilege('service_role','public.u_prepare_delete(uuid)','EXECUTE'),
  'deletion preparation requires the server');
select pg_temp.assert(not has_function_privilege(current_user,'public.u_set_media(uuid,uuid)','EXECUTE')
  and not has_function_privilege('anon','public.u_set_media(uuid,uuid)','EXECUTE')
  and has_function_privilege('service_role','public.u_set_media(uuid,uuid)','EXECUTE'),
  'media pointer write requires the server');
select pg_temp.assert((public.u_me()->>'id')='10000000-0000-4000-8000-000000000001','owner profile projection');
select pg_temp.assert(jsonb_array_length(public.u_discover())=1,'city and cohort eligibility');
select pg_temp.assert((public.u_discover()->0->>'id')='10000000-0000-4000-8000-000000000002','correct eligible candidate');
select pg_temp.assert((public.u_discover()->0->>'slot')='1','stable recommendation slot');
select pg_temp.assert(not ((public.u_discover()->0) ?| array['birth_date','gender','looking_for']),'discovery does not expose private matching attributes');
select pg_temp.assert((public.u_decide('10000000-0000-4000-8000-000000000002','interest')->>'match_id') is null,'one-way interest');

set local "request.jwt.claim.sub" = '10000000-0000-4000-8000-000000000002';
select public.u_decide('10000000-0000-4000-8000-000000000001','interest')->>'match_id' as mid \gset
select pg_temp.assert((public.u_decide('10000000-0000-4000-8000-000000000001','interest')->>'match_id')=:'mid','duplicate decision returns same match');
select pg_temp.denied(format('select public.u_messages(%L)',:'mid'),'chat before interaction');
select pg_temp.invalid(format('select u_progress(%L,%L,%L)',:'mid','scenario','bad option'),'invalid and out-of-order answer');
select pg_temp.assert(public.u_progress(:'mid','skip','')->>'chat'='false','one skip cannot open chat');
select pg_temp.assert(public.u_progress(:'mid','skip','no')->>'skipped'='false','pending skip is retractable');
select pg_temp.denied(format('select public.u_photo_key(%L,%L)','10000000-0000-4000-8000-000000000001',:'mid'),'photo permission before interaction');
select pg_temp.assert(public.u_progress(:'mid','icebreaker','B test answer')->>'their_icebreaker' is null,'blind icebreaker');

set local "request.jwt.claim.sub" = '10000000-0000-4000-8000-000000000001';
select pg_temp.assert(public.u_journey(:'mid')->>'their_icebreaker' is null,'other icebreaker not exposed');
select pg_temp.assert(public.u_progress(:'mid','icebreaker','A test answer')->>'their_icebreaker'='B test answer','both icebreakers revealed');
select public.u_journey(:'mid')->'options'->>0 as answer \gset
select pg_temp.assert(public.u_progress(:'mid','scenario',:'answer')->>'their_answer' is null,'only one scenario answer');

set local "request.jwt.claim.sub" = '10000000-0000-4000-8000-000000000002';
select pg_temp.assert(public.u_journey(:'mid')->>'their_answer' is null,'other scenario not exposed before own');
select pg_temp.assert(public.u_progress(:'mid','scenario',:'answer')->>'their_answer'=:'answer','both scenario answers revealed');
select pg_temp.invalid(format('select u_progress(%L,%L,%L)',:'mid','photo','yes'),'yes requires the current photo version');
select pg_temp.invalid(format('select u_progress(%L,%L,%L,%L)',:'mid','photo','yes',gen_random_uuid()),'stale photo version cannot be approved');
select pg_temp.assert(public.u_progress(:'mid','photo','yes',(public.u_journey(:'mid')->>'own_photo_version')::uuid)->>'photos'='false','single photo consent');
select pg_temp.denied(format('select public.u_photo_key(%L,%L)','10000000-0000-4000-8000-000000000001',:'mid'),'single consent cannot retrieve partner photo');

set local "request.jwt.claim.sub" = '10000000-0000-4000-8000-000000000001';
select pg_temp.assert(public.u_progress(:'mid','photo','yes',(public.u_journey(:'mid')->>'own_photo_version')::uuid)->>'photos'='true','mutual photo consent');
select pg_temp.assert(public.u_photo_key('10000000-0000-4000-8000-000000000002',:'mid') like '10000000-0000-4000-8000-000000000002/%','photo authorized to partner');
select gen_random_uuid() as request_id \gset
select public.u_send(:'mid','A fictional message',:'request_id')->>'id' as sent_id \gset
select pg_temp.assert(public.u_send(:'mid','A fictional message',:'request_id')->>'id'=:'sent_id','retry returns committed message');
select pg_temp.invalid(format('select u_send(%L,%L,%L)',:'mid','Different message',:'request_id'),'request id cannot be reused for different text');
select pg_temp.denied('select client_id from public.messages','message retry ID is private');
select pg_temp.assert((select count(id) from messages where match_id=:'mid')=1,'participant RLS message read');
reset role;
update profile_media set version=gen_random_uuid() where user_id='10000000-0000-4000-8000-000000000002';
set local role authenticated;
select pg_temp.assert(public.u_journey(:'mid')->>'photos'='false','replacement hides both shares');
select pg_temp.denied(format('select public.u_photo_key(%L,%L)','10000000-0000-4000-8000-000000000002',:'mid'),'changed photo cannot inherit permission');
select pg_temp.assert(public.u_progress(:'mid','photo','no')->>'photos'='false','photo permission withdrawal');
select public.u_report('10000000-0000-4000-8000-000000000002','Spam','Test report');

set local "request.jwt.claim.sub" = '10000000-0000-4000-8000-000000000003';
select pg_temp.assert((select count(id) from messages where match_id=:'mid')=0,'nonparticipant RLS message exclusion');
select pg_temp.denied(format('select public.u_messages(%L)',:'mid'),'nonparticipant RPC exclusion');
select pg_temp.denied(format('select public.u_journey(%L)',:'mid'),'nonparticipant journey exclusion');
set local "request.jwt.claim.sub" = '10000000-0000-4000-8000-000000000004';
select pg_temp.assert((select count(id) from messages where match_id=:'mid')=0,'same-cohort stranger cannot read rows');
select pg_temp.denied(format('select public.u_send(%L,%L)',:'mid','stranger'), 'same-cohort stranger cannot send');

set local "request.jwt.claim.sub" = '10000000-0000-4000-8000-000000000001';
select public.u_block('10000000-0000-4000-8000-000000000002',true);
select pg_temp.denied(format('select public.u_send(%L,%L)',:'mid','Blocked test'), 'block stops messaging');
select pg_temp.assert((select count(id) from messages where match_id=:'mid')=0,'block hides message history');
select pg_temp.assert((public.u_connections()->'matches'->0->>'name')='Previous connection'
  and (public.u_connections()->'matches'->0->>'other_id') is null,'closed history hides current identity');
reset role;
update profiles set name='Renamed after block' where id='10000000-0000-4000-8000-000000000002';
set local role authenticated;
select pg_temp.assert((public.u_blocks()->0->>'name')='DB fixture','block list preserves the name shown at the time of block');
select public.u_block('10000000-0000-4000-8000-000000000002',false);
select pg_temp.denied(format('select public.u_messages(%L)',:'mid'),'unblock never reopens a closed match');
reset role;
select pg_temp.assert((select count(*) from recommendation_actions
  where (viewer,candidate) in (('10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002'),
  ('10000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001')) and decision='interest' and revoked_at is null)=0,'block cancels both outgoing interests');
set local role service_role;
select public.u_prepare_delete('10000000-0000-4000-8000-000000000001');
set local role authenticated;
select pg_temp.assert(public.u_me()->>'deleting'='true','deletion marks account closed');
select pg_temp.denied('select public.u_discover()','closed account cannot discover');

set local "request.jwt.claim.sub" = '10000000-0000-4000-8000-000000000002';
select pg_temp.denied($q$select public.u_report('10000000-0000-4000-8000-000000000001','Spam','Late report')$q$,'deleting subject cannot acquire new evidence records');
reset role;
select pg_temp.assert((select notes='' and evidence is null from reports where reporter='10000000-0000-4000-8000-000000000001'),'deletion redacts report content');
select pg_temp.assert((select count(*) from matches where (low_id,high_id)=('10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002'))=1,'unique pair persisted');
rollback;
\echo Database assertions passed.
