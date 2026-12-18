// Demo salons (slug "demo-…") are for presenting Primo to barbers. They are hidden from the
// public catalogue unless demo mode is on: open the site once with ?demo=1 (and ?demo=0 to turn it off).
export const isDemoSlug = (slug: string | null | undefined) => !!slug && slug.startsWith("demo-");

const KEY = "primo_demo";

export function demoModeFromUrl(search: string): boolean {
  const v = new URLSearchParams(search).get("demo");
  try {
    if (v === "1") localStorage.setItem(KEY, "1");
    if (v === "0") localStorage.removeItem(KEY);
    return localStorage.getItem(KEY) === "1";
  } catch {
    return v === "1";
  }
}
