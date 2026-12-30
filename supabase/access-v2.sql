-- Second access migration. Apply once after access.sql, before publishing the new client.
begin;
create table if not exists dt_private.handoffs(
 workspace uuid references auth.users(id) on delete cascade, project text,
 ticket uuid unique not null default gen_random_uuid(), sender uuid not null, recipient uuid not null,
 epoch bigint not null, expires timestamptz not null default now()+interval '24 hours',
 primary key(workspace,project)
);
alter table dt_private.handoffs enable row level security;
revoke all on dt_private.handoffs from public,anon,authenticated;
alter table dt_private.access_policy add column if not exists guarded boolean not null default false;
create or replace function dt_private.protect_owner() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if exists(select from dt_private.access_policy a,jsonb_array_elements(a.rules) p where a.workspace=old.workspace and p->>'ownerId'=old.account::text)
 then raise exception 'DT_OWNER'; end if;
 delete from dt_private.handoffs where workspace=old.workspace and (sender=old.account or recipient=old.account);
 return old;
end$$;
revoke all on function dt_private.protect_owner() from public,anon,authenticated;
drop trigger if exists protect_project_owner on dt_private.members;
create trigger protect_project_owner before delete on dt_private.members for each row execute function dt_private.protect_owner();

-- Log offer and membership changes without recording credentials or invitation tickets.
create table if not exists dt_private.access_events(
 workspace uuid not null references auth.users(id) on delete cascade, seq bigint generated always as identity,
 actor uuid, at timestamptz not null default now(), entity text not null, action text not null,
 before_value jsonb, after_value jsonb, epoch bigint not null
);
alter table dt_private.access_events enable row level security;
revoke all on dt_private.access_events from public,anon,authenticated;
create or replace function dt_private.record_access_event() returns trigger
language plpgsql security definer set search_path='' as $$
declare w uuid:=coalesce(new.workspace,old.workspace);
begin
 insert into dt_private.access_events(workspace,actor,entity,action,before_value,after_value,epoch)
 values(w,auth.uid(),tg_table_name,tg_op,to_jsonb(old)-'ticket'-'id',to_jsonb(new)-'ticket'-'id',
  coalesce((select version from dt_private.access_policy where workspace=w),0));
 return null;
end$$;
revoke all on function dt_private.record_access_event() from public,anon,authenticated;
drop trigger if exists dt_member_audit on dt_private.members;
create trigger dt_member_audit after insert or update or delete on dt_private.members for each row execute function dt_private.record_access_event();
drop trigger if exists dt_invite_audit on dt_private.invites;
create trigger dt_invite_audit after insert or update or delete on dt_private.invites for each row execute function dt_private.record_access_event();
drop trigger if exists dt_transfer_audit on dt_private.handoffs;
create trigger dt_transfer_audit after insert or update or delete on dt_private.handoffs for each row execute function dt_private.record_access_event();

-- Raw storage is never callable by a client after the first handoff.
revoke all on dt_private.heads,dt_private.parts from authenticated,anon,public;
do $$begin
 if to_regprocedure('dt_private.dt_workspace(text,bigint,text[],jsonb)') is null then
  alter function public.dt_workspace(text,bigint,text[],jsonb) set schema dt_private;
 end if;
end$$;
revoke all on function dt_private.dt_workspace(text,bigint,text[],jsonb) from public,anon,authenticated;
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
revoke all on function public.dt_workspace(text,bigint,text[],jsonb) from public,anon;
grant execute on function public.dt_workspace(text,bigint,text[],jsonb) to authenticated;
create or replace function public.dt_access_token(token text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 select jsonb_build_object('space',k.workspace,'actor',k.account,'version',p.version,'revision',h.revision)
 into result from dt_private.mcp_keys k join dt_private.access_policy p on p.workspace=k.workspace
 join dt_private.heads h on h.owner=k.workspace
 where k.digest=sha256(convert_to(token,'UTF8')) and k.expires>now() and
 ((k.account=k.workspace and p.guarded) or exists(select from dt_private.members m where m.workspace=k.workspace and m.account=k.account));
 if result is null then raise exception 'DT_DENIED'; end if;
 return result;
end$$;
revoke all on function public.dt_access_token(text) from public,anon,authenticated;
grant execute on function public.dt_access_token(text) to service_role;
create or replace function public.dt_team(
 action text, space uuid default null, expected bigint default 0,
 keys text[] default '{}', chunks jsonb default '{}', member uuid default null,
 person text default null, title text default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); v bigint; linked text;
begin
 if me is null then raise exception 'DT_DENIED'; end if;
 if coalesce(space,me)=me and action in ('head','read','put','publish') then
  return public.dt_workspace(action,expected,keys,chunks);
 end if;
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
  where k.digest=sha256(convert_to(token,'UTF8')) and (k.account<>k.workspace or p.guarded)) then raise exception 'DT_DENIED'; end if;
 return dt_private.dt_mcp_read(token,expected,keys);
end$$;
revoke all on function public.dt_mcp_read(text,bigint,text[]) from public;
grant execute on function public.dt_mcp_read(text,bigint,text[]) to anon,authenticated;

-- Only the gateway can read unfiltered chunks for a managed member.
create or replace function public.dt_access_gateway(
 actor uuid, space uuid, action text, epoch bigint default 0, expected bigint default 0,
 keys text[] default '{}', chunks jsonb default '{}', policy jsonb default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare p dt_private.access_policy; t dt_private.handoffs; current_owner uuid; linked text; v bigint;
begin
 if actor is null or space is null then raise exception 'DT_DENIED'; end if;
 if action in ('save','offer','accept','cancel') then perform pg_advisory_xact_lock(hashtextextended(space::text,0));
 else perform pg_advisory_xact_lock_shared(hashtextextended(space::text,0)); end if;
 select * into p from dt_private.access_policy where workspace=space;
 v:=coalesce(p.version,0);
 if actor=space then linked:='self';
 else
  select profile into linked from dt_private.members where workspace=space and account=actor for share;
  if linked is null or v=0 then raise exception 'DT_DENIED'; end if;
 end if;
 if action='context' then
  return jsonb_build_object('version',v,'policy',p.rules,'guarded',p.guarded,'offers',(select coalesce(jsonb_agg(to_jsonb(o)),'[]') from dt_private.handoffs o where o.workspace=space and actor in (o.sender,o.recipient) and o.epoch=v and o.expires>now()),'profile',linked,'accounts',
   (select coalesce(jsonb_object_agg(account::text,profile),'{}') from dt_private.members where workspace=space));
 end if;
 if v<>epoch then raise exception 'DT_CONFLICT'; end if;
 perform set_config('request.jwt.claim.sub',actor::text,true);
 if action='audit' then
  return coalesce((select jsonb_agg(row_data) from (
   select jsonb_build_object('actor',l.actor,'at',l.saved_at,'version',l.version,'before',a.entry,'after',b.entry) row_data
    from dt_private.access_log l
    left join dt_private.access_log prev on prev.workspace=l.workspace and prev.version=l.version-1
    left join lateral (select r entry from jsonb_array_elements(prev.rules) r where r->>'id'=policy->>'project') a on true
    left join lateral (select r entry from jsonb_array_elements(l.rules) r where r->>'id'=policy->>'project') b on true
    where l.workspace=space and a.entry is distinct from b.entry order by l.version desc limit 12
  ) entries),'[]');
 end if;
 if action='save' and (
   exists(select from jsonb_array_elements(policy) r where
    coalesce(r->>'ownerId',space::text)<>coalesce((select o->>'ownerId' from jsonb_array_elements(p.rules) o where o->>'id'=r->>'id'),space::text)
    or coalesce(r->>'createdBy',space::text)<>space::text)
   or exists(select from jsonb_array_elements(p.rules) o where o->>'ownerId'<>space::text
    and not exists(select from jsonb_array_elements(policy) r where r->>'id'=o->>'id'))
 ) then raise exception 'DT_OWNER'; end if;
 if action in ('offer','cancel','accept') then
  select coalesce((r->>'ownerId')::uuid,space) into current_owner from jsonb_array_elements(p.rules) r where r->>'id'=policy->>'project';
  if current_owner is null then raise exception 'DT_DENIED'; end if;
  if action='offer' then
   if current_owner<>actor or actor=(policy->>'recipient')::uuid or
    (space<>(policy->>'recipient')::uuid and not exists(select from dt_private.members where workspace=space and account=(policy->>'recipient')::uuid))
   then raise exception 'DT_DENIED'; end if;
   delete from dt_private.handoffs where workspace=space and project=policy->>'project';
   insert into dt_private.handoffs(workspace,project,sender,recipient,epoch)
     values(space,policy->>'project',actor,(policy->>'recipient')::uuid,v);
   return 'true';
  end if;
  delete from dt_private.handoffs where workspace=space and project=policy->>'project' and ticket=(policy->>'ticket')::uuid
   and sender=current_owner and dt_private.handoffs.epoch=v and expires>now() and actor in (recipient,sender) returning * into t;
  if not found then raise exception 'DT_DENIED'; end if;
  if action='cancel' then return 'true'; end if;
  if actor<>t.recipient then raise exception 'DT_DENIED'; end if;
  select jsonb_agg(case when r->>'id'=t.project then
   r || jsonb_build_object('ownerId',actor,'createdBy',coalesce(r->>'createdBy',space::text),
    'people',coalesce((select jsonb_agg(m) from jsonb_array_elements(r->'people') m where m->>'id'<>actor::text),'[]'))
   else r end) into policy from jsonb_array_elements(p.rules) r;
  update dt_private.access_policy set guarded=true where workspace=space;
  action:='save';
 end if;
 if action='save' then
  -- The service-only gateway validates delegated edits against this exact epoch.
  if policy is null or octet_length(policy::text)>524288 then raise exception 'DT_DENIED'; end if;
  insert into dt_private.access_policy(workspace,version,rules) values(space,v+1,policy)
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
