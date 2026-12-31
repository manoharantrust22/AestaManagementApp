/**
 * Calendar dates as YYYY-MM-DD strings, without the UTC trap.
 *
 * `new Date().toISOString().split("T")[0]` gives the date in London. India is
 * 5 hours 30 minutes ahead, so from midnight to 05:29 that is YESTERDAY, and a
 * date picked in a calendar (local midnight) always comes out one day early.
 * Use these helpers for every date column and every date input.
 */

const INDIA = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Today's date at the sites (India), correct on the phone and on the server. */
export function todayIST(now: Date = new Date()): string {
  const parts = INDIA.formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/** The calendar day a Date shows on this device, e.g. a date-picker value. */
export function toLocalDateString(date: Date): string {
  const y = String(date.getFullYear()).padStart(4, "0");
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}
