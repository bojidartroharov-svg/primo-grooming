import { createFileRoute } from "@tanstack/react-router";
import { supabase } from "@/lib/supabase";
import { buildIcs } from "@/lib/calendar";

const SLUG = /^[a-z0-9-]{1,60}$/;
const ID = /^[0-9a-zA-Z-]{1,64}$/;

// Calendar file for a booking. Only public data (shop, service, barber name) — never the client's details.
export const Route = createFileRoute("/api/public/calendar")({
  server: { handlers: {
    GET: async ({ request }) => {
      const q = new URL(request.url).searchParams;
      const shop = q.get("shop") ?? "", service = q.get("service") ?? "", staff = q.get("staff") ?? "";
      const booking = /^[0-9a-f-]{36}$/i.test(q.get("b") ?? "") ? q.get("b")! : "";
      const start = new Date(q.get("start") ?? "");
      const inRange = start.getTime() > Date.now() - 86_400_000 && start.getTime() < Date.now() + 400 * 86_400_000;
      if (!SLUG.test(shop) || !ID.test(service) || (staff && !ID.test(staff)) || Number.isNaN(start.getTime()) || !inRange)
        return new Response("Невалидна заявка.", { status: 400 });

      const { data: t } = await supabase.from("tenants").select("id,name,address,city,slug").eq("slug", shop).maybeSingle();
      if (!t) return new Response("Няма такъв салон.", { status: 404 });
      const [{ data: s }, { data: b }] = await Promise.all([
        supabase.from("services").select("name,duration_minutes").eq("id", service).eq("tenant_id", t.id).maybeSingle(),
        staff ? supabase.from("staff").select("name").eq("id", staff).eq("tenant_id", t.id).maybeSingle() : Promise.resolve({ data: null }),
      ]);
      if (!s) return new Response("Няма такава услуга.", { status: 404 });

      const origin = new URL(request.url).origin;
      const ics = buildIcs({
        start,
        minutes: Number(s.duration_minutes) || 30,
        shop: t.name,
        service: s.name,
        barber: (b as { name?: string } | null)?.name,
        address: t.address ?? t.city ?? undefined,
        url: `${origin}/book/${t.slug}`,
        cancelUrl: booking ? `${origin}/cancel/${booking}?t=${t.id}` : undefined,
      });
      return new Response(ics, {
        headers: {
          "Content-Type": "text/calendar; charset=utf-8",
          "Content-Disposition": `inline; filename="chas-${t.slug}.ics"`,
          "Cache-Control": "no-store",
        },
      });
    },
  } },
});
