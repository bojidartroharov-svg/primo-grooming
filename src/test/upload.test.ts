import { describe, expect, it } from "vitest";
import { checkImage } from "@/lib/upload";

const MB = 1024 * 1024;

describe("checkImage", () => {
  it("accepts a 5 MB PNG", () => expect(checkImage({ type: "image/png", size: 5 * MB })).toBeNull());
  it("rejects files over 5 MB", () => expect(checkImage({ type: "image/jpeg", size: 5 * MB + 1 })).not.toBeNull());
  it("rejects GIF", () => expect(checkImage({ type: "image/gif", size: 1000 })).not.toBeNull());
  it("accepts WEBP", () => expect(checkImage({ type: "image/webp", size: 1000 })).toBeNull());
});
