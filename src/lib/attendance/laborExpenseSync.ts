import type { SupabaseClient } from "@supabase/supabase-js";

export interface DayLaborExpense {
  siteId: string;
  date: string;
  categoryId: string;
  sectionId: string | null;
  amount: number;
  totalSalary: number;
  laborerCount: number;
  userName: string | null;
  userId: string | null;
}

/** Every automatic row's description starts with this; salary payment rows never do. */
const AUTO_PREFIX = "Daily labor - ";

const check = (step: string, error: { message?: string } | null) => {
  if (error) throw new Error(`Labour expense ${step} failed: ${error.message ?? "unknown error"}`);
};

/**
 * Keep exactly one automatic labour expense per site and day, matching the saved attendance.
 *
 * The day's row is updated in place. It must not be deleted and re-created:
 * attendance_expense_sync points at it, so the delete is refused and every save would
 * leave another copy behind. Salary payments share module "labor" and the date, so rows
 * are matched by the sync link or the automatic description, never by module alone.
 */
export async function syncDayLaborExpense(supabase: SupabaseClient, day: DayLaborExpense): Promise<void> {
  const expenses = () => supabase.from("expenses") as any;
  const links = () => supabase.from("attendance_expense_sync") as any;
  const userName = day.userName || "Unknown";

  const autoRows = () =>
    expenses()
      .select("id")
      .eq("site_id", day.siteId)
      .eq("date", day.date)
      .eq("module", "labor")
      .eq("is_deleted", false)
      .like("description", `${AUTO_PREFIX}%`);

  const link = await links()
    .select("expense_id")
    .eq("site_id", day.siteId)
    .eq("attendance_date", day.date)
    .maybeSingle();
  check("link lookup", link.error);

  let expenseId: string | null = null;
  if (link.data?.expense_id) {
    const linked = await autoRows().eq("id", link.data.expense_id).maybeSingle();
    check("lookup", linked.error);
    expenseId = linked.data?.id ?? null;
  }
  if (!expenseId) {
    // An earlier save may have stopped between creating the row and linking it.
    const newest = await autoRows().order("created_at", { ascending: false }).limit(1).maybeSingle();
    check("lookup", newest.error);
    expenseId = newest.data?.id ?? null;
  }

  const values = {
    category_id: day.categoryId,
    amount: day.amount,
    section_id: day.sectionId,
    description: `${AUTO_PREFIX}${day.laborerCount} laborers (Salary: ₹${day.totalSalary.toLocaleString()})`,
    entered_by: userName,
    entered_by_user_id: day.userId,
  };

  if (expenseId) {
    const updated = await expenses().update(values).eq("id", expenseId);
    check("update", updated.error);
  } else {
    const created = await expenses()
      .insert({
        ...values,
        module: "labor",
        date: day.date,
        site_id: day.siteId,
        payment_mode: "cash",
        is_recurring: false,
        is_cleared: false,
      })
      .select("id")
      .single();
    check("insert", created.error);
    expenseId = created.data.id;
  }

  const synced = await links().upsert(
    {
      attendance_date: day.date,
      site_id: day.siteId,
      expense_id: expenseId,
      total_laborers: day.laborerCount,
      total_work_days: day.laborerCount,
      total_amount: day.amount,
      synced_by: userName,
      synced_by_user_id: day.userId,
    },
    { onConflict: "attendance_date,site_id" }
  );
  check("link", synced.error);
}
