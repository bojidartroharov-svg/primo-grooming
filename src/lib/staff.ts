import { supabase, type Staff } from "./supabase";

/** staff_id → invited login email (owner only). Empty before the SQL is run. */
export async function fetchStaffInvites(tenantId: string): Promise<Record<string, string>> {
  const { data, error } = await supabase.from("staff_invites").select("staff_id,email").eq("tenant_id", tenantId);
  if (error || !data) return {};
  return Object.fromEntries(data.map((r) => [String(r.staff_id), r.email as string]));
}

/** Login invite and portfolio for a staff member. Each part is skipped quietly if its table/column isn't there yet. */
export async function saveStaffExtras(staffId: string, tenantId: string, email: string, portfolio: string[]) {
  if (email) {
    const { error } = await supabase.from("staff_invites").upsert({ staff_id: staffId, tenant_id: tenantId, email });
    if (error && error.code !== "42P01") throw new Error(`Поканата не е запазена: ${error.message}`);
  } else {
    await supabase.from("staff_invites").delete().eq("staff_id", staffId);
  }
  const clean = portfolio.filter((u) => /^https:\/\/\S+$/.test(u)).slice(0, 12);
  const { error } = await supabase.from("staff").update({ portfolio: clean }).eq("id", staffId).eq("tenant_id", tenantId);
  if (error && error.code !== "42703" && error.code !== "PGRST204") throw new Error(error.message);
}

export async function unlinkStaff(staffId: string) {
  await supabase.rpc("unlink_staff", { p_staff: staffId });
}

/** Staff places of the signed-in user; claims any pending invite for their email first. */
export async function loadMyStaff(userId: string): Promise<(Staff & { tenant_id: string })[]> {
  await supabase.rpc("claim_staff_invites"); // no-op if the SQL isn't installed
  const { data, error } = await supabase.from("staff").select("*").eq("user_id", userId);
  return error || !data ? [] : (data as (Staff & { tenant_id: string })[]);
}

export async function setMyAppointmentStatus(id: string, status: "completed" | "canceled" | "confirmed" | "no_show") {
  const { error } = await supabase.rpc("set_my_appointment_status", { p_id: id, p_status: status });
  if (error) throw new Error(error.message);
}
