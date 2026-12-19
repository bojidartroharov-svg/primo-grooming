export const RECOVERY_FLAG = "primo_password_recovery";

export function isRecoveryHash(hash: string): boolean {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  return params.get("type") === "recovery" && !params.has("error") && !params.has("error_code");
}

export function passwordRecoveryError(password: string, confirmation: string): string | null {
  if (password.length < 8) return "Паролата трябва да е поне 8 символа.";
  if (password !== confirmation) return "Паролите не съвпадат.";
  return null;
}