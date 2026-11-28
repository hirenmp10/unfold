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

-- Test data is rolled back. Auth trigger and RLS run just as they do for API identities.
insert into auth.users (id,email,raw_user_meta_data,raw_app_meta_data)
values
 ('10000000-0000-4000-8000-000000000001','a-db@example.com','{"birth_date":"1998-04-12","adult":true,"privacy":true}','{}'),
 ('10000000-0000-4000-8000-000000000002','b-db@example.com','{"birth_date":"1997-04-12","adult":true,"privacy":true}','{}'),
 ('10000000-0000-4000-8000-000000000003','c-db@example.com','{"birth_date":"1998-04-12","adult":true,"privacy":true}','{"unfold_demo":true}'),
 ('10000000-0000-4000-8000-000000000004','d-db@example.com','{"birth_date":"1998-04-12","adult":true,"privacy":true}','{}');
do $$ begin
  insert into auth.users (id,email,raw_user_meta_data)
  values(gen_random_uuid(),'child-db@example.com',jsonb_build_object('birth_date',current_date-interval '17 years','adult',true,'privacy',true));
  raise exception 'Underage auth trigger unexpectedly accepted';
exception when check_violation then null; end $$;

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
select pg_temp.denied($q$select public.u_set_media('10000000-0000-4000-8000-000000000001',gen_random_uuid())$q$,'media pointer write');
select pg_temp.assert((public.u_me()->>'id')='10000000-0000-4000-8000-000000000001','owner profile projection');
select pg_temp.assert(jsonb_array_length(public.u_discover())=1,'city and cohort eligibility');
select pg_temp.assert((public.u_discover()->0->>'id')='10000000-0000-4000-8000-000000000002','correct eligible candidate');
select pg_temp.assert((public.u_discover()->0->>'slot')='1','stable recommendation slot');
select pg_temp.assert((public.u_decide('10000000-0000-4000-8000-000000000002','interest')->>'match_id') is null,'one-way interest');

set local "request.jwt.claim.sub" = '10000000-0000-4000-8000-000000000002';
select public.u_decide('10000000-0000-4000-8000-000000000001','interest')->>'match_id' as mid \gset
select pg_temp.assert((public.u_decide('10000000-0000-4000-8000-000000000001','interest')->>'match_id')=:'mid','duplicate decision returns same match');
select pg_temp.denied(format('select public.u_messages(%L)',:'mid'),'chat before interaction');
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
select pg_temp.assert(public.u_progress(:'mid','photo','yes')->>'photos'='false','single photo consent');
select pg_temp.denied(format('select public.u_photo_key(%L,%L)','10000000-0000-4000-8000-000000000001',:'mid'),'single consent cannot retrieve partner photo');

set local "request.jwt.claim.sub" = '10000000-0000-4000-8000-000000000001';
select pg_temp.assert(public.u_progress(:'mid','photo','yes')->>'photos'='true','mutual photo consent');
select pg_temp.assert(public.u_photo_key('10000000-0000-4000-8000-000000000002',:'mid') like '10000000-0000-4000-8000-000000000002/%','photo authorized to partner');
select pg_temp.assert(public.u_send(:'mid','A fictional message')->>'body'='A fictional message','send in open two-member chat');
select pg_temp.assert((select count(*) from messages where match_id=:'mid')=1,'participant RLS message read');
select pg_temp.assert(public.u_progress(:'mid','photo','no')->>'photos'='false','photo permission withdrawal');
select public.u_report('10000000-0000-4000-8000-000000000002','Spam','Test report');

set local "request.jwt.claim.sub" = '10000000-0000-4000-8000-000000000003';
select pg_temp.assert((select count(*) from messages where match_id=:'mid')=0,'nonparticipant RLS message exclusion');
select pg_temp.denied(format('select public.u_messages(%L)',:'mid'),'nonparticipant RPC exclusion');
select pg_temp.denied(format('select public.u_journey(%L)',:'mid'),'nonparticipant journey exclusion');

set local "request.jwt.claim.sub" = '10000000-0000-4000-8000-000000000001';
select public.u_block('10000000-0000-4000-8000-000000000002',true);
select pg_temp.denied(format('select public.u_send(%L,%L)',:'mid','Blocked test'), 'block stops messaging');
select pg_temp.assert((select count(*) from messages where match_id=:'mid')=0,'block hides message history');
select public.u_prepare_delete();
select pg_temp.assert(public.u_me()->>'deleting'='true','deletion marks account closed');
select pg_temp.denied('select public.u_discover()','closed account cannot discover');

reset role;
select pg_temp.assert((select count(*) from matches where (low_id,high_id)=('10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002'))=1,'unique pair persisted');
rollback;
\echo Database assertions passed.
