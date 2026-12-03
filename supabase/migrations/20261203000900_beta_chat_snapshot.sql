-- Reconcile transient typing state and the latest messages in the same request.
create function public.u_beta_chat_snapshot(p_match uuid) returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,pg_temp as $$
declare
  member public.profiles := unfold_private.beta_actor(false);
  history jsonb := public.u_messages(p_match);
  remaining integer;
begin
  select greatest(0, floor(extract(epoch from (t.pulse_at + interval '7 seconds' - statement_timestamp())) * 1000)::integer)
  into remaining
  from public.beta_typing t
  where t.match_id=p_match and t.user_id<>member.id
    and t.pulse_at>statement_timestamp()-interval '7 seconds'
    and not exists (
      select from public.messages msg
      where msg.match_id=t.match_id and msg.sender=t.user_id and msg.created_at>=t.pulse_at
    );
  return jsonb_build_object('messages',history,'typing_ms',coalesce(remaining,0));
end $$;
revoke all on function public.u_beta_chat_snapshot(uuid) from public,anon,authenticated,service_role;
grant execute on function public.u_beta_chat_snapshot(uuid) to authenticated;
