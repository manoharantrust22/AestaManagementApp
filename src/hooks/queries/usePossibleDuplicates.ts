"use client";

import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import dayjs from "dayjs";
import { createClient } from "@/lib/supabase/client";
import { wrapQueryFn } from "@/lib/utils/timeout";

export interface PossibleDuplicate {
  id: string;
  date: string;
  amount: number;
  expense_type: string;
  description: string | null;
  vendor_name: string | null;
  settlement_reference: string | null;
  entered_by: string | null;
}

/** Below this, equal amounts are everyday coincidence (tea, petrol, auto). */
export const MIN_AMOUNT = 500;
const DAYS_EITHER_SIDE = 3;

/** Same wage on consecutive days is normal, so wages never count as doubles. */
const WAGE_TYPES = new Set(["Daily Salary", "Contract Salary"]);

/** One entry can appear as several rows sharing an id; keep each entry once. */
export function pickDuplicates(
  rows: PossibleDuplicate[],
  excludeId?: string,
): PossibleDuplicate[] {
  const seen = new Set<string>();
  return rows.filter((r) => {
    if (r.id === excludeId || WAGE_TYPES.has(r.expense_type) || seen.has(r.id)) return false;
    seen.add(r.id);
    return true;
  });
}

/**
 * Entries on this site for the SAME amount within three days of `date`.
 * It only informs: two real payments of the same amount do happen.
 */
export function usePossibleDuplicates(input: {
  siteId?: string;
  amount: number;
  date: string;
  enabled?: boolean;
  excludeId?: string;
}) {
  const { siteId, date, enabled = true, excludeId } = input;

  // Wait until typing stops: 2, 20, 200 on the way to 2000 are not lookups.
  const [amount, setAmount] = useState(input.amount);
  useEffect(() => {
    const timer = setTimeout(() => setAmount(input.amount), 500);
    return () => clearTimeout(timer);
  }, [input.amount]);

  const ready = enabled && !!siteId && amount >= MIN_AMOUNT && dayjs(date).isValid();

  const query = useQuery({
    queryKey: ["possible-duplicates", siteId, amount, date],
    enabled: ready,
    staleTime: 0,
    // Never show matches for the previous amount while the new one loads.
    placeholderData: undefined,
    queryFn: wrapQueryFn(async (): Promise<PossibleDuplicate[]> => {
      const { data, error } = await (createClient() as any)
        .from("v_all_expenses")
        .select("id, date, amount, expense_type, description, vendor_name, settlement_reference, entered_by")
        .eq("site_id", siteId)
        .eq("is_deleted", false)
        .eq("amount", amount)
        .gte("date", dayjs(date).subtract(DAYS_EITHER_SIDE, "day").format("YYYY-MM-DD"))
        .lte("date", dayjs(date).add(DAYS_EITHER_SIDE, "day").format("YYYY-MM-DD"))
        .order("date", { ascending: false })
        .limit(20);
      if (error) throw error;
      return (data ?? []) as PossibleDuplicate[];
    }, { operationName: "usePossibleDuplicates" }),
  });

  if (!ready || amount !== input.amount) return [];
  return pickDuplicates(query.data ?? [], excludeId);
}
