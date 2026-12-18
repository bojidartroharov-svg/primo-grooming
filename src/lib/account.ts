import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "./supabase";

export type Provider = "google" | "apple";
export type ClientProfile = { id: string; full_name: string | null; phone: string | null };
export type MyBooking = {
  id: string; start_time: string; status: string; tenant_id: string;
  services: { id: string; name: string; price_bgn: number; duration_minutes: number } | null;
  staff: { id: string; name: string } | null;
  tenants: { name: string; slug: string; address: string | null; city: string | null } | null;
};

/** Signed-in user, kept in sync with Supabase auth (null while signed out). */
export function useUser() {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    void supabase.auth.getUser().then(({ data }) => { setUser(data.user ?? null); setReady(true); });
    const { data } = supabase.auth.onAuthStateChange((_e, session) => setUser(session?.user ?? null));
    return () => data.subscription.unsubscribe();
  }, []);
  return { user, ready };
}

/** Google / Apple sign-in; comes back to `next` on this site. */
export async function signInWith(provider: Provider, next = "/me") {
  const safe = next.startsWith("/") && !next.startsWith("//") ? next : "/me";
  const { error } = await supabase.auth.signInWithOAuth({
    provider,
    options: { redirectTo: `${window.location.origin}${safe}` },
  });
  if (error) throw new Error(/provider is not enabled|Unsupported provider/i.test(error.message)
    ? `Входът с ${provider === "google" ? "Google" : "Apple"} още не е включен.` : error.message);
}

export const displayName = (u: User | null, p?: ClientProfile | null) =>
  p?.full_name || (u?.user_metadata?.["full_name"] as string | undefined) || (u?.user_metadata?.["name"] as string | undefined) || u?.email?.split("@")[0] || "";

export const avatarOf = (u: User | null) => (u?.user_metadata?.["avatar_url"] as string | undefined) ?? (u?.user_metadata?.["picture"] as string | undefined) ?? null;

export async function fetchProfile(userId: string): Promise<ClientProfile | null> {
  const { data, error } = await supabase.from("client_profiles").select("id,full_name,phone").eq("id", userId).maybeSingle();
  return error ? null : (data as ClientProfile | null);
}

export async function saveProfile(userId: string, patch: { full_name?: string | null; phone?: string | null }) {
  const { error } = await supabase.from("client_profiles").upsert({ id: userId, ...patch });
  if (error) throw new Error(error.code === "42P01" ? "Профилите още не са включени (липсва SQL)." : error.message);
}

export async function fetchMyBookings(userId: string): Promise<MyBooking[]> {
  const { data, error } = await supabase.from("appointments")
    .select("id,start_time,status,tenant_id,services(id,name,price_bgn,duration_minutes),staff(id,name),tenants(name,slug,address,city)")
    .eq("client_id", userId).order("start_time", { ascending: false }).limit(50);
  return error || !data ? [] : (data as unknown as MyBooking[]);
}

export async function cancelMyBooking(id: string) {
  const { error } = await supabase.rpc("cancel_my_booking", { p_id: id });
  if (error) throw new Error(/not_cancelable/.test(error.message) ? "Този час вече не може да бъде отказан." : error.message);
}

export async function fetchFavorites(userId: string): Promise<string[]> {
  const { data, error } = await supabase.from("favorites").select("tenant_id").eq("user_id", userId);
  return error || !data ? [] : data.map((r) => r.tenant_id as string);
}

export async function setFavorite(tenantId: string, on: boolean) {
  const { error } = on
    ? await supabase.from("favorites").insert({ tenant_id: tenantId })
    : await supabase.from("favorites").delete().eq("tenant_id", tenantId);
  if (error && error.code !== "23505") throw new Error(error.message);
}

/** Upcoming first (soonest first), then past (newest first). */
export function splitBookings(list: MyBooking[], now = Date.now()) {
  const upcoming = list.filter((b) => Date.parse(b.start_time) >= now && b.status === "confirmed")
    .sort((a, b) => Date.parse(a.start_time) - Date.parse(b.start_time));
  const past = list.filter((b) => !upcoming.includes(b));
  return { upcoming, past };
}

/** Emails a sign-in link (and a code, if the email template shows {{ .Token }}). Creates the account on first use. */
export async function sendEmailCode(email: string, next = "/me") {
  const safe = next.startsWith("/") && !next.startsWith("//") ? next : "/me";
  const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: `${window.location.origin}${safe}`, shouldCreateUser: true } });
  if (error) {
    if (error.status === 429 || /rate limit|security purposes/i.test(error.message)) throw new Error("Изпратихме писмо преди малко. Изчакай минута и опитай пак.");
    if (/invalid/i.test(error.message)) throw new Error("Този имейл не се приема. Провери го.");
    throw new Error("Писмото не беше изпратено. Опитай отново.");
  }
}

export async function verifyEmailCode(email: string, token: string) {
  const { error } = await supabase.auth.verifyOtp({ email, token, type: "email" });
  if (error) throw new Error(/expired|invalid/i.test(error.message) ? "Кодът е грешен или е изтекъл. Поискай нов." : error.message);
}

/** Cancel with the booking link and the phone used for it (no account needed). */
export async function cancelByPhone(id: string, phone: string) {
  const { error } = await supabase.rpc("cancel_booking_by_phone", { p_id: id, p_phone: phone });
  if (!error) return;
  if (/not_cancelable/.test(error.message)) throw new Error("Този час вече е минал или е отказан.");
  if (/not_found/.test(error.message)) throw new Error("Не намерихме час с този телефон. Провери номера.");
  throw new Error("Отказът не мина. Опитай отново или се обади на салона.");
}
