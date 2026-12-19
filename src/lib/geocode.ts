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
  const res = await fetch(`/api/public/geocode?q=${encodeURIComponent(q)}`, { signal: AbortSignal.timeout(10000) });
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

/** Best first: same city as typed, then a house-number match when the person typed a number. */
export function rankSuggestions(items: AddressSuggestion[], text: string, city: string): AddressSuggestion[] {
  const c = city.trim().toLowerCase();
  const num = text.match(/\d+[а-яa-z]?/i)?.[0]?.toLowerCase();
  const score = (s: AddressSuggestion) =>
    (c && s.city.toLowerCase() === c ? 2 : 0) + (num && s.address.toLowerCase().endsWith(` ${num}`) ? 1 : 0);
  return items.map((s, i) => ({ s, i, k: score(s) })).sort((a, b) => b.k - a.k || a.i - b.i).map((x) => x.s);
}

/** Suggestions for what the person has typed so far (Bulgaria only). */
export async function suggestAddresses(text: string, city: string, signal?: AbortSignal): Promise<AddressSuggestion[]> {
  const q = geocodeQuery(text, city);
  if (text.trim().length < 3) return [];
  const init = signal ? { signal } : {};
  // Straight to Photon from the browser first (fast, spreads load); our server is the fallback.
  try {
    const direct = await fetch(`https://photon.komoot.io/api/?limit=6&bbox=22.3,41.2,28.7,44.3&lat=42.6977&lon=23.3219&q=${encodeURIComponent(q)}`, init);
    if (direct.ok) return rankSuggestions(parsePhoton(await direct.json()), text, city);
  } catch (e) {
    if (signal?.aborted) throw e;
  }
  const res = await fetch(`/api/public/geocode?suggest=${encodeURIComponent(q)}`, init);
  if (!res.ok) return [];
  return rankSuggestions(parsePhoton(await res.json()), text, city);
}

type NominatimAddress = { road?: string; house_number?: string; city?: string; town?: string; village?: string; suburb?: string; city_district?: string; quarter?: string };
type NominatimRow = { lat?: string; lon?: string; name?: string; address?: NominatimAddress };

export function nominatimToFeatures(rows: unknown) {
  if (!Array.isArray(rows)) return [];
  return (rows as NominatimRow[]).map((r) => {
    const a: NominatimAddress = r.address ?? {};
    return {
      geometry: { coordinates: [Number(r.lon), Number(r.lat)] },
      properties: {
        name: r.name && r.name !== a.road ? r.name : undefined,
        street: a.road, housenumber: a.house_number,
        city: a.city ?? a.town ?? a.village, district: a.suburb ?? a.city_district ?? a.quarter,
      },
    };
  });
}
