import { createFileRoute } from "@tanstack/react-router";
import { nominatimToFeatures } from "@/lib/geocode";

// Address lookups go through our server: no browser CORS/ad-block problems, and we can send the
// identifying User-Agent that the OpenStreetMap services ask for.
//   ?suggest=<text>  → Photon (made for type-ahead)   ?q=<address> → Nominatim (one best match)
const UA = "Primo booking (https://primo-grooming.lovable.app)";

export const Route = createFileRoute("/api/public/geocode")({
  server: { handlers: {
    GET: async ({ request }) => {
      const url = new URL(request.url);
      const suggest = (url.searchParams.get("suggest") ?? "").trim().slice(0, 200);
      const q = (url.searchParams.get("q") ?? "").trim().slice(0, 200);
      if (suggest.length < 3 && q.length < 3) return json([], 400);
      const upstream = suggest
        ? `https://photon.komoot.io/api/?limit=6&bbox=22.3,41.2,28.7,44.3&lat=42.6977&lon=23.3219&q=${encodeURIComponent(suggest)}`
        : `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=bg&accept-language=bg&q=${encodeURIComponent(q)}`;
      const get = async (u: string, ms = 6000) => {
        const res = await fetch(u, { headers: { "User-Agent": UA, Accept: "application/json" }, signal: AbortSignal.timeout(ms) });
        if (!res.ok) throw new Error(String(res.status));
        return res.json() as Promise<unknown>;
      };
      try {
        // Photon gets a short leash: when it's unreachable we'd rather answer from Nominatim fast.
        return json(await get(upstream, suggest ? 1500 : 6000), 200, "public, max-age=3600");
      } catch {
        if (!suggest) return json([], 502);
      }
      // Photon unreachable from here: fall back to Nominatim and answer in Photon's shape.
      try {
        const rows = await get(`https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=5&countrycodes=bg&accept-language=bg&q=${encodeURIComponent(suggest)}`);
        return json({ features: nominatimToFeatures(rows) }, 200, "public, max-age=3600");
      } catch {
        return json({ features: [] }, 502);
      }
    },
  } },
});

function json(body: unknown, status: number, cache = "no-store") {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": cache } });
}

