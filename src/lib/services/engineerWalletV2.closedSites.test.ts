import { describe, it, expect } from "vitest";
import { getEngineerSiteBalances, getWalletEnabledEngineers } from "./engineerWalletV2";

const TABLES: Record<string, unknown[]> = {
  sites: [
    { id: "open", name: "Open site", status: "active" },
    { id: "closed-owed", name: "Closed with balance", status: "completed" },
    { id: "closed-zero", name: "Closed and settled", status: "completed" },
  ],
  v_engineer_wallet_balance: [
    { user_id: "u1", site_id: "closed-owed", balance: "-500", last_txn_at: "2026-11-01" },
    { user_id: "u1", site_id: "closed-zero", balance: "0", last_txn_at: "2026-12-01" },
  ],
  company_members: [
    { user_id: "u1", company_id: "c1", users: { id: "u1", name: "Eng", email: null, avatar_url: null } },
  ],
};

/** Applies .eq() for real, so an `eq("status","active")` filter would be caught. */
function fakeSupabase() {
  return {
    from(table: string) {
      let rows = TABLES[table] as Record<string, unknown>[];
      const q = {
        select: () => q,
        order: () => q,
        in: () => q,
        eq: (col: string, val: unknown) => {
          rows = rows.filter((r) => !(col in r) || r[col] === val);
          return q;
        },
        then: (resolve: (v: unknown) => void) => resolve({ data: rows, error: null }),
      };
      return q;
    },
  } as never;
}

describe("wallet balances on closed sites", () => {
  it("keeps a closed site in the detail list only while it has a balance", async () => {
    const res = await getEngineerSiteBalances(fakeSupabase(), "u1", "c1");
    expect(res.map((s) => [s.site_name, s.balance])).toEqual([
      ["Open site", 0],
      ["Closed with balance", -500],
    ]);
  });

  it("names the closed site in the engineer list and keeps the total right", async () => {
    const [eng] = await getWalletEnabledEngineers(fakeSupabase(), "c1");
    expect(eng.sites.map((s) => s.site_name)).toEqual(["Open site", "Closed with balance"]);
    expect(eng.total_balance).toBe(-500);
  });
});
