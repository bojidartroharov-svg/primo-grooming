import { describe, expect, it } from "vitest";
import { geocodeQuery, nominatimToFeatures, parseGeocode, parsePhoton, rankSuggestions } from "@/lib/geocode";

describe("geocode", () => {
  it("adds the city unless the address already has it", () => {
    expect(geocodeQuery("ул. Граф Игнатиев 10", "София")).toBe("ул. Граф Игнатиев 10, София");
    expect(geocodeQuery("ул. Граф Игнатиев 10, София", "София")).toBe("ул. Граф Игнатиев 10, София");
    expect(geocodeQuery("  ", "София")).toBe("");
  });
  it("reads the first result", () => {
    expect(parseGeocode([{ lat: "42.69", lon: "23.32" }])).toEqual([42.69, 23.32]);
    expect(parseGeocode([])).toBeNull();
    expect(parseGeocode({})).toBeNull();
  });
});

describe("parsePhoton", () => {
  it("builds labels with street, area and city and drops duplicates", () => {
    const data = { features: [
      { geometry: { coordinates: [23.32, 42.69] }, properties: { street: "Граф Игнатиев", housenumber: "1", city: "София", district: "Център" } },
      { geometry: { coordinates: [23.32, 42.69] }, properties: { street: "Граф Игнатиев", housenumber: "1", city: "София", district: "Център" } },
      { geometry: { coordinates: [23.33, 42.68] }, properties: { name: "Мост на дружбата", street: "бул. Драган Цанков", city: "София" } },
      { properties: { name: "без координати" } },
    ] };
    const r = parsePhoton(data);
    expect(r).toHaveLength(2);
    expect(r[0]).toEqual({ label: "Граф Игнатиев 1, Център, София", address: "Граф Игнатиев 1", city: "София", point: [42.69, 23.32] });
    expect(r[1]?.label).toBe("Мост на дружбата · бул. Драган Цанков, София");
  });
});

describe("nominatimToFeatures", () => {
  it("turns Nominatim rows into suggestions", () => {
    const f = nominatimToFeatures([{ lat: "42.69", lon: "23.32", name: "", address: { road: "Граф Игнатиев", house_number: "10", city: "София", suburb: "Център" } }]);
    expect(parsePhoton({ features: f })).toEqual([{ label: "Граф Игнатиев 10, Център, София", address: "Граф Игнатиев 10", city: "София", point: [42.69, 23.32] }]);
  });
});

describe("rankSuggestions", () => {
  const mk = (address: string, city: string) => ({ label: `${address}, ${city}`, address, city, point: [0, 0] as [number, number] });
  it("puts the typed city and house number first", () => {
    const r = rankSuggestions([mk("Витоша 40", "Банкя"), mk("бул. Витоша", "София"), mk("бул. Витоша 40", "София")], "витоша 40", "София");
    expect(r.map((x) => x.label)).toEqual(["бул. Витоша 40, София", "бул. Витоша, София", "Витоша 40, Банкя"]);
  });
});
