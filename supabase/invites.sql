-- Apply after team.sql. Invitations appear in-app, no email is sent.
begin;
create table if not exists dt_private.invites(
 id uuid primary key default gen_random_uuid(),
 workspace uuid not null references dt_private.heads(owner) on delete cascade,
 email text not null,
 profile text not null,
 label text not null,
 expires timestamptz not null default now()+interval '7 days',
 unique(workspace,email),unique(workspace,profile)
);
alter table dt_private.invites enable row level security;
revoke all on dt_private.invites from public,anon,authenticated;
create index if not exists invites_email on dt_private.invites(email);
create or replace function public.dt_invites(action text, ticket uuid default null, address text default '', person text default '', title text default '')
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 me uuid:=auth.uid();
 mailbox text;
 target text:=lower(btrim(address));
 invitation dt_private.invites;
begin
 if me is null then raise exception 'DT_DENIED'; end if;
 select lower(email) into mailbox from auth.users where id=me and email_confirmed_at is not null;
 if action='inbox' then
  return coalesce((select jsonb_agg(jsonb_build_object('id',i.id,'title',i.label,'from',u.email))
   from dt_private.invites i join auth.users u on u.id=i.workspace
   where i.email=mailbox and i.expires>now()),'[]');
 elsif action='sent' then
  return coalesce((select jsonb_agg(jsonb_build_object('id',id,'email',email,'profile',profile,'expires',expires))
   from dt_private.invites where workspace=me and expires>now()),'[]');
 elsif action='invite' then
  if mailbox is null or target=mailbox or length(target)>254 or target !~ '^[^@[:space:]]+@[^@[:space:]]+$'
    or person !~ '^[A-Za-z0-9_-]{1,100}$' or person='self' or length(title) not between 1 and 150
    or exists(select 1 from dt_private.members m join auth.users u on u.id=m.account
      where m.workspace=me and (m.profile=person or lower(u.email)=target)) then raise exception 'DT_INVALID'; end if;
  delete from dt_private.invites where workspace=me and expires<=now();
  insert into dt_private.invites(workspace,email,profile,label) values(me,target,person,title);
 elsif action='cancel' then
  delete from dt_private.invites where workspace=me and id=ticket;
  if not found then raise exception 'DT_DENIED'; end if;
 elsif action in ('accept','decline') then
  delete from dt_private.invites where email=mailbox and id=ticket and expires>now() returning * into invitation;
  if not found then raise exception 'DT_DENIED'; end if;
  if action='accept' then
   insert into dt_private.members(workspace,account,profile,label)
    values(invitation.workspace,me,invitation.profile,invitation.label);
   return jsonb_build_object('owner',invitation.workspace,'profile',invitation.profile);
  end if;
 else raise exception 'DT_DENIED';
 end if;
 return 'true';
end $$;
revoke all on function public.dt_invites(text,uuid,text,text,text) from public,anon;
grant execute on function public.dt_invites(text,uuid,text,text,text) to authenticated;
notify pgrst,'reload schema';
commit;
