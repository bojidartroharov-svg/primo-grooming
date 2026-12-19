export const RECOVERY_FLAG = "primo_password_recovery";

/** The URL hash as the page was opened. Supabase reads the tokens from it and then wipes it,
 *  so we keep a copy from before that happens (this module loads before the client starts). */
export const LANDING_HASH = typeof window === "undefined" ? "" : window.location.hash;

/** Supabase puts error_code=otp_expired etc. in the hash when a link is old or already used. */
export function linkErrorInHash(hash: string): boolean {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  return params.has("error") || params.has("error_code");
}

export function isRecoveryHash(hash: string): boolean {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  return params.get("type") === "recovery" && !params.has("error") && !params.has("error_code");
}

export function passwordRecoveryError(password: string, confirmation: string): string | null {
  if (password.length < 8) return "Паролата трябва да е поне 8 символа.";
  if (password !== confirmation) return "Паролите не съвпадат.";
  return null;
}