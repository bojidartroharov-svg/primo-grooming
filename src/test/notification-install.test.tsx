import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/push.functions", () => ({ getPushPublicKey: vi.fn(), savePushSubscription: vi.fn() }));
vi.mock("@/lib/push", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/lib/push")>(),
  enableBookingPush: vi.fn().mockResolvedValue("enabled"),
}));

import { NotificationInstallButton } from "@/components/NotificationInstallButton";
import { enableBookingPush } from "@/lib/push";

const booking = { booking_id: "146862d5-6af1-49a2-bee8-524fd5a02e84", tenant_id: "146862d5-6af1-49a2-bee8-524fd5a02e84", phone_number: "0888123456" };

describe("browser notification eligibility", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal("isSecureContext", true);
    vi.stubGlobal("Notification", { permission: "default" });
    vi.stubGlobal("PushManager", class {});
    vi.stubGlobal("navigator", { userAgent: "Chrome Android", standalone: false, serviceWorker: {} });
  });
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

  it("opens the modal and activates push when the main button is clicked", async () => {
    const view = render(<NotificationInstallButton booking={booking} />);
    const btn = await view.findByRole("button", { name: /ВКЛЮЧИ ИЗВЕСТИЯТА/ });
    expect(enableBookingPush).not.toHaveBeenCalled();
    fireEvent.click(btn);
    await waitFor(() => expect(enableBookingPush).toHaveBeenCalledWith(booking, expect.any(Function), expect.any(Function)));
  });

  it("shows install steps on non-installed iPhone instead of activating push", async () => {
    vi.stubGlobal("navigator", { userAgent: "iPhone Safari", standalone: false, serviceWorker: {} });
    const view = render(<NotificationInstallButton booking={booking} />);
    await view.findByText(/Добави към началния екран/);
    expect(view.queryByRole("button", { name: /ВКЛЮЧИ ИЗВЕСТИЯТА/ })).toBeNull();
    expect(enableBookingPush).not.toHaveBeenCalled();
  });

  it("allows installed iPhone apps to activate push", async () => {
    vi.stubGlobal("navigator", { userAgent: "iPhone Safari", standalone: true, serviceWorker: {} });
    const view = render(<NotificationInstallButton booking={booking} />);
    fireEvent.click(await view.findByRole("button", { name: /ВКЛЮЧИ ИЗВЕСТИЯТА/ }));
    await waitFor(() => expect(enableBookingPush).toHaveBeenCalledWith(booking, expect.any(Function), expect.any(Function)));
  });

  it("does not activate push in unsupported browsers", () => {
    vi.stubGlobal("navigator", { userAgent: "Desktop", standalone: false });
    const view = render(<NotificationInstallButton booking={booking} />);
    expect(view.queryByRole("button")).toBeNull();
    expect(enableBookingPush).not.toHaveBeenCalled();
  });
});