-- Apply after codex.sql. Existing Codex tickets stay bound to their key.
begin;
create table if not exists dt_private.proposals(
 id uuid primary key default gen_random_uuid(),
 workspace uuid not null references dt_private.heads(owner) on delete cascade,
 project text not null, account uuid not null, epoch bigint not null,
 source text not null default 'person', created timestamptz not null default now(),
 status text not null default 'pending', subject text, patch jsonb, reviewer uuid, decided timestamptz
);
create index if not exists proposals_project on dt_private.proposals(workspace,project,status,created desc);
alter table dt_private.proposals enable row level security;
revoke all on dt_private.proposals from public,anon,authenticated;

create or replace function dt_private.proposal_departure() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 update dt_private.proposals set status='withdrawn',patch=null,reviewer=old.account,decided=now()
  where workspace=old.workspace and account=old.account and status='pending';
 return old;
end$$;
revoke all on function dt_private.proposal_departure() from public,anon,authenticated;
drop trigger if exists proposal_departure on dt_private.members;
create trigger proposal_departure after delete on dt_private.members for each row execute function dt_private.proposal_departure();

create or replace function public.dt_proposals(actor uuid,space uuid,op text,opts jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare pid text:=opts->>'project'; tid uuid:=(opts->>'ticket')::uuid;
 v bigint; rev bigint; outcome text:=opts->>'status'; result jsonb;
 r dt_private.proposals; bot record;
begin
 perform pg_advisory_xact_lock(hashtextextended(space::text,0));
 if actor is null or (actor<>space and not exists(select from dt_private.members where workspace=space and account=actor)) then raise exception 'DT_DENIED'; end if;
 select version into v from dt_private.access_policy where workspace=space;
 if v is null or v is distinct from (opts->>'epoch')::bigint then raise exception 'DT_CONFLICT'; end if;
 if op='list' then
  return coalesce((select jsonb_agg(to_jsonb(t) order by coalesce(decided,created) desc) from (
   select id,account,source,created,status,reviewer,decided,subject from dt_private.proposals
    where workspace=space and project=pid and status=outcome and (account=actor or (opts->>'review')::boolean)
   union all
   select q.id,k.account,'codex',q.created,'pending',null,null,case when q.change->>'kind'='batch' then 'batch:'||(q.change->>'title') else q.change->>'kind' end from dt_private.codex_queue q
    join dt_private.codex_keys k on k.digest=q.credential
    where k.workspace=space and k.project=pid and outcome='pending' and (k.account=actor or (opts->>'review')::boolean)
   order by created desc limit 200
  ) t),'[]');
 end if;
 select revision into rev from dt_private.heads where owner=space;
 if op in ('get-many','decide-many') then
  if jsonb_array_length(opts->'tickets') not between 2 and 50 then raise exception 'DT_DENIED'; end if;
  result:='[]'::jsonb;
  for tid in select jsonb_array_elements_text(opts->'tickets')::uuid loop
   result:=result||jsonb_build_array(public.dt_proposals(actor,space,
    case when op='get-many' then 'get' else 'stage' end,
    (opts-'tickets')||jsonb_build_object('ticket',tid)));
  end loop;
  if op='decide-many' and outcome='accepted' then
   return public.dt_access_gateway(actor,space,'publish',v,rev,array(select jsonb_array_elements_text(opts->'keys')));
  end if;
  return result;
 end if;
 if op='submit' then
  if rev is distinct from (opts->>'revision')::bigint then raise exception 'DT_CONFLICT'; end if;
  if octet_length((opts->'patch')::text)>524288 or (select count(*) from dt_private.proposals where workspace=space and project=pid and account=actor and status='pending')>=30 then raise exception 'DT_LIMIT'; end if;
  insert into dt_private.proposals(workspace,project,account,epoch,patch,subject)
   values(space,pid,actor,v,opts->'patch',left(opts->>'subject',140)) returning id into tid;
  return jsonb_build_object('ticket',tid);
 end if;
 select * into r from dt_private.proposals where id=tid and workspace=space and project=pid and status='pending' for update;
 if not found then
  select q.*,k.account,k.role_id,k.expires into bot from dt_private.codex_queue q join dt_private.codex_keys k on k.digest=q.credential
   where q.id=tid and k.workspace=space and k.project=pid and k.suggest for update;
  if not found then raise exception 'DT_CONFLICT'; end if;
  r.account:=bot.account; r.source:='codex'; r.created:=bot.created; r.epoch:=bot.epoch;
  if bot.expires>now() then r.patch:=jsonb_build_object('role',bot.role_id,'change',bot.change); end if;
 end if;
 if op='get' then return to_jsonb(r); end if;
 if op not in ('decide','stage') or outcome is null or outcome not in ('accepted','rejected','withdrawn') then raise exception 'DT_DENIED'; end if;
 if outcome='withdrawn' and r.account<>actor then raise exception 'DT_DENIED'; end if;
 if outcome='accepted' then
  if r.source='person' and actor=r.account then raise exception 'DT_DENIED'; end if;
  if r.patch is null or r.epoch<>v or rev is distinct from (opts->>'revision')::bigint then raise exception 'DT_CONFLICT'; end if;
  if op='decide' then
   result:=public.dt_access_gateway(actor,space,'publish',v,rev,array(select jsonb_array_elements_text(opts->'keys')));
  end if;
 end if;
 if r.source='codex' then
  delete from dt_private.codex_queue where id=tid;
  insert into dt_private.proposals(id,workspace,project,account,epoch,source,created,status,reviewer,decided,subject)
   values(tid,space,pid,r.account,r.epoch,r.source,r.created,outcome,actor,now(),case when bot.change->>'kind'='batch' then 'batch:'||(bot.change->>'title') else bot.change->>'kind' end);
 else
  update dt_private.proposals set status=outcome,reviewer=actor,decided=now(),patch=null where id=tid;
 end if;
 return coalesce(result,'true'::jsonb);
end$$;
revoke all on function public.dt_proposals(uuid,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.dt_proposals(uuid,uuid,text,jsonb) to service_role;
notify pgrst,'reload schema';
commit;
