/**
 * Money helpers. Prices are stored as integers in MILLION toman
 * (2.2 billion toman -> 2200). The UI inputs and searches in BILLIONS.
 */
import { formatNumericLabel, toLatinDigits } from "./normalize";

const MILLIONS_PER_BILLION = 1000;
// Sanity cap (1000 billion) so an accidental extra digit is rejected, not stored.
const MAX_MILLION = 1_000_000;

/**
 * Parses a billion-toman text input into million toman.
 * Accepts Persian/latin digits and `.`, `,`, `/`, `٫`, `،` as the decimal separator
 * («2,2» and «2/2» mean 2.2, never 22). Returns null for empty or invalid input
 * (several separators, letters, negative, absurdly large).
 */
export function parseBillionInput(value: string): number | null {
  const text = toLatinDigits(value ?? "")
    .replace(/\s+/g, "")
    .replace(/[٫,/،]/g, ".");

  if (!/^\d*\.?\d*$/.test(text) || text === "" || text === ".") return null;

  const million = Math.round(Number(text) * MILLIONS_PER_BILLION);
  if (!Number.isFinite(million) || million > MAX_MILLION) return null;
  return million;
}

/** True when the text is empty or a valid billion amount (used for inline form errors). */
export function isBillionInputValid(value: string): boolean {
  return (value ?? "").trim() === "" || parseBillionInput(value) !== null;
}

/** Converts a stored million-toman value back to the billion text shown in an input (2200 -> "2.2"). */
export function formatBillionInput(million: number | null): string {
  if (million === null || !Number.isFinite(million)) return "";
  return String(million / MILLIONS_PER_BILLION);
}

/** «۲ میلیارد و ۲۰۰ میلیون» (no currency word). */
function moneyWords(million: number): string {
  if (million < MILLIONS_PER_BILLION) return `${formatNumericLabel(million)} میلیون`;

  const billion = Math.floor(million / MILLIONS_PER_BILLION);
  const remainder = million % MILLIONS_PER_BILLION;
  if (remainder === 0) return `${formatNumericLabel(billion)} میلیارد`;
  return `${formatNumericLabel(billion)} میلیارد و ${formatNumericLabel(remainder)} میلیون`;
}

/** 2000 -> «۲ میلیارد تومان», 2200 -> «۲ میلیارد و ۲۰۰ میلیون تومان», 480 -> «۴۸۰ میلیون تومان». */
export function formatMoney(million: number | null): string {
  if (million === null || !Number.isFinite(million) || million <= 0) return "";
  return `${moneyWords(million)} تومان`;
}

const isWholeBillions = (million: number) => million >= MILLIONS_PER_BILLION && million % MILLIONS_PER_BILLION === 0;

/**
 * Range display with the currency word once at the end:
 * whole billions -> «۲ تا ۳ میلیارد تومان»; under a billion -> «۴۸۰ تا ۵۲۰ میلیون تومان»;
 * otherwise full words on both sides. A single value is shown alone.
 */
export function formatRange(from: number | null, to: number | null): string {
  const low = from !== null && from > 0 ? from : null;
  const high = to !== null && to > 0 ? to : null;

  if (low === null && high === null) return "";
  if (low === null || high === null) return formatMoney(low ?? high);
  if (low === high) return formatMoney(low);

  if (isWholeBillions(low) && isWholeBillions(high)) {
    return `${formatNumericLabel(low / MILLIONS_PER_BILLION)} تا ${formatNumericLabel(high / MILLIONS_PER_BILLION)} میلیارد تومان`;
  }
  if (low < MILLIONS_PER_BILLION && high < MILLIONS_PER_BILLION) {
    return `${formatNumericLabel(low)} تا ${formatNumericLabel(high)} میلیون تومان`;
  }
  return `${moneyWords(low)} تا ${moneyWords(high)} تومان`;
}
