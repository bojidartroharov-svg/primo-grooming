// Web app manifest: lets the site be installed like an app (Android: "Install app",
// iPhone: Share → "Add to Home Screen"). Installed apps can receive booking reminders.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function buildManifest(startUrl = "/") {
  return {
    id: "/",
    name: "Primo — бръснарници",
    short_name: "Primo",
    description: "Намери бръснарница, запиши час и получавай напомняния.",
    lang: "bg",
    dir: "ltr",
    start_url: startUrl,
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#0b0b0c",
    theme_color: "#0b0b0c",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}

/** Page an installed app opens for a booking, so the client can switch on its reminders there. */
export function bookingAppPath(bookingId: string, tenantId: string) {
  return `/my-booking/${bookingId}?t=${tenantId}`;
}

/** Manifest URL whose start page is that booking (used on iPhone before "Add to Home Screen"). */
export function bookingManifestUrl(bookingId: string, tenantId: string) {
  return `/api/public/manifest?b=${bookingId}&t=${tenantId}`;
}

export function manifestForQuery(b: string | null, t: string | null) {
  return buildManifest(b && t && UUID.test(b) && UUID.test(t) ? bookingAppPath(b, t) : "/");
}

export const isUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);
