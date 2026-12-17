import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchTenants } from "@/lib/supabase";

afterEach(() => vi.unstubAllGlobals());

describe("shop discovery requests", () => {
  it("requests only approved, paid shops and bounds the request with an abort signal", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("[]", {
      status: 200,
      headers: { "Content-Type": "application/json" },
    }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(fetchTenants()).resolves.toEqual([]);

    const [url, options] = fetchMock.mock.calls[0] as [string, RequestInit];
    const params = new URL(url).searchParams;
    expect(params.get("status")).toBe("eq.approved");
    expect(params.get("subscription_status")).toBe("eq.active");
    expect(options.signal).toBeInstanceOf(AbortSignal);
  });

  it("does not disguise a service failure as an empty list of shops", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ message: "Service unavailable" }), {
      status: 403,
      headers: { "Content-Type": "application/json" },
    })));

    await expect(fetchTenants()).rejects.toThrow("Service unavailable");
  });
});