import { createServerFn } from "@tanstack/react-start";
import { pushSubscriptionInput, normalizePushPhone } from "./push-schema";
import { SUPABASE_URL } from "./supabase";

export const getPushPublicKey = createServerFn({ method: "GET" }).handler(async () => {
  const publicKey = process.env["VAPID_PUBLIC_KEY"];
  const configured = publicKey && process.env["VAPID_PRIVATE_KEY"] && process.env["VAPID_SUBJECT"];
  return { publicKey: configured ? publicKey : null };
});

export const savePushSubscription = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => pushSubscriptionInput.parse(input))
  .handler(async ({ data }) => {
    const key = process.env["SHOP_DB_SERVICE_KEY"];
    if (!key) throw new Error("Известията още не са настроени.");
    // The random booking ID is a capability issued by this browser before INSERT.
    // Verify the saved booking privately; guests never gain SELECT on appointments.
    const headers = new Headers({ apikey: key });
    if (!key.startsWith("sb_")) headers.set("Authorization", `Bearer ${key}`);
    const query = new URLSearchParams({ id: `eq.${data.booking_id}`, tenant_id: `eq.${data.tenant_id}`, select: "client_phone,created_at", limit: "1" });
    const response = await fetch(`${SUPABASE_URL}/rest/v1/appointments?${query}`, { headers });
    if (!response.ok) throw new Error("Неуспешна проверка на резервацията.");
    const rows = await response.json() as { client_phone: string; created_at?: string }[];
    const booking = rows[0];
    if (!booking || normalizePushPhone(booking.client_phone) !== data.phone_number)
      throw new Error("Резервацията не е потвърдена.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("push_subscriptions").upsert(data, { onConflict: "tenant_id,endpoint" });
    if (error) throw new Error("Известията не бяха включени. Опитайте отново.");
    return { saved: true };
  });