-- Primo — test salon owned by bojidartroharov@gmail.com. SQL Editor → Run. Safe to run again.
-- Slug starts with "demo-", so it is hidden from the public list (open the site with ?demo=1 to see it).
-- Sign in at /admin/login with Google (or a code) using that email to manage it.

do $$
declare
  mail text := 'bojidartroharov@gmail.com';
  uid uuid; tid uuid; s1 uuid; s2 uuid;
  week jsonb := '{"0":{"active":false,"open_time":"10:00","close_time":"16:00"},
                  "1":{"active":true,"open_time":"09:00","close_time":"19:00"},"2":{"active":true,"open_time":"09:00","close_time":"19:00"},
                  "3":{"active":true,"open_time":"09:00","close_time":"19:00"},"4":{"active":true,"open_time":"09:00","close_time":"19:00"},
                  "5":{"active":true,"open_time":"09:00","close_time":"19:00"},"6":{"active":true,"open_time":"10:00","close_time":"16:00"}}';
begin
  select id into uid from auth.users where lower(email) = mail;
  if uid is null then
    raise exception 'Няма профил с %. Влез веднъж в сайта с този имейл (Google или код) и пусни файла пак.', mail;
  end if;
  if exists (select 1 from public.tenants where owner_id = uid and slug <> 'demo-studio-lira') then
    raise exception 'Този имейл вече притежава друг салон: %', (select slug from public.tenants where owner_id = uid limit 1);
  end if;
  if exists (select 1 from public.tenants where slug = 'demo-studio-lira') then
    raise notice 'Салонът вече съществува — нищо не е променено.';
    return;
  end if;

  insert into public.tenants (owner_id, name, slug, category, city, address, latitude, longitude, phone, daily_schedule,
                              opening_time, closing_time, working_days, slot_interval_minutes,
                              status, plan_type, billing_period, subscription_status)
  values (uid, 'Студио Лира', 'demo-studio-lira', 'hair', 'София', 'ул. „Граф Игнатиев“ 24', 42.6915, 23.3265, '+359888123456', week,
          '09:00', '19:00', array[1,2,3,4,5,6], 30, 'approved', 'pro', 'monthly', 'active')
  returning id into tid;

  insert into public.services (tenant_id, name, duration_minutes, price_bgn) values
    (tid, 'Дамско подстригване', 45, 25),
    (tid, 'Мъжко подстригване', 30, 15),
    (tid, 'Боядисване на корени', 90, 45),
    (tid, 'Кичури', 120, 70),
    (tid, 'Сешоар', 30, 15),
    (tid, 'Официална прическа', 60, 40);

  insert into public.staff (tenant_id, name, bio, active) values
    (tid, 'Мария', 'Боядисване и кичури, 8 години опит', true) returning id into s1;
  insert into public.staff (tenant_id, name, bio, active) values
    (tid, 'Ивана', 'Подстригване и официални прически', true) returning id into s2;

  raise notice 'Готово: салон „Студио Лира“ (/book/demo-studio-lira) е свързан с %', mail;
end $$;

-- Check
select t.name, t.slug, t.status, u.email as owner,
       (select count(*) from public.services s where s.tenant_id = t.id) as services,
       (select count(*) from public.staff st where st.tenant_id = t.id) as staff
from public.tenants t join auth.users u on u.id = t.owner_id
where t.slug = 'demo-studio-lira';
