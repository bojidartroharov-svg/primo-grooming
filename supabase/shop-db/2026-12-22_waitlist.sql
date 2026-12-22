-- Primo — waitlist: a client asks to be called if a slot frees up on a fully booked day.
-- Safe to run again.

create table if not exists public.waitlist (
  id            uuid primary key default gen_random_uuid(),
  tenant_id     uuid not null references public.tenants(id) on delete cascade,
  staff_id      uuid references public.staff(id) on delete set null,      -- null = any specialist
  service_id    uuid references public.services(id) on delete set null,
  wanted_date   date not null,
  client_name   text not null check (char_length(client_name) between 2 and 60),
  client_phone  text not null check (client_phone ~ '^0[0-9]{8,9}$'),
  status        text not null default 'waiting' check (status in ('waiting', 'contacted', 'booked', 'removed')),
  created_at    timestamptz not null default now(),
  contacted_at  timestamptz,
  unique (tenant_id, wanted_date, client_phone)
);
create index if not exists waitlist_tenant_date_idx on public.waitlist (tenant_id, wanted_date) where status in ('waiting', 'contacted');
create index if not exists waitlist_staff_idx on public.waitlist (staff_id);
create index if not exists waitlist_service_idx on public.waitlist (service_id);

alter table public.waitlist enable row level security;

-- The owner sees and manages the whole salon's list; a specialist sees entries for them or "anyone".
drop policy if exists "team reads waitlist" on public.waitlist;
create policy "team reads waitlist" on public.waitlist for select to authenticated
  using (exists (select 1 from public.tenants t where t.id = waitlist.tenant_id and t.owner_id = (select auth.uid()))
      or exists (select 1 from public.staff s where s.tenant_id = waitlist.tenant_id and s.user_id = (select auth.uid())
                 and (waitlist.staff_id is null or waitlist.staff_id = s.id)));
drop policy if exists "team updates waitlist" on public.waitlist;
create policy "team updates waitlist" on public.waitlist for update to authenticated
  using (exists (select 1 from public.tenants t where t.id = waitlist.tenant_id and t.owner_id = (select auth.uid()))
      or exists (select 1 from public.staff s where s.tenant_id = waitlist.tenant_id and s.user_id = (select auth.uid())
                 and (waitlist.staff_id is null or waitlist.staff_id = s.id)));

-- Anyone (no account needed) can join; the function checks everything and never exposes the list.
create or replace function public.join_waitlist(p_tenant uuid, p_staff uuid, p_service uuid, p_date date, p_name text, p_phone text)
returns int language plpgsql security definer set search_path = public as $$
declare
  today date := (now() at time zone 'Europe/Sofia')::date;
  pos int;
begin
  if not exists (select 1 from tenants where id = p_tenant and status = 'approved') then raise exception 'not_found'; end if;
  if p_date < today or p_date > today + 60 then raise exception 'bad_date'; end if;
  if p_phone !~ '^0[0-9]{8,9}$' then raise exception 'bad_phone'; end if;
  if char_length(trim(p_name)) < 2 then raise exception 'bad_name'; end if;
  if p_staff is not null and not exists (select 1 from staff where id = p_staff and tenant_id = p_tenant) then raise exception 'not_found'; end if;
  if p_service is not null and not exists (select 1 from services where id = p_service and tenant_id = p_tenant) then raise exception 'not_found'; end if;
  if (select count(*) from waitlist where tenant_id = p_tenant and client_phone = p_phone and status = 'waiting' and wanted_date >= today) >= 3 then
    raise exception 'too_many';
  end if;
  insert into waitlist (tenant_id, staff_id, service_id, wanted_date, client_name, client_phone)
  values (p_tenant, p_staff, p_service, p_date, left(trim(p_name), 60), p_phone)
  on conflict (tenant_id, wanted_date, client_phone)
    do update set status = 'waiting', staff_id = excluded.staff_id, service_id = excluded.service_id, client_name = excluded.client_name;
  select count(*) into pos from waitlist
  where tenant_id = p_tenant and wanted_date = p_date and status = 'waiting'
    and created_at <= (select created_at from waitlist where tenant_id = p_tenant and wanted_date = p_date and client_phone = p_phone);
  return pos;
end $$;
revoke all on function public.join_waitlist(uuid, uuid, uuid, date, text, text) from public;
grant execute on function public.join_waitlist(uuid, uuid, uuid, date, text, text) to anon, authenticated;

select 'waitlist ready' as status;
