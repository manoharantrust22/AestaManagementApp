import { describe, it, expect, beforeEach } from "vitest";
import { syncDayLaborExpense, type DayLaborExpense } from "./laborExpenseSync";

type Row = Record<string, any>;

/**
 * In-memory stand-in for the two tables, with the constraint that caused the bug:
 * attendance_expense_sync.expense_id -> expenses.id (no cascade), so deleting a linked
 * expense is refused. Like supabase-js, failures are returned, not thrown.
 */
function fakeDb(seed: { expenses?: Row[]; attendance_expense_sync?: Row[] } = {}) {
  const tables: Record<string, Row[]> = {
    expenses: [...(seed.expenses ?? [])],
    attendance_expense_sync: [...(seed.attendance_expense_sync ?? [])],
  };
  let nextId = 1;
  const failOn: { table?: string; op?: string } = {};

  const from = (table: string) => {
    let op = "select";
    let payload: Row = {};
    let sort: { col: string; asc: boolean } | null = null;
    let max = Infinity;
    const filters: Array<(r: Row) => boolean> = [];

    const run = (): { data: Row[] | null; error: Row | null } => {
      if (failOn.table === table && failOn.op === op) return { data: null, error: { message: "boom" } };
      const match = (r: Row) => filters.every((f) => f(r));
      if (op === "insert") {
        const row = { id: `new-${nextId++}`, is_deleted: false, created_at: `2027-01-0${nextId}`, ...payload };
        tables[table].push(row);
        return { data: [row], error: null };
      }
      if (op === "upsert") {
        const old = tables[table].find((r) => r.site_id === payload.site_id && r.attendance_date === payload.attendance_date);
        if (old) Object.assign(old, payload);
        else tables[table].push({ ...payload });
        return { data: null, error: null };
      }
      if (op === "delete") {
        const gone = tables[table].filter(match);
        if (table === "expenses" && gone.some((g) => tables.attendance_expense_sync.some((s) => s.expense_id === g.id))) {
          return { data: null, error: { code: "23503", message: "violates foreign key constraint" } };
        }
        tables[table] = tables[table].filter((r) => !match(r));
        return { data: null, error: null };
      }
      let rows = tables[table].filter(match);
      if (op === "update") rows.forEach((r) => Object.assign(r, payload));
      if (sort) {
        const { col, asc } = sort;
        rows = [...rows].sort((a, b) => (a[col] < b[col] ? -1 : 1) * (asc ? 1 : -1));
      }
      return { data: rows.slice(0, max).map((r) => ({ ...r })), error: null };
    };

    const q: any = {
      select: () => q,
      insert: (p: Row) => ((op = "insert"), (payload = p), q),
      update: (p: Row) => ((op = "update"), (payload = p), q),
      upsert: (p: Row) => ((op = "upsert"), (payload = p), q),
      delete: () => ((op = "delete"), q),
      eq: (c: string, v: unknown) => (filters.push((r) => r[c] === v), q),
      like: (c: string, v: string) => (filters.push((r) => String(r[c] ?? "").startsWith(v.replace(/%$/, ""))), q),
      order: (col: string, o?: { ascending?: boolean }) => ((sort = { col, asc: o?.ascending !== false }), q),
      limit: (n: number) => ((max = n), q),
      single: async () => {
        const { data, error } = run();
        return { data: data?.[0] ?? null, error };
      },
      maybeSingle: async () => {
        const { data, error } = run();
        return { data: data?.[0] ?? null, error };
      },
      then: (ok: any, bad: any) => Promise.resolve(run()).then(ok, bad),
    };
    return q;
  };
  return { client: { from } as any, tables, failOn };
}

const DAY: DayLaborExpense = {
  siteId: "site-1",
  date: "2026-12-24",
  categoryId: "cat-labor",
  sectionId: null,
  amount: 2350,
  totalSalary: 2350,
  laborerCount: 4,
  userName: "Hari",
  userId: "u1",
};

const auto = (o: Row): Row => ({
  module: "labor", site_id: "site-1", date: "2026-12-24", category_id: "cat-labor", amount: 1750,
  description: "Daily labor - 2 laborers (Salary: ₹1,750)", is_deleted: false, is_cleared: false, created_at: "2026-12-24T09:00", ...o,
});
const payment = auto({ id: "pay-1", category_id: "cat-settlement", amount: 900, description: "Laborer salary (1 daily)", is_cleared: true });
const link = (expense_id: string): Row => ({ site_id: "site-1", attendance_date: "2026-12-24", expense_id, total_amount: 1750 });

const autoRows = (t: Record<string, Row[]>) => t.expenses.filter((e) => e.description.startsWith("Daily labor - "));

describe("syncDayLaborExpense", () => {
  it("creates and links one row the first time a day is saved", async () => {
    const db = fakeDb();
    await syncDayLaborExpense(db.client, DAY);
    expect(db.tables.expenses).toHaveLength(1);
    expect(db.tables.expenses[0]).toMatchObject({
      module: "labor", category_id: "cat-labor", date: "2026-12-24", site_id: "site-1", amount: 2350,
      description: "Daily labor - 4 laborers (Salary: ₹2,350)", payment_mode: "cash", is_cleared: false,
      entered_by: "Hari", entered_by_user_id: "u1",
    });
    expect(db.tables.attendance_expense_sync).toHaveLength(1);
    expect(db.tables.attendance_expense_sync[0]).toMatchObject({ expense_id: db.tables.expenses[0].id, total_amount: 2350, total_laborers: 4 });
  });

  it("keeps one row, with the latest amount, when a day is saved again and again", async () => {
    const db = fakeDb();
    await syncDayLaborExpense(db.client, DAY);
    await syncDayLaborExpense(db.client, DAY);
    await syncDayLaborExpense(db.client, { ...DAY, amount: 2750, totalSalary: 2750, laborerCount: 5, sectionId: "sec-1" });
    expect(db.tables.expenses).toHaveLength(1);
    expect(db.tables.expenses[0]).toMatchObject({
      amount: 2750, section_id: "sec-1", description: "Daily labor - 5 laborers (Salary: ₹2,750)",
    });
    expect(db.tables.attendance_expense_sync).toHaveLength(1);
    expect(db.tables.attendance_expense_sync[0]).toMatchObject({ expense_id: db.tables.expenses[0].id, total_amount: 2750, total_laborers: 5 });
  });

  it("never touches salary payment rows dated the same day", async () => {
    for (const seed of [{ expenses: [{ ...payment }] }, { expenses: [{ ...payment }, auto({ id: "a1" })], attendance_expense_sync: [link("a1")] }]) {
      const db = fakeDb(seed);
      await syncDayLaborExpense(db.client, DAY);
      expect(db.tables.expenses.find((e) => e.id === "pay-1")).toEqual(payment);
      expect(autoRows(db.tables)).toHaveLength(1);
      expect(autoRows(db.tables)[0].amount).toBe(2350);
    }
  });

  it("updates the linked row and leaves older leftovers alone", async () => {
    const db = fakeDb({
      expenses: [auto({ id: "old" }), auto({ id: "linked", created_at: "2026-12-24T10:00" })],
      attendance_expense_sync: [link("linked")],
    });
    await syncDayLaborExpense(db.client, DAY);
    expect(db.tables.expenses.map((e) => [e.id, e.amount])).toEqual([["old", 1750], ["linked", 2350]]);
  });

  it("reuses the newest automatic row when an earlier save failed before linking it", async () => {
    const db = fakeDb({ expenses: [auto({ id: "a1" }), auto({ id: "a2", created_at: "2026-12-24T10:00" })] });
    await syncDayLaborExpense(db.client, DAY);
    expect(db.tables.expenses.map((e) => [e.id, e.amount])).toEqual([["a1", 1750], ["a2", 2350]]);
    expect(db.tables.attendance_expense_sync[0].expense_id).toBe("a2");
  });

  it("does not touch other days or other sites", async () => {
    const other = [auto({ id: "d", date: "2026-12-23" }), auto({ id: "s", site_id: "site-2" })];
    const db = fakeDb({ expenses: other.map((o) => ({ ...o })) });
    await syncDayLaborExpense(db.client, DAY);
    expect(db.tables.expenses.slice(0, 2)).toEqual(other);
    expect(db.tables.expenses).toHaveLength(3);
  });

  describe("when the database refuses a step", () => {
    let db: ReturnType<typeof fakeDb>;
    beforeEach(() => {
      db = fakeDb({ expenses: [auto({ id: "a1" })], attendance_expense_sync: [link("a1")] });
    });

    it.each([
      ["attendance_expense_sync", "select"],
      ["expenses", "update"],
      ["attendance_expense_sync", "upsert"],
    ])("reports a failed %s %s instead of adding another row", async (table, op) => {
      Object.assign(db.failOn, { table, op });
      await expect(syncDayLaborExpense(db.client, DAY)).rejects.toThrow(/boom/);
      expect(db.tables.expenses).toHaveLength(1);
    });
  });
});
