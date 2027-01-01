import { describe, it, expect, vi } from "vitest";
import { deleteSettlement } from "./settlementService";

/** Records each table write in order; `failOn` makes one of them return an error. */
function makeSupabase(opts: {
  paymentIds?: string[];
  rpcError?: Error;
  failOn?: string;
}) {
  const calls: string[] = [];
  const result = (name: string) => {
    calls.push(name);
    return Promise.resolve({
      error: opts.failOn === name ? new Error(`${name} failed`) : null,
    });
  };
  const supabase = {
    rpc: vi.fn(async (name: string) => {
      calls.push(name);
      return {
        data: { group_id: "grp-1", spend_cancelled: true },
        error: opts.rpcError ?? null,
      };
    }),
    from: (table: string) => ({
      select: () => ({
        eq: async () => ({
          data: (opts.paymentIds ?? []).map((id) => ({ id })),
          error: null,
        }),
      }),
      update: () => ({ in: () => result(`update ${table}`) }),
      delete: () => ({ in: () => result(`delete ${table}`) }),
    }),
  };
  return { supabase: supabase as never, calls };
}

const args = { settlementGroupId: "grp-1", reason: "Wrong amount" };

describe("deleteSettlement", () => {
  it("reverses the settlement first, then removes its payment rows", async () => {
    const { supabase, calls } = makeSupabase({ paymentIds: ["p1", "p2"] });
    const result = await deleteSettlement(supabase, args);
    expect(result.spendCancelled).toBe(true);
    expect(calls).toEqual([
      "reverse_settlement",
      "update daily_attendance",
      "delete payment_week_allocations",
      "delete labor_payments",
    ]);
  });

  it("touches nothing else when the reversal is refused", async () => {
    const { supabase, calls } = makeSupabase({
      paymentIds: ["p1"],
      rpcError: new Error("Reverse the transfer first."),
    });
    await expect(deleteSettlement(supabase, args)).rejects.toThrow("Reverse the transfer first.");
    expect(calls).toEqual(["reverse_settlement"]);
  });

  it("reports a failed clean-up instead of claiming success", async () => {
    const { supabase } = makeSupabase({
      paymentIds: ["p1"],
      failOn: "delete payment_week_allocations",
    });
    await expect(deleteSettlement(supabase, args)).rejects.toThrow("payment_week_allocations");
  });

  it("stops after the reversal when there are no payment rows", async () => {
    const { supabase, calls } = makeSupabase({ paymentIds: [] });
    await deleteSettlement(supabase, args);
    expect(calls).toEqual(["reverse_settlement"]);
  });
});
