import { createFileRoute } from "@tanstack/react-router";

// Crawlers: public pages yes, private/one-off pages no, and where the sitemap is.
export const Route = createFileRoute("/robots.txt")({
  server: { handlers: {
    GET: ({ request }) => {
      const origin = new URL(request.url).origin;
      const body = ["User-agent: *", "Allow: /",
        ...["/admin", "/me", "/login", "/cancel/", "/review/", "/remind", "/my-booking/", "/reset-password", "/api/"].map((p) => `Disallow: ${p}`),
        "", `Sitemap: ${origin}/sitemap.xml`, ""].join("\n");
      return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=86400" } });
    },
  } },
});
