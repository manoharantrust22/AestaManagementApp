import { describe, expect, it } from "vitest";
import { settlementFieldPatch, withoutUndefined } from "./settlementFieldPatch";

describe("settlementFieldPatch", () => {
  it("leaves the stored value alone when the form never showed one and is blank", () => {
    expect(settlementFieldPatch("", undefined)).toBeUndefined();
    expect(settlementFieldPatch(null, null)).toBeUndefined();
  });

  it("leaves the stored value alone when it is unchanged", () => {
    expect(settlementFieldPatch("bill.pdf", "bill.pdf")).toBeUndefined();
  });

  it("saves a new or replaced value", () => {
    expect(settlementFieldPatch("new.pdf", null)).toBe("new.pdf");
    expect(settlementFieldPatch("new.pdf", "old.pdf")).toBe("new.pdf");
  });

  it("clears only when a value was shown and the user removed it", () => {
    expect(settlementFieldPatch(null, "old.pdf")).toBeNull();
    expect(settlementFieldPatch("", "old note")).toBeNull();
  });
});

describe("withoutUndefined", () => {
  it("drops undefined so a blank bill never erases the saved one, but keeps null", () => {
    expect(
      withoutUndefined({ bill_url: undefined, notes: null, payment_reference: "UPI1" }),
    ).toEqual({ notes: null, payment_reference: "UPI1" });
  });
});
