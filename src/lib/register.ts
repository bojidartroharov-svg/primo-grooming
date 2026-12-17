import { DEFAULT_WEEK, type WeekSchedule } from "./slots";

const BG: Record<string, string> = {
  а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ж: "zh", з: "z", и: "i", й: "y", к: "k", л: "l", м: "m",
  н: "n", о: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f", х: "h", ц: "ts", ч: "ch", ш: "sh",
  щ: "sht", ъ: "a", ь: "y", ю: "yu", я: "ya",
};

export function slugify(name: string) {
  const s = name
    .toLowerCase()
    .split("")
    .map((c) => BG[c] ?? c)
    .join("")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return s || "salon";
}

/** New shops: Mon–Sat 09:00–19:00, Sunday closed. */
export const REGISTER_SCHEDULE: WeekSchedule = Object.fromEntries(
  Object.keys(DEFAULT_WEEK).map((k) => [
    k,
    { active: k !== "0", open_time: "09:00", close_time: "19:00" },
  ]),
);

export type RegisterInput = {
  name: string; city: string; address: string; lat: string; lng: string;
  image: string; reviews: string; rating: string; phone: string;
  email: string; password: string;
};

export function validateRegister(f: RegisterInput): Record<string, string> {
  const e: Record<string, string> = {};
  if (!f.name.trim()) e["name"] = "Въведете име на салона.";
  if (!f.city.trim()) e["city"] = "Въведете град.";
  if (!PHONE_RE.test(f.phone.replace(/\s+/g, ""))) e["phone"] = "Моля, въведете валиден български телефонен номер (напр. 0888123456).";
  if (!f.address.trim()) e["address"] = "Въведете адрес.";
  const lat = Number(f.lat), lng = Number(f.lng);
  if (f.lat === "" || f.lng === "" || Number.isNaN(lat) || Number.isNaN(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180)
    e["coords"] = "Посочете местоположение на картата.";
  const url = (v: string) => v.trim() === "" || /^https:\/\/\S+$/.test(v.trim());
  if (!url(f.image)) e["image"] = "Линкът трябва да започва с https://";
  if (!url(f.reviews)) e["reviews"] = "Линкът трябва да започва с https://";
  if (f.rating.trim() !== "") {
    const r = Number(f.rating.replace(",", "."));
    if (Number.isNaN(r) || r < 0 || r > 5) e["rating"] = "Оценката трябва да е между 0 и 5.";
  }
  if (!EMAIL_RE.test(f.email.trim())) e["email"] = "Въведете валиден имейл.";
  if (f.password.length < 8) e["password"] = "Паролата трябва да е поне 8 символа.";
  return e;
}

export const PHONE_RE = /^(\+359|0)8[7-9]\d{7}$/;
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Field + message for a failed sign-up, so the owner knows exactly what to fix. */
export function registerErrorMessage(err: unknown): { field?: string; message: string } {
  const e = (err ?? {}) as { code?: string; message?: string; status?: number };
  const code = e.code ?? "";
  const msg = (e.message ?? "").toLowerCase();
  if (code === "user_already_exists" || code === "email_exists" || /already (been )?registered|already exists/.test(msg))
    return { field: "email", message: "Този имейл вече е регистриран. Влезте от страницата за вход." };
  if (code === "email_address_invalid" || /email address .* is invalid|invalid email/.test(msg))
    return { field: "email", message: "Този имейл не се приема. Използвайте реален адрес, на който получавате поща." };
  if (code === "email_address_not_authorized")
    return { field: "email", message: "В момента не можем да изпратим имейл до този адрес. Опитайте с друг или се свържете с нас." };
  if (code === "weak_password" || /password/.test(msg))
    return { field: "password", message: "Паролата е твърде слаба. Използвайте поне 8 символа с букви и цифри." };
  if (code.startsWith("over_") || e.status === 429 || /rate limit/.test(msg))
    return { message: "Твърде много опити. Изчакайте няколко минути и опитайте отново." };
  if (code === "23505" || /duplicate key|slug/.test(msg))
    return { field: "name", message: "Вече има салон с това име. Добавете квартал или град, напр. „Primo Лозенец“." };
  if (/fetch|network|timeout/.test(msg))
    return { message: "Няма връзка със сървъра. Проверете интернета и опитайте отново." };
  return { message: "Регистрацията не успя. Опитайте отново след малко." };
}
