"use client";

import { useQuery } from "@tanstack/react-query";

import { createClient } from "@/lib/supabase/client";
import { withTimeout, TIMEOUTS } from "@/lib/utils/timeout";
import type { PriceCompareRow } from "@/lib/price-compare/compare";

export const priceCompareKeys = {
  all: ["price-compare"] as const,
  list: (categoryId: string | null) => ["price-compare", categoryId ?? "all"] as const,
};

/**
 * Current price per vendor + material + brand/variant (get_price_comparison),
 * from bills, quotations and purchases. Search, source and date filters run
 * on the client; the category narrows the fetch.
 */
export function usePriceComparison(categoryId: string | null) {
  return useQuery({
    queryKey: priceCompareKeys.list(categoryId),
    queryFn: async () => {
      const supabase = createClient() as any;
      const { data, error } = await withTimeout<{ data: PriceCompareRow[] | null; error: Error | null }>(
        Promise.resolve(supabase.rpc("get_price_comparison", { p_category_id: categoryId })),
        TIMEOUTS.QUERY,
        "Loading prices took too long. Check your connection and try again.",
      );
      if (error) throw error;
      return ((data ?? []) as PriceCompareRow[]).map((r) => ({
        ...r,
        price: Number(r.price),
        gst_rate: r.gst_rate == null ? null : Number(r.gst_rate),
        transport_cost: r.transport_cost == null ? null : Number(r.transport_cost),
        quantity: r.quantity == null ? null : Number(r.quantity),
        previous_price: r.previous_price == null ? null : Number(r.previous_price),
      }));
    },
    staleTime: 60_000,
  });
}
