-- After access-v2.sql. Profile IDs only, no email addresses or Auth IDs.
begin;
create or replace function public.dt_team_roster(space uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare me uuid:=auth.uid();
begin
 if me is null or space is null or (me<>space and not exists(
  select from dt_private.members where workspace=space and account=me
 )) then raise exception 'DT_DENIED'; end if;
 return jsonb_build_object(
  'profiles',coalesce((select jsonb_agg(profile) from dt_private.members where workspace=space),'[]'::jsonb),
  'managed',exists(select from dt_private.access_policy where workspace=space)
 );
end$$;
revoke all on function public.dt_team_roster(uuid) from public,anon;
grant execute on function public.dt_team_roster(uuid) to authenticated;
notify pgrst,'reload schema';
commit;
