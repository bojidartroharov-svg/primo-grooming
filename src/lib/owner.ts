import { fetchMyTenant, finishPendingRegistration, isSuperAdmin, supabase, type Staff, type Tenant } from "./supabase";
import { loadMyStaff } from "./staff";

export type Owner = { userId: string; email: string; tenant: Tenant | null; superAdmin: boolean; staff: (Staff & { tenant_id: string })[] };

/** Signed-in shop owner (or null). Also creates a shop saved during sign-up. */
export async function loadOwner(): Promise<Owner | null> {
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  let tenant = await fetchMyTenant(data.user.id);
  if (!tenant && (await finishPendingRegistration())) tenant = await fetchMyTenant(data.user.id);
  // Not an owner: maybe a specialist the owner invited by email.
  const staff = tenant ? [] : await loadMyStaff(data.user.id);
  return { userId: data.user.id, email: data.user.email ?? "", tenant, superAdmin: await isSuperAdmin(), staff };
}
