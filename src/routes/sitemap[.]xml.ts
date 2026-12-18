import { createFileRoute } from "@tanstack/react-router";
import { supabase } from "@/lib/supabase";
import { isDemoSlug } from "@/lib/demo";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// List of public pages for Google: every approved salon and its specialists (demo salons excluded).
export const Route = createFileRoute("/sitemap.xml")({
  server: { handlers: {
    GET: async ({ request }) => {
      const origin = new URL(request.url).origin;
      const { data } = await supabase.from("tenants").select("slug,created_at,staff(id,active)").eq("status", "approved");
      const urls: { loc: string; priority: string }[] = [
        { loc: "/", priority: "1.0" }, { loc: "/pricing", priority: "0.6" },
        { loc: "/privacy", priority: "0.2" }, { loc: "/terms", priority: "0.2" },
      ];
      for (const t of (data ?? []) as { slug: string; staff: { id: string; active: boolean | null }[] }[]) {
        if (isDemoSlug(t.slug)) continue;
        urls.push({ loc: `/book/${t.slug}`, priority: "0.9" });
        for (const s of t.staff ?? []) if (s.active !== false) urls.push({ loc: `/pro/${s.id}`, priority: "0.7" });
      }
      const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${
        urls.map((u) => `  <url><loc>${esc(origin + u.loc)}</loc><priority>${u.priority}</priority></url>`).join("\n")}\n</urlset>\n`;
      return new Response(xml, { headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
    },
  } },
});
