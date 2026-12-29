-- After access-v2.sql. Only the authenticated Edge gateway can call this RPC.
begin;
create table if not exists dt_private.codex_keys(
 workspace uuid references dt_private.heads(owner) on delete cascade,
 account uuid references auth.users(id) on delete cascade,
 project text not null, role_id text not null, suggest boolean not null,
 digest bytea unique not null, expires timestamptz not null,
 primary key(workspace,account,project)
);
create table if not exists dt_private.codex_queue(
 id uuid primary key default gen_random_uuid(),
 credential bytea references dt_private.codex_keys(digest) on delete cascade not null,
 epoch bigint not null, revision bigint not null, change jsonb not null,
 created timestamptz not null default now()
);
alter table dt_private.codex_keys enable row level security;
alter table dt_private.codex_queue enable row level security;
revoke all on dt_private.codex_keys,dt_private.codex_queue from public,anon,authenticated;
create or replace function dt_private.codex_departure() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 delete from dt_private.codex_keys where workspace=old.workspace and account=old.account;
 return old;
end$$;
revoke all on function dt_private.codex_departure() from public,anon,authenticated;
drop trigger if exists codex_departure on dt_private.members;
create trigger codex_departure after delete on dt_private.members for each row execute function dt_private.codex_departure();

create or replace function public.dt_codex(actor uuid,space uuid,op text,opts jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare k dt_private.codex_keys; q dt_private.codex_queue; v bigint; rev bigint; result jsonb;
 secret text; pid text:=opts->>'project'; deadline timestamptz:=now()+interval '30 days';
begin
 if op='lookup' then
  select * into k from dt_private.codex_keys where digest=sha256(convert_to(opts->>'token','UTF8')) and expires>now();
  if not found then raise exception 'DT_DENIED'; end if;
  actor:=k.account; space:=k.workspace; pid:=k.project;
 end if;
 if actor is null or space is null then raise exception 'DT_DENIED'; end if;
 perform pg_advisory_xact_lock(hashtextextended(space::text,0));
 if actor<>space then
  perform from dt_private.members where workspace=space and account=actor for share;
  if not found then raise exception 'DT_DENIED'; end if;
 end if;
 select version into v from dt_private.access_policy where workspace=space;
 select revision into rev from dt_private.heads where owner=space;
 if op='list' then
  return jsonb_build_object('legacy',exists(select from dt_private.mcp_keys where account=actor and workspace=space and expires>now()),
   'connections',coalesce((select jsonb_agg(jsonb_build_object('project',project,'role',role_id,'suggest',suggest,'expires',expires))
   from dt_private.codex_keys where account=actor and workspace=space),'[]'));
 end if;
 if op in ('revoke','issue') then
  delete from dt_private.codex_keys where workspace=space and account=actor and project=pid;
  if op='revoke' then return 'true'; end if;
  if v is null or v is distinct from (opts->>'epoch')::bigint then raise exception 'DT_CONFLICT'; end if;
  secret:='dt_pr_'||replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
  insert into dt_private.codex_keys values(space,actor,pid,opts->>'role',(opts->>'suggest')::boolean,sha256(convert_to(secret,'UTF8')),deadline);
  return jsonb_build_object('token',secret,'expires',deadline);
 end if;
 select * into k from dt_private.codex_keys where workspace=space and account=actor and project=pid and expires>now() for update;
 if not found or v is null then raise exception 'DT_DENIED'; end if;
 if op in ('lookup','propose') and k.digest is distinct from sha256(convert_to(opts->>'token','UTF8')) then raise exception 'DT_DENIED'; end if;
 if op='lookup' then
  return jsonb_build_object('space',space,'actor',actor,'version',v,'revision',rev,'project',pid,'role',k.role_id,'suggest',k.suggest);
 end if;
 if not k.suggest then raise exception 'DT_DENIED'; end if;
 if op='reject' then
  delete from dt_private.codex_queue where credential=k.digest and id=(opts->>'ticket')::uuid;
  return to_jsonb(found);
 end if;
 if v is distinct from (opts->>'epoch')::bigint or k.role_id is distinct from opts->>'role' then raise exception 'DT_CONFLICT'; end if;
 if op='queue' then
  return coalesce((select jsonb_agg(jsonb_build_object('id',id,'created',created,'epoch',epoch,'revision',revision,
   'change',case when epoch=v then change end) order by created desc) from dt_private.codex_queue where credential=k.digest),'[]');
 end if;
 if rev is distinct from (opts->>'revision')::bigint then raise exception 'DT_CONFLICT'; end if;
 if op='propose' then
  if (select count(*) from dt_private.codex_queue where credential=k.digest)>=50 or octet_length((opts->'change')::text)>100000 then raise exception 'DT_LIMIT'; end if;
  insert into dt_private.codex_queue(credential,epoch,revision,change) values(k.digest,v,rev,opts->'change') returning id into q.id;
  return jsonb_build_object('ticket',q.id,'status','pending');
 end if;
 if op='approve' then
  select * into q from dt_private.codex_queue where credential=k.digest and id=(opts->>'ticket')::uuid for update;
  if not found or q.epoch<>v or q.change is distinct from opts->'change' then raise exception 'DT_CONFLICT'; end if;
  result:=public.dt_access_gateway(actor,space,'publish',v,rev,array(select jsonb_array_elements_text(opts->'keys')));
  delete from dt_private.codex_queue where id=q.id;
  return result;
 end if;
 raise exception 'DT_DENIED';
end$$;
revoke all on function public.dt_codex(uuid,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.dt_codex(uuid,uuid,text,jsonb) to service_role;
notify pgrst,'reload schema';
commit;
