-- Primo — fixes for the Supabase Security & Performance Advisor (22.12.2026). Safe to run again.

-- 1. CRITICAL: the ratings view ran with its creator's rights. Reviews are public anyway,
--    so it can run with the caller's rights without changing what anyone sees.
alter view public.tenant_ratings set (security_invoker = true);

-- 2. Functions that need a signed-in user are no longer callable by anonymous visitors.
do $$
declare f text;
begin
  foreach f in array array[
    'public.can_manage_series(uuid, uuid)',
    'public.cancel_my_booking(uuid)',
    'public.change_my_plan(text, text)',
    'public.claim_staff_invites()',
    'public.extend_recurring_series(uuid, uuid, integer)',
    'public.stop_recurring_series(uuid)',
    'public.set_my_appointment_status(uuid, text)',
    'public.set_my_plan(text, text)',
    'public.unlink_staff(uuid)',
    'public.register_shop(text, text, text, text, numeric, numeric, text, text, numeric, text, jsonb)'
  ] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;

  -- Trigger functions are run by the database itself; nobody needs to call them over the API.
  foreach f in array array[
    'public.enforce_staff_limit()',
    'public.prevent_double_booking()',
    'public.protect_subscription()',
    'public.set_booking_client()',
    'public.rls_auto_enable()'
  ] loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
  end loop;
end $$;
-- Still public on purpose: get_busy (free slots), cancel_booking_by_phone (cancel link),
-- submit_review (review link), is_tenant_owner / is_super_admin (used inside public read rules).

-- 3. Performance: evaluate auth.uid() once per query instead of once per row.
drop policy if exists "client reads own bookings" on public.appointments;
create policy "client reads own bookings" on public.appointments for select to authenticated
  using (client_id = (select auth.uid()));

drop policy if exists "owner adds bookings to own salon" on public.appointments;
create policy "owner adds bookings to own salon" on public.appointments for insert to authenticated
  with check (exists (select 1 from public.tenants t where t.id = appointments.tenant_id and t.owner_id = (select auth.uid())));

drop policy if exists "staff adds bookings for self" on public.appointments;
create policy "staff adds bookings for self" on public.appointments for insert to authenticated
  with check (exists (select 1 from public.staff s where s.id = appointments.staff_id and s.tenant_id = appointments.tenant_id and s.user_id = (select auth.uid())));

drop policy if exists "staff reads own bookings" on public.appointments;
create policy "staff reads own bookings" on public.appointments for select to authenticated
  using (exists (select 1 from public.staff s where s.id = appointments.staff_id and s.user_id = (select auth.uid())));

drop policy if exists "own profile" on public.client_profiles;
create policy "own profile" on public.client_profiles for all to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

drop policy if exists "own favorites" on public.favorites;
create policy "own favorites" on public.favorites for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists "owner manages own alert devices" on public.owner_push_subscriptions;
create policy "owner manages own alert devices" on public.owner_push_subscriptions for all to authenticated
  using (exists (select 1 from public.tenants t where t.id = owner_push_subscriptions.tenant_id and t.owner_id = (select auth.uid())))
  with check (owner_id = (select auth.uid())
              and exists (select 1 from public.tenants t where t.id = owner_push_subscriptions.tenant_id and t.owner_id = (select auth.uid())));

drop policy if exists "owner manages staff invites" on public.staff_invites;
create policy "owner manages staff invites" on public.staff_invites for all to authenticated
  using (exists (select 1 from public.tenants t where t.id = staff_invites.tenant_id and t.owner_id = (select auth.uid())))
  with check (exists (select 1 from public.tenants t where t.id = staff_invites.tenant_id and t.owner_id = (select auth.uid())));

drop policy if exists "Owners and admins can update their tenants" on public.tenants;
create policy "Owners and admins can update their tenants" on public.tenants for update to authenticated
  using ((owner_id = (select auth.uid()) and status = 'approved') or (select public.is_super_admin()))
  with check ((owner_id = (select auth.uid()) and status = 'approved') or (select public.is_super_admin()));

drop policy if exists "Public can view approved tenants" on public.tenants;
create policy "Public can view approved tenants" on public.tenants for select to anon, authenticated
  using (status = 'approved' or owner_id = (select auth.uid()) or (select public.is_super_admin()));

drop policy if exists "Users can read own roles" on public.user_roles;
create policy "Users can read own roles" on public.user_roles for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_super_admin()));

-- 4. Two identical "everyone can read staff" rules: keep one.
drop policy if exists "staff read" on public.staff;

-- 5. Indexes for foreign keys (faster joins and deletes).
create index if not exists appointments_service_id_idx      on public.appointments (service_id);
create index if not exists appointments_staff_start_idx     on public.appointments (staff_id, start_time);
create index if not exists favorites_tenant_id_idx          on public.favorites (tenant_id);
create index if not exists recurring_series_service_id_idx  on public.recurring_series (service_id);
create index if not exists recurring_series_staff_id_idx    on public.recurring_series (staff_id);
create index if not exists reviews_tenant_id_idx            on public.reviews (tenant_id);
create index if not exists services_tenant_id_idx           on public.services (tenant_id);
create index if not exists staff_invites_tenant_id_idx      on public.staff_invites (tenant_id);
create index if not exists staff_tenant_id_idx              on public.staff (tenant_id);
create index if not exists staff_user_id_idx                on public.staff (user_id);
create index if not exists tenants_owner_id_idx             on public.tenants (owner_id);
