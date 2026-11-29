/**
 * Iranian mobile phone helpers shared by the form and CSV import. Pure functions.
 */
import { toLatinDigits } from "./normalize";

/** Converts typed phone numbers to the 09xxxxxxxxx form (handles Persian digits, +98, spaces). */
export function normalizePhone(value: string): string {
  let phone = toLatinDigits(value).replace(/[\s\-()]/g, "");
  if (phone.startsWith("+98")) phone = `0${phone.slice(3)}`;
  else if (phone.startsWith("0098")) phone = `0${phone.slice(4)}`;
  else if (/^98\d{10}$/.test(phone)) phone = `0${phone.slice(2)}`;
  else if (/^9\d{9}$/.test(phone)) phone = `0${phone}`;
  return phone;
}

/** True when the value is a valid mobile number after normalization (09 + 9 digits). */
export function isValidMobile(value: string): boolean {
  return /^09\d{9}$/.test(normalizePhone(value));
}
