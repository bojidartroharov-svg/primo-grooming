-- Primo — recurring bookings ("every Saturday at 11:00 Mitko gets a haircut").
-- Only the salon owner or the specialist themself can create or stop a series; clients cannot.
-- SQL Editor → Run. Safe to run again.

create table if not exists public.recurring_series (
  id             uuid primary key default gen_random_uuid(),
  tenant_id      uuid not null references public.tenants(id) on delete cascade,
  staff_id       uuid not null references public.staff(id) on delete cascade,
  service_id     uuid not null references public.services(id) on delete cascade,
  client_name    text not null check (char_length(client_name) between 2 and 60),
  client_phone   text,
  weekday        int  not null check (weekday between 0 and 6),          -- 0 = Sunday … 6 = Saturday
  start_at       time not null,                                        -- Sofia local time
  interval_weeks int  not null default 1 check (interval_weeks in (1, 2)),
  first_date     date not null,                                        -- first occurrence (Sofia date)
  end_date       date,                                                 -- null = until stopped
  active         boolean not null default true,
  created_by     uuid default auth.uid(),
  created_at     timestamptz not null default now()
);
create index if not exists recurring_series_tenant_idx on public.recurring_series (tenant_id) where active;

alter table public.appointments add column if not exists series_id uuid references public.recurring_series(id) on delete set null;
create index if not exists appointments_series_idx on public.appointments (series_id, start_time);

-- Who may manage a series: the salon owner, or the specialist it belongs to.
create or replace function public.can_manage_series(p_tenant uuid, p_staff uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from tenants t where t.id = p_tenant and t.owner_id = auth.uid())
      or exists (select 1 from staff s where s.id = p_staff and s.tenant_id = p_tenant and s.user_id = auth.uid());
$$;
revoke all on function public.can_manage_series(uuid, uuid) from public;
grant execute on function public.can_manage_series(uuid, uuid) to authenticated;

alter table public.recurring_series enable row level security;
drop policy if exists "team reads series" on public.recurring_series;
create policy "team reads series" on public.recurring_series for select to authenticated
  using (public.can_manage_series(tenant_id, staff_id));
drop policy if exists "team creates series" on public.recurring_series;
create policy "team creates series" on public.recurring_series for insert to authenticated
  with check (public.can_manage_series(tenant_id, staff_id)
              and exists (select 1 from staff s where s.id = staff_id and s.tenant_id = recurring_series.tenant_id)
              and exists (select 1 from services v where v.id = service_id and v.tenant_id = recurring_series.tenant_id));

-- Fill the calendar up to p_weeks ahead. Each date is created once: a visit cancelled by hand
-- stays cancelled. A date whose slot is already taken is skipped and reported back.
create or replace function public.extend_recurring_series(p_tenant uuid, p_series uuid default null, p_weeks int default 12)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  s record;
  d date;
  horizon date := (now() at time zone 'Europe/Sofia')::date + least(greatest(p_weeks, 1), 26) * 7;
  today date := (now() at time zone 'Europe/Sofia')::date;
  ts timestamptz;
  created int := 0;
  skipped jsonb := '[]'::jsonb;
begin
  for s in
    select * from recurring_series r
    where r.tenant_id = p_tenant and r.active and (p_series is null or r.id = p_series)
      and public.can_manage_series(r.tenant_id, r.staff_id)
  loop
    d := s.first_date;
    while d <= horizon and (s.end_date is null or d <= s.end_date) loop
      if d >= today then
        ts := (d + s.start_at) at time zone 'Europe/Sofia';
        if ts > now() and not exists (select 1 from appointments a where a.series_id = s.id and a.start_time = ts) then
          begin
            insert into appointments (id, tenant_id, staff_id, service_id, client_name, client_phone, start_time, status, series_id)
            values (gen_random_uuid(), s.tenant_id, s.staff_id, s.service_id, s.client_name, s.client_phone, ts, 'confirmed', s.id);
            created := created + 1;
          exception when others then
            if p_series is not null then skipped := skipped || to_jsonb(to_char(d, 'DD.MM')); end if;
          end;
        end if;
      end if;
      d := d + s.interval_weeks * 7;
    end loop;
  end loop;
  return jsonb_build_object('created', created, 'skipped', skipped);
end $$;
revoke all on function public.extend_recurring_series(uuid, uuid, int) from public;
grant execute on function public.extend_recurring_series(uuid, uuid, int) to authenticated;

-- Stop a series: no new dates, and its future visits are cancelled (past ones stay as they were).
create or replace function public.stop_recurring_series(p_series uuid) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update recurring_series r set active = false, end_date = (now() at time zone 'Europe/Sofia')::date
  where r.id = p_series and public.can_manage_series(r.tenant_id, r.staff_id);
  if not found then raise exception 'not_found'; end if;
  update appointments set status = 'canceled'
  where series_id = p_series and status = 'confirmed' and start_time > now();
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.stop_recurring_series(uuid) from public;
grant execute on function public.stop_recurring_series(uuid) to authenticated;

select 'recurring bookings ready' as status;
