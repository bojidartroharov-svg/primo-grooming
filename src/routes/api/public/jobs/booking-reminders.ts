import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";
import { dueReminder, messageFor } from "@/lib/push-reminders";

export const Route = createFileRoute("/api/public/jobs/booking-reminders")({
  server: { handlers: {
    POST: async ({ request }) => {
      const authFailure = await authenticateCronRequest(request);
      if (authFailure) return authFailure;
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { deliverPush, fetchShopBooking } = await import("@/lib/push-deliver.server");
      const now = Date.now();
      const { data: subs, error } = await supabaseAdmin.from("push_subscriptions").select("*")
        .gt("start_time", new Date(now).toISOString())
        .lte("start_time", new Date(now + 24 * 3600_000).toISOString())
        .or("reminder_24h_sent_at.is.null,reminder_1h_sent_at.is.null").limit(500);
      if (error) return Response.json({ error: "query failed" }, { status: 500 });
      let sent = 0;
      for (const sub of subs ?? []) {
        const kind = dueReminder(sub, now);
        if (!kind) continue;
        const column = kind === "24h" ? "reminder_24h_sent_at" : "reminder_1h_sent_at";
        // Claim first so overlapping runs never send twice.
        const { data: claimed } = await supabaseAdmin.from("push_subscriptions")
          .update(kind === "24h" ? { reminder_24h_sent_at: new Date().toISOString() } : { reminder_1h_sent_at: new Date().toISOString() })
          .eq("id", sub.id).is(column, null).select("id");
        if (!claimed?.length) continue;
        const booking = await fetchShopBooking(sub.booking_id, sub.tenant_id);
        if (!booking || booking.status === "canceled") continue;
        const shop = sub.shop_name ?? booking.tenants?.name ?? "Салонът";
        if (await deliverPush(sub, shop, messageFor(kind, shop, booking.start_time))) sent++;
      }
      return Response.json({ sent });
    },
  } },
});
