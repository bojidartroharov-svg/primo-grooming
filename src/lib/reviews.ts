import { supabase } from "./supabase";

export type Review = { id: string; tenant_id: string; staff_id: string | null; service_id: string | null; rating: number; comment: string | null; client_first_name: string | null; created_at: string };
export type ShopRating = { avg: number; count: number };

const COLS = "id,tenant_id,staff_id,service_id,rating,comment,client_first_name,created_at";

/** Average rating per salon from verified reviews. Empty if reviews aren't set up yet. */
export async function fetchRatings(): Promise<Record<string, ShopRating>> {
  const { data, error } = await supabase.from("tenant_ratings").select("tenant_id,avg_rating,review_count");
  if (error || !data) return {};
  return Object.fromEntries((data as { tenant_id: string; avg_rating: number; review_count: number }[])
    .map((r) => [r.tenant_id, { avg: Number(r.avg_rating), count: r.review_count }]));
}

export async function fetchReviews(tenantId: string, limit = 20): Promise<Review[]> {
  const { data, error } = await supabase.from("reviews").select(COLS).eq("tenant_id", tenantId).order("created_at", { ascending: false }).limit(limit);
  return error || !data ? [] : (data as Review[]);
}

const ERRORS: Record<string, string> = {
  not_found: "Не намерихме посещение с този телефон. Провери номера.",
  not_yet: "Ще можеш да оставиш отзив след посещението.",
  too_late: "Отзиви се приемат до 30 дни след посещението.",
  already: "Вече си оставил отзив за това посещение. Благодарим!",
  bad_rating: "Избери оценка от 1 до 5 звезди.",
};

export async function submitReview(appointmentId: string, phone: string, rating: number, comment: string) {
  const { error } = await supabase.rpc("submit_review", { p_appointment: appointmentId, p_phone: phone, p_rating: rating, p_comment: comment });
  if (!error) return;
  const code = Object.keys(ERRORS).find((k) => error.message.includes(k));
  throw new Error(code ? ERRORS[code] : "Отзивът не беше записан. Опитай отново.");
}

export function reviewMessage(clientName: string, url: string) {
  const first = clientName.trim().split(/\s+/)[0] ?? "";
  return `Здравей${first ? `, ${first}` : ""}! Благодарим, че беше при нас. Ще ни оцениш ли? Отнема 10 секунди: ${url}`;
}

/** sms: link with a prefilled message (iPhone uses "&body=", Android "?body="). */
export function smsLink(phone: string, body: string, ios: boolean) {
  return `sms:${phone.replace(/[^\d+]/g, "")}${ios ? "&" : "?"}body=${encodeURIComponent(body)}`;
}

export function formatReviewDate(iso: string) {
  return new Date(iso).toLocaleDateString("bg-BG", { day: "numeric", month: "long", timeZone: "Europe/Sofia" });
}

export async function fetchStaffReviews(staffId: string, limit = 30): Promise<Review[]> {
  const { data, error } = await supabase.from("reviews").select(COLS).eq("staff_id", staffId).order("created_at", { ascending: false }).limit(limit);
  return error || !data ? [] : (data as Review[]);
}
