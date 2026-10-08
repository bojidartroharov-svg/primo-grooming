import { fetchMyTenant, finishPendingRegistration, isSuperAdmin, supabase, type Tenant } from "./supabase";

export type Owner = { userId: string; email: string; tenant: Tenant | null; superAdmin: boolean };

/** Signed-in shop owner (or null). Also creates a shop saved during sign-up. */
export async function loadOwner(): Promise<Owner | null> {
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  let tenant = await fetchMyTenant(data.user.id);
  if (!tenant && (await finishPendingRegistration())) tenant = await fetchMyTenant(data.user.id);
  return { userId: data.user.id, email: data.user.email ?? "", tenant, superAdmin: await isSuperAdmin() };
}
