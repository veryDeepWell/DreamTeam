-- Apply after setup.sql. Existing personal copies and their revision numbers stay intact.
begin;
do $$begin
 if to_regclass('dt_private.access_policy') is not null then
  raise exception 'Access gateway installed. Do not overwrite the guarded dt_team function.';
 end if;
end$$;
create table if not exists dt_private.members (
 workspace uuid not null references auth.users(id) on delete cascade,
 account uuid not null references auth.users(id) on delete cascade,
 profile text not null check (profile ~ '^[A-Za-z0-9_-]{1,100}$' and profile <> 'self'),
 label text not null check (length(label) between 1 and 150),
 primary key(workspace,account), unique(workspace,profile),
 check(workspace<>account)
);
alter table dt_private.members enable row level security;
revoke all on dt_private.members from public, anon, authenticated;
create index if not exists dt_members_account on dt_private.members(account);

-- The app's data format is an opaque workspace. Membership grants whole-workspace editing.
create or replace function public.dt_team(
 action text, space uuid default null, expected bigint default 0,
 keys text[] default '{}', chunks jsonb default '{}', member uuid default null,
 person text default null, title text default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
 me uuid := auth.uid();
 target uuid := coalesce(space,me);
 h dt_private.heads;
 linked text;
begin
 if me is null then raise exception 'DT_DENIED'; end if;
 if action='list' then
  return coalesce((select jsonb_agg(jsonb_build_object('owner',workspace,'profile',profile,'title',label))
   from dt_private.members where account=me),'[]');
 end if;
 if me=target then
  linked:='self';
  if action='members' then
   return coalesce((select jsonb_agg(jsonb_build_object('account',account,'profile',profile))
    from dt_private.members where workspace=target),'[]');
  elsif action='grant' then
   if not exists(select 1 from dt_private.heads where owner=target and revision>0) then raise exception 'DT_EMPTY'; end if;
   insert into dt_private.members(workspace,account,profile,label) values(target,member,person,title);
   return 'true';
  elsif action='revoke' then
   delete from dt_private.members where workspace=target and account=member;
   return 'true';
  end if;
 else
  select profile into linked from dt_private.members where workspace=target and account=me for share;
  if linked is null or action not in ('head','read','put','publish') then raise exception 'DT_DENIED'; end if;
 end if;
 if action='head' then
  select * into h from dt_private.heads where owner=target;
  return jsonb_build_object('revision',coalesce(h.revision,0),'updated',h.updated_at,'profile',linked,
   'parts',case when h.revision=expected then null else h.parts end);
 elsif action='read' then
  return (select coalesce(jsonb_object_agg(p.hash,p.payload),'{}') from dt_private.parts p
   where p.owner=target and p.hash=any(keys)
    and p.hash=any(array(select unnest(z.parts) from dt_private.heads z where z.owner=target)));
 elsif action='put' or action='publish' then
  select * into h from dt_private.heads where owner=target for update;
  if not found or h.revision is distinct from expected then raise exception 'DT_CONFLICT'; end if;
  if action='put' then
   if exists(select from jsonb_each_text(chunks) where key<>encode(sha256(convert_to(value,'UTF8')),'hex'))
    then raise exception 'DT_BAD_HASH'; end if;
   insert into dt_private.parts(owner,hash,payload)
    select target,key,value from jsonb_each_text(chunks) on conflict do nothing;
   return 'true';
  end if;
  if coalesce(cardinality(keys),0) not between 1 and 4096 or exists (
   select 1 from unnest(keys) k where not exists(
    select 1 from dt_private.parts p where p.owner=target and p.hash=k
   )
  ) then raise exception 'DT_INCOMPLETE'; end if;
  update dt_private.heads set revision=revision+1, parts=keys, updated_at=now() where owner=target;
  delete from dt_private.parts where owner=target and not (hash=any(keys));
  return to_jsonb(h.revision+1);
 end if;
 raise exception 'DT_DENIED';
end;
$$;
revoke all on function public.dt_team(text,uuid,bigint,text[],jsonb,uuid,text,text) from public,anon;
grant execute on function public.dt_team(text,uuid,bigint,text[],jsonb,uuid,text,text) to authenticated;
notify pgrst,'reload schema';
commit;
