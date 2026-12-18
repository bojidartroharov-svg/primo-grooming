-- Primo — cancel by link (no account needed) and "didn't show up" status. SQL Editor → Run. Safe to run again.

-- 1. A client cancels with the booking link + the phone they booked with.
create or replace function public.cancel_booking_by_phone(p_id uuid, p_phone text) returns void
language plpgsql security definer set search_path = public as $$
declare digits text := right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 9);
begin
  if char_length(digits) < 8 then raise exception 'not_found'; end if;
  update appointments set status = 'canceled'
  where id = p_id and status = 'confirmed' and start_time > now()
    and right(regexp_replace(coalesce(client_phone, ''), '\D', '', 'g'), 9) = digits;
  if not found then
    if exists (select 1 from appointments where id = p_id and right(regexp_replace(coalesce(client_phone, ''), '\D', '', 'g'), 9) = digits)
      then raise exception 'not_cancelable';
      else raise exception 'not_found';
    end if;
  end if;
end $$;
revoke all on function public.cancel_booking_by_phone(uuid, text) from public;
grant execute on function public.cancel_booking_by_phone(uuid, text) to anon, authenticated;

-- 2. New status "no_show" (the client didn't come).
do $$
declare c record;
begin
  for c in select conname from pg_constraint
           where conrelid = 'public.appointments'::regclass and contype = 'c' and pg_get_constraintdef(oid) ilike '%status%'
  loop
    execute format('alter table public.appointments drop constraint %I', c.conname);
  end loop;
end $$;
alter table public.appointments add constraint appointments_status_check
  check (status in ('confirmed', 'completed', 'canceled', 'cancelled', 'no_show'));

-- Staff may mark no-shows too.
create or replace function public.set_my_appointment_status(p_id uuid, p_status text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_status not in ('confirmed', 'completed', 'canceled', 'no_show') then raise exception 'bad_status'; end if;
  update appointments a set status = p_status
  where a.id = p_id and exists (select 1 from staff s where s.id = a.staff_id and s.user_id = auth.uid());
  if not found then raise exception 'not_found'; end if;
end $$;

-- 3. Faster client-history lookups for the owner panel.
create index if not exists appointments_tenant_phone_idx on public.appointments (tenant_id, client_phone);

-- 4. Demo clean-up: remove the old test service.
delete from public.services s where s.name = 'вакса'
  and not exists (select 1 from public.appointments a where a.service_id = s.id);
update public.services set name = 'Измиване и стайлинг', duration_minutes = 20, price_bgn = 10
  where name = 'вакса';

select 'cancel + history ready' as status;
