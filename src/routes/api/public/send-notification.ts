import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_URL, SUPABASE_KEY } from "@/lib/supabase";
import { pushMessageInput } from "@/lib/push-schema";

export const Route = createFileRoute("/api/public/send-notification")({
  server: { handlers: {
    POST: async ({ request }) => {
      const token = request.headers.get("Authorization");
      if (!token?.startsWith("Bearer ")) return Response.json({ error: "Необходим е вход." }, { status: 401 });
      const owner = createClient(SUPABASE_URL, SUPABASE_KEY, {
        auth: { persistSession: false, autoRefreshToken: false },
        global: { headers: { Authorization: token } },
      });
      const { data: identity, error: authError } = await owner.auth.getUser(token.slice(7));
      if (authError || !identity.user) return Response.json({ error: "Необходим е вход." }, { status: 401 });
      if (Number(request.headers.get("content-length")) > 4096) return Response.json({ error: "Твърде голяма заявка." }, { status: 413 });
      let input;
      try { input = pushMessageInput.parse(await request.json()); }
      catch { return Response.json({ error: "Невалидни данни." }, { status: 400 }); }
      // Verify the caller against the original shop database, not the new push store.
      const { data: tenant } = await owner.from("tenants").select("id,name")
        .eq("id", input.tenant_id).eq("owner_id", identity.user.id).eq("status", "approved").eq("subscription_status", "active").maybeSingle();
      if (!tenant) return Response.json({ error: "Нямате достъп до този салон." }, { status: 403 });
      const publicKey = process.env["VAPID_PUBLIC_KEY"];
      const privateKey = process.env["VAPID_PRIVATE_KEY"];
      const subject = process.env["VAPID_SUBJECT"];
      if (!publicKey || !privateKey || !subject) return Response.json({ error: "Известията още не са настроени." }, { status: 503 });
      try {
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { buildPushPayload } = await import("@block65/webcrypto-web-push");
        const { isPushEndpoint } = await import("@/lib/push-schema");
        const { data: subscriptions, error } = await supabaseAdmin.rpc("claim_push_delivery", { p_tenant: input.tenant_id, p_phone: input.phone_number });
        if (error) throw error;
        let sent = 0;
        let failed = 0;
        for (const subscription of subscriptions ?? []) {
          if (!isPushEndpoint(subscription.endpoint)) { failed++; continue; }
          try {
            const payload = await buildPushPayload({ data: JSON.stringify({ title: tenant.name, body: input.message }), options: { ttl: 3600 } }, {
              endpoint: subscription.endpoint, expirationTime: null, keys: { p256dh: subscription.p256dh, auth: subscription.auth },
            }, { publicKey, privateKey, subject });
            const result = await fetch(subscription.endpoint, { ...payload, redirect: "manual", signal: AbortSignal.timeout(10000) });
            if (result.status === 404 || result.status === 410) await supabaseAdmin.from("push_subscriptions").delete().eq("id", subscription.id);
            if (result.ok) sent++; else failed++;
          } catch { failed++; }
        }
        if (!subscriptions?.length) {
          const { count } = await supabaseAdmin.from("push_subscriptions").select("id", { count: "exact", head: true })
            .eq("tenant_id", input.tenant_id).eq("phone_number", input.phone_number);
          if (count) return Response.json({ error: "Изчакайте 30 секунди преди да изпратите ново известие до този клиент." }, { status: 429 });
          return Response.json({ error: "Клиентът не е включил известия. Той трябва да натисне „Включи известия за час“ след като запази часа (на iPhone — първо да добави сайта на началния екран)." }, { status: 404 });
        }
        return Response.json({ sent, failed }, { headers: { "Cache-Control": "no-store" } });
      } catch {
        return Response.json({ error: "Неуспешно изпращане на известието." }, { status: 502 });
      }
    },
  } },
});