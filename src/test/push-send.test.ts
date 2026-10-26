import { afterEach, describe, expect, it, vi } from "vitest";
import { sendOwnerNotification } from "@/lib/push";

const input = {
  tenant_id: "146862d5-6af1-49a2-bee8-524fd5a02e84",
  phone_number: "0888123456",
  message: "Напомняне за вашия час.",
  accessToken: "owner-token",
};

function responseOf(status: number, body: string) {
  return new Response(body, { status, headers: { "Content-Type": "application/json" } });
}

describe("manual notification send", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("shows the exact error text from a non-200 JSON response", async () => {
    const fetchFn = vi.fn().mockResolvedValue(responseOf(403, JSON.stringify({ error: "Нямате достъп до този салон." })));
    await expect(sendOwnerNotification(input, fetchFn as unknown as typeof fetch)).rejects.toThrow("Нямате достъп до този салон.");
  });

  it("shows plain-text error bodies verbatim", async () => {
    const fetchFn = vi.fn().mockResolvedValue(responseOf(503, "Известията още не са настроени."));
    await expect(sendOwnerNotification(input, fetchFn as unknown as typeof fetch)).rejects.toThrow("Известията още не са настроени.");
  });

  it("shows network failures as the error message", async () => {
    const fetchFn = vi.fn().mockRejectedValue(new Error("network down"));
    await expect(sendOwnerNotification(input, fetchFn as unknown as typeof fetch)).rejects.toThrow("network down");
  });

  it("sends the owner token and returns sent/failed counts on 200", async () => {
    const fetchFn = vi.fn().mockResolvedValue(responseOf(200, JSON.stringify({ sent: 2, failed: 0 })));
    await expect(sendOwnerNotification(input, fetchFn as unknown as typeof fetch)).resolves.toEqual({ sent: 2, failed: 0, results: [] });
    const [, init] = fetchFn.mock.calls[0] as [string, RequestInit];
    expect(init.headers).toMatchObject({ Authorization: "Bearer owner-token" });
  });
});
