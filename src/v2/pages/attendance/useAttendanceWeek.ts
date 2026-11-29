"use client";

import { useQuery } from "@tanstack/react-query";
import dayjs from "dayjs";
import { createClient } from "@/lib/supabase/client";
import { useSelectedSite } from "@/contexts/SiteContext";
import { cacheTTL } from "@/lib/cache/keys";
import { weekEndStr } from "@/lib/utils/weekUtils";
import { withTimeout, TIMEOUTS } from "@/lib/utils/timeout";
import { fetchAttendanceWeek } from "@/hooks/useAttendanceWeeksInfinite";
import { useCivilCategoryId } from "@/hooks/queries/useCivilCategoryId";
import { buildWeek, type HolidayRow, type WeekModel } from "./weekModel";

/**
 * One Sunday→Saturday week of attendance for the selected site, as a WeekModel.
 * Uses the same per-week fetch as the old page's infinite loader. The key sits
 * under ['attendance','site',siteId] so invalidating that prefix (as the
 * attendance drawer's save does) refreshes this week too.
 */
export function useAttendanceWeek(weekStart: string): {
  week: WeekModel | undefined;
  isLoading: boolean;
  error: Error | null;
  refetch: () => void;
} {
  const { selectedSite } = useSelectedSite();
  const siteId = selectedSite?.id;
  const civilCategoryId = useCivilCategoryId(siteId);

  const q = useQuery({
    queryKey: ["attendance", "site", siteId, "v2week", weekStart, civilCategoryId],
    enabled: !!siteId,
    staleTime: cacheTTL.transactional,
    refetchOnWindowFocus: false,
    queryFn: async (): Promise<WeekModel> => {
      const supabase = createClient();
      const weekEnd = weekEndStr(weekStart);
      const [{ data }, holidaysRes] = await Promise.all([
        fetchAttendanceWeek(supabase, siteId!, weekStart, weekEnd, null, null),
        withTimeout(
          Promise.resolve(
            (supabase.from("site_holidays") as any)
              .select("date, reason, trade_category_id")
              .eq("site_id", siteId!)
              .gte("date", weekStart)
              .lte("date", weekEnd)
          ),
          TIMEOUTS.QUERY,
          "Holiday fetch timed out. Please retry."
        ) as Promise<{ data: HolidayRow[] | null; error: { message: string } | null }>,
      ]);
      if (holidaysRes.error) console.warn("[v2 attendance] holidays:", holidaysRes.error.message);
      return buildWeek(data, holidaysRes.data ?? [], weekStart, dayjs().format("YYYY-MM-DD"), civilCategoryId);
    },
  });

  return {
    week: q.data,
    isLoading: q.isLoading,
    error: (q.error as Error) ?? null,
    refetch: () => void q.refetch(),
  };
}
