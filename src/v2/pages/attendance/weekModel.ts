/**
 * Pure week model for the v2 attendance page.
 *
 * Money rules deliberately mirror the old page
 * (src/app/(main)/site/attendance/attendance-content.tsx ~1680–1990) so the
 * two apps show the same numbers for the same week:
 *   - Company   = named rows with laborer_type "contract" and no task-work package
 *   - Task work = contract rows tagged to a task-work package
 *   - Daily     = every other named row
 *   - Market    = total_cost, or count × rate × units
 *   - Tea       = site entries (skipping group entries that have allocations)
 *                 + allocations at percentage × entry total
 *   - Pending   = unpaid salary-settleable named rows (daily, no package) + unpaid market
 *                 rows not on a package — the same rule as Salary Settlements' pending
 *                 (get_payments_ledger pending_da / pending_ma)
 */

import dayjs from "dayjs";
import type { RawAttendanceData } from "@/hooks/useAttendanceData";

export interface HolidayRow {
  date: string;
  reason: string | null;
  trade_category_id: string | null;
}

export type DayStatus =
  | "holiday"
  | "confirmed"
  | "morning"
  | "draft"
  | "today"
  | "unmarked"
  | "off"
  | "future"
  /** Before the site's start date — not work that was missed. */
  | "prestart";

export type NamedKind = "daily" | "company" | "taskWork";

export interface NamedEntry {
  id: string;
  laborerId: string;
  name: string;
  role: string;
  kind: NamedKind;
  units: number;
  amount: number;
  paid: boolean;
  status: string;
}

export interface MarketGroup {
  id: string;
  role: string;
  count: number;
  units: number;
  rate: number;
  amount: number;
  paid: boolean;
  /** Tagged to a fixed-price task-work package — paid via the package, not salary. */
  onPackage: boolean;
}

export interface DayModel {
  date: string;
  status: DayStatus;
  holidayReason: string | null;
  namedCount: number;
  marketCount: number;
  manDays: number;
  daily: number;
  company: number;
  taskWork: number;
  market: number;
  tea: number;
  /** Labour cost for the day (tea is separate). */
  cost: number;
  pending: number;
  unpaidCompany: number;
  /** Unpaid daily / market / company pay dated today or later: recorded, but not owed until tomorrow. */
  notDueYet: number;
  workNote: string | null;
  /** True when `workNote` is only the morning plan (no work-done note yet). */
  workNoteIsPlan: boolean;
  named: NamedEntry[];
  marketGroups: MarketGroup[];
}

export interface WeekTotals {
  labour: number;
  daily: number;
  company: number;
  taskWork: number;
  market: number;
  tea: number;
  manDays: number;
  holidays: number;
  /** Owed via Salary Settlements: unpaid daily + non-package market, before today. */
  pending: number;
  /** Unpaid company (contract-type) pay before today — not in `pending`, but the week isn't "all paid". */
  unpaidCompany: number;
  /** Unpaid pay recorded for today (not owed until tomorrow) — the week isn't "all paid" either. */
  notDueYet: number;
}

export interface WeekModel {
  weekStart: string;
  weekEnd: string;
  /** Always 7 days, Sunday → Saturday. */
  days: DayModel[];
  totals: WeekTotals;
  unmarkedDates: string[];
}

const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : Number(v) || 0);

function kindOf(row: any): NamedKind {
  if (row.laborers?.laborer_type === "contract") {
    return row.task_work_package_id ? "taskWork" : "company";
  }
  return "daily";
}

function teaByDate(raw: RawAttendanceData): Map<string, number> {
  const tea = new Map<string, number>();
  const add = (date: string, amt: number) => tea.set(date, (tea.get(date) ?? 0) + amt);
  const allocated = new Set<string>(
    (raw.teaShopAllocations ?? []).map((a: any) => a.entry_id ?? a.entry?.id).filter(Boolean)
  );
  for (const t of raw.teaShopEntries ?? []) {
    if (t.is_group_entry && allocated.has(t.id)) continue;
    add(t.date, num(t.total_amount));
  }
  for (const a of raw.teaShopAllocations ?? []) {
    const date = a.entry?.date;
    if (!date) continue;
    const total = num(a.entry?.total_amount);
    const amt =
      total && a.allocation_percentage != null
        ? Math.round((num(a.allocation_percentage) / 100) * total)
        : num(a.allocated_amount);
    add(date, amt);
  }
  return tea;
}

/**
 * The holiday that applies to Civil on `date`: a Civil-scoped row first, else a
 * site-wide (null) row. Other trades' holidays never match — so a Civil action
 * can never open (or revoke) another trade's holiday.
 */
export function pickHoliday<H extends { date: string; trade_category_id?: string | null }>(
  holidays: H[],
  date: string,
  civilCategoryId: string | null
): H | null {
  const onDay = holidays.filter((h) => h.date === date);
  return (
    (civilCategoryId != null ? onDay.find((h) => h.trade_category_id === civilCategoryId) : undefined) ??
    onDay.find((h) => h.trade_category_id == null) ??
    null
  );
}

/** Same rule as the old page's settled lock (AttendanceDrawer): paid flag OR attached to a settlement. */
const isPaidRow = (r: any): boolean => !!r.is_paid || r.settlement_group_id != null;

const text = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);

/**
 * The drawer keeps the notes inside `work_updates` (morning plan / evening summary);
 * `work_description` is the older single field. Work done wins over the plan.
 */
function pickWorkNote(s: any): { text: string | null; isPlan: boolean } {
  const done = text(s.work_updates?.evening?.summary) ?? text(s.work_description);
  if (done) return { text: done, isPlan: false };
  const plan = text(s.work_updates?.morning?.description);
  return { text: plan, isPlan: !!plan };
}

export function buildWeek(
  raw: RawAttendanceData,
  holidays: HolidayRow[],
  weekStart: string,
  today: string,
  civilCategoryId: string | null,
  siteStartDate: string | null = null
): WeekModel {
  const tea = teaByDate(raw);
  const notes = new Map<string, { text: string | null; isPlan: boolean }>();
  for (const s of raw.workSummaries ?? []) {
    if (s.subcontract_id == null) notes.set(s.date, pickWorkNote(s));
  }

  const days: DayModel[] = [];
  for (let i = 0; i < 7; i++) {
    const date = dayjs(weekStart).add(i, "day").format("YYYY-MM-DD");
    const namedRows = (raw.dailyAttendance ?? []).filter((r: any) => r.date === date);
    const marketRows = (raw.marketAttendance ?? []).filter((m: any) => m.date === date);

    const named: NamedEntry[] = namedRows.map((r: any) => ({
      id: r.id,
      laborerId: r.laborer_id,
      name: r.laborers?.name ?? "Unknown",
      role: r.laborers?.labor_roles?.name ?? "",
      kind: kindOf(r),
      units: num(r.day_units) || num(r.work_days) || 1,
      amount: num(r.daily_earnings),
      paid: isPaidRow(r),
      status: r.attendance_status || "confirmed",
    }));

    const marketGroups: MarketGroup[] = marketRows.map((m: any) => {
      const units = num(m.day_units) || num(m.work_days) || 1;
      const rate = num(m.rate_per_person);
      const count = num(m.count);
      return {
        id: m.id,
        role: m.labor_roles?.name ?? "Worker",
        count,
        units,
        rate,
        amount: num(m.total_cost) || count * rate * units,
        paid: isPaidRow(m),
        onPackage: !!m.task_work_package_id,
      };
    });

    const sum = (k: NamedKind) => named.filter((n) => n.kind === k).reduce((a, n) => a + n.amount, 0);
    const daily = sum("daily");
    const company = sum("company");
    const taskWork = sum("taskWork");
    const market = marketGroups.reduce((a, g) => a + g.amount, 0);
    const dayTea = tea.get(date) ?? 0;
    // Salary Settlements only counts days before today (get_payments_ledger: date < CURRENT_DATE).
    const owedYet = date < today;
    const unpaidDailyAndMarket =
      named.filter((n) => n.kind === "daily" && !n.paid).reduce((a, n) => a + n.amount, 0) +
      marketGroups.filter((g) => !g.paid && !g.onPackage).reduce((a, g) => a + g.amount, 0);
    const unpaidCompanyAnyDay = named
      .filter((n) => n.kind === "company" && !n.paid)
      .reduce((a, n) => a + n.amount, 0);
    const pending = owedYet ? unpaidDailyAndMarket : 0;
    const unpaidCompany = owedYet ? unpaidCompanyAnyDay : 0;
    const notDueYet = owedYet ? 0 : unpaidDailyAndMarket + unpaidCompanyAnyDay;
    const marketCount = marketGroups.reduce((a, g) => a + g.count, 0);
    const manDays =
      named.reduce((a, n) => a + n.units, 0) + marketGroups.reduce((a, g) => a + g.count * g.units, 0);

    const holiday = pickHoliday(holidays, date, civilCategoryId);
    const recorded = named.length > 0 || marketGroups.length > 0 || dayTea > 0;
    let status: DayStatus;
    if (holiday) status = "holiday";
    else if (recorded) {
      if (named.some((n) => n.status === "draft")) status = "draft";
      else if (named.some((n) => n.status === "morning_entry")) status = "morning";
      else status = "confirmed";
    } else if (siteStartDate && date < siteStartDate) status = "prestart";
    else if (date > today) status = "future";
    else if (date === today) status = "today";
    else if (dayjs(date).day() === 0) status = "off";
    else status = "unmarked";

    days.push({
      date,
      status,
      holidayReason: holiday?.reason ?? null,
      namedCount: named.length,
      marketCount,
      manDays,
      daily,
      company,
      taskWork,
      market,
      tea: dayTea,
      cost: daily + company + taskWork + market,
      pending,
      unpaidCompany,
      notDueYet,
      workNote: notes.get(date)?.text ?? null,
      workNoteIsPlan: notes.get(date)?.isPlan ?? false,
      named,
      marketGroups,
    });
  }

  const total = (k: keyof DayModel) => days.reduce((a, d) => a + (d[k] as number), 0);
  return {
    weekStart,
    weekEnd: dayjs(weekStart).add(6, "day").format("YYYY-MM-DD"),
    days,
    totals: {
      labour: total("cost"),
      daily: total("daily"),
      company: total("company"),
      taskWork: total("taskWork"),
      market: total("market"),
      tea: total("tea"),
      manDays: total("manDays"),
      holidays: days.filter((d) => d.status === "holiday").length,
      pending: total("pending"),
      unpaidCompany: total("unpaidCompany"),
      notDueYet: total("notDueYet"),
    },
    unmarkedDates: days.filter((d) => d.status === "unmarked").map((d) => d.date),
  };
}
