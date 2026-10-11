import { createFileRoute } from "@tanstack/react-router";
import { planFromAmount, verifyStripeSignature } from "@/lib/stripe-webhook";
import { SUPABASE_URL } from "@/lib/supabase";

async function patchTenant(filter: string, values: Record<string, unknown>) {
  const key = process.env["SUPABASE_SERVICE_ROLE_KEY"]!;
  const headers: Record<string, string> = { apikey: key, "Content-Type": "application/json", Prefer: "return=minimal" };
  if (!key.startsWith("sb_")) headers["Authorization"] = `Bearer ${key}`;
  const r = await fetch(`${SUPABASE_URL}/rest/v1/tenants?${filter}`, { method: "PATCH", headers, body: JSON.stringify(values) });
  if (!r.ok) throw new Error(`Supabase ${r.status}: ${await r.text()}`);
}

export const Route = createFileRoute("/api/public/stripe-webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const secret = process.env["STRIPE_WEBHOOK_SECRET"];
        if (!secret || !process.env["SUPABASE_SERVICE_ROLE_KEY"]) return new Response("Not configured", { status: 500 });
        const body = await request.text();
        if (!(await verifyStripeSignature(body, request.headers.get("stripe-signature"), secret)))
          return new Response("Bad signature", { status: 400 });

        const event = JSON.parse(body) as { type: string; data: { object: { payment_status?: string; client_reference_id?: string | null; amount_total?: number | null; customer?: string | null } } };
        const o = event.data.object;
        try {
          if (event.type === "checkout.session.completed" && o.payment_status === "paid") {
            const tenantId = o.client_reference_id as string | null;
            if (tenantId && /^[0-9a-f-]{36}$/i.test(tenantId)) {
              const p = planFromAmount(o.amount_total);
              await patchTenant(`id=eq.${tenantId}`, {
                subscription_status: "active", requested_plan: null,
                ...(p ? { plan_type: p.plan, billing_period: p.billing } : {}),
                ...(o.customer ? { stripe_customer_id: o.customer } : {}),
              });
            }
          } else if (event.type === "customer.subscription.deleted" && o.customer) {
            await patchTenant(`stripe_customer_id=eq.${encodeURIComponent(o.customer)}`, { subscription_status: "canceled" });
          } else if (event.type === "invoice.payment_failed" && o.customer) {
            await patchTenant(`stripe_customer_id=eq.${encodeURIComponent(o.customer)}`, { subscription_status: "past_due" });
          } else if (event.type === "invoice.paid" && o.customer) {
            await patchTenant(`stripe_customer_id=eq.${encodeURIComponent(o.customer)}`, { subscription_status: "active" });
          }
        } catch (e) {
          console.error("stripe webhook", e);
          return new Response("Update failed", { status: 500 });
        }
        return new Response("ok");
      },
    },
  },
});
