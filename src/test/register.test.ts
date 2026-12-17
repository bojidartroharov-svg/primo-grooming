import { describe, it, expect } from "vitest";
import { REGISTER_SCHEDULE, validateRegister } from "@/lib/register";

const base = { name: "Салон", city: "София", address: "ул. 1", lat: "42.69", lng: "23.32", image: "", reviews: "", rating: "", phone: "0888123456", email: "a@b.bg", password: "parola123" };

describe("shop registration", () => {
  it("passes with Google reviews link and rating left blank", () => expect(validateRegister(base)).toEqual({}));
  it("requires name, city, address, email and password", () => {
    const e = validateRegister({ ...base, name: "", city: "", address: "", email: "", password: "" });
    expect(Object.keys(e).sort()).toEqual(["address", "city", "email", "name", "password"]);
  });
  it("requires a valid Bulgarian shop phone", () => {
    expect(validateRegister({ ...base, phone: "" })["phone"]).toBeDefined();
    expect(validateRegister({ ...base, phone: "12345" })["phone"]).toBeDefined();
  });
  it("password needs at least 8 characters", () => {
    expect(validateRegister({ ...base, password: "1234567" })["password"]).toBeDefined();
    expect(validateRegister({ ...base, password: "12345678" })["password"]).toBeUndefined();
  });
  it("requires a map location", () => expect(validateRegister({ ...base, lat: "" })["coords"]).toBeDefined());
  it("default schedule: Mon–Sat 09:00–19:00, Sunday closed", () => {
    expect(REGISTER_SCHEDULE["0"]?.active).toBe(false);
    expect(REGISTER_SCHEDULE["6"]).toEqual({ active: true, open_time: "09:00", close_time: "19:00" });
  });
});

import { registerErrorMessage } from "@/lib/register";
describe("registerErrorMessage", () => {
  it("points to the email field for an undeliverable address", () => {
    expect(registerErrorMessage({ code: "email_address_invalid", message: 'Email address "a@example.com" is invalid' }))
      .toEqual({ field: "email", message: expect.stringContaining("имейл") });
  });
  it("recognises an existing account", () => {
    expect(registerErrorMessage({ message: "User already registered" }).field).toBe("email");
  });
  it("flags a weak password", () => {
    expect(registerErrorMessage({ code: "weak_password", message: "Password should be..." }).field).toBe("password");
  });
  it("explains rate limits", () => {
    expect(registerErrorMessage({ code: "over_email_send_rate_limit", status: 429 }).message).toMatch(/Изчакайте/);
  });
  it("flags a taken salon name", () => {
    expect(registerErrorMessage({ code: "23505", message: "duplicate key value violates unique constraint" }).field).toBe("name");
  });
  it("falls back to a generic message", () => {
    expect(registerErrorMessage(new Error("boom")).field).toBeUndefined();
  });
});
