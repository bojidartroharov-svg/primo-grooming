/** Address → map point via OpenStreetMap's free geocoder (Bulgaria only, Bulgarian names). */
export type LatLng = [number, number];

export function geocodeQuery(address: string, city: string): string {
  const a = address.trim();
  const c = city.trim();
  if (!a) return "";
  return c && !a.toLowerCase().includes(c.toLowerCase()) ? `${a}, ${c}` : a;
}

export function parseGeocode(data: unknown): LatLng | null {
  if (!Array.isArray(data) || !data.length) return null;
  const lat = Number((data[0] as { lat?: string }).lat);
  const lng = Number((data[0] as { lon?: string }).lon);
  return Number.isFinite(lat) && Number.isFinite(lng) ? [lat, lng] : null;
}

export async function geocodeAddress(address: string, city: string): Promise<LatLng | null> {
  const q = geocodeQuery(address, city);
  if (!q) return null;
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=bg&accept-language=bg&q=${encodeURIComponent(q)}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error("geocode");
  return parseGeocode(await res.json());
}

/** The phone's own location (asks for permission). */
export function currentPosition(): Promise<LatLng> {
  return new Promise((resolve, reject) => {
    if (!("geolocation" in navigator)) return reject(new Error("Телефонът не поддържа местоположение."));
    navigator.geolocation.getCurrentPosition(
      (p) => resolve([p.coords.latitude, p.coords.longitude]),
      () => reject(new Error("Няма достъп до местоположението. Разреши го или напиши адреса.")),
      { enableHighAccuracy: true, timeout: 10000 },
    );
  });
}

/** One address suggestion while typing. */
export type AddressSuggestion = { label: string; address: string; city: string; point: LatLng };

type PhotonFeature = {
  geometry?: { coordinates?: [number, number] };
  properties?: { name?: string; street?: string; housenumber?: string; city?: string; town?: string; village?: string; district?: string; locality?: string; type?: string };
};

/** Photon (OpenStreetMap search made for type-ahead) results → our suggestions, best first, no duplicates. */
export function parsePhoton(data: unknown): AddressSuggestion[] {
  const features = (data as { features?: PhotonFeature[] } | null)?.features;
  if (!Array.isArray(features)) return [];
  const out: AddressSuggestion[] = [];
  const seen = new Set<string>();
  for (const f of features) {
    const p = f.properties ?? {};
    const c = f.geometry?.coordinates;
    if (!c || !Number.isFinite(c[0]) || !Number.isFinite(c[1])) continue;
    const street = p.street ? [p.street, p.housenumber].filter(Boolean).join(" ") : "";
    const address = street || p.name || "";
    if (!address) continue;
    const city = p.city || p.town || p.village || "";
    const area = p.district || p.locality || "";
    const place = p.name && street && p.name !== street ? `${p.name} · ` : "";
    const label = `${place}${address}${[area, city].filter((x) => x && x !== address).map((x) => `, ${x}`).join("")}`;
    if (seen.has(label)) continue;
    seen.add(label);
    out.push({ label, address, city, point: [c[1], c[0]] });
  }
  return out;
}

/** Suggestions for what the person has typed so far (Bulgaria only). */
export async function suggestAddresses(text: string, city: string, signal?: AbortSignal): Promise<AddressSuggestion[]> {
  const q = geocodeQuery(text, city);
  if (text.trim().length < 3) return [];
  const url = `https://photon.komoot.io/api/?limit=6&bbox=22.3,41.2,28.7,44.3&lat=42.6977&lon=23.3219&q=${encodeURIComponent(q)}`;
  const res = await fetch(url, signal ? { signal } : {});
  if (!res.ok) return [];
  return parsePhoton(await res.json());
}
