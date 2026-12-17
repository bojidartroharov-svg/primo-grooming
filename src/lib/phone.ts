// Bulgarian phone numbers in any common spelling:
//   0888 123 456 · 088-812-3456 · (088) 812 3456 · +359 888 123 456 · 00359888123456 · 359888123456
//   02 987 6543 (Sofia) · 032 123 456 (Plovdiv) · 052 123 456 (Varna) · 0700 12 345 · 0800 12 345
// Mobile (087/088/089/098/099) has 9 digits after the leading 0; landlines and service numbers have 8.

const MOBILE = /^0(87|88|89|98|99)\d{7}$/;
const OTHER = /^0[2-9]\d{7}$/;

/** "0XXXXXXXXX" for a valid Bulgarian number, otherwise null. */
export function normalizeBgPhone(input: string): string | null {
  let n = input.trim().replace(/[\s\-().\/]/g, "");
  if (n.startsWith("+359")) n = "0" + n.slice(4);
  else if (n.startsWith("00359")) n = "0" + n.slice(5);
  else if (/^359\d{8,9}$/.test(n)) n = "0" + n.slice(3);
  else if (/^[2-9]\d{7,8}$/.test(n)) n = "0" + n; // typed without the leading 0
  if (n.startsWith("00")) n = n.slice(1); // "+359 0888…" style typo
  if (/^0(87|88|89|98|99)/.test(n)) return MOBILE.test(n) ? n : null;
  return OTHER.test(n) ? n : null;
}

export const isBgPhone = (input: string) => normalizeBgPhone(input) !== null;

/** International form, e.g. +359888123456. */
export function toE164(input: string): string | null {
  const n = normalizeBgPhone(input);
  return n ? `+359${n.slice(1)}` : null;
}

export const PHONE_ERR = "Въведете валиден български номер, напр. 0888 123 456 или 02 987 6543.";
