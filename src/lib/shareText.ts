/**
 * Builds the plain-text summary an expert copies and sends to another expert.
 * Includes customer name and phone on purpose (experts exchange files); never includes
 * the internal note, follow-up count or status. Lines with empty values are omitted.
 */
import { formatRange } from "./money";
import { formatNumericLabel, toPersianDigits } from "./normalize";
import type { Calendar, FileRecord, FormState, Kind } from "../types/file";

const CALENDAR_LABEL: Record<Calendar, string> = { jalali: "شمسی", gregorian: "میلادی" };

type Line = string | null;

/** «label: value», or null when the value is empty so the line can be dropped. */
function field(label: string, value: string | number | null | undefined): Line {
  const text = String(value ?? "").trim();
  return text ? `${label}: ${text}` : null;
}

function singleYear(year: number | null, calendar: Calendar): string {
  return year === null ? "" : `${toPersianDigits(year)} (${CALENDAR_LABEL[calendar]})`;
}

function yearRange(from: number | null, to: number | null, calendar: Calendar): string {
  if (from === null && to === null) return "";
  let range: string;
  if (from !== null && to !== null) {
    range = from === to ? toPersianDigits(from) : `از ${toPersianDigits(from)} تا ${toPersianDigits(to)}`;
  } else {
    range = from !== null ? `از ${toPersianDigits(from)}` : `تا ${toPersianDigits(to as number)}`;
  }
  return `${range} (${CALENDAR_LABEL[calendar]})`;
}

/** A titled block; returns [] when none of its lines has a value, so empty blocks disappear. */
function section(title: string, lines: Line[]): string[] {
  const present = lines.filter((line): line is string => line !== null);
  return present.length > 0 ? [title, ...present] : [];
}

const customerLines = (f: FormState): Line[] => [
  field("مشتری", f.customer),
  field("تماس", f.phone), // kept as typed (latin digits) so it can be dialed from the message
  field("شهر", f.city),
];

const wantedLines = (f: FormState): Line[] => [
  field("خودرو", f.requestCar),
  field("مدل", yearRange(f.yearFrom, f.yearTo, f.wantedYearCalendar)),
  field("بودجه", formatRange(f.budgetFrom, f.budgetTo)),
  field("رنگ مورد نظر", f.wantedColor),
  field("وضعیت کارشناسی", f.wantedInspection),
];

const saleLines = (f: FormState): Line[] => [
  field("خودرو", f.saleCar),
  field("مدل", singleYear(f.saleYear, f.saleYearCalendar)),
  field("کارکرد", f.mileage === null ? "" : `${formatNumericLabel(f.mileage)} کیلومتر`),
  field("رنگ", f.color),
  field("قیمت", formatRange(f.salePriceFrom, f.salePriceTo)),
  field("وضعیت کارشناسی", f.inspection),
];

/** Joins non-empty blocks with a blank line between them. */
function joinBlocks(blocks: string[][]): string {
  return blocks
    .filter((block) => block.length > 0)
    .map((block) => block.join("\n"))
    .join("\n\n");
}

export function buildShareText(kind: Kind, form: FormState): string {
  const owner = field("مسئول فایل", form.owner);

  if (kind === "buyers") {
    return joinBlocks([[...section("درخواست خرید", [...customerLines(form), ...wantedLines(form)]), ...(owner ? [owner] : [])]]);
  }

  if (kind === "sellers") {
    return joinBlocks([[...section("فروش خودرو", [...customerLines(form), ...saleLines(form)]), ...(owner ? [owner] : [])]]);
  }

  // VIP: customer once, then the car for sale, then the requested car, then the owner.
  return joinBlocks([
    section("VIP", customerLines(form)),
    section("فروش خودرو", saleLines(form)),
    [...section("درخواست خرید", wantedLines(form)), ...(owner ? [owner] : [])],
  ]);
}

/** A FileRecord already contains every FormState field, so it can be passed directly. */
export function buildShareTextFromRecord(record: FileRecord): string {
  return buildShareText(record.kind, record);
}
