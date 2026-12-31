import { describe, expect, it } from "vitest";
import { pickDuplicates, type PossibleDuplicate } from "./usePossibleDuplicates";
import { toUncounted } from "./useUncountedPurchases";

const row = (over: Partial<PossibleDuplicate>): PossibleDuplicate => ({
  id: "a", date: "2026-12-05", amount: 10000, expense_type: "Direct Payment",
  description: null, vendor_name: null, settlement_reference: null, entered_by: null, ...over,
});

describe("pickDuplicates", () => {
  it("does not report the entry being edited", () => {
    expect(pickDuplicates([row({ id: "a" })], "a")).toEqual([]);
  });
  it("ignores wages, where equal amounts on nearby days are normal", () => {
    expect(pickDuplicates([row({ expense_type: "Daily Salary" }), row({ id: "b", expense_type: "Contract Salary" })])).toEqual([]);
  });
  it("lists an entry once even when it is split into several rows", () => {
    expect(pickDuplicates([row({}), row({ expense_type: "Excess" })])).toHaveLength(1);
  });
});

describe("toUncounted", () => {
  const base = { id: "x", ref_code: "MAT-1", purchase_date: "2025-12-04" };
  it("uses what was paid, not the bill total", () => {
    expect(toUncounted({ ...base, total_amount: "11400", amount_paid: "12900" }).amount).toBe(12900);
  });
  it("falls back to the bill total and removes repeated material names", () => {
    const p = toUncounted({ ...base, total_amount: 6500, amount_paid: null,
      items: [{ material: { name: "Sand" } }, { material: { name: "Sand" } }, { material: null }] });
    expect(p.amount).toBe(6500);
    expect(p.material_names).toEqual(["Sand"]);
  });
});
