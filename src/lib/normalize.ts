/**
 * Text and digit normalization helpers shared by search, money parsing and display.
 * Pure functions only.
 */

const PERSIAN_ZERO = 0x06f0;
const ARABIC_ZERO = 0x0660;
const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";

/** Converts Persian (۰-۹) and Arabic-Indic (٠-٩) digits to latin digits. */
export function toLatinDigits(value: string): string {
  return (value ?? "").replace(/[\u06F0-\u06F9\u0660-\u0669]/g, (char) => {
    const code = char.charCodeAt(0);
    return String(code - (code >= PERSIAN_ZERO ? PERSIAN_ZERO : ARABIC_ZERO));
  });
}

/** Converts latin digits to Persian digits for display. */
export function toPersianDigits(value: string | number): string {
  return String(value).replace(/\d/g, (digit) => PERSIAN_DIGITS[Number(digit)] ?? digit);
}

/**
 * Normalizes text for searching: unifies Arabic/Persian letter variants, digits,
 * half-spaces and case, so «۲۰۶», «206», «صندوق‌دار» and «صندوق دار» all compare equal.
 * Decimal separators are NOT touched here; money parsing handles them itself.
 */
export function normalizeText(value: string): string {
  return toLatinDigits(value ?? "")
    .replace(/[\u200C\u200D]/g, " ")
    .replace(/ي/g, "ی")
    .replace(/ى/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/\s+/g, " ")
    .toLowerCase()
    .trim();
}

/** Formats an integer with Persian digits and thousands separators. */
export function formatNumericLabel(value: number | null): string {
  if (value === null || Number.isNaN(value)) return "";
  return toPersianDigits(Math.round(value).toLocaleString("en-US")).replace(/,/g, "٬");
}
