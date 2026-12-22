import { supabase } from "@/lib/supabase";

export type WaitlistEntry = {
  id: string;
  wanted_date: string;
  client_name: string;
  client_phone: string;
  status: "waiting" | "contacted" | "booked" | "removed";
  staff_id: string | null;
  created_at: string;
  services: { name: string } | null;
  staff: { name: string } | null;
};

const JOIN_ERRORS: Record<string, string> = {
  bad_date: "Може да се запишете за дата до 60 дни напред.",
  bad_phone: "Въведете валиден български телефон.",
  bad_name: "Въведете име.",
  too_many: "Вече чакате за 3 дни в този салон.",
  not_found: "Салонът не е намерен.",
};

/** Client (no account needed) asks to be called if a slot frees up. Returns their place in the queue. */
export async function joinWaitlist(p: {
  tenantId: string;
  staffId: string | null;
  serviceId: string | null;
  date: string;
  name: string;
  phone: string;
}): Promise<number> {
  const { data, error } = await supabase.rpc("join_waitlist", {
    p_tenant: p.tenantId,
    p_staff: p.staffId,
    p_service: p.serviceId,
    p_date: p.date,
    p_name: p.name,
    p_phone: p.phone,
  });
  if (error) {
    const key = Object.keys(JOIN_ERRORS).find((k) => error.message.includes(k));
    throw new Error(key ? JOIN_ERRORS[key] : "Не успяхме да ви запишем. Опитайте пак.");
  }
  return Number(data ?? 1);
}

/** Owner / specialist: who is waiting for this day (empty before the SQL is run). */
export async function fetchWaitlist(
  tenantId: string,
  date: string,
  staffId: string | "all",
): Promise<WaitlistEntry[]> {
  let q = supabase
    .from("waitlist")
    .select(
      "id,wanted_date,client_name,client_phone,status,staff_id,created_at,services(name),staff(name)",
    )
    .eq("tenant_id", tenantId)
    .eq("wanted_date", date)
    .in("status", ["waiting", "contacted"])
    .order("created_at");
  if (staffId !== "all") q = q.or(`staff_id.is.null,staff_id.eq.${staffId}`);
  const { data, error } = await q;
  return error || !data ? [] : (data as unknown as WaitlistEntry[]);
}

export async function setWaitlistStatus(id: string, status: WaitlistEntry["status"]) {
  const { error } = await supabase
    .from("waitlist")
    .update({
      status,
      ...(status === "contacted" ? { contacted_at: new Date().toISOString() } : {}),
    })
    .eq("id", id);
  if (error) throw new Error(error.message);
}

/** The text the salon sends when a slot frees up. */
export function freedSlotMessage(salon: string, date: string, times: string[], bookUrl: string) {
  const when = `${date.slice(8, 10)}.${date.slice(5, 7)}`;
  const at = times.length ? ` в ${times.join(" или ")}` : "";
  return `Здравейте! Освободи се час в ${salon} на ${when}${at}. Ако го искате, запишете се тук: ${bookUrl}`;
}

/** sms: link that opens the phone's messages app with the text filled in (works on iPhone and Android). */
export const smsLink = (phone: string, body: string) =>
  `sms:${phone}?&body=${encodeURIComponent(body)}`;
