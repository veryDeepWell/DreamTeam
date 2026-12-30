-- After access-v2.sql. Unchanged owner polls do not need the chunk manifest.
begin;
create or replace function public.dt_workspace(action text,expected bigint default 0,keys text[] default '{}',chunks jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); v bigint;
begin
 if me is null then raise exception 'DT_DENIED'; end if;
 perform pg_advisory_xact_lock_shared(hashtextextended(me::text,0));
 select version into v from dt_private.access_policy where workspace=me and guarded;
 if found then
  if action is distinct from 'head' then raise exception 'DT_DENIED'; end if;
  return (select jsonb_build_object('profile','self','revision',revision,'access',v,'updated',updated_at)
   from dt_private.heads where owner=me);
 end if;
 if action='head' and expected>0 and exists(
  select 1 from dt_private.heads where owner=me and revision=expected
 ) then
  return jsonb_build_object('revision',expected);
 end if;
 return dt_private.dt_workspace(action,expected,keys,chunks);
end$$;
commit;
