-- DreamTeam: run once in SQL Editor. Safe to re-run.
begin;
do $$begin
 if to_regclass('dt_private.handoffs') is not null then
  raise exception 'Access v2 is installed. Do not replace the storage gateway.';
 end if;
end$$;
create schema if not exists dt_private;
revoke all on schema dt_private from public, anon;
grant usage on schema dt_private to authenticated;

create table if not exists dt_private.heads (
 owner uuid primary key references auth.users(id) on delete cascade,
 revision bigint not null default 0,
 updated_at timestamptz not null default now(),
 parts text[] not null default '{}'
);
create table if not exists dt_private.parts (
 owner uuid not null references auth.users(id) on delete cascade,
 hash text not null check (hash ~ '^[0-9a-f]{64}$'),
 payload text not null check (octet_length(payload) between 1 and 1048576),
 created_at timestamptz not null default now(),
 primary key (owner,hash)
);

alter table dt_private.heads enable row level security;
alter table dt_private.parts enable row level security;
revoke all on dt_private.heads, dt_private.parts from public, anon, authenticated;
grant select,insert,update on dt_private.heads to authenticated;
grant select,insert,delete on dt_private.parts to authenticated;
drop policy if exists dt_owner on dt_private.heads;
create policy dt_owner on dt_private.heads to authenticated
 using (owner=(select auth.uid())) with check (owner=(select auth.uid()));
drop policy if exists dt_owner on dt_private.parts;
create policy dt_owner on dt_private.parts to authenticated
 using (owner=(select auth.uid())) with check (owner=(select auth.uid()));

create or replace function public.dt_workspace(
 action text, expected bigint default 0, keys text[] default '{}', chunks jsonb default '{}'
) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
 me uuid := auth.uid();
 h dt_private.heads;
begin
 if me is null then raise exception 'Sign in required'; end if;
 if action = 'head' then
  select * into h from dt_private.heads where owner=me;
  return jsonb_build_object('revision',coalesce(h.revision,0),'updated',h.updated_at,'parts',coalesce(h.parts,'{}'));
 end if;
 if action = 'read' then
  return (select coalesce(jsonb_object_agg(hash,payload),'{}') from dt_private.parts where owner=me and hash=any(keys));
 end if;
 if action not in ('put','publish') or action is null then raise exception 'Unknown action'; end if;
 insert into dt_private.heads(owner) values (me) on conflict do nothing;
 select * into h from dt_private.heads where owner=me for update;
 if h.revision is distinct from expected then raise exception 'DT_CONFLICT'; end if;
 if action='put' then
  insert into dt_private.parts(owner,hash,payload)
    select me,key,value from jsonb_each_text(chunks)
    on conflict do nothing;
  return 'true';
 end if;
 if coalesce(cardinality(keys),0) not between 1 and 4096 or exists (
  select 1 from unnest(keys) k where not exists(
   select 1 from dt_private.parts p where p.owner=me and p.hash=k
  )
 ) then raise exception 'DT_INCOMPLETE'; end if;
 update dt_private.heads set revision=revision+1, parts=keys, updated_at=now() where owner=me;
 delete from dt_private.parts where owner=me and not (hash=any(keys));
 return to_jsonb(h.revision+1);
end;
$$;
revoke execute on function public.dt_workspace(text,bigint,text[],jsonb) from public,anon;
grant execute on function public.dt_workspace(text,bigint,text[],jsonb) to authenticated;
notify pgrst, 'reload schema';
commit;
