import { describe, it, expect } from "vitest";
import type { RawAttendanceData } from "@/hooks/useAttendanceData";
import { buildWeek, pickHoliday, type HolidayRow } from "./weekModel";

const WEEK = "2026-11-22"; // Sunday
const CIVIL = "civil-cat";

function raw(p: Partial<RawAttendanceData> = {}): RawAttendanceData {
  return {
    dailyAttendance: [],
    marketAttendance: [],
    workSummaries: [],
    teaShopEntries: [],
    teaShopAllocations: [],
    ...p,
  };
}

function named(o: {
  id: string;
  date: string;
  amount: number;
  paid?: boolean;
  type?: "daily_wage" | "contract";
  pkg?: string | null;
  status?: string;
  units?: number;
}) {
  return {
    id: o.id,
    date: o.date,
    laborer_id: `lab-${o.id}`,
    daily_earnings: o.amount,
    is_paid: o.paid ?? false,
    task_work_package_id: o.pkg ?? null,
    attendance_status: o.status ?? "confirmed",
    day_units: o.units ?? 1,
    work_days: o.units ?? 1,
    laborers: { name: `Name ${o.id}`, laborer_type: o.type ?? "daily_wage", labor_roles: { name: "Mason" } },
  };
}

const day = (w: ReturnType<typeof buildWeek>, date: string) => w.days.find((d) => d.date === date)!;

describe("buildWeek money classification", () => {
  const w = buildWeek(
    raw({
      dailyAttendance: [
        named({ id: "a", date: "2026-11-23", amount: 900 }),
        named({ id: "b", date: "2026-11-23", amount: 800, paid: true }),
        named({ id: "c", date: "2026-11-23", amount: 1000, type: "contract" }),
        named({ id: "d", date: "2026-11-23", amount: 1200, type: "contract", pkg: "pkg-1" }),
      ],
      marketAttendance: [
        { id: "m1", date: "2026-11-23", count: 3, rate_per_person: 650, total_cost: 1950, day_units: 1, work_days: 1, is_paid: false, labor_roles: { name: "Helper" } },
      ],
    }),
    [],
    WEEK,
    "2026-11-28",
    CIVIL
  );
  const mon = day(w, "2026-11-23");

  it("splits named pay into daily / company / task work like the old page", () => {
    expect(mon.daily).toBe(1700);
    expect(mon.company).toBe(1000);
    expect(mon.taskWork).toBe(1200);
    expect(mon.market).toBe(1950);
    expect(mon.cost).toBe(5850);
  });

  it("counts pending only for salary-settleable unpaid rows plus unpaid market", () => {
    expect(mon.pending).toBe(900 + 1950);
    expect(w.totals.pending).toBe(2850);
  });

  it("totals the week and counts man-days", () => {
    expect(w.totals.labour).toBe(5850);
    expect(w.totals.manDays).toBe(4 + 3);
    expect(mon.namedCount).toBe(4);
    expect(mon.marketCount).toBe(3);
  });

  it("leaves market rows tagged to a task-work package out of pending (paid via the package)", () => {
    const w2 = buildWeek(
      raw({
        marketAttendance: [
          { id: "m1", date: "2026-11-24", count: 1, rate_per_person: 1100, total_cost: 1100, day_units: 1, is_paid: false, task_work_package_id: "pkg-1", labor_roles: { name: "Mason" } },
          { id: "m2", date: "2026-11-24", count: 1, rate_per_person: 600, total_cost: 600, day_units: 1, is_paid: false, task_work_package_id: null, labor_roles: { name: "Helper" } },
        ],
      }),
      [], WEEK, "2026-11-28", CIVIL
    );
    expect(day(w2, "2026-11-24").market).toBe(1700);
    expect(day(w2, "2026-11-24").pending).toBe(600);
  });

  it("falls back to count x rate x units when market total_cost is missing", () => {
    const w2 = buildWeek(
      raw({ marketAttendance: [{ id: "m", date: "2026-11-24", count: 2, rate_per_person: 600, total_cost: null, day_units: 1.5, is_paid: false, labor_roles: { name: "Helper" } }] }),
      [], WEEK, "2026-11-28", CIVIL
    );
    expect(day(w2, "2026-11-24").market).toBe(1800);
  });
});

describe("buildWeek tea", () => {
  it("uses percentage x entry total for group allocations, not a stale allocated_amount", () => {
    const w = buildWeek(
      raw({
        teaShopEntries: [{ id: "t1", date: "2026-11-24", total_amount: 200, is_group_entry: false }],
        teaShopAllocations: [
          { entry_id: "g1", allocated_amount: 100, allocation_percentage: 50, entry: { id: "g1", date: "2026-11-24", total_amount: 600 } },
        ],
      }),
      [], WEEK, "2026-11-28", CIVIL
    );
    expect(day(w, "2026-11-24").tea).toBe(500);
    expect(w.totals.tea).toBe(500);
  });

  it("skips a group entry that has allocations (only this site's share counts)", () => {
    const w = buildWeek(
      raw({
        teaShopEntries: [{ id: "g1", date: "2026-11-24", total_amount: 600, is_group_entry: true }],
        teaShopAllocations: [
          { entry_id: "g1", allocated_amount: 300, allocation_percentage: 50, entry: { id: "g1", date: "2026-11-24", total_amount: 600 } },
        ],
      }),
      [], WEEK, "2026-11-28", CIVIL
    );
    expect(day(w, "2026-11-24").tea).toBe(300);
  });
});

describe("buildWeek day status", () => {
  it("treats a market-only day as recorded", () => {
    const w = buildWeek(
      raw({ marketAttendance: [{ id: "m", date: "2026-11-24", count: 2, rate_per_person: 600, total_cost: 1200, day_units: 1, is_paid: false, labor_roles: { name: "Helper" } }] }),
      [], WEEK, "2026-11-28", CIVIL
    );
    expect(day(w, "2026-11-24").status).toBe("confirmed");
    expect(day(w, "2026-11-24").namedCount).toBe(0);
  });

  it("marks today, future, Sunday off and unmarked past days", () => {
    const w = buildWeek(raw(), [], WEEK, "2026-11-25", CIVIL);
    expect(day(w, "2026-11-22").status).toBe("off");
    expect(day(w, "2026-11-23").status).toBe("unmarked");
    expect(day(w, "2026-11-24").status).toBe("unmarked");
    expect(day(w, "2026-11-25").status).toBe("today");
    expect(day(w, "2026-11-26").status).toBe("future");
    expect(w.unmarkedDates).toEqual(["2026-11-23", "2026-11-24"]);
    expect(w.days).toHaveLength(7);
  });

  it("honours site-wide and Civil holidays but ignores other trades' holidays", () => {
    const holidays: HolidayRow[] = [
      { date: "2026-11-23", reason: "Painting crew off", trade_category_id: "other" },
      { date: "2026-11-24", reason: "Diwali", trade_category_id: null },
      { date: "2026-11-25", reason: "Civil rest", trade_category_id: CIVIL },
    ];
    const w = buildWeek(raw(), holidays, WEEK, "2026-11-28", CIVIL);
    expect(day(w, "2026-11-23").status).toBe("unmarked");
    expect(day(w, "2026-11-24").status).toBe("holiday");
    expect(day(w, "2026-11-24").holidayReason).toBe("Diwali");
    expect(day(w, "2026-11-25").status).toBe("holiday");
    expect(w.totals.holidays).toBe(2);
  });

  it("shows morning-only and draft days", () => {
    const w = buildWeek(
      raw({
        dailyAttendance: [
          named({ id: "a", date: "2026-11-23", amount: 900, status: "morning_entry" }),
          named({ id: "b", date: "2026-11-24", amount: 900, status: "draft" }),
          named({ id: "c", date: "2026-11-24", amount: 900, status: "morning_entry" }),
        ],
      }),
      [], WEEK, "2026-11-28", CIVIL
    );
    expect(day(w, "2026-11-23").status).toBe("morning");
    expect(day(w, "2026-11-24").status).toBe("draft");
  });

  it("takes the Civil work note (subcontract_id null) only", () => {
    const w = buildWeek(
      raw({
        dailyAttendance: [named({ id: "a", date: "2026-11-23", amount: 900 })],
        workSummaries: [
          { date: "2026-11-23", subcontract_id: "sub-1", work_description: "Painting" },
          { date: "2026-11-23", subcontract_id: null, work_description: "Column shuttering" },
        ],
      }),
      [], WEEK, "2026-11-28", CIVIL
    );
    expect(day(w, "2026-11-23").workNote).toBe("Column shuttering");
  });
});

describe("review fixes", () => {
  it("F4: days before the site start date are neither red nor counted as unmarked", () => {
    const w = buildWeek(raw(), [], WEEK, "2026-11-28", CIVIL, "2026-11-25");
    expect(day(w, "2026-11-23").status).toBe("prestart");
    expect(day(w, "2026-11-24").status).toBe("prestart");
    expect(day(w, "2026-11-26").status).toBe("unmarked");
    expect(w.unmarkedDates).toEqual(["2026-11-25", "2026-11-26", "2026-11-27"]);
  });

  it("F5: tracks unpaid company pay separately so a company-only week is not 'all paid'", () => {
    const w = buildWeek(
      raw({ dailyAttendance: [named({ id: "c", date: "2026-11-23", amount: 1000, type: "contract" })] }),
      [], WEEK, "2026-11-28", CIVIL
    );
    expect(w.totals.pending).toBe(0);
    expect(w.totals.unpaidCompany).toBe(1000);
  });

  it("F6: a row with a settlement attached counts as paid even if is_paid is stale", () => {
    const row = { ...named({ id: "a", date: "2026-11-23", amount: 900 }), settlement_group_id: "sg-1" };
    const w = buildWeek(raw({ dailyAttendance: [row] }), [], WEEK, "2026-11-28", CIVIL);
    expect(day(w, "2026-11-23").named[0].paid).toBe(true);
    expect(w.totals.pending).toBe(0);
  });

  it("F6: today's attendance is not pending yet (same as Salary Settlements)", () => {
    const w = buildWeek(
      raw({ dailyAttendance: [named({ id: "a", date: "2026-11-25", amount: 900 })] }),
      [], WEEK, "2026-11-25", CIVIL
    );
    expect(w.totals.pending).toBe(0);
    expect(day(w, "2026-11-25").cost).toBe(900);
  });

  it("F1: pickHoliday ignores another trade's holiday and prefers Civil/site-wide", () => {
    const hs = [
      { id: "p", date: "2026-11-24", reason: "Painting", trade_category_id: "other" },
      { id: "s", date: "2026-11-25", reason: "Site", trade_category_id: null },
    ];
    expect(pickHoliday(hs, "2026-11-24", CIVIL)).toBeNull();
    expect(pickHoliday(hs, "2026-11-25", CIVIL)?.id).toBe("s");
  });
});

describe("local save-test fixes", () => {
  const market = (date: string) => ({
    id: `m-${date}`, date, count: 2, rate_per_person: 500, total_cost: 1000, day_units: 1, work_days: 1,
    is_paid: false, labor_roles: { name: "Helper" },
  });

  it("tracks today's unpaid work as not-due-yet, so the week is not mistaken for fully paid", () => {
    const today = "2026-11-25";
    const w = buildWeek(
      raw({
        dailyAttendance: [
          named({ id: "a", date: today, amount: 900 }),
          named({ id: "c", date: today, amount: 1000, type: "contract" }),
          named({ id: "p", date: today, amount: 700, paid: true }),
          named({ id: "k", date: today, amount: 1200, type: "contract", pkg: "pkg-1" }),
        ],
        marketAttendance: [market(today)],
      }),
      [], WEEK, today, CIVIL
    );
    expect(w.totals.pending).toBe(0);
    expect(w.totals.unpaidCompany).toBe(0);
    // unpaid daily 900 + unpaid company 1000 + unpaid market 1000; paid and package rows stay out
    expect(w.totals.notDueYet).toBe(2900);
  });

  it("has nothing not-due-yet once the day is in the past (it is pending instead)", () => {
    const w = buildWeek(
      raw({ dailyAttendance: [named({ id: "a", date: "2026-11-24", amount: 900 })], marketAttendance: [market("2026-11-24")] }),
      [], WEEK, "2026-11-25", CIVIL
    );
    expect(w.totals.pending).toBe(1900);
    expect(w.totals.notDueYet).toBe(0);
  });

  const summary = (o: Record<string, unknown>) => ({ date: "2026-11-23", subcontract_id: null, work_description: null, ...o });

  it("shows the morning plan when the drawer saved the note only inside work_updates", () => {
    const w = buildWeek(
      raw({ workSummaries: [summary({ work_updates: { photoCount: 3, morning: { description: "Brick work", photos: [], timestamp: "t" }, evening: null } })] }),
      [], WEEK, "2026-11-28", CIVIL
    );
    expect(day(w, "2026-11-23").workNote).toBe("Brick work");
    expect(day(w, "2026-11-23").workNoteIsPlan).toBe(true);
  });

  it("prefers the evening summary over the morning plan", () => {
    const w = buildWeek(
      raw({
        workSummaries: [
          summary({
            work_updates: {
              photoCount: 3,
              morning: { description: "Brick work", photos: [], timestamp: "t" },
              evening: { summary: "Brick work finished", completionPercent: 100, photos: [], timestamp: "t" },
            },
          }),
        ],
      }),
      [], WEEK, "2026-11-28", CIVIL
    );
    expect(day(w, "2026-11-23").workNote).toBe("Brick work finished");
    expect(day(w, "2026-11-23").workNoteIsPlan).toBe(false);
  });

  it("treats a blank evening summary as missing and an old-style work_description as work done", () => {
    const blank = buildWeek(
      raw({
        workSummaries: [
          summary({
            work_updates: {
              photoCount: 3,
              morning: { description: "Cleaning work", photos: [], timestamp: "t" },
              evening: { summary: "  ", completionPercent: 0, photos: [], timestamp: "t" },
            },
          }),
        ],
      }),
      [], WEEK, "2026-11-28", CIVIL
    );
    expect(day(blank, "2026-11-23").workNote).toBe("Cleaning work");
    expect(day(blank, "2026-11-23").workNoteIsPlan).toBe(true);

    const old = buildWeek(raw({ workSummaries: [summary({ work_description: "Column shuttering" })] }), [], WEEK, "2026-11-28", CIVIL);
    expect(day(old, "2026-11-23").workNote).toBe("Column shuttering");
    expect(day(old, "2026-11-23").workNoteIsPlan).toBe(false);
  });
});
