import { describe, expect, it } from "vitest";
import { todayIST, toLocalDateString } from "../localDate";

describe("todayIST", () => {
  it("is already the new day just after midnight in India", () => {
    // 1 Jan 2027 00:30 IST is still 31 Dec in UTC.
    expect(todayIST(new Date("2026-12-31T19:00:00Z"))).toBe("2027-01-01");
  });
  it("is still the old day one minute before midnight in India", () => {
    expect(todayIST(new Date("2026-12-31T18:29:00Z"))).toBe("2026-12-31");
  });
});

describe("toLocalDateString", () => {
  it("keeps the day the user picked in a calendar", () => {
    expect(toLocalDateString(new Date(2026, 1, 1, 0, 0, 0))).toBe("2026-02-01");
  });
  it("keeps the day late in the evening", () => {
    expect(toLocalDateString(new Date(2026, 11, 31, 23, 59))).toBe("2026-12-31");
  });
});
