import { describe, expect, it } from "vitest";
import { geocodeQuery, parseGeocode } from "@/lib/geocode";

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
