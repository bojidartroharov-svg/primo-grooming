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
