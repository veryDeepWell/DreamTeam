-- Apply AFTER team.sql, invites.sql and mcp.sql. Activation is per workspace.
begin;
do $$begin
 if to_regclass('dt_private.handoffs') is not null then
  raise exception 'Access v2 is installed. Use access-v2.sql instead.';
 end if;
end$$;
create table if not exists dt_private.access_policy(
 workspace uuid primary key references auth.users(id) on delete cascade,
 version bigint not null default 1, rules jsonb not null
);
create table if not exists dt_private.access_log(
 workspace uuid references auth.users(id) on delete cascade,
 version bigint, actor uuid not null, saved_at timestamptz not null default now(),
 rules jsonb not null, primary key(workspace,version)
);
alter table dt_private.access_policy enable row level security;
alter table dt_private.access_log enable row level security;
revoke all on dt_private.access_policy,dt_private.access_log from public,anon,authenticated;

-- Rejoining must not silently recover old role assignments.
create or replace function dt_private.forget_access() returns trigger
language plpgsql security definer set search_path='' as $$
declare updated dt_private.access_policy;
begin
 update dt_private.access_policy a set version=version+1,rules=coalesce((
  select jsonb_agg(jsonb_set(project,'{people}',coalesce((
    select jsonb_agg(m) from jsonb_array_elements(project->'people') m where m->>'id'<>old.account::text
  ),'[]'))) from jsonb_array_elements(a.rules) project
 ),'[]') where workspace=old.workspace returning * into updated;
 if found then
  insert into dt_private.access_log(workspace,version,actor,rules) values(old.workspace,updated.version,old.workspace,updated.rules);
 end if;
 return old;
end $$;
revoke all on function dt_private.forget_access() from public,anon,authenticated;
drop trigger if exists dt_member_removed on dt_private.members;
create trigger dt_member_removed after delete on dt_private.members for each row execute function dt_private.forget_access();

-- Keep the original data functions private. Reapplying access.sql restores the gates.
do $$begin
 if to_regprocedure('dt_private.dt_team(text,uuid,bigint,text[],jsonb,uuid,text,text)') is null then
  alter function public.dt_team(text,uuid,bigint,text[],jsonb,uuid,text,text) set schema dt_private;
 end if;
 if to_regprocedure('dt_private.dt_mcp_read(text,bigint,text[])') is null then
  alter function public.dt_mcp_read(text,bigint,text[]) set schema dt_private;
 end if;
end$$;
revoke all on function dt_private.dt_team(text,uuid,bigint,text[],jsonb,uuid,text,text) from public,anon,authenticated;
revoke all on function dt_private.dt_mcp_read(text,bigint,text[]) from public,anon,authenticated;

create or replace function public.dt_team(
 action text, space uuid default null, expected bigint default 0,
 keys text[] default '{}', chunks jsonb default '{}', member uuid default null,
 person text default null, title text default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); v bigint; linked text;
begin
 if me is null then raise exception 'DT_DENIED'; end if;
 if space is not null and space<>me then
  perform pg_advisory_xact_lock_shared(hashtextextended(space::text,0));
  select version into v from dt_private.access_policy where workspace=space;
  if found then
   select profile into linked from dt_private.members where workspace=space and account=me;
   if linked is null or action is distinct from 'head' then raise exception 'DT_DENIED'; end if;
   return (select jsonb_build_object('profile',linked,'revision',revision,'access',v,'updated',updated_at)
    from dt_private.heads where owner=space);
  end if;
 end if;
 return dt_private.dt_team(action,space,expected,keys,chunks,member,person,title);
end$$;
revoke all on function public.dt_team(text,uuid,bigint,text[],jsonb,uuid,text,text) from public,anon;
grant execute on function public.dt_team(text,uuid,bigint,text[],jsonb,uuid,text,text) to authenticated;

create or replace function public.dt_mcp_read(token text, expected bigint default 0, keys text[] default '{}')
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if exists(select from dt_private.mcp_keys k join dt_private.access_policy p on p.workspace=k.workspace
  where k.digest=sha256(convert_to(token,'UTF8')) and k.account<>k.workspace) then raise exception 'DT_DENIED'; end if;
 return dt_private.dt_mcp_read(token,expected,keys);
end$$;
revoke all on function public.dt_mcp_read(text,bigint,text[]) from public;
grant execute on function public.dt_mcp_read(text,bigint,text[]) to anon,authenticated;

-- Only the gateway can read unfiltered chunks for a managed member.
create or replace function public.dt_access_gateway(
 actor uuid, space uuid, action text, epoch bigint default 0, expected bigint default 0,
 keys text[] default '{}', chunks jsonb default '{}', policy jsonb default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare p dt_private.access_policy; linked text; v bigint;
begin
 if actor is null or space is null then raise exception 'DT_DENIED'; end if;
 if action='save' then perform pg_advisory_xact_lock(hashtextextended(space::text,0));
 else perform pg_advisory_xact_lock_shared(hashtextextended(space::text,0)); end if;
 select * into p from dt_private.access_policy where workspace=space;
 v:=coalesce(p.version,0);
 if actor=space then linked:='self';
 else
  select profile into linked from dt_private.members where workspace=space and account=actor for share;
  if linked is null or v=0 then raise exception 'DT_DENIED'; end if;
 end if;
 if action='context' then
  return jsonb_build_object('version',v,'policy',p.rules,'profile',linked,'accounts',
   (select coalesce(jsonb_object_agg(account::text,profile),'{}') from dt_private.members where workspace=space));
 end if;
 if v<>epoch then raise exception 'DT_CONFLICT'; end if;
 if action='save' then
  -- The service-only gateway validates delegated edits against this exact epoch.
  if policy is null or octet_length(policy::text)>524288 then raise exception 'DT_DENIED'; end if;
  insert into dt_private.access_policy values(space,v+1,policy)
    on conflict(workspace) do update set version=v+1,rules=excluded.rules;
  insert into dt_private.access_log(workspace,version,actor,rules) values(space,v+1,actor,policy);
  return to_jsonb(v+1);
 end if;
 if v=0 or action not in ('head','read','put','publish') or action is null then raise exception 'DT_DENIED'; end if;
 perform set_config('request.jwt.claim.sub',actor::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',actor)::text,true);
 return dt_private.dt_team(action,space,expected,keys,chunks);
end$$;
revoke all on function public.dt_access_gateway(uuid,uuid,text,bigint,bigint,text[],jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.dt_access_gateway(uuid,uuid,text,bigint,bigint,text[],jsonb,jsonb) to service_role;
notify pgrst,'reload schema';
commit;
