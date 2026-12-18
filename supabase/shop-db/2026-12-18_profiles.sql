-- Primo — client accounts, staff accounts, specialist profiles. SQL Editor → Run. Safe to run again.

------------------------------------------------------------------------------
-- 1. Client accounts (sign in with Google / Apple)
------------------------------------------------------------------------------
create table if not exists public.client_profiles (
  id         uuid primary key references auth.users(id) on delete cascade,
  full_name  text check (full_name is null or char_length(full_name) <= 60),
  phone      text check (phone is null or char_length(phone) <= 20),
  created_at timestamptz not null default now()
);
alter table public.client_profiles enable row level security;
drop policy if exists "own profile" on public.client_profiles;
create policy "own profile" on public.client_profiles for all to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create table if not exists public.favorites (
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  tenant_id  uuid not null references public.tenants(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, tenant_id)
);
alter table public.favorites enable row level security;
drop policy if exists "own favorites" on public.favorites;
create policy "own favorites" on public.favorites for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Bookings remember which signed-in client made them (set by the database, can't be faked).
alter table public.appointments add column if not exists client_id uuid references auth.users(id) on delete set null;
create index if not exists appointments_client_id_idx on public.appointments(client_id);

create or replace function public.set_booking_client() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.client_id := null;
  if auth.uid() is not null
     and not exists (select 1 from tenants t where t.id = new.tenant_id and t.owner_id = auth.uid())
     and not exists (select 1 from staff s where s.tenant_id = new.tenant_id and s.user_id = auth.uid()) then
    new.client_id := auth.uid();
  end if;
  return new;
end $$;

drop policy if exists "client reads own bookings" on public.appointments;
create policy "client reads own bookings" on public.appointments for select to authenticated using (client_id = auth.uid());

create or replace function public.cancel_my_booking(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update appointments set status = 'canceled'
  where id = p_id and client_id = auth.uid() and status = 'confirmed' and start_time > now();
  if not found then raise exception 'not_cancelable'; end if;
end $$;
revoke all on function public.cancel_my_booking(uuid) from public;
grant execute on function public.cancel_my_booking(uuid) to authenticated;

------------------------------------------------------------------------------
-- 2. Staff accounts: the owner adds a staff member's email; they sign in and see their own schedule
------------------------------------------------------------------------------
alter table public.staff add column if not exists user_id uuid references auth.users(id) on delete set null;
alter table public.staff add column if not exists portfolio text[] not null default '{}';

create table if not exists public.staff_invites (
  staff_id  uuid primary key references public.staff(id) on delete cascade,
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  email     text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$')
);
alter table public.staff_invites enable row level security;
drop policy if exists "owner manages staff invites" on public.staff_invites;
create policy "owner manages staff invites" on public.staff_invites for all to authenticated
  using (exists (select 1 from public.tenants t where t.id = tenant_id and t.owner_id = auth.uid()))
  with check (exists (select 1 from public.tenants t where t.id = tenant_id and t.owner_id = auth.uid()));

-- Links the signed-in user to every staff place invited with their (verified) email.
create or replace function public.claim_staff_invites() returns int
language plpgsql security definer set search_path = public as $$
declare mail text; n int;
begin
  select lower(email) into mail from auth.users where id = auth.uid() and email_confirmed_at is not null;
  if mail is null then return 0; end if;
  update staff s set user_id = auth.uid()
    from staff_invites i where i.staff_id = s.id and lower(i.email) = mail;
  get diagnostics n = row_count;
  delete from staff_invites where lower(email) = mail;
  return n;
end $$;
revoke all on function public.claim_staff_invites() from public;
grant execute on function public.claim_staff_invites() to authenticated;

-- Owner can unlink a staff account.
create or replace function public.unlink_staff(p_staff uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update staff s set user_id = null
  where s.id = p_staff and exists (select 1 from tenants t where t.id = s.tenant_id and t.owner_id = auth.uid());
end $$;
revoke all on function public.unlink_staff(uuid) from public;
grant execute on function public.unlink_staff(uuid) to authenticated;

drop policy if exists "staff reads own bookings" on public.appointments;
create policy "staff reads own bookings" on public.appointments for select to authenticated
  using (exists (select 1 from public.staff s where s.id = staff_id and s.user_id = auth.uid()));

drop policy if exists "staff adds bookings for self" on public.appointments;
create policy "staff adds bookings for self" on public.appointments for insert to authenticated
  with check (exists (select 1 from public.staff s where s.id = staff_id and s.tenant_id = appointments.tenant_id and s.user_id = auth.uid()));

create or replace function public.set_my_appointment_status(p_id uuid, p_status text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_status not in ('confirmed', 'completed', 'canceled') then raise exception 'bad_status'; end if;
  update appointments a set status = p_status
  where a.id = p_id and exists (select 1 from staff s where s.id = a.staff_id and s.user_id = auth.uid());
  if not found then raise exception 'not_found'; end if;
end $$;
revoke all on function public.set_my_appointment_status(uuid, text) from public;
grant execute on function public.set_my_appointment_status(uuid, text) to authenticated;

-- The trigger references staff.user_id, so it is created after that column exists.
drop trigger if exists trg_set_booking_client on public.appointments;
create trigger trg_set_booking_client before insert on public.appointments
  for each row execute function public.set_booking_client();

select 'profiles ready' as status;
