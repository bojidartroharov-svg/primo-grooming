import { describe, it, expect } from "vitest";
import { REGISTER_SCHEDULE, validateRegister } from "@/lib/register";

const base = { name: "Салон", city: "София", address: "ул. 1", lat: "42.69", lng: "23.32", image: "", reviews: "", rating: "", pin: "1234", phone: "0888123456" };

describe("shop registration", () => {
  it("passes with Google reviews link and rating left blank", () => expect(validateRegister(base)).toEqual({}));
  it("requires name, city, address and PIN", () => {
    const e = validateRegister({ ...base, name: "", city: "", address: "", pin: "" });
    expect(Object.keys(e).sort()).toEqual(["address", "city", "name", "pin"]);
  });
  it("requires a valid Bulgarian shop phone", () => {
    expect(validateRegister({ ...base, phone: "" })["phone"]).toBeDefined();
    expect(validateRegister({ ...base, phone: "12345" })["phone"]).toBeDefined();
  });
  it("requires a map location", () => expect(validateRegister({ ...base, lat: "" })["coords"]).toBeDefined());
  it("default schedule: Mon–Sat 09:00–19:00, Sunday closed", () => {
    expect(REGISTER_SCHEDULE["0"]?.active).toBe(false);
    expect(REGISTER_SCHEDULE["6"]).toEqual({ active: true, open_time: "09:00", close_time: "19:00" });
  });
});
