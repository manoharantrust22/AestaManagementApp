"use client";

import { useQuery } from "@tanstack/react-query";
import { createClient } from "@/lib/supabase/client";
import { wrapQueryFn } from "@/lib/utils/timeout";

export interface UncountedPurchase {
  id: string;
  ref_code: string | null;
  purchase_date: string;
  amount: number;
  vendor_name: string | null;
  material_names: string[];
}

interface Row {
  id: string;
  ref_code: string | null;
  purchase_date: string;
  total_amount: number | string | null;
  amount_paid: number | string | null;
  vendor_name?: string | null;
  vendor?: { name: string | null } | null;
  items?: { material?: { name: string | null } | null }[] | null;
}

export function toUncounted(row: Row): UncountedPurchase {
  const names = (row.items ?? []).map((i) => i.material?.name).filter((n): n is string => !!n);
  return {
    id: row.id,
    ref_code: row.ref_code,
    purchase_date: row.purchase_date,
    amount: Number(row.amount_paid ?? row.total_amount ?? 0),
    vendor_name: row.vendor?.name ?? null,
    material_names: Array.from(new Set(names)),
  };
}

/**
 * Paid purchases that the expense total leaves out.
 *
 * v_all_expenses shows a purchase only once it carries a settlement reference.
 * A purchase marked paid without one (old shared-stock loads, mostly) is real
 * money that no total includes, so the expenses page has to say so.
 */
export function useUncountedPurchases(siteId: string | undefined) {
  return useQuery({
    queryKey: ["uncounted-purchases", siteId],
    enabled: Boolean(siteId),
    staleTime: 60_000,
    placeholderData: undefined,
    queryFn: wrapQueryFn(async (): Promise<UncountedPurchase[]> => {
      const { data, error } = await (createClient() as any)
        .from("material_purchase_expenses")
        .select(
          "id, ref_code, purchase_date, total_amount, amount_paid, vendor:vendors(name), items:material_purchase_expense_items(material:materials(name))",
        )
        .eq("site_id", siteId)
        .eq("is_paid", true)
        .is("settlement_reference", null)
        .order("purchase_date", { ascending: false })
        .limit(200);
      if (error) throw error;
      return ((data ?? []) as Row[]).map(toUncounted);
    }, { operationName: "useUncountedPurchases" }),
  });
}
