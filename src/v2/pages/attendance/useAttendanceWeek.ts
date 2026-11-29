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
import { buildWeek, type WeekModel } from "./weekModel";
import type { SiteHoliday } from "@/components/attendance/HolidayConfirmDialog";

/**
 * One Sunday→Saturday week of attendance for the selected site, as a WeekModel.
 * Uses the same per-week fetch as the old page's infinite loader. The key sits
 * under ['attendance','site',siteId] so invalidating that prefix (as the
 * attendance drawer's save does) refreshes this week too.
 */
export function useAttendanceWeek(weekStart: string): {
  week: WeekModel | undefined;
  /** Full holiday rows for the week (for the revoke dialog). */
  holidays: SiteHoliday[];
  isLoading: boolean;
  error: Error | null;
  refetch: () => void;
} {
  const { selectedSite } = useSelectedSite();
  const siteId = selectedSite?.id;
  const civilCategoryId = useCivilCategoryId(siteId);
  const siteStartDate = (selectedSite as { start_date?: string | null } | null)?.start_date ?? null;

  const q = useQuery({
    queryKey: ["attendance", "site", siteId, "v2week", weekStart, civilCategoryId, siteStartDate],
    enabled: !!siteId,
    staleTime: cacheTTL.transactional,
    refetchOnWindowFocus: false,
    queryFn: async (): Promise<{ week: WeekModel; holidays: SiteHoliday[] }> => {
      const supabase = createClient();
      const weekEnd = weekEndStr(weekStart);
      const [{ data }, holidaysRes] = await Promise.all([
        fetchAttendanceWeek(supabase, siteId!, weekStart, weekEnd, null, null),
        withTimeout(
          Promise.resolve(
            (supabase.from("site_holidays") as any)
              .select("*")
              .eq("site_id", siteId!)
              .gte("date", weekStart)
              .lte("date", weekEnd)
          ),
          TIMEOUTS.QUERY,
          "Holiday fetch timed out. Please retry."
        ) as Promise<{ data: SiteHoliday[] | null; error: { message: string } | null }>,
      ]);
      if (holidaysRes.error) console.warn("[v2 attendance] holidays:", holidaysRes.error.message);
      const holidays = holidaysRes.data ?? [];
      const rows = holidays.map((h) => ({ date: h.date, reason: h.reason, trade_category_id: h.trade_category_id ?? null }));
      return {
        week: buildWeek(data, rows, weekStart, dayjs().format("YYYY-MM-DD"), civilCategoryId, siteStartDate),
        holidays,
      };
    },
  });

  return {
    week: q.data?.week,
    holidays: q.data?.holidays ?? [],
    isLoading: q.isLoading,
    error: (q.error as Error) ?? null,
    refetch: () => void q.refetch(),
  };
}
