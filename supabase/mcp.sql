-- Run after team.sql. One revocable, expiring read key per account and workspace.
begin;
do $$begin
 if to_regclass('dt_private.access_policy') is not null then
  raise exception 'Access gateway installed. Do not overwrite the guarded dt_mcp_read function.';
 end if;
end$$;
create table if not exists dt_private.mcp_keys (
 account uuid references auth.users(id) on delete cascade,
 workspace uuid references dt_private.heads(owner) on delete cascade,
 digest bytea unique not null,
 expires timestamptz not null,
 primary key(account,workspace)
);
alter table dt_private.mcp_keys enable row level security;
revoke all on dt_private.mcp_keys from public,anon,authenticated;

create or replace function dt_private.drop_member_key() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 delete from dt_private.mcp_keys where account=old.account and workspace=old.workspace;
 return old;
end $$;
revoke all on function dt_private.drop_member_key() from public,anon,authenticated;
drop trigger if exists mcp_member_removed on dt_private.members;
create trigger mcp_member_removed after delete on dt_private.members
 for each row execute function dt_private.drop_member_key();

create or replace function public.dt_mcp_key(space uuid, operation text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 me uuid:=auth.uid();
 secret text;
 deadline timestamptz:=now()+interval '30 days';
begin
 if me is null or space is null then raise exception 'DT_DENIED'; end if;
 if me<>space then
  perform 1 from dt_private.members where workspace=space and account=me for share;
  if not found then raise exception 'DT_DENIED'; end if;
 end if;
 if operation='revoke' then
  delete from dt_private.mcp_keys where account=me and workspace=space;
  return 'true';
 elsif operation='issue' then
  secret:='dt_ro_'||replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
  insert into dt_private.mcp_keys values(me,space,sha256(convert_to(secret,'UTF8')),deadline)
   on conflict(account,workspace) do update set digest=excluded.digest,expires=excluded.expires;
  return jsonb_build_object('token',secret,'expires',deadline);
 end if;
 raise exception 'DT_DENIED';
end $$;
revoke all on function public.dt_mcp_key(uuid,text) from public,anon;
grant execute on function public.dt_mcp_key(uuid,text) to authenticated;

create or replace function public.dt_mcp_read(token text, expected bigint default 0, keys text[] default '{}')
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare h dt_private.heads;
begin
 select z.* into h from dt_private.mcp_keys k join dt_private.heads z on z.owner=k.workspace
 where k.digest=sha256(convert_to(token,'UTF8')) and k.expires>now()
 and (k.account=k.workspace or exists(select 1 from dt_private.members m where m.workspace=k.workspace and m.account=k.account));
 if not found then raise exception 'DT_DENIED'; end if;
 if cardinality(keys)=0 then
  return jsonb_build_object('revision',h.revision,'updated',h.updated_at,'parts',case when expected<>h.revision then h.parts end);
 end if;
 if expected<>h.revision or cardinality(keys)>3 then raise exception 'DT_CHANGED'; end if;
 return (select jsonb_object_agg(p.hash,p.payload) from dt_private.parts p
  where p.owner=h.owner and p.hash=any(keys) and p.hash=any(h.parts));
end $$;
revoke all on function public.dt_mcp_read(text,bigint,text[]) from public;
grant execute on function public.dt_mcp_read(text,bigint,text[]) to anon,authenticated;
notify pgrst,'reload schema';
commit;
