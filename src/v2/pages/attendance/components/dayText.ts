import type { DayModel } from "../weekModel";

/** One short line describing a day, for the day list/table. */
export function dayLine(d: DayModel): string {
  switch (d.status) {
    case "holiday":
      return d.holidayReason || "Holiday";
    case "future":
      return "Tap to plan a holiday";
    case "off":
      return "Weekly off";
    case "prestart":
      return "Site had not started";
    case "unmarked":
      return "Tap to mark who came";
    case "today":
      return "Nobody marked yet";
    default: {
      const men = d.namedCount + d.marketCount;
      const who = `${men} ${men === 1 ? "person" : "people"}`;
      return d.workNote ? `${who} · ${d.workNote}` : who;
    }
  }
}
