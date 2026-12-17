import { createFileRoute } from "@tanstack/react-router";
import { manifestForQuery } from "@/lib/app-manifest";

// Same manifest as /manifest.webmanifest, but the installed app opens on the client's booking.
export const Route = createFileRoute("/api/public/manifest")({
  server: { handlers: {
    GET: ({ request }) => {
      const url = new URL(request.url);
      return new Response(JSON.stringify(manifestForQuery(url.searchParams.get("b"), url.searchParams.get("t"))), {
        headers: { "Content-Type": "application/manifest+json; charset=utf-8", "Cache-Control": "no-store" },
      });
    },
  } },
});
