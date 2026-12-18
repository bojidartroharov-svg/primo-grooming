import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

const input = z.object({ booking_id: z.string().uuid(), tenant_id: z.string().uuid() });

// Called by the booking page right after a booking is saved: alerts the salon owner's phones.
// The random booking id is the capability; the server checks the booking itself and sends at most once.
export const Route = createFileRoute("/api/public/new-booking")({
  server: { handlers: {
    POST: async ({ request }) => {
      const parsed = input.safeParse(await request.json().catch(() => null));
      if (!parsed.success) return Response.json({ error: "bad request" }, { status: 400 });
      try {
        const { notifyOwnersOfBooking } = await import("@/lib/push-deliver.server");
        return Response.json(await notifyOwnersOfBooking(parsed.data.booking_id, parsed.data.tenant_id));
      } catch {
        console.error("Owner alert failed");
        return Response.json({ sent: 0, skipped: "error" });
      }
    },
  } },
});
