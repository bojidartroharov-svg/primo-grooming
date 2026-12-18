-- Primo — pre-launch changes for the SHOP database (project yzhkemedbnaozsxfycog).
-- Paste into Supabase → SQL Editor → New query → Run. Safe to run more than once.

------------------------------------------------------------------------------
-- 1. Owner alerts: owners' phones that get a push when a new booking arrives
------------------------------------------------------------------------------
create table if not exists public.owner_push_subscriptions (
  id         uuid primary key default gen_random_uuid(),
  tenant_id  uuid not null references public.tenants(id) on delete cascade,
  owner_id   uuid not null default auth.uid(),
  endpoint   text not null,
  p256dh     text not null,
  auth       text not null,
  created_at timestamptz not null default now(),
  unique (tenant_id, endpoint)
);
alter table public.owner_push_subscriptions enable row level security;

drop policy if exists "owner manages own alert devices" on public.owner_push_subscriptions;
create policy "owner manages own alert devices" on public.owner_push_subscriptions
  for all to authenticated
  using (exists (select 1 from public.tenants t where t.id = tenant_id and t.owner_id = auth.uid()))
  with check (owner_id = auth.uid() and exists (select 1 from public.tenants t where t.id = tenant_id and t.owner_id = auth.uid()));

-- Bookings get a creation time (used to send the "new booking" alert only once, right after booking).
alter table public.appointments add column if not exists created_at timestamptz not null default now();
alter table public.appointments add column if not exists owner_alerted boolean not null default false;

-- Walk-in / phone bookings added by the owner may have no phone number.
alter table public.appointments alter column client_phone drop not null;

-- Owners can add bookings to their own salon from the panel (phone calls, walk-ins).
drop policy if exists "owner adds bookings to own salon" on public.appointments;
create policy "owner adds bookings to own salon" on public.appointments
  for insert to authenticated
  with check (exists (select 1 from public.tenants t where t.id = tenant_id and t.owner_id = auth.uid()));

------------------------------------------------------------------------------
-- 2. Verified reviews: only a client with a real, past booking can review
------------------------------------------------------------------------------
create table if not exists public.reviews (
  id                uuid primary key default gen_random_uuid(),
  tenant_id         uuid not null references public.tenants(id) on delete cascade,
  appointment_id    uuid not null unique references public.appointments(id) on delete cascade,
  staff_id          uuid,
  service_id        uuid,
  rating            int  not null check (rating between 1 and 5),
  comment           text check (comment is null or char_length(comment) <= 500),
  client_first_name text,
  created_at        timestamptz not null default now()
);
alter table public.reviews enable row level security;

drop policy if exists "reviews are public" on public.reviews;
create policy "reviews are public" on public.reviews for select to anon, authenticated using (true);
-- Public may read everything except which booking a review belongs to.
revoke all on public.reviews from anon, authenticated;
grant select (id, tenant_id, staff_id, service_id, rating, comment, client_first_name, created_at)
  on public.reviews to anon, authenticated;

create or replace function public.submit_review(p_appointment uuid, p_phone text, p_rating int, p_comment text)
returns void language plpgsql security definer set search_path = public as $$
declare a record; digits text := right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 9);
begin
  if p_rating is null or p_rating < 1 or p_rating > 5 then raise exception 'bad_rating'; end if;
  select * into a from appointments where id = p_appointment;
  if not found or a.status in ('canceled', 'cancelled') or char_length(digits) < 8
     or right(regexp_replace(coalesce(a.client_phone, ''), '\D', '', 'g'), 9) <> digits then
    raise exception 'not_found';
  end if;
  if a.start_time > now() then raise exception 'not_yet'; end if;
  if a.start_time < now() - interval '30 days' then raise exception 'too_late'; end if;
  if exists (select 1 from reviews where appointment_id = p_appointment) then raise exception 'already'; end if;
  insert into reviews (tenant_id, appointment_id, staff_id, service_id, rating, comment, client_first_name)
  values (a.tenant_id, a.id, a.staff_id, a.service_id, p_rating,
          nullif(left(trim(coalesce(p_comment, '')), 500), ''),
          left(split_part(trim(a.client_name), ' ', 1), 30));
end $$;
revoke all on function public.submit_review(uuid, text, int, text) from public;
grant execute on function public.submit_review(uuid, text, int, text) to anon, authenticated;

create or replace view public.tenant_ratings as
  select tenant_id, round(avg(rating)::numeric, 1) as avg_rating, count(*)::int as review_count
  from public.reviews group by tenant_id;
grant select on public.tenant_ratings to anon, authenticated;

-- The old self-entered rating is no longer shown anywhere.
update public.tenants set rating = null where rating is not null;

------------------------------------------------------------------------------
-- 3. Remove test salons and the test booking
------------------------------------------------------------------------------
delete from public.appointments where tenant_id in (select id from public.tenants where slug in ('f', 'jk', 'yk'));
delete from public.services     where tenant_id in (select id from public.tenants where slug in ('f', 'jk', 'yk'));
delete from public.staff        where tenant_id in (select id from public.tenants where slug in ('f', 'jk', 'yk'));
delete from public.tenants      where slug in ('f', 'jk', 'yk');
delete from public.appointments where client_name = 'ТЕСТ';

------------------------------------------------------------------------------
-- 4. Demo salons for presentations. Shown only on primo…/?demo, marked "Демо".
--    Your own account (Gentlemen's) becomes the main demo, so your login still works.
------------------------------------------------------------------------------
update public.tenants set
  name = 'Primo Демо · Център', slug = 'demo-center', address = 'Демо адрес, център', city = 'София',
  google_reviews_url = null, rating = null, plan_type = 'pro', status = 'approved', subscription_status = 'active'
where slug = 'gentlemen';
update public.staff set active = true where tenant_id = (select id from public.tenants where slug = 'demo-center');
delete from public.services where tenant_id = (select id from public.tenants where slug = 'demo-center') and name = 'вакса'
  and not exists (select 1 from public.appointments ap where ap.service_id = services.id);

do $$
declare
  week jsonb := '{"0":{"active":false,"open_time":"10:00","close_time":"16:00"},
                  "1":{"active":true,"open_time":"09:00","close_time":"19:00"},"2":{"active":true,"open_time":"09:00","close_time":"19:00"},
                  "3":{"active":true,"open_time":"09:00","close_time":"19:00"},"4":{"active":true,"open_time":"09:00","close_time":"19:00"},
                  "5":{"active":true,"open_time":"09:00","close_time":"19:00"},"6":{"active":true,"open_time":"10:00","close_time":"16:00"}}';
  shop record; tid uuid;
begin
  for shop in
    select * from (values
      ('demo-lozenets', 'Primo Демо · Лозенец', 'Демо адрес, Лозенец', 42.6770::float8, 23.3220::float8, 'Алекс', 'Мартин'),
      ('demo-mladost',  'Primo Демо · Младост', 'Демо адрес, Младост', 42.6500, 23.3780, 'Николай', 'Виктор'),
      ('demo-lyulin',   'Primo Демо · Люлин',   'Демо адрес, Люлин',   42.7150, 23.2650, 'Стефан', 'Калоян')
    ) as v(slug, name, address, lat, lng, barber1, barber2)
  loop
    if exists (select 1 from public.tenants where slug = shop.slug) then continue; end if;
    insert into public.tenants (name, slug, city, address, latitude, longitude, phone, daily_schedule,
                                opening_time, closing_time, working_days, slot_interval_minutes,
                                status, plan_type, billing_period, subscription_status)
    values (shop.name, shop.slug, 'София', shop.address, shop.lat, shop.lng, '+359888000000', week,
            '09:00', '19:00', array[1,2,3,4,5,6], 30, 'approved', 'pro', 'monthly', 'active')
    returning id into tid;
    insert into public.services (tenant_id, name, duration_minutes, price_bgn) values
      (tid, 'Мъжко подстригване', 30, 18), (tid, 'Оформяне на брада', 20, 10),
      (tid, 'Подстригване + брада', 45, 25), (tid, 'Детско подстригване', 30, 12);
    insert into public.staff (tenant_id, name, bio, active) values
      (tid, shop.barber1, 'Демо бръснар', true), (tid, shop.barber2, 'Демо бръснар', true);
  end loop;
end $$;

-- Check: should list the 4 demo salons (and any real ones).
select slug, name, status, plan_type from public.tenants order by slug;
