import dayjs from "dayjs";
import { weekEndStr, weekStartStr } from "@/lib/utils/weekUtils";

export interface LoadedTeaWeek {
  weekStart: string;
  isEmpty: boolean;
  /** Date of the newest entry before weekStart; null when there is none. */
  previousEntryDate: string | null;
}

/**
 * Which week to load after `last`, walking back in time.
 *
 * A week with entries is followed by the week before it. An empty week jumps
 * straight to the week of the next older entry: a long gap in tea entries must
 * never end the list, or all the older entries disappear ("0 records").
 * Stops when nothing older exists, or when the next week ends before dateFrom.
 */
export function nextOlderTeaWeek(
  last: LoadedTeaWeek,
  dateFrom?: string
): string | undefined {
  let next: string;
  if (last.isEmpty) {
    if (!last.previousEntryDate) return undefined;
    if (dateFrom && last.previousEntryDate < dateFrom) return undefined;
    next = weekStartStr(last.previousEntryDate);
  } else {
    next = dayjs(last.weekStart).subtract(1, "week").format("YYYY-MM-DD");
  }
  if (dateFrom && weekEndStr(next) < dateFrom) return undefined;
  return next;
}
