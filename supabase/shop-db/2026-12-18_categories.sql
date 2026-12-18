-- Primo — salon types (barbershop, hair, nails, beauty…). SQL Editor → Run. Safe to run again.
alter table public.tenants add column if not exists category text not null default 'barber';
alter table public.tenants drop constraint if exists tenants_category_check;
alter table public.tenants add constraint tenants_category_check check (category in ('barber', 'hair', 'nails', 'beauty', 'other'));

-- Demo salons show several types.
update public.tenants set category = 'barber' where slug in ('demo-center', 'demo-lyulin');
update public.tenants set category = 'hair'   where slug = 'demo-lozenets';
update public.tenants set category = 'nails'  where slug = 'demo-mladost';
update public.services set name = 'Маникюр с гел лак', duration_minutes = 60, price_bgn = 30
  where tenant_id = (select id from public.tenants where slug = 'demo-mladost') and name = 'Мъжко подстригване';
update public.services set name = 'Класически маникюр', duration_minutes = 40, price_bgn = 18
  where tenant_id = (select id from public.tenants where slug = 'demo-mladost') and name = 'Оформяне на брада';
update public.services set name = 'Педикюр', duration_minutes = 60, price_bgn = 28
  where tenant_id = (select id from public.tenants where slug = 'demo-mladost') and name = 'Подстригване + брада';
update public.services set name = 'Изграждане на нокти', duration_minutes = 90, price_bgn = 45
  where tenant_id = (select id from public.tenants where slug = 'demo-mladost') and name = 'Детско подстригване';
update public.staff set bio = 'Демо маникюрист' where tenant_id = (select id from public.tenants where slug = 'demo-mladost');
update public.services set name = 'Дамско подстригване', duration_minutes = 45, price_bgn = 28
  where tenant_id = (select id from public.tenants where slug = 'demo-lozenets') and name = 'Оформяне на брада';
update public.services set name = 'Боядисване', duration_minutes = 90, price_bgn = 50
  where tenant_id = (select id from public.tenants where slug = 'demo-lozenets') and name = 'Подстригване + брада';
update public.staff set bio = 'Демо фризьор' where tenant_id = (select id from public.tenants where slug = 'demo-lozenets');

select slug, name, category from public.tenants order by slug;
