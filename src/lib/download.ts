/**
 * Browser download helpers (DOM). Kept apart from lib/csv.ts so the CSV logic stays pure.
 */

/** `car-files-buyers-2026-11-21.csv` (local date, latin digits). */
export function csvFilename(kind: string, now: Date = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `car-files-${kind}-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.csv`;
}

/** Downloads `csv` as a UTF-8 file with BOM (so Excel shows Persian text correctly). Throws on failure. */
export function downloadCsv(filename: string, csv: string): void {
  const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  try {
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.style.display = "none";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  } finally {
    // Revoke later: some mobile browsers start reading the blob asynchronously.
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }
}
