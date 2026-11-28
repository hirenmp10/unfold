-- SECURITY DEFINER functions use public as their first ordinary schema.
revoke create on schema public from public, anon, authenticated;

alter table public.messages add column client_id uuid;
create unique index messages_client_id on public.messages(match_id,sender,client_id) where client_id is not null;

drop function public.u_send(uuid,text);
create function public.u_send(p_match uuid,p_body text,p_client_id uuid default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare me profiles := unfold_private.actor(); m matches; msg messages; used int;
  body text := btrim(p_body,E' \t\r\n');
begin
  if coalesce(length(body),0) not between 1 and 1500 then
    raise exception 'Write a message between 1 and 1,500 characters' using errcode='22023';
  end if;
  m := unfold_private.connection(p_match,me.id);
  perform unfold_private.lock_pair(m.low_id,m.high_id);
  if not public.u_can_read_messages(p_match) then raise exception 'Conversation unavailable' using errcode='42501'; end if;
  if p_client_id is not null then
    select * into msg from messages where match_id=p_match and sender=me.id and client_id=p_client_id;
    if found then
      if msg.body<>body then
        raise exception 'That message identifier was already used for different text' using errcode='22023';
      end if;
      return to_jsonb(msg)-'client_id';
    end if;
  end if;

  insert into message_attempts (user_id,window_start,sent) values(me.id,now(),1)
  on conflict (user_id) do update set
    sent=case when message_attempts.window_start < now()-interval '30 seconds' then 1 else message_attempts.sent+1 end,
    window_start=case when message_attempts.window_start < now()-interval '30 seconds' then now() else message_attempts.window_start end
  returning sent into used;
  if used>8 then raise exception 'Wait before sending another message' using errcode='P0429'; end if;

  insert into messages (match_id,sender,body,client_id) values(p_match,me.id,body,p_client_id) returning * into msg;
  if not exists(select from messages where match_id=p_match and sender=me.id and id<msg.id)
    and exists(select from messages where match_id=p_match and sender<>me.id) then
    perform unfold_private.log_event(me.id,'mutual_conversation',p_match);
  end if;
  return to_jsonb(msg)-'client_id';
end
$$;
revoke all on function public.u_send(uuid,text,uuid) from public, anon, authenticated;
grant execute on function public.u_send(uuid,text,uuid) to authenticated;

-- Realtime SELECT still needs a visible primary key and match_id. The retry
-- identifier is internal and stays out of the member-facing response.
revoke select on public.messages from authenticated;
grant select (id, match_id, sender, body, created_at) on public.messages to authenticated;

create or replace function public.u_messages(p_match uuid,p_before bigint default null) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.u_can_read_messages(p_match) then raise exception 'Conversation unavailable' using errcode='42501'; end if;
  return coalesce((select jsonb_agg(to_jsonb(m) order by m.id) from (
    select id,match_id,sender,body,created_at from messages where match_id=p_match and (p_before is null or id<p_before)
    order by id desc limit 40) m),'[]'::jsonb);
end
$$;
create or replace function public.u_export() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare me profiles := unfold_private.actor();
begin
  return jsonb_build_object(
    'profile',public.u_me(),
    'consents',coalesce((select jsonb_agg(to_jsonb(r)-'user_id' order by r.id) from consent_records r where user_id=me.id),'[]'),
    'actions',coalesce((select jsonb_agg(to_jsonb(a)-'viewer') from recommendation_actions a where viewer=me.id),'[]'),
    'answers',coalesce((select jsonb_agg(to_jsonb(j)-'user_id'-'consented_version') from journey_participants j where user_id=me.id),'[]'),
    'messages',coalesce((select jsonb_agg(to_jsonb(m)-'sender'-'client_id' order by m.id) from messages m where sender=me.id),'[]'),
    'blocks',public.u_blocks(),
    'reports',coalesce((select jsonb_agg(to_jsonb(r)-'reporter'-'evidence'-'is_demo') from reports r where reporter=me.id),'[]')
  );
end
$$;
