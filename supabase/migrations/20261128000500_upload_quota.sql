create table public.photo_upload_attempts (
  user_id uuid primary key references public.profiles on delete cascade,
  window_start timestamptz not null,
  uploads int not null
);
alter table public.photo_upload_attempts enable row level security;
revoke all on public.photo_upload_attempts from public, anon, authenticated;

create function public.u_photo_quota() returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare me profiles := unfold_private.actor(); used int;
begin
  if me.moderator then raise exception 'Photos unavailable' using errcode='42501'; end if;
  insert into photo_upload_attempts(user_id,window_start,uploads) values(me.id, now(),1)
  on conflict (user_id) do update set
    uploads=case when photo_upload_attempts.window_start < now()-interval '10 minutes' then 1 else photo_upload_attempts.uploads+1 end,
    window_start=case when photo_upload_attempts.window_start < now()-interval '10 minutes' then now() else photo_upload_attempts.window_start end
  returning uploads into used;
  if used>6 then raise exception 'Wait before uploading another photo' using errcode='P0429'; end if;
end
$$;
revoke all on function public.u_photo_quota() from public, anon, authenticated;
grant execute on function public.u_photo_quota() to authenticated;

create index product_events_match_activity on public.product_events (match_id,event,created_at) where match_id is not null;
create index messages_recent_activity on public.messages (created_at desc,match_id,sender);
