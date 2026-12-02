-- A city revision contains no account, candidate, preference or action.
create table public.beta_discovery_updates (city text primary key, revision bigint not null default 0);
alter table public.beta_discovery_updates enable row level security;
revoke all on public.beta_discovery_updates from public,anon,authenticated,service_role;
grant select on public.beta_discovery_updates to authenticated;

create function public.u_beta_can_watch_city(p_city text) returns boolean
language sql stable security definer set search_path=public,pg_temp as $$
 select exists(select from profiles p join unfold_private.beta_entitlements e on e.user_id=p.id
   where p.id=auth.uid() and p.city=p_city and p.completed and p.discovery
   and not (p.is_demo or p.moderator or p.suspended or p.deleting))
   and (select active from unfold_private.beta_state);
$$;
revoke all on function public.u_beta_can_watch_city(text) from public,anon,authenticated,service_role;
grant execute on function public.u_beta_can_watch_city(text) to authenticated;
create policy beta_discovery_own_city on public.beta_discovery_updates for select to authenticated
  using (public.u_beta_can_watch_city(city));
alter publication supabase_realtime add table public.beta_discovery_updates;

create function unfold_private.pulse_discovery() returns trigger
language plpgsql security definer set search_path=public,pg_temp as $$
declare cities text[];
begin
  if not (select active from unfold_private.beta_state) then return null; end if;
  if tg_table_name='profiles' then
    if old.is_demo or old.moderator or not (old.completed or new.completed) then return null; end if;
    cities:=array[old.city,new.city];
  else
    select array[p.city] into cities from profiles p where p.id=new.user_id
      and not (p.is_demo or p.moderator or p.suspended or p.deleting) and p.completed and p.discovery;
  end if;
  insert into beta_discovery_updates(city,revision)
    select distinct city,1 from unnest(cities) as affected(city) where city is not null order by city
  on conflict (city) do update set revision=beta_discovery_updates.revision+1;
  return null;
end $$;
revoke all on function unfold_private.pulse_discovery() from public,anon,authenticated,service_role;
create trigger beta_profiles_discovery_signal after update on public.profiles for each row
when ((old.city,old.completed,old.discovery,old.suspended,old.deleting,old.gender,old.name,old.prompt)
 is distinct from (new.city,new.completed,new.discovery,new.suspended,new.deleting,new.gender,new.name,new.prompt))
execute function unfold_private.pulse_discovery();
create trigger beta_preferences_discovery_signal after insert or update on public.preferences
for each row execute function unfold_private.pulse_discovery();
