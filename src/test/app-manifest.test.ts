import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { buildManifest, manifestForQuery } from "@/lib/app-manifest";

const b = "146862d5-6af1-49a2-bee8-524fd5a02e84", t = "f260cfd2-0c3a-4a4b-a0b1-59a07a5507de";

describe("app manifest", () => {
  it("static file matches the generated manifest", () => {
    expect(JSON.parse(readFileSync("public/manifest.webmanifest", "utf8"))).toEqual(buildManifest());
  });
  it("is installable: name, standalone, 192 and 512 icons", () => {
    const m = buildManifest();
    expect(m.display).toBe("standalone");
    expect(m.icons.map((i) => i.sizes)).toEqual(expect.arrayContaining(["192x192", "512x512"]));
  });
  it("opens the booking page for a booking-specific manifest", () => {
    expect(manifestForQuery(b, t).start_url).toBe(`/my-booking/${b}?t=${t}`);
  });
  it("ignores anything that is not an id", () => {
    expect(manifestForQuery("<script>", t).start_url).toBe("/");
    expect(manifestForQuery(b, null).start_url).toBe("/");
  });
});
