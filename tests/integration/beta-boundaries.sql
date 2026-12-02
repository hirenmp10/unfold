\set ON_ERROR_STOP on
begin;
-- Fixture rows are synthetic and the transaction is rolled back.
update unfold_private.beta_state set active=false;
insert into auth.users(id,email,raw_user_meta_data)
select id,id::text||'@example.com','{"birth_date":"1994-05-02","adult":true,"privacy":true}'::jsonb
from unnest(array['15000000-0000-4000-8000-000000000001','15000000-0000-4000-8000-000000000002','15000000-0000-4000-8000-000000000003']::uuid[]) id;
insert into unfold_private.beta_entitlements(user_id)
select id from public.profiles where id::text like '15000000-0000-4000-8000-00000000000%';
update unfold_private.beta_state set active=true;
update public.profiles set name=case right(id::text,1) when '1' then 'Auditor' when '2' then 'Aster' else 'Astor' end,
  gender='Nonbinary',city='Delhi NCR',completed=true,discovery=(right(id::text,1)='1'),notifications=true
where id::text like '15000000-0000-4000-8000-00000000000%';
insert into public.preferences(user_id,looking_for,min_age,max_age,intention,interests,personal_values,lifestyle,communication,availability)
select id,array['Nonbinary'],18,65,'Open to exploring',
  case right(id::text,1) when '1' then array['Reading'] when '2' then array['Fitness'] else array['Films'] end,
  array['Kindness'],2,'Prefer a call',array['Sunday']
from public.profiles where id::text like '15000000-0000-4000-8000-00000000000%';

set local role authenticated;
select set_config('request.jwt.claim.sub','15000000-0000-4000-8000-000000000001',true);
do $$
begin
  if u_discover()<>'[]'::jsonb then raise exception 'Inactive members leaked'; end if;
  if u_beta_discovery('search','Ast')->'cards'<>'[]'::jsonb then raise exception 'Search ignored discoverability'; end if;
end $$;
reset role;
update public.profiles set discovery=true where id::text like '15000000-0000-4000-8000-00000000000%';
set local role authenticated;
do $$
declare a uuid:='15000000-0000-4000-8000-000000000001';
  b uuid:='15000000-0000-4000-8000-000000000002';
  c uuid:='15000000-0000-4000-8000-000000000003';
  result jsonb; match uuid;
begin
  result:=u_discover();
  if jsonb_array_length(result)<>2 then raise exception 'Empty daily set did not backfill'; end if;
  if result->0->>'id' is distinct from b::text then raise exception 'Unexpected weighted baseline order'; end if;
  result:=u_beta_discovery('for-you');
  if result->>'ranking'<>'hybrid-v2' or result->'cards'->0->>'id' is distinct from c::text then
    raise exception 'Expected catalog concept similarity to break a deterministic-score tie';
  end if;
  result:=u_beta_discovery('explore');
  if jsonb_array_length(result->'cards')<>2 then raise exception 'Explore omitted an eligible lower-ranked member'; end if;
  perform u_decide(b,'pass');
  if jsonb_array_length(u_beta_discovery('for-you')->'cards')<>1 then
    raise exception 'A pass should hide the reserved daily pick';
  end if;
  if u_beta_discovery('reconsider')->'cards'->0->>'id' is distinct from b::text then
    raise exception 'Passed card not available to reconsider';
  end if;
  perform u_beta_undo_pass(b);
  perform u_decide(b,'interest');
  perform set_config('request.jwt.claim.sub',b::text,true);
  match:=(u_decide(a,'interest')->>'match_id')::uuid;
  if match is null then raise exception 'Expected reciprocal match'; end if;
  if exists(select from beta_refresh where member<>b) or not exists(select from beta_refresh where member=b) then
    raise exception 'Account-scoped realtime RLS failed';
  end if;
  perform u_progress(match,'skip','');
  perform set_config('request.jwt.claim.sub',a::text,true);
  perform u_progress(match,'skip','');
  perform u_send(match,'A synthetic unread message');
  perform set_config('request.jwt.claim.sub',b::text,true);
  if u_beta_unread()->>'unread'<>'1' or not exists (select from jsonb_array_elements(u_beta_notices()) notice where notice->>'kind'='messages') then
    raise exception 'Unread count or event ordering is incorrect';
  end if;
  perform u_block(a,true);
  if u_beta_unread()->>'unread'<>'0' or u_beta_notices()<>'[]'::jsonb then
    raise exception 'Blocked connection notifications were retained';
  end if;
  perform set_config('request.jwt.claim.sub',a::text,true);
  perform u_block(c,true);
  if u_beta_discovery('search','Ast')->'cards'<>'[]'::jsonb then raise exception 'Search exposed blocked members'; end if;
  for attempt in 1..10 loop perform u_beta_discovery('search','No result'); end loop;
  begin
    perform u_beta_discovery('search','No result');
    raise exception 'Expected search throttle';
  exception when sqlstate 'P0429' then null;
  end;
end $$;
rollback;
