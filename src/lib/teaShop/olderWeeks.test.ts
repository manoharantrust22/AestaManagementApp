import { describe, expect, it } from "vitest";
import { nextOlderTeaWeek } from "./olderWeeks";

const week = (
  weekStart: string,
  isEmpty: boolean,
  previousEntryDate: string | null = null
) => ({ weekStart, isEmpty, previousEntryDate });

describe("nextOlderTeaWeek", () => {
  it("All Time: a long gap jumps to the week of the next older entry", () => {
    // Today 24 Dec 2026, newest entry 6 Nov 2026 (six empty weeks between).
    expect(nextOlderTeaWeek(week("2026-12-20", true, "2026-11-06"))).toBe(
      "2026-11-01"
    );
  });

  it("All Time: a week with entries is followed by the week before it", () => {
    expect(nextOlderTeaWeek(week("2026-11-01", false))).toBe("2026-10-25");
  });

  it("All Time: stops when nothing older exists", () => {
    expect(nextOlderTeaWeek(week("2025-10-05", true, null))).toBeUndefined();
  });

  it("bounded range: an empty week jumps to the next entry inside the range", () => {
    expect(
      nextOlderTeaWeek(week("2026-12-20", true, "2026-12-04"), "2026-12-01")
    ).toBe("2026-11-29");
  });

  it("bounded range: stops when the next older entry is before the range", () => {
    expect(
      nextOlderTeaWeek(week("2026-12-20", true, "2026-11-06"), "2026-12-01")
    ).toBeUndefined();
  });

  it("bounded range: stops at the week that holds the first day", () => {
    // Week 29 Nov to 5 Dec holds 1 Dec, so nothing older is needed.
    expect(
      nextOlderTeaWeek(week("2026-11-29", false), "2026-12-01")
    ).toBeUndefined();
  });
});
