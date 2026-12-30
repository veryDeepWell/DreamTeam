-- After team.sql. Independent from workspace revisions, exports and MCP.
begin;
create table if not exists dt_private.personal_drafts (
 workspace uuid not null references auth.users(id) on delete cascade,
 account uuid not null references auth.users(id) on delete cascade,
 profile text not null,
 slot text not null check(octet_length(slot) between 2 and 1500),
 revision uuid not null default gen_random_uuid(),
 content jsonb not null check(jsonb_typeof(content)='object'),
 updated timestamptz not null default now(),
 primary key(workspace,account,profile,slot)
);
alter table dt_private.personal_drafts enable row level security;
revoke all on dt_private.personal_drafts from public,anon,authenticated;

create or replace function public.dt_drafts(space uuid,person text,action text,opts jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 me uuid:=auth.uid();
 k text:=opts->>'slot';
 payload jsonb:=nullif(opts->'content','null'::jsonb);
 current_row dt_private.personal_drafts%rowtype;
 result jsonb;
begin
 if me is null or space is null or person is null or not (
  (me=space and person='self') or exists(
   select from dt_private.members m where m.workspace=space and m.account=me and m.profile=person
  )
 ) then raise exception 'DT_DENIED'; end if;

 if action='list' then
  -- Send all version IDs to detect deletions, but only changed bodies.
  select coalesce(jsonb_object_agg(d.slot,
    case when opts->'known'->>d.slot=d.revision::text then jsonb_build_object('revision',d.revision)
    else jsonb_build_object('revision',d.revision,'content',d.content,'updated',d.updated) end),'{}'::jsonb)
   into result from dt_private.personal_drafts d
   where d.workspace=space and d.account=me and d.profile=person;
  return result;
 end if;

 if action is distinct from 'save' or k is null or octet_length(k) not between 2 and 1500
    or not (opts ? 'content' and opts ? 'base') then raise exception 'DT_INVALID'; end if;
 if payload is not null and octet_length(payload::text)>2097152 then raise exception 'DT_DRAFT_SIZE'; end if;
 -- Serialize creation as well as updates. An absent row has a null revision.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(me::text||space::text||k,0));
 select * into current_row from dt_private.personal_drafts d
  where d.workspace=space and d.account=me and d.profile=person and d.slot=k;
 if current_row.content is not distinct from payload then
  return jsonb_build_object('revision',current_row.revision);
 end if;
 if current_row.revision::text is distinct from (opts->>'base') then
  return jsonb_build_object('conflict',true,'revision',current_row.revision,'content',current_row.content);
 end if;
 if payload is null then
  delete from dt_private.personal_drafts d where d.workspace=space and d.account=me and d.profile=person and d.slot=k;
  return jsonb_build_object('revision',null);
 end if;
 insert into dt_private.personal_drafts(workspace,account,profile,slot,content)
 values(space,me,person,k,payload)
 on conflict (workspace,account,profile,slot) do update
 set content=excluded.content,revision=excluded.revision,updated=excluded.updated
 returning * into current_row;
 return jsonb_build_object('revision',current_row.revision);
end$$;
revoke all on function public.dt_drafts(uuid,text,text,jsonb) from public,anon;
grant execute on function public.dt_drafts(uuid,text,text,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
