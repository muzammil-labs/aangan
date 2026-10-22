-- 0036: a whole-society export leaves a trace (next-steps plan, E3).
-- The committee can download everything the society holds in Aangan (the answer to "what if you disappear?"). The
-- audit log is written only by triggers and security-definer functions, so this adds the one that records who
-- downloaded it and when. It refuses anyone who isn't allowed to manage the society or its billing.

create function public.record_society_export(p_society uuid, p_files int) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if (select auth.uid()) is null
     or not (app.has_permission(p_society, 'society.manage') or app.has_permission(p_society, 'billing.manage')) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  insert into public.audit_log (society_id, actor_id, action, entity, entity_id, after)
  values (p_society, (select auth.uid()), 'export', 'society', p_society, jsonb_build_object('files', greatest(0, least(coalesce(p_files, 0), 100))));
end
$$;
revoke execute on function public.record_society_export(uuid, int) from public, anon;
grant execute on function public.record_society_export(uuid, int) to authenticated;
