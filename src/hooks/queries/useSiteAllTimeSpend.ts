"use client";

import { useQuery } from "@tanstack/react-query";
import { createClient } from "@/lib/supabase/client";
import { wrapQueryFn } from "@/lib/utils/timeout";

/**
 * Everything ever spent on a site, whatever date range the page is showing.
 * Client money is an all-time figure, so it may only be compared with this.
 */
export function useSiteAllTimeSpend(siteId: string | undefined) {
  return useQuery({
    queryKey: ["site-all-time-spend", siteId],
    enabled: Boolean(siteId),
    staleTime: 60_000,
    queryFn: wrapQueryFn(async (): Promise<number> => {
      const { data, error } = await createClient().rpc("get_expense_summary", {
        p_site_id: siteId!,
      });
      if (error) throw error;
      return Number((data as { total_amount?: number } | null)?.total_amount ?? 0);
    }, { operationName: "useSiteAllTimeSpend" }),
  });
}
