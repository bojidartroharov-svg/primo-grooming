import { createServerFn } from "@tanstack/react-start";
import { pushSubscriptionInput, normalizePushPhone } from "./push-schema";
import { initialReminderFlags, messageFor } from "./push-reminders";

export const getPushPublicKey = createServerFn({ method: "GET" }).handler(async () => {
  const publicKey = process.env["VAPID_PUBLIC_KEY"];
  const configured = publicKey && process.env["VAPID_PRIVATE_KEY"] && process.env["VAPID_SUBJECT"];
  return { publicKey: configured ? publicKey : null };
});

export const savePushSubscription = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => pushSubscriptionInput.parse(input))
  .handler(async ({ data }) => {
    if (!process.env["SHOP_DB_SERVICE_KEY"]) throw new Error("Известията още не са настроени.");
    // The random booking ID is a capability issued by this browser before INSERT.
    // Verify the saved booking privately; guests never gain SELECT on appointments.
    const { fetchShopBooking, deliverPush } = await import("./push-deliver.server");
    const booking = await fetchShopBooking(data.booking_id, data.tenant_id);
    if (!booking || normalizePushPhone(booking.client_phone) !== data.phone_number)
      throw new Error("Резервацията не е потвърдена.");
    const shop = booking.tenants?.name ?? "Салонът";
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: row, error } = await supabaseAdmin.from("push_subscriptions").upsert({
      ...data, start_time: booking.start_time, shop_name: shop, ...initialReminderFlags(booking.start_time),
    }, { onConflict: "tenant_id,endpoint" }).select("id,endpoint,p256dh,auth").single();
    if (error || !row) throw new Error("Известията не бяха включени. Опитайте отново.");
    await deliverPush(row, shop, messageFor("confirm", shop, booking.start_time));
    return { saved: true };
  });
