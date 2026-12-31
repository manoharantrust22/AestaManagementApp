"use client";

import React, { useState, useEffect, useMemo } from "react";
import {
  Box,
  Button,
  Typography,
  Paper,
  Grid,
  TextField,
  Tabs,
  Tab,
  Alert,
  CircularProgress,
  Chip,
  IconButton,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tooltip,
  Fab,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Avatar,
  Collapse,
} from "@mui/material";
import {
  Add as AddIcon,
  Edit,
  Delete,
  Payment as PaymentIcon,
  LocalCafe,
  LocalCafe as CafeIcon,
  Fastfood,
  Settings,
  Warning as WarningIcon,
  Group as GroupIcon,
  CallSplit as SplitIcon,
  BeachAccess as BeachAccessIcon,
  EventBusy as NoEntryIcon,
  Visibility as ViewIcon,
  CheckCircle as CheckCircleIcon,
  Groups as GroupsIcon,
  Engineering as EngineeringIcon,
  ExpandMore as ExpandMoreIcon,
  ExpandLess as ExpandLessIcon,
} from "@mui/icons-material";
import TeaShopPayBottomSheet from "@/components/tea-shop/TeaShopPayBottomSheet";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { ensureFreshSession } from "@/lib/auth/sessionManager";
import { useSite } from "@/contexts/SiteContext";
import { useAuth } from "@/contexts/AuthContext";
import { useDateRange } from "@/contexts/DateRangeContext";
import PageHeader from "@/components/layout/PageHeader";
import { useSiteAuditState } from "@/hooks/queries/useSiteAuditState";
import { LegacyAuditBanner } from "@/components/audit";
import { hasEditPermission } from "@/lib/permissions";
import TeaShopEntryDialog from "@/components/tea-shop/TeaShopEntryDialog";
import TeaEntryBreakdown from "@/components/tea-shop/TeaEntryBreakdown";
import TeaShopEntryModeDialog from "@/components/tea-shop/TeaShopEntryModeDialog";
import AuditAvatarGroup from "@/components/common/AuditAvatarGroup";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import TeaShopSettlementDialog from "@/components/tea-shop/TeaShopSettlementDialog";
import GroupTeaShopSettlementDialog from "@/components/tea-shop/GroupTeaShopSettlementDialog";
import UnlinkedTeaSettlementsGroup, {
  type UnlinkedTeaSettlementRowData,
} from "@/components/tea-shop/UnlinkedTeaSettlementsGroup";
import type { Database } from "@/types/database.types";

type TeaShopAccount = Database["public"]["Tables"]["tea_shop_accounts"]["Row"];
type TeaShopEntry = Database["public"]["Tables"]["tea_shop_entries"]["Row"];
type TeaShopSettlement = Database["public"]["Tables"]["tea_shop_settlements"]["Row"];
type SiteHoliday = Database["public"]["Tables"]["site_holidays"]["Row"];

// Extended types - these might not exist in database.types
interface TeaShopEntryExtended extends TeaShopEntry {
  // Add any extended fields here
}
interface TeaShopGroupEntryWithAllocations {
  // Add fields here
}
import type { SiteGroupWithSites } from "@/types/material.types";
import {
  useGroupTeaShopAccount,
  useGroupTeaShopEntries,
  useGroupTeaShopPendingBalance,
  useGroupTeaShopSettlements,
  useDeleteGroupTeaShopSettlement,
} from "@/hooks/queries/useGroupTeaShop";
import { useSiteGroup } from "@/hooks/queries/useSiteGroups";
import { useQueryClient } from "@tanstack/react-query";
import {
  useCombinedTeaShopEntries,
  useCombinedTeaShopPendingBalance,
  useCombinedTeaShopSettlements,
  type CombinedTeaShopEntry,
} from "@/hooks/queries/useCombinedTeaShop";
import { useCombinedTeaShopEntriesInfinite } from "@/hooks/queries/useCombinedTeaShopEntriesInfinite";
import { queryKeys } from "@/lib/cache/keys";
import {
  useTeaShopForSite,
  type CompanyTeaShop,
} from "@/hooks/queries/useCompanyTeaShops";

// Types for combined entries view
type CombinedEntryType =
  | { type: "entry"; date: string; entry: TeaShopEntry; siteName?: string; source?: "individual" | "group" }
  | { type: "holiday"; date: string; holiday: SiteHoliday }
  | { type: "no_entry"; date: string; attendanceCount: { named: number; market: number } }
  | { type: "contract_no_tea"; date: string; presence: ContractPresenceDay };
import dayjs from "dayjs";
import { useContractPresence } from "@/hooks/queries/useContractPresence";
import { useSiteTrades } from "@/hooks/queries/useTrades";
import {
  contractItemHref,
  filterContractPresenceToActivated,
  type ContractPresenceDay,
} from "@/lib/utils/contractPresenceUtils";
import { weekStartStr } from "@/lib/utils/weekUtils";

interface TabPanelProps {
  children?: React.ReactNode;
  index: number;
  value: number;
}

function TabPanel(props: TabPanelProps) {
  const { children, value, index, ...other } = props;
  return (
    <div hidden={value !== index} {...other}>
      {value === index && <Box sx={{ pt: 2 }}>{children}</Box>}
    </div>
  );
}

function LoadOlderSentinel({
  onVisible,
  fetching,
  hasMore,
}: {
  onVisible: () => void;
  fetching: boolean;
  hasMore: boolean;
}) {
  const ref = React.useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !hasMore || fetching) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) onVisible();
      },
      { rootMargin: "200px" }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [onVisible, fetching, hasMore]);
  return (
    <Box
      ref={ref}
      sx={{ display: "flex", justifyContent: "center", py: 2 }}
    >
      {fetching ? (
        <CircularProgress size={20} />
      ) : hasMore ? (
        <Typography variant="caption" color="text.secondary">
          Scroll for older weeks
        </Typography>
      ) : null}
    </Box>
  );
}

export default function TeaShopPage() {
  const { selectedSite } = useSite();
  const auditState = useSiteAuditState();
  const { userProfile } = useAuth();
  const { formatForApi, isAllTime } = useDateRange();
  const supabase = createClient();
  const router = useRouter();
  const queryClient = useQueryClient();
  const deleteGroupSettlement = useDeleteGroupTeaShopSettlement();

  const { dateFrom, dateTo } = formatForApi();

  const [loading, setLoading] = useState(false);
  const [tabValue, setTabValue] = useState(0);

  // Data states
  const [shop, setShop] = useState<TeaShopAccount | null>(null);
  const [entries, setEntries] = useState<TeaShopEntry[]>([]);
  const [settlements, setSettlements] = useState<TeaShopSettlement[]>([]);
  const [attendanceByDate, setAttendanceByDate] = useState<Map<string, { named: number; market: number }>>(new Map());
  const [holidays, setHolidays] = useState<SiteHoliday[]>([]);
  const [initialEntryDate, setInitialEntryDate] = useState<string | undefined>(undefined);

  // Dialog states
  const [configDialogOpen, setConfigDialogOpen] = useState(false);
  const [entryDialogOpen, setEntryDialogOpen] = useState(false);
  const [settlementDialogOpen, setSettlementDialogOpen] = useState(false);
  const [payBottomSheetOpen, setPayBottomSheetOpen] = useState(false);
  const [settlementInitialAmount, setSettlementInitialAmount] = useState<number | undefined>(undefined);
  const [editingEntry, setEditingEntry] = useState<TeaShopEntry | null>(null);
  const [editingSettlement, setEditingSettlement] = useState<TeaShopSettlement | null>(null);
  // Group entries that are expanded to show the per-site / per-contract breakdown.
  const [expandedEntryIds, setExpandedEntryIds] = useState<Set<string>>(new Set());
  // "Group vs Site-Specific" chooser shown before adding an entry on a grouped site.
  const [entryModeDialogOpen, setEntryModeDialogOpen] = useState(false);
  // When the engineer explicitly picks a site-specific entry, suppress group mode.
  const [forceSiteSpecificEntry, setForceSiteSpecificEntry] = useState(false);

  // Delete confirmation dialog state
  const [deleteConfirm, setDeleteConfirm] = useState<{
    open: boolean;
    settlementId: string | null;
    source: "individual" | "group" | null;
  }>({ open: false, settlementId: null, source: null });
  const [isDeleting, setIsDeleting] = useState(false);

  // Legacy group mode state (for backward compat dialogs)
  const [editingGroupEntry, setEditingGroupEntry] = useState<TeaShopGroupEntryWithAllocations | null>(null);

  // Check if site is in a group - AUTO-DETECT group mode
  const siteGroupId = selectedSite?.site_group_id as string | undefined;
  const isInGroup = !!siteGroupId;
  const { data: siteGroup } = useSiteGroup(siteGroupId);

  // NEW: Get company tea shop for this site (checks direct assignment first, then group assignment)
  const { data: companyTeaShop, isLoading: loadingCompanyTeaShop } = useTeaShopForSite(selectedSite?.id);

  // Combined tea shop data (fetched when site is in a group)
  // Always filter by the selected site to show only that site's entries
  // For group entries, this shows the allocated amount for this site
  const effectiveFilterBySiteId = useMemo(() => {
    // Always filter by the selected site's ID
    return selectedSite?.id;
  }, [selectedSite?.id]);

  // Contract / task-work presence per (selected site, date). Powers the Att
  // column "Contract" tag and the "contract day, no tea logged" reminder rows.
  const { data: rawContractPresenceByDate } = useContractPresence({
    siteId: selectedSite?.id,
    dateFrom,
    dateTo,
    isAllTime,
  });

  // Trades that are NOT activated (per-site Workspace toggle OFF) are handled by
  // the mesthri as regular labour — their contract crews must NOT surface as a
  // separate "Contract" tag here. Build the set of explicitly-deactivated trade
  // category ids and drop their presence items. (Loading / nothing-OFF ⇒ the
  // map passes through unchanged.)
  const { data: siteTrades } = useSiteTrades(selectedSite?.id);
  const deactivatedTradeIds = useMemo(() => {
    const s = new Set<string>();
    for (const t of siteTrades ?? []) {
      if (t.category.name !== "Civil" && t.category.hasWorkspace === false) {
        s.add(t.category.id);
      }
    }
    return s;
  }, [siteTrades]);
  const contractPresenceByDate = useMemo(
    () =>
      rawContractPresenceByDate
        ? filterContractPresenceToActivated(rawContractPresenceByDate, deactivatedTradeIds)
        : rawContractPresenceByDate,
    [rawContractPresenceByDate, deactivatedTradeIds]
  );

  // Holidays keyed by date, so the Att column can show a "Holiday" tag in any mode.
  const holidayByDate = useMemo(() => {
    const m = new Map<string, SiteHoliday>();
    for (const h of holidays) m.set((h as any).date, h);
    return m;
  }, [holidays]);

  // Date-filtered entries for the table — paginated weekly (newest first) so the
  // table renders fast even on All Time. Summary cards still use all-time data
  // below; this hook only feeds the visible rows.
  const {
    data: combinedEntriesInfinite,
    isLoading: combinedEntriesLoading,
    fetchNextPage: fetchOlderEntries,
    hasNextPage: hasOlderEntries,
    isFetchingNextPage: fetchingOlderEntries,
    isFetchNextPageError: olderEntriesFailed,
  } = useCombinedTeaShopEntriesInfinite(
    isInGroup ? siteGroupId : undefined,
    {
      filterBySiteId: effectiveFilterBySiteId,
      dateFrom: isAllTime ? undefined : dateFrom ?? undefined,
      dateTo: isAllTime ? undefined : dateTo ?? undefined,
    }
  );
  const combinedEntriesData = useMemo<CombinedTeaShopEntry[] | undefined>(
    () =>
      combinedEntriesInfinite
        ? combinedEntriesInfinite.pages.flatMap((p) => p.entries)
        : undefined,
    [combinedEntriesInfinite]
  );

  // Bootstrap to 2 weeks on first load so the table doesn't look almost-empty
  // when the latest week happens to have few rows.
  const bootstrappedRef = React.useRef<string | null>(null);
  useEffect(() => {
    const pageCount = combinedEntriesInfinite?.pages.length || 0;
    const bootstrapKey = `${siteGroupId || ""}|${effectiveFilterBySiteId || ""}|${dateFrom || ""}|${dateTo || ""}`;
    if (bootstrappedRef.current === bootstrapKey) return;
    if (pageCount === 1 && hasOlderEntries && !fetchingOlderEntries) {
      bootstrappedRef.current = bootstrapKey;
      fetchOlderEntries();
    }
  }, [combinedEntriesInfinite, hasOlderEntries, fetchingOlderEntries, fetchOlderEntries, siteGroupId, effectiveFilterBySiteId, dateFrom, dateTo]);

  // Keep loading older weeks until there is something to show. Reminder rows can
  // push the scroll sentinel far below the screen, so without this the table says
  // "0 records" although older entries exist. A failed load is not retried here.
  useEffect(() => {
    if (
      combinedEntriesData?.length === 0 &&
      hasOlderEntries &&
      !fetchingOlderEntries &&
      !olderEntriesFailed
    ) {
      fetchOlderEntries();
    }
  }, [combinedEntriesData, hasOlderEntries, fetchingOlderEntries, olderEntriesFailed, fetchOlderEntries]);

  // ALL TIME entries for THIS SITE - used for summary stats (Total Spent, Pending)
  // This ensures the summary shows per-site totals, not group totals
  const { data: allTimeEntriesData } = useCombinedTeaShopEntries(
    isInGroup ? siteGroupId : undefined,
    { filterBySiteId: effectiveFilterBySiteId }
    // No dateFrom/dateTo = all time for this site
  );
  const { data: combinedPendingData } = useCombinedTeaShopPendingBalance(isInGroup ? siteGroupId : undefined);
  const { data: combinedSettlementsData } = useCombinedTeaShopSettlements(isInGroup ? siteGroupId : undefined);

  const combinedPendingBalance = combinedPendingData?.pending || 0;

  // Legacy group tea shop hooks (for backward compat with existing group shop)
  const { data: groupShop } = useGroupTeaShopAccount(isInGroup ? siteGroupId : undefined);
  const { data: groupEntries } = useGroupTeaShopEntries(isInGroup ? siteGroupId : undefined);
  const { data: groupPendingData } = useGroupTeaShopPendingBalance(isInGroup ? siteGroupId : undefined);
  const { data: groupSettlements } = useGroupTeaShopSettlements(isInGroup ? siteGroupId : undefined);

  const canEdit = hasEditPermission(userProfile?.role);

  // Open the add-entry flow. On a grouped site with a company tea shop, show the
  // "Group vs Site-Specific" chooser first (same UX as the attendance page);
  // otherwise open the entry dialog directly. `date` pre-fills the entry date.
  const openAddEntry = (date?: string) => {
    setEditingEntry(null);
    setInitialEntryDate(date);
    if (isInGroup && companyTeaShop) {
      setEntryModeDialogOpen(true);
    } else {
      setForceSiteSpecificEntry(false);
      setEntryDialogOpen(true);
    }
  };

  // Calculate summary stats
  const stats = useMemo(() => {
    // Use combined data when site is in a group
    if (isInGroup && combinedEntriesData) {
      const weekStart = weekStartStr(dayjs());
      const monthStart = dayjs().startOf("month").format("YYYY-MM-DD");

      // Filter entries by site when effectiveFilterBySiteId is set
      let entriesToCalc = combinedEntriesData;
      if (effectiveFilterBySiteId) {
        entriesToCalc = combinedEntriesData.filter(
          (e) => e.site_id === effectiveFilterBySiteId
        );
      }

      // Use display_amount for allocated amounts in group entries
      // NOTE: Use !== undefined check because display_amount can be 0 for unfilled dates
      const getAmount = (e: any) => e.display_amount !== undefined ? e.display_amount : e.total_amount || 0;

      const thisWeekTotal = entriesToCalc
        .filter((e) => e.date >= weekStart)
        .reduce((sum, e) => sum + getAmount(e), 0);

      const thisMonthTotal = entriesToCalc
        .filter((e) => e.date >= monthStart)
        .reduce((sum, e) => sum + getAmount(e), 0);

      const totalTea = entriesToCalc.reduce((sum, e) => sum + (e.tea_total || 0), 0);
      const totalSnacks = entriesToCalc.reduce((sum, e) => sum + (e.snacks_total || 0), 0);

      // Date-filtered entries total for this site (for "Total: ₹X" chip in table header)
      const siteEntriesTotal = entriesToCalc.reduce(
        (sum, e) => sum + getAmount(e), 0
      );

      // ALL TIME entries total for THIS SITE (not date-filtered, not group-level)
      // This ensures each site shows its own Total Spent
      const allTimeSiteEntries = allTimeEntriesData || [];
      const siteFilteredAllTime = effectiveFilterBySiteId
        ? allTimeSiteEntries.filter((e) => e.site_id === effectiveFilterBySiteId)
        : allTimeSiteEntries;
      const allTimeSiteEntriesTotal = siteFilteredAllTime.reduce(
        (sum, e) => sum + getAmount(e), 0
      );

      // Settlements for THIS SITE (filter by site_id for individual settlements,
      // include group settlements only if they're attributed to this site)
      const allSettlements = combinedSettlementsData || [];
      const siteSettlements = effectiveFilterBySiteId
        ? allSettlements.filter((s: any) => s.site_id === effectiveFilterBySiteId)
        : allSettlements;
      const sitePaidTotal = siteSettlements.reduce(
        (sum, s) => sum + (s.amount_paid || 0), 0
      );

      // Per-site pending/overpaid
      const pendingBalance = Math.max(0, Math.round(allTimeSiteEntriesTotal - sitePaidTotal));
      const overpaidAmount = Math.max(0, Math.round(sitePaidTotal - allTimeSiteEntriesTotal));

      // Last settlement for this site
      const lastSettlement = siteSettlements.length > 0
        ? siteSettlements.reduce((latest, s) =>
            new Date(s.payment_date) > new Date(latest.payment_date) ? s : latest
          )
        : null;

      return {
        totalEntries: siteEntriesTotal,
        totalAllTime: allTimeSiteEntriesTotal,
        totalTea,
        totalSnacks,
        pendingBalance,
        overpaidAmount,
        thisWeekTotal,
        thisMonthTotal,
        lastSettlement,
        totalPaid: sitePaidTotal,
      };
    }

    // Site-specific stats (when not in a group)
    const filteredEntries = isAllTime
      ? entries
      : entries.filter(
          (e) => dateFrom && dateTo && e.date >= dateFrom && e.date <= dateTo
        );

    const totalEntries = filteredEntries.reduce((sum, e) => sum + (e.total_amount || 0), 0);
    const totalTea = filteredEntries.reduce((sum, e) => sum + (e.tea_total || 0), 0);
    const totalSnacks = filteredEntries.reduce((sum, e) => sum + (e.snacks_total || 0), 0);

    // Calculate total all time (unfiltered)
    const totalAllTime = entries.reduce((sum, e) => sum + (e.total_amount || 0), 0);

    // Calculate pending balance (all entries minus all settlements)
    const allEntriesTotal = entries.reduce((sum, e) => sum + (e.total_amount || 0), 0);
    const allSettledTotal = settlements.reduce((sum, s) => sum + (s.amount_paid || 0), 0);
    const pendingBalance = Math.max(0, allEntriesTotal - allSettledTotal);
    const overpaidAmount = Math.max(0, allSettledTotal - allEntriesTotal);

    // This week
    const weekStart = weekStartStr(dayjs());
    const thisWeekTotal = entries
      .filter((e) => e.date >= weekStart)
      .reduce((sum, e) => sum + (e.total_amount || 0), 0);

    // This month
    const monthStart = dayjs().startOf("month").format("YYYY-MM-DD");
    const thisMonthTotal = entries
      .filter((e) => e.date >= monthStart)
      .reduce((sum, e) => sum + (e.total_amount || 0), 0);

    // Last payment
    const lastSettlement = settlements.length > 0
      ? settlements.reduce((latest, s) =>
          new Date(s.payment_date) > new Date(latest.payment_date) ? s : latest
        )
      : null;

    // Total paid from settlements (actual money paid to shop)
    // allSettledTotal was already calculated above at line 249
    const totalPaid = allSettledTotal;

    return {
      totalEntries,
      totalAllTime,
      totalTea,
      totalSnacks,
      pendingBalance,
      overpaidAmount,
      thisWeekTotal,
      thisMonthTotal,
      lastSettlement,
      totalPaid,
    };
  }, [entries, settlements, dateFrom, dateTo, isAllTime, isInGroup, combinedEntriesData, combinedSettlementsData, combinedPendingBalance, effectiveFilterBySiteId]);

  const fetchData = async () => {
    if (!selectedSite) return;

    setLoading(true);
    try {
      // For "All Time", don't apply date filtering; otherwise use selected date range
      const shouldFilterByDate = !isAllTime && dateFrom && dateTo;
      const fetchDateFrom = shouldFilterByDate ? dateFrom : null;
      const fetchDateTo = shouldFilterByDate ? dateTo : null;

      // Fetch shop for this site
      const { data: shopData } = await (supabase
        .from("tea_shop_accounts") as any)
        .select("*")
        .eq("site_id", selectedSite.id)
        .eq("is_active", true)
        .single();

      const typedShopData = shopData as TeaShopAccount | null;
      setShop(typedShopData);

      // Fetch holidays for this site (filter by date range if specified)
      let holidaysQuery = (supabase
        .from("site_holidays") as any)
        .select("*")
        .eq("site_id", selectedSite.id)
        .order("date", { ascending: false });

      if (fetchDateFrom && fetchDateTo) {
        holidaysQuery = holidaysQuery
          .gte("date", fetchDateFrom)
          .lte("date", fetchDateTo);
      }
      const { data: holidaysData } = await holidaysQuery;

      setHolidays((holidaysData || []) as SiteHoliday[]);

      // Fetch attendance for all dates (to detect missing entries)
      // Only filter by date range if not "All Time"
      let attendanceQuery = (supabase
        .from("daily_attendance") as any)
        .select("date")
        .eq("site_id", selectedSite.id);

      if (fetchDateFrom && fetchDateTo) {
        attendanceQuery = attendanceQuery
          .gte("date", fetchDateFrom)
          .lte("date", fetchDateTo);
      }
      const { data: attendanceData } = await attendanceQuery;

      let marketQuery = (supabase
        .from("market_laborer_attendance") as any)
        .select("date, count")
        .eq("site_id", selectedSite.id);

      if (fetchDateFrom && fetchDateTo) {
        marketQuery = marketQuery
          .gte("date", fetchDateFrom)
          .lte("date", fetchDateTo);
      }
      const { data: marketData } = await marketQuery;

      // Build attendance map
      const attMap = new Map<string, { named: number; market: number }>();

      // Count named laborers per date
      const namedCounts = new Map<string, number>();
      (attendanceData || []).forEach((a: any) => {
        namedCounts.set(a.date, (namedCounts.get(a.date) || 0) + 1);
      });

      // Count market laborers per date
      const marketCounts = new Map<string, number>();
      (marketData || []).forEach((m: any) => {
        marketCounts.set(m.date, (marketCounts.get(m.date) || 0) + (m.count || 0));
      });

      // All dates that have attendance
      const allAttDates = new Set([...namedCounts.keys(), ...marketCounts.keys()]);
      allAttDates.forEach((date) => {
        attMap.set(date, {
          named: namedCounts.get(date) || 0,
          market: marketCounts.get(date) || 0,
        });
      });

      setAttendanceByDate(attMap);

      if (typedShopData) {
        // Fetch entries
        const { data: entriesData } = await (supabase
          .from("tea_shop_entries") as any)
          .select("*")
          .eq("tea_shop_id", typedShopData.id)
          .order("date", { ascending: false });

        setEntries((entriesData || []) as TeaShopEntry[]);

        // Fetch settlements with subcontract info
        const { data: settlementsData } = await (supabase
          .from("tea_shop_settlements") as any)
          .select("*, subcontracts(id, title)")
          .eq("tea_shop_id", typedShopData.id)
          .order("payment_date", { ascending: false });

        setSettlements((settlementsData || []) as TeaShopSettlement[]);
      } else {
        setEntries([]);
        setSettlements([]);
      }
    } catch (error: any) {
      console.error("Error fetching tea shop data:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // In group mode, data is fetched by React Query hooks (useCombinedTeaShopEntries etc.)
    // Only use legacy fetchData() for non-group sites
    if (isInGroup) {
      setLoading(false); // Ensure spinner doesn't block group mode
      return;
    }
    fetchData();
  }, [selectedSite, dateFrom, dateTo, isAllTime, isInGroup]);

  // Fetch attendance + holidays data for group mode
  // (In non-group mode, this is handled inside fetchData())
  useEffect(() => {
    if (!isInGroup || !selectedSite?.id) return;

    const fetchAttendanceAndHolidays = async () => {
      const shouldFilterByDate = !isAllTime && dateFrom && dateTo;
      const fetchDateFrom = shouldFilterByDate ? dateFrom : null;
      const fetchDateTo = shouldFilterByDate ? dateTo : null;

      // Holidays
      let holidaysQuery = (supabase.from("site_holidays") as any)
        .select("*")
        .eq("site_id", selectedSite.id)
        .order("date", { ascending: false });
      if (fetchDateFrom && fetchDateTo) {
        holidaysQuery = holidaysQuery.gte("date", fetchDateFrom).lte("date", fetchDateTo);
      }
      const { data: holidaysData } = await holidaysQuery;
      setHolidays((holidaysData || []) as SiteHoliday[]);

      // Named laborers per date
      let attendanceQuery = (supabase.from("daily_attendance") as any)
        .select("date")
        .eq("site_id", selectedSite.id);
      if (fetchDateFrom && fetchDateTo) {
        attendanceQuery = attendanceQuery.gte("date", fetchDateFrom).lte("date", fetchDateTo);
      }
      const { data: attendanceData } = await attendanceQuery;

      // Market laborers per date
      let marketQuery = (supabase.from("market_laborer_attendance") as any)
        .select("date, count")
        .eq("site_id", selectedSite.id);
      if (fetchDateFrom && fetchDateTo) {
        marketQuery = marketQuery.gte("date", fetchDateFrom).lte("date", fetchDateTo);
      }
      const { data: marketData } = await marketQuery;

      // Build attendance map
      const attMap = new Map<string, { named: number; market: number }>();
      const namedCounts = new Map<string, number>();
      (attendanceData || []).forEach((a: any) => {
        namedCounts.set(a.date, (namedCounts.get(a.date) || 0) + 1);
      });
      const marketCounts = new Map<string, number>();
      (marketData || []).forEach((m: any) => {
        marketCounts.set(m.date, (marketCounts.get(m.date) || 0) + (m.count || 0));
      });
      const allAttDates = new Set([...namedCounts.keys(), ...marketCounts.keys()]);
      allAttDates.forEach((date) => {
        attMap.set(date, {
          named: namedCounts.get(date) || 0,
          market: marketCounts.get(date) || 0,
        });
      });
      setAttendanceByDate(attMap);
    };

    fetchAttendanceAndHolidays();
  }, [selectedSite?.id, dateFrom, dateTo, isAllTime, isInGroup, supabase]);

  const handleDeleteEntry = async (id: string) => {
    if (!confirm("Are you sure you want to delete this entry?")) return;

    try {
      const { error } = await supabase.from("tea_shop_entries").delete().eq("id", id);
      if (error) throw error;
      fetchData();
    } catch (error: any) {
      alert("Failed to delete: " + error.message);
    }
  };

  const handleDeleteSettlement = (settlementId: string, source?: string) => {
    setDeleteConfirm({
      open: true,
      settlementId,
      source: (source === "group" ? "group" : "individual") as "individual" | "group",
    });
  };

  const confirmDeleteSettlement = async () => {
    if (!deleteConfirm.settlementId) return;
    setIsDeleting(true);

    try {
      // Ensure session is fresh before delete operation
      try {
        await ensureFreshSession();
      } catch (sessionErr) {
        console.warn("[TeaShop] Session check failed before delete:", sessionErr);
        setDeleteConfirm({ open: false, settlementId: null, source: null });
        setIsDeleting(false);
        // Show error in a way user can see (not alert behind modal)
        setTimeout(() => {
          window.alert("Your session has expired. Please refresh the page and try again.");
        }, 100);
        return;
      }

      if (deleteConfirm.source === "group" && siteGroupId) {
        await deleteGroupSettlement.mutateAsync({
          id: deleteConfirm.settlementId,
          siteGroupId,
        });
      } else {
        const { error } = await supabase
          .from("tea_shop_settlements")
          .delete()
          .eq("id", deleteConfirm.settlementId);
        if (error) throw error;
      }

      // Invalidate combined queries if in group mode
      if (siteGroupId) {
        queryClient.invalidateQueries({
          queryKey: queryKeys.combinedTeaShop.settlements(siteGroupId),
        });
        queryClient.invalidateQueries({
          queryKey: queryKeys.combinedTeaShop.entries(siteGroupId),
        });
        queryClient.invalidateQueries({
          queryKey: queryKeys.combinedTeaShop.pending(siteGroupId),
        });
      }

      // Also invalidate individual tea shop queries
      queryClient.invalidateQueries({
        queryKey: ["tea-shop"],
      });

      fetchData();
      setDeleteConfirm({ open: false, settlementId: null, source: null });
    } catch (error: any) {
      console.error("[TeaShop] Delete settlement failed:", error);
      // Close the dialog first so alert is visible
      setDeleteConfirm({ open: false, settlementId: null, source: null });
      setTimeout(() => {
        window.alert("Failed to delete settlement: " + (error?.message || "Unknown error"));
      }, 100);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleEditSettlement = (settlement: TeaShopSettlement) => {
    setEditingSettlement(settlement);
    setSettlementDialogOpen(true);
  };

  const filteredEntries = isAllTime
    ? entries
    : entries.filter(
        (e) => dateFrom && dateTo && e.date >= dateFrom && e.date <= dateTo
      );

  // Create combined entries view with holidays and missing entries
  const combinedEntries = useMemo((): CombinedEntryType[] => {
    // Use combined data when in a group
    let entriesToUse = isInGroup && combinedEntriesData
      ? combinedEntriesData
      : filteredEntries;

    // SAFEGUARD: Apply strict page-level filtering for grouped sites
    // Only show entries that belong to the selected site OR are group entries
    // Group entries have site_id = null but the hook already filters them to include
    // only entries with allocations for the selected site
    if (isInGroup && combinedEntriesData && effectiveFilterBySiteId) {
      entriesToUse = combinedEntriesData.filter((entry) =>
        entry.site_id === effectiveFilterBySiteId || (entry as any).isGroupEntry === true
      );
    }

    // Apply date filtering for grouped sites (non-group sites already have filteredEntries)
    if (isInGroup && !isAllTime && dateFrom && dateTo) {
      entriesToUse = entriesToUse.filter((e) => e.date >= dateFrom && e.date <= dateTo);
    }

    // WATERFALL CALCULATION: Apply total paid amount to ALL-TIME entries (oldest first)
    // Must use ALL-TIME entries so that payment distribution is correct.
    // If we only used date-filtered entries, all visible entries appear paid even when
    // older entries (not in view) are still unpaid.
    const getAmount = (e: any) => e.display_amount !== undefined ? e.display_amount : e.total_amount || 0;

    // Use ALL-TIME entries for waterfall when in group mode, otherwise use visible entries
    const allEntriesForWaterfall = isInGroup && allTimeEntriesData
      ? [...allTimeEntriesData].filter((e) =>
          !effectiveFilterBySiteId || e.site_id === effectiveFilterBySiteId || (e as any).isGroupEntry === true
        )
      : [...entriesToUse];

    // Sort ALL entries by date ascending for waterfall calculation
    const sortedForWaterfall = allEntriesForWaterfall.sort((a, b) => a.date.localeCompare(b.date));

    // Apply waterfall: allocate totalPaid to oldest entries first
    let remainingPaid = stats.totalPaid || 0;
    const waterfallMap = new Map<string, { waterfallPaid: number; waterfallFullyPaid: boolean }>();

    for (const entry of sortedForWaterfall) {
      const entryAmount = getAmount(entry);
      const allocatedToEntry = Math.min(remainingPaid, entryAmount);
      waterfallMap.set(entry.id, {
        waterfallPaid: allocatedToEntry,
        waterfallFullyPaid: allocatedToEntry >= entryAmount && entryAmount > 0,
      });
      remainingPaid -= allocatedToEntry;
    }

    const entryDates = new Set(entriesToUse.map((e) => e.date));
    const holidayDates = new Set(holidays.map((h) => (h as any).date));
    const result: CombinedEntryType[] = [];

    // Add actual entries with waterfall-calculated paid status
    entriesToUse.forEach((entry) => {
      const combinedEntry = entry as CombinedTeaShopEntry;
      const waterfall = waterfallMap.get(entry.id);

      // Create entry with waterfall-calculated paid status for grouped sites
      const entryWithWaterfall = isInGroup && effectiveFilterBySiteId && waterfall
        ? {
            ...entry,
            amount_paid: waterfall.waterfallPaid,
            is_fully_paid: waterfall.waterfallFullyPaid,
          }
        : entry;

      result.push({
        type: "entry",
        date: entry.date,
        entry: entryWithWaterfall,
        siteName: combinedEntry.site_name,
        source: combinedEntry.source,
      });
    });

    // Add holidays that don't have entries (within date filter) - only for non-grouped mode
    if (!isInGroup) {
      holidays.forEach((holiday) => {
        const hDate = (holiday as any).date;
        const inRange = isAllTime || (dateFrom && dateTo && hDate >= dateFrom && hDate <= dateTo);
        if (inRange && !entryDates.has(hDate)) {
          result.push({ type: "holiday", date: hDate, holiday });
        }
      });

      // Add "no entry" rows for dates with attendance but no T&S entry (and not a holiday)
      attendanceByDate.forEach((att, date) => {
        const inRange = isAllTime || (dateFrom && dateTo && date >= dateFrom && date <= dateTo);
        const hasWorkers = att.named > 0 || att.market > 0;

        if (inRange && hasWorkers && !entryDates.has(date) && !holidayDates.has(date)) {
          result.push({ type: "no_entry", date, attendanceCount: att });
        }
      });
    }

    // Surface contract days with NO tea logged (any mode) — the crew was on site
    // and almost certainly drank tea/snacks, so a missing entry is effectively a
    // missing split. Logging it routes the cross-site split automatically.
    if (contractPresenceByDate) {
      contractPresenceByDate.forEach((cp, date) => {
        const inRange = isAllTime || (dateFrom && dateTo && date >= dateFrom && date <= dateTo);
        if (inRange && !entryDates.has(date) && !holidayDates.has(date)) {
          result.push({ type: "contract_no_tea", date, presence: cp });
        }
      });
    }

    // Sort by date descending
    return result.sort((a, b) => b.date.localeCompare(a.date));
  }, [filteredEntries, holidays, attendanceByDate, contractPresenceByDate, dateFrom, dateTo, isAllTime, isInGroup, combinedEntriesData, effectiveFilterBySiteId, stats.totalPaid]);

  // Calculate table-specific stats (date-filtered) for display in table header
  const tableStats = useMemo(() => {
    // combinedEntries is already date-filtered
    const entryItems = combinedEntries.filter(item => item.type === "entry");

    const totalTea = entryItems.reduce((sum, item) => {
      const entry = item.entry as any;
      return sum + (entry.tea_total || 0);
    }, 0);

    const totalSnacks = entryItems.reduce((sum, item) => {
      const entry = item.entry as any;
      return sum + (entry.snacks_total || 0);
    }, 0);

    const totalAmount = entryItems.reduce((sum, item) => {
      const entry = item.entry as any;
      return sum + (entry.display_amount !== undefined ? entry.display_amount : entry.total_amount || 0);
    }, 0);

    return { totalTea, totalSnacks, totalAmount, recordCount: entryItems.length };
  }, [combinedEntries]);

  // Filter settlements by site when in group mode
  const filteredSettlements = useMemo(() => {
    if (!isInGroup) return settlements;
    if (!combinedSettlementsData) return [];
    if (!effectiveFilterBySiteId) return combinedSettlementsData;

    // Filter settlements by site_id, but keep group settlements (source === "group")
    return combinedSettlementsData.filter((s: any) =>
      s.site_id === effectiveFilterBySiteId || s.source === "group"
    );
  }, [isInGroup, settlements, combinedSettlementsData, effectiveFilterBySiteId]);

  // Settlements missing a subcontract link — surfaced at the top of the
  // Settlements tab so users can fix them without hunting through the table.
  const unlinkedSettlements = useMemo<UnlinkedTeaSettlementRowData[]>(() => {
    return (filteredSettlements ?? [])
      .filter((s: any) => !s.subcontract_id && !s.is_cancelled)
      .map((s: any) => ({
        id: s.id,
        payment_date: s.payment_date,
        amount_paid: s.amount_paid,
        subcontract_id: s.subcontract_id ?? null,
        site_id: s.site_id ?? null,
        site_name: s.site_name ?? null,
        source: s.source,
        settlement_reference: s.settlement_reference ?? null,
        payer_type: s.payer_type ?? null,
        is_cancelled: s.is_cancelled ?? false,
      }));
  }, [filteredSettlements]);

  if (!selectedSite) {
    return (
      <Box>
        <PageHeader title="T&S Settlement" />
        <Alert severity="warning">Please select a site to view T&S settlement</Alert>
      </Box>
    );
  }

  return (
    <Box>
      {/* Header */}
      <PageHeader
        title="T&S Settlement"
        subtitle={
          companyTeaShop
            ? isInGroup
              ? `${companyTeaShop.name} - ${siteGroup?.sites?.length || 0} sites`
              : companyTeaShop.name
            : shop
            ? isInGroup
              ? `${shop.shop_name} - Group: ${siteGroup?.name || ""}`
              : shop.shop_name
            : "No shop configured"
        }
        actions={
          <Box sx={{ display: "flex", gap: 0.5, alignItems: "center" }}>
            {/* Shop avatar */}
            {(shop || companyTeaShop) && (
              <Avatar
                src={(companyTeaShop as any)?.photo_url || (shop as any)?.photo_url || undefined}
                sx={{ width: 32, height: 32, bgcolor: "primary.light", mr: 0.5 }}
              >
                {!(companyTeaShop as any)?.photo_url && !(shop as any)?.photo_url && (
                  <CafeIcon sx={{ fontSize: 18 }} />
                )}
              </Avatar>
            )}
            {/* Group indicator (no toggle - automatic grouping) */}
            {isInGroup && (
              <Tooltip title={`Grouped with ${siteGroup?.sites?.length || 0} sites`}>
                <Chip
                  icon={<GroupsIcon fontSize="small" />}
                  label={`${siteGroup?.sites?.length || 0} sites`}
                  size="small"
                  color="secondary"
                  variant="outlined"
                  sx={{ mr: 1, display: { xs: 'none', sm: 'flex' } }}
                />
              </Tooltip>
            )}
            {/* Desktop buttons - hidden on mobile via CSS */}
            <Box sx={{ display: { xs: 'none', sm: 'flex' }, gap: 0.5 }}>
              {(shop || companyTeaShop) && (
                <>
                  <Button
                    variant="contained"
                    color="primary"
                    startIcon={<AddIcon />}
                    onClick={() => openAddEntry()}
                    disabled={!canEdit}
                    size="small"
                  >
                    Add Entry
                  </Button>
                  <Button
                    variant="outlined"
                    startIcon={<PaymentIcon />}
                    onClick={() => setSettlementDialogOpen(true)}
                    disabled={!canEdit}
                    size="small"
                  >
                    Pay Shop
                  </Button>
                </>
              )}
            </Box>
            <IconButton onClick={() => setConfigDialogOpen(true)} size="small">
              <Settings />
            </IconButton>
          </Box>
        }
      />
      {auditState.isAuditing && auditState.dataStartedAt && selectedSite && (
        <LegacyAuditBanner
          siteName={selectedSite.name}
          cutoffDate={auditState.dataStartedAt}
        />
      )}

      {/* Summary Cards - All Time Stats */}
      <Box sx={{ mb: 0.5, display: 'flex', alignItems: 'center', gap: 1 }}>
        <Chip
          label="All Time Stats"
          size="small"
          color="info"
          variant="outlined"
          sx={{ fontSize: '0.65rem', height: 20 }}
        />
        <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.6rem' }}>
          (not affected by date filter)
        </Typography>
      </Box>

      {/* Hero: Pending Balance */}
      {(() => {
        const activeUpiId = (companyTeaShop as any)?.upi_id || (shop as any)?.upi_id || null;
        const shopDisplayName = companyTeaShop?.name || shop?.shop_name || "Tea Shop";
        const showPayButton = canEdit && stats.pendingBalance > 0 && !!activeUpiId;
        return (
          <Paper
            sx={{
              p: { xs: 2, sm: 2.5 },
              mb: { xs: 1.5, sm: 2 },
              textAlign: "center",
              bgcolor: stats.pendingBalance > 0 ? "error.50" : "success.50",
              border: 1,
              borderColor: stats.pendingBalance > 0 ? "error.200" : "success.200",
            }}
          >
            <Typography variant="caption" color="text.secondary" sx={{ fontSize: { xs: '0.65rem', sm: '0.75rem' }, letterSpacing: 1, textTransform: 'uppercase' }}>
              Pending Amount
            </Typography>
            <Typography
              variant="h4"
              fontWeight={800}
              color={stats.pendingBalance > 0 ? "error.main" : "success.main"}
              sx={{ my: 0.5, fontSize: { xs: '2rem', sm: '2.5rem' } }}
            >
              {stats.pendingBalance > 0 ? `₹${stats.pendingBalance.toLocaleString()}` : "All Clear ✓"}
            </Typography>
            {showPayButton && (
              <Button
                variant="contained"
                color="error"
                size="medium"
                onClick={() => setPayBottomSheetOpen(true)}
                sx={{ mt: 0.5, borderRadius: 6, px: 3 }}
              >
                Pay via UPI →
              </Button>
            )}
            {canEdit && stats.pendingBalance > 0 && !activeUpiId && (
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
                Add UPI ID in ⚙ settings to enable quick pay
              </Typography>
            )}
          </Paper>
        );
      })()}

      {/* Extra Paid Card - only show when overpaid */}
      {stats.overpaidAmount > 0 && (
        <Paper sx={{ p: { xs: 1, sm: 2 }, textAlign: "center", bgcolor: "info.50", mb: { xs: 1, sm: 1.5 } }}>
          <Typography variant="caption" color="text.secondary" sx={{ fontSize: { xs: '0.65rem', sm: '0.75rem' } }}>
            Extra Paid (Credit)
          </Typography>
          <Typography variant="h6" fontWeight={700} color="info.main" sx={{ fontSize: { xs: '1rem', sm: '1.25rem' } }}>
            ₹{stats.overpaidAmount.toLocaleString()}
          </Typography>
        </Paper>
      )}

      {/* Secondary stats 2×2 grid */}
      <Grid container spacing={{ xs: 1, sm: 2 }} sx={{ mb: { xs: 2, sm: 3 } }}>
        <Grid size={{ xs: 6, sm: 'grow' }}>
          <Paper sx={{ p: { xs: 1, sm: 2 }, textAlign: "center" }}>
            <Typography variant="caption" color="text.secondary" sx={{ fontSize: { xs: '0.65rem', sm: '0.75rem' } }}>
              Total Spent
            </Typography>
            <Typography variant="h6" fontWeight={700} color="primary.main" sx={{ fontSize: { xs: '1rem', sm: '1.25rem' } }}>
              ₹{(stats.totalAllTime || 0).toLocaleString()}
            </Typography>
          </Paper>
        </Grid>
        <Grid size={{ xs: 6, sm: 'grow' }}>
          <Paper sx={{ p: { xs: 1, sm: 2 }, textAlign: "center", bgcolor: "success.50" }}>
            <Typography variant="caption" color="text.secondary" sx={{ fontSize: { xs: '0.65rem', sm: '0.75rem' } }}>
              Total Paid
            </Typography>
            <Typography variant="h6" fontWeight={700} color="success.main" sx={{ fontSize: { xs: '1rem', sm: '1.25rem' } }}>
              ₹{(stats.totalPaid || 0).toLocaleString()}
            </Typography>
          </Paper>
        </Grid>
        {/* This Week - hidden on mobile */}
        <Grid size={{ xs: 0, sm: 'grow' }} sx={{ display: { xs: 'none', sm: 'block' } }}>
          <Paper sx={{ p: { xs: 1, sm: 2 }, textAlign: "center" }}>
            <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.75rem' }}>
              This Week
            </Typography>
            <Typography variant="h6" fontWeight={700} color="text.primary" sx={{ fontSize: '1.25rem' }}>
              ₹{stats.thisWeekTotal.toLocaleString()}
            </Typography>
          </Paper>
        </Grid>
        <Grid size={{ xs: 6, sm: 'grow' }}>
          <Paper sx={{ p: { xs: 1, sm: 2 }, textAlign: "center" }}>
            <Typography variant="caption" color="text.secondary" sx={{ fontSize: { xs: '0.65rem', sm: '0.75rem' } }}>
              This Month
            </Typography>
            <Typography variant="h6" fontWeight={700} color="text.primary" sx={{ fontSize: { xs: '1rem', sm: '1.25rem' } }}>
              ₹{stats.thisMonthTotal.toLocaleString()}
            </Typography>
          </Paper>
        </Grid>
        <Grid size={{ xs: 6, sm: 'grow' }}>
          <Paper sx={{ p: { xs: 1, sm: 2 }, textAlign: "center" }}>
            <Typography variant="caption" color="text.secondary" sx={{ fontSize: { xs: '0.65rem', sm: '0.75rem' } }}>
              Last Pay
            </Typography>
            <Typography variant="body1" fontWeight={600} sx={{ fontSize: { xs: '0.85rem', sm: '1rem' } }}>
              {stats.lastSettlement
                ? `₹${stats.lastSettlement.amount_paid.toLocaleString()} · ${dayjs(stats.lastSettlement.payment_date).format("DD MMM")}`
                : "None"}
            </Typography>
          </Paper>
        </Grid>
      </Grid>

      {/* Overpaid Alert - show if there's overpaid amount */}
      {stats.overpaidAmount > 0 && (
        <Alert severity="info" sx={{ mb: 2 }}>
          <strong>Credit Available:</strong> ₹{stats.overpaidAmount.toLocaleString()} extra has been paid. This will automatically apply to future entries.
        </Alert>
      )}

      {/* No Shop Alert */}
      {!shop && !companyTeaShop && !loading && !loadingCompanyTeaShop && (
        <Alert
          severity="info"
          action={
            <Button color="inherit" size="small" onClick={() => router.push('/company/tea-shops')}>
              Add Shop
            </Button>
          }
        >
          {isInGroup
            ? `No tea shop configured for this site group. Go to Company → Tea Shops to assign one.`
            : "No tea shop configured for this site. Go to Company → Tea Shops to assign one."}
        </Alert>
      )}

      {/* Company Tea Shop Info Banner - show when using new company tea shop */}
      {companyTeaShop && isInGroup && siteGroup && (
        <Alert
          severity="success"
          icon={<GroupsIcon />}
          sx={{ mb: 2 }}
        >
          <Typography variant="body2">
            <strong>Grouped Sites:</strong> {siteGroup.sites?.map((s: any) => s.name).join(", ")}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            Tea shop costs are split based on day units across all sites. Filtered to show only {selectedSite?.name}.
          </Typography>
        </Alert>
      )}

      {/* Legacy Group Info Banner - show when in group with old shop model */}
      {isInGroup && shop && !companyTeaShop && siteGroup && (
        <Alert
          severity="info"
          icon={<GroupsIcon />}
          sx={{ mb: 2 }}
        >
          <Typography variant="body2">
            <strong>Grouped Sites:</strong> {siteGroup.sites?.map((s: any) => s.name).join(", ")}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            Showing tea shop data for {selectedSite?.name} only
          </Typography>
        </Alert>
      )}

      {/* Tabs */}
      {(shop || companyTeaShop) && (
        <Paper sx={{ borderRadius: 2 }}>
          <Tabs value={tabValue} onChange={(_, v) => setTabValue(v)} sx={{ borderBottom: 1, borderColor: "divider" }}>
            <Tab label="Entries" icon={<LocalCafe />} iconPosition="start" />
            <Tab label="Settlements" icon={<PaymentIcon />} iconPosition="start" />
          </Tabs>

          {/* Entries Tab */}
          <TabPanel value={tabValue} index={0}>
            {/* Summary Chips */}
            <Box sx={{ display: "flex", gap: 2, mb: 2, flexWrap: "wrap", justifyContent: "space-between", alignItems: "center" }}>
              <Chip
                label={`${tableStats.recordCount} records`}
                size="small"
                variant="outlined"
                sx={{ fontWeight: 500 }}
              />
              <Box sx={{ display: { xs: 'none', sm: 'flex' }, gap: 1, alignItems: "center" }}>
                <Chip
                  icon={<LocalCafe />}
                  label={`Tea: ₹${tableStats.totalTea.toLocaleString()}`}
                  variant="outlined"
                  color="primary"
                />
                <Chip
                  icon={<Fastfood />}
                  label={`Snacks: ₹${tableStats.totalSnacks.toLocaleString()}`}
                  variant="outlined"
                  color="secondary"
                />
                <Chip
                  label={`Total: ₹${tableStats.totalAmount.toLocaleString()}`}
                  color="primary"
                />
              </Box>
            </Box>

            {/* Entries Table - Simplified columns: Date, Att, T&S, By, Actions */}
            {(loading || (isInGroup && combinedEntriesLoading) || loadingCompanyTeaShop) ? (
              <Box sx={{ display: "flex", justifyContent: "center", p: 4 }}>
                <CircularProgress />
              </Box>
            ) : (
              <TableContainer sx={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
                <Table size="small" sx={{ minWidth: 400 }}>
                  <TableHead>
                    <TableRow sx={{ bgcolor: "action.selected" }}>
                      <TableCell sx={{
                        fontWeight: 700,
                        position: 'sticky',
                        left: 0,
                        bgcolor: 'grey.100',
                        zIndex: 1,
                        fontSize: { xs: '0.7rem', sm: '0.875rem' },
                      }}>Date</TableCell>
                      {isInGroup && (
                        <TableCell sx={{ fontWeight: 700, fontSize: { xs: '0.7rem', sm: '0.875rem' } }}>Site</TableCell>
                      )}
                      <TableCell sx={{ fontWeight: 700, fontSize: { xs: '0.7rem', sm: '0.875rem' } }} align="center">Att</TableCell>
                      <TableCell sx={{ fontWeight: 700, fontSize: { xs: '0.7rem', sm: '0.875rem' } }} align="right">T&S</TableCell>
                      <TableCell sx={{ fontWeight: 700, fontSize: { xs: '0.7rem', sm: '0.875rem' } }} align="center">Paid</TableCell>
                      <TableCell sx={{ fontWeight: 700, display: { xs: 'none', md: 'table-cell' } }} align="center">By</TableCell>
                      <TableCell sx={{ fontWeight: 700, fontSize: { xs: '0.7rem', sm: '0.875rem' } }} align="center">Act</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {combinedEntries.map((item, idx) => {
                      // Holiday row
                      if (item.type === "holiday") {
                        return (
                          <TableRow key={`holiday-${item.date}`} sx={{ bgcolor: "warning.50" }}>
                            <TableCell
                              colSpan={isInGroup ? 7 : 6}
                              sx={{
                                py: 1.5,
                                borderLeft: 4,
                                borderLeftColor: "warning.main",
                              }}
                            >
                              <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, flexWrap: "wrap" }}>
                                <BeachAccessIcon sx={{ color: "warning.main", fontSize: 24 }} />
                                <Typography variant="body2" fontWeight={600}>
                                  {dayjs(item.date).format("DD MMM")}
                                </Typography>
                                <Typography variant="caption" color="text.secondary">
                                  {dayjs(item.date).format("dddd")}
                                </Typography>
                                <Chip label="Holiday" size="small" color="warning" sx={{ fontWeight: 600 }} />
                                <Typography variant="body2" color="text.secondary">
                                  {item.holiday.reason || "Holiday"}
                                </Typography>
                              </Box>
                            </TableCell>
                          </TableRow>
                        );
                      }

                      // No entry row (workers present but no T&S recorded)
                      if (item.type === "no_entry") {
                        const totalWorkers = item.attendanceCount.named + item.attendanceCount.market;
                        return (
                          <TableRow key={`no-entry-${item.date}`} sx={{ bgcolor: "grey.50" }}>
                            <TableCell
                              colSpan={isInGroup ? 7 : 6}
                              sx={{
                                py: 1.5,
                                borderLeft: 4,
                                borderLeftColor: "grey.400",
                              }}
                            >
                              <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, flexWrap: "wrap" }}>
                                <NoEntryIcon sx={{ color: "text.disabled", fontSize: 24 }} />
                                <Typography variant="body2" fontWeight={600}>
                                  {dayjs(item.date).format("DD MMM")}
                                </Typography>
                                <Typography variant="caption" color="text.secondary">
                                  {dayjs(item.date).format("dddd")}
                                </Typography>
                                <Chip
                                  label="No Entry"
                                  size="small"
                                  variant="outlined"
                                  color="default"
                                  sx={{ fontWeight: 600 }}
                                />
                                <Typography variant="caption" color="text.secondary">
                                  {totalWorkers} worker{totalWorkers !== 1 ? "s" : ""} present
                                </Typography>
                                {canEdit && (
                                  <Button
                                    size="small"
                                    variant="outlined"
                                    startIcon={<AddIcon />}
                                    onClick={() => openAddEntry(item.date)}
                                    sx={{ ml: "auto" }}
                                  >
                                    Add Entry
                                  </Button>
                                )}
                              </Box>
                            </TableCell>
                          </TableRow>
                        );
                      }

                      if (item.type === "contract_no_tea") {
                        const cp = item.presence;
                        const only = cp.items.length === 1 ? cp.items[0] : null;
                        const itemsLabel = cp.items
                          .map((it) => `${it.title} · ${Math.round(it.units)}`)
                          .join("  •  ");
                        // Rendered as a REGULAR-shaped row (same columns) with a
                        // "Contract" differentiation + info left border, so the grid
                        // stays one readable column set. No-tea is handled inline in
                        // the amount cell (Add Tea), exactly like a regular no-tea day.
                        return (
                          <TableRow
                            key={`contract-no-tea-${item.date}`}
                            sx={{ bgcolor: "info.50" }}
                          >
                            {/* Date + Contract tag */}
                            <TableCell
                              sx={{
                                position: "sticky",
                                left: 0,
                                bgcolor: "info.50",
                                zIndex: 1,
                                borderLeft: 4,
                                borderLeftColor: "info.main",
                              }}
                            >
                              <Box>
                                <Typography
                                  variant="body2"
                                  fontWeight={600}
                                  sx={{ fontSize: { xs: "0.7rem", sm: "0.875rem" } }}
                                >
                                  {dayjs(item.date).format("DD MMM")}
                                </Typography>
                                <Typography
                                  variant="caption"
                                  color="text.secondary"
                                  sx={{ display: { xs: "none", sm: "block" } }}
                                >
                                  {dayjs(item.date).format("ddd")}
                                </Typography>
                                <Chip
                                  icon={<EngineeringIcon sx={{ fontSize: "13px !important" }} />}
                                  label="Contract"
                                  size="small"
                                  color="info"
                                  variant="outlined"
                                  sx={{ height: 18, fontSize: "0.6rem", mt: 0.25, fontWeight: 600 }}
                                />
                              </Box>
                            </TableCell>

                            {/* Site (group mode) */}
                            {isInGroup && (
                              <TableCell>
                                {selectedSite?.name && (
                                  <Chip
                                    label={
                                      selectedSite.name.length > 12
                                        ? selectedSite.name.slice(0, 10) + "..."
                                        : selectedSite.name
                                    }
                                    size="small"
                                    variant="outlined"
                                    sx={{ fontSize: "0.65rem", height: 20 }}
                                  />
                                )}
                              </TableCell>
                            )}

                            {/* Att — Contract · N (clickable when single) */}
                            <TableCell align="center">
                              <Tooltip title={itemsLabel || "Contract work"}>
                                <Chip
                                  icon={<EngineeringIcon sx={{ fontSize: 16 }} />}
                                  label={`Contract · ${Math.round(cp.totalUnits)}`}
                                  size="small"
                                  color="info"
                                  variant="outlined"
                                  onClick={
                                    only
                                      ? () => router.push(contractItemHref(only))
                                      : undefined
                                  }
                                  sx={only ? { cursor: "pointer" } : undefined}
                                />
                              </Tooltip>
                            </TableCell>

                            {/* T&S amount — inline Add Tea (the no-tea state) */}
                            <TableCell align="right">
                              {canEdit ? (
                                <Button
                                  size="small"
                                  variant="text"
                                  startIcon={<AddIcon />}
                                  onClick={() => openAddEntry(item.date)}
                                  sx={{ minWidth: 0, px: 0.75, whiteSpace: "nowrap" }}
                                >
                                  Add Tea
                                </Button>
                              ) : (
                                <Typography variant="caption" color="text.secondary">
                                  No tea
                                </Typography>
                              )}
                            </TableCell>

                            {/* Paid */}
                            <TableCell align="center">
                              <Typography variant="caption" color="text.disabled">
                                –
                              </Typography>
                            </TableCell>

                            {/* By (md+ only) */}
                            <TableCell
                              align="center"
                              sx={{ display: { xs: "none", md: "table-cell" } }}
                            >
                              <Typography variant="caption" color="text.disabled">
                                –
                              </Typography>
                            </TableCell>

                            {/* Actions — the contract(s) as clickable deep-links (view-only) */}
                            <TableCell align="center">
                              <Box
                                sx={{
                                  display: "flex",
                                  gap: 0.5,
                                  flexWrap: "wrap",
                                  justifyContent: "center",
                                }}
                              >
                                {cp.items.map((it) => (
                                  <Tooltip
                                    key={`${it.kind}-${it.id}`}
                                    title={
                                      it.workerSummary
                                        ? `${it.title} · ${it.workerSummary}`
                                        : it.title
                                    }
                                  >
                                    <Chip
                                      label={`${it.title} · ${Math.round(it.units)}`}
                                      size="small"
                                      color="info"
                                      variant="outlined"
                                      onClick={() => router.push(contractItemHref(it))}
                                      sx={{
                                        fontWeight: 600,
                                        cursor: "pointer",
                                        maxWidth: 180,
                                        "& .MuiChip-label": {
                                          overflow: "hidden",
                                          textOverflow: "ellipsis",
                                        },
                                      }}
                                    />
                                  </Tooltip>
                                ))}
                              </Box>
                            </TableCell>
                          </TableRow>
                        );
                      }

                      // Regular entry row
                      const entry = item.entry;
                      const extEntry = entry as TeaShopEntryExtended;
                      const isSplit = extEntry.is_split_entry;
                      const entrySiteName = item.siteName;
                      const entrySource = item.source;

                      return (
                        <React.Fragment key={entry.id}>
                        <TableRow hover>
                          <TableCell sx={{
                            position: 'sticky',
                            left: 0,
                            bgcolor: 'background.paper',
                            zIndex: 1,
                          }}>
                            <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
                              <Box>
                                <Typography variant="body2" fontWeight={600} sx={{ fontSize: { xs: '0.7rem', sm: '0.875rem' } }}>
                                  {dayjs(entry.date).format("DD MMM")}
                                </Typography>
                                <Typography
                                  variant="caption"
                                  color="text.secondary"
                                  sx={{ display: { xs: 'none', sm: 'block' } }}
                                >
                                  {dayjs(entry.date).format("ddd")}
                                </Typography>
                              </Box>
                              {isSplit && (
                                <Tooltip title={`Split entry (${extEntry.split_percentage}% of total)`}>
                                  <Chip
                                    icon={<SplitIcon fontSize="small" />}
                                    label={`${extEntry.split_percentage}%`}
                                    size="small"
                                    color="secondary"
                                    variant="outlined"
                                    sx={{ height: 18, '& .MuiChip-label': { fontSize: '0.6rem', px: 0.25 } }}
                                  />
                                </Tooltip>
                              )}
                            </Box>
                          </TableCell>
                          {/* Site Name Column - only in group mode */}
                          {isInGroup && (
                            <TableCell>
                              <Tooltip title={entrySource === "group" ? "Legacy group entry" : `Entry from ${entrySiteName}`}>
                                <Chip
                                  label={entrySiteName ? (entrySiteName.length > 12 ? entrySiteName.slice(0, 10) + "..." : entrySiteName) : "?"}
                                  size="small"
                                  variant={entrySource === "group" ? "filled" : "outlined"}
                                  color={entrySource === "group" ? "secondary" : "default"}
                                  sx={{ fontSize: '0.65rem', height: 20 }}
                                />
                              </Tooltip>
                            </TableCell>
                          )}
                          <TableCell align="center">
                            {(() => {
                              const att = attendanceByDate.get(entry.date);
                              // 1. Real attendance → people count.
                              if (att && (att.named > 0 || att.market > 0)) {
                                return (
                                  <Tooltip title={`Named: ${att.named}, Market: ${att.market}`}>
                                    <Chip
                                      icon={<GroupIcon fontSize="small" />}
                                      label={`${att.named}+${att.market}`}
                                      size="small"
                                      color="success"
                                      variant="outlined"
                                    />
                                  </Tooltip>
                                );
                              }
                              // 2. Contract / task-work crew was on site (this is why the
                              //    split has a value even with no marked attendance).
                              const cp = contractPresenceByDate?.get(entry.date);
                              if (cp) {
                                const only = cp.items.length === 1 ? cp.items[0] : null;
                                // Enumerate EVERY contract/trade for the day in the tooltip
                                // (the narrow Att cell keeps a single summary chip).
                                const itemsLabel = cp.items
                                  .map((it) => `${it.title} · ${Math.round(it.units)}`)
                                  .join("  •  ");
                                return (
                                  <Tooltip title={itemsLabel || "Contract work"}>
                                    <Chip
                                      icon={<EngineeringIcon sx={{ fontSize: 16 }} />}
                                      label={`Contract · ${Math.round(cp.totalUnits)}`}
                                      size="small"
                                      color="info"
                                      variant="outlined"
                                      onClick={only ? () => router.push(contractItemHref(only)) : undefined}
                                      sx={only ? { cursor: "pointer" } : undefined}
                                    />
                                  </Tooltip>
                                );
                              }
                              // 3. Holiday.
                              const hol = holidayByDate.get(entry.date);
                              if (hol) {
                                return (
                                  <Tooltip title={`Holiday${(hol as any).reason ? ": " + (hol as any).reason : ""}`}>
                                    <Chip
                                      icon={<BeachAccessIcon fontSize="small" />}
                                      label="Holiday"
                                      size="small"
                                      color="warning"
                                      variant="outlined"
                                    />
                                  </Tooltip>
                                );
                              }
                              // 4. Genuinely nothing recorded.
                              return (
                                <Tooltip title="No attendance found for this date">
                                  <Chip
                                    icon={<WarningIcon fontSize="small" />}
                                    label="N/A"
                                    size="small"
                                    color="warning"
                                    variant="outlined"
                                  />
                                </Tooltip>
                              );
                            })()}
                          </TableCell>
                          <TableCell align="right">
                            {(entry as any).isGroupEntry ? (
                              <Box sx={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 0.25 }}>
                                <Box sx={{ textAlign: "right" }}>
                                  <Box sx={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 0.5 }}>
                                    <GroupsIcon fontSize="small" color="primary" sx={{ fontSize: { xs: '0.8rem', sm: '1rem' } }} />
                                    <Typography fontWeight={600} sx={{ fontSize: { xs: '0.7rem', sm: '0.875rem' } }}>
                                      ₹{((entry as any).display_amount !== undefined ? (entry as any).display_amount : entry.total_amount || 0).toLocaleString()}
                                    </Typography>
                                  </Box>
                                  {/* Group total shown inline (not just on hover) so the engineer
                                      can reconcile against the shop notebook on a phone. */}
                                  <Typography
                                    variant="caption"
                                    color="text.secondary"
                                    sx={{ display: "block", fontSize: { xs: '0.6rem', sm: '0.7rem' }, lineHeight: 1.2, whiteSpace: "nowrap" }}
                                  >
                                    of ₹{((entry as any).original_total_amount || entry.total_amount || 0).toLocaleString()} total
                                  </Typography>
                                </Box>
                                <IconButton
                                  size="small"
                                  onClick={() =>
                                    setExpandedEntryIds((prev) => {
                                      const next = new Set(prev);
                                      if (next.has(entry.id)) next.delete(entry.id);
                                      else next.add(entry.id);
                                      return next;
                                    })
                                  }
                                  aria-label={expandedEntryIds.has(entry.id) ? "Hide split breakdown" : "Show split breakdown"}
                                  aria-expanded={expandedEntryIds.has(entry.id)}
                                  aria-controls={`tea-breakdown-${entry.id}`}
                                  sx={{ p: 0.5 }}
                                >
                                  {expandedEntryIds.has(entry.id) ? (
                                    <ExpandLessIcon fontSize="small" />
                                  ) : (
                                    <ExpandMoreIcon fontSize="small" />
                                  )}
                                </IconButton>
                              </Box>
                            ) : (
                              <Typography fontWeight={600} sx={{ fontSize: { xs: '0.7rem', sm: '0.875rem' } }}>
                                ₹{(entry.total_amount || 0).toLocaleString()}
                              </Typography>
                            )}
                          </TableCell>
                          {/* Payment Status Column */}
                          <TableCell align="center">
                            {(() => {
                              const entryAny = entry as any;
                              // For group entries, use display_amount (site allocation); for individual, use total_amount
                              const effectiveAmount = entryAny.display_amount !== undefined ? entryAny.display_amount : entry.total_amount || 0;
                              const amountPaid = entryAny.amount_paid || 0;
                              const isFullyPaid = entryAny.is_fully_paid === true;

                              // If amount is 0 (unfilled date), show holiday/N/A indicator
                              if (effectiveAmount === 0 && entryAny.isGroupEntry) {
                                return (
                                  <Tooltip title="No allocation for this site (unfilled/holiday)">
                                    <Typography variant="caption" color="text.secondary">-</Typography>
                                  </Tooltip>
                                );
                              }

                              if (isFullyPaid || (effectiveAmount > 0 && amountPaid >= effectiveAmount)) {
                                return (
                                  <Tooltip title="Fully settled">
                                    <CheckCircleIcon fontSize="small" color="success" />
                                  </Tooltip>
                                );
                              } else if (amountPaid > 0) {
                                return (
                                  <Tooltip title={`Paid ₹${amountPaid.toLocaleString()} of ₹${effectiveAmount.toLocaleString()}`}>
                                    <Chip
                                      label={`₹${amountPaid}`}
                                      size="small"
                                      color="warning"
                                      variant="outlined"
                                      sx={{ fontSize: '0.65rem', height: 20 }}
                                    />
                                  </Tooltip>
                                );
                              } else {
                                return (
                                  <Tooltip title="Pending settlement">
                                    <Chip
                                      label="Pending"
                                      size="small"
                                      variant="outlined"
                                      sx={{ fontSize: '0.6rem', height: 18, color: 'text.disabled', borderColor: 'divider' }}
                                    />
                                  </Tooltip>
                                );
                              }
                            })()}
                          </TableCell>
                          <TableCell align="center" sx={{ display: { xs: 'none', md: 'table-cell' } }}>
                            <AuditAvatarGroup
                              createdByName={(entry as any).entered_by_user?.name || entry.entered_by}
                              createdAt={entry.created_at}
                              updatedByName={(entry as any).updated_by}
                              updatedAt={entry.updated_at}
                              compact
                              size="small"
                            />
                          </TableCell>
                          <TableCell align="center">
                            <Box sx={{ display: "flex", gap: 0.5, justifyContent: "center" }}>
                              <IconButton aria-label="Edit"
                                size="small"
                                onClick={() => {
                                  setEditingEntry(entry);
                                  setInitialEntryDate(undefined);
                                  setEntryDialogOpen(true);
                                }}
                                disabled={!canEdit}
                              >
                                <Edit fontSize="small" />
                              </IconButton>
                              <IconButton aria-label="Delete"
                                size="small"
                                color="error"
                                onClick={() => handleDeleteEntry(entry.id)}
                                disabled={!canEdit}
                                sx={{ display: { xs: 'none', sm: 'inline-flex' } }}
                              >
                                <Delete fontSize="small" />
                              </IconButton>
                            </Box>
                          </TableCell>
                        </TableRow>
                        {/* Verification breakdown — total + per-site split + included
                            contracts, so the engineer can reconcile against the notebook. */}
                        {(entry as any).isGroupEntry && (
                          <TableRow>
                            <TableCell
                              colSpan={isInGroup ? 7 : 6}
                              sx={{
                                py: 0,
                                borderBottom: expandedEntryIds.has(entry.id) ? undefined : "none",
                              }}
                            >
                              <Collapse
                                in={expandedEntryIds.has(entry.id)}
                                timeout="auto"
                                unmountOnExit
                                id={`tea-breakdown-${entry.id}`}
                              >
                                <Box sx={{ py: 1 }}>
                                  <TeaEntryBreakdown
                                    entryId={entry.id}
                                    total={(entry as any).original_total_amount || entry.total_amount || 0}
                                    currentSiteId={selectedSite?.id}
                                    date={entry.date}
                                    shopName={companyTeaShop?.name || shop?.shop_name || undefined}
                                    primarySiteId={selectedSite?.id}
                                    enabled={expandedEntryIds.has(entry.id)}
                                    canEdit={canEdit}
                                    onEdit={() => {
                                      setEditingEntry(entry);
                                      setInitialEntryDate(undefined);
                                      setEntryDialogOpen(true);
                                    }}
                                  />
                                </Box>
                              </Collapse>
                            </TableCell>
                          </TableRow>
                        )}
                        </React.Fragment>
                      );
                    })}
                    {combinedEntries.length === 0 && !fetchingOlderEntries && (
                      <TableRow>
                        <TableCell colSpan={isInGroup ? 7 : 6} align="center" sx={{ py: 4 }}>
                          <Typography color="text.secondary">
                            No entries found for the selected date range
                          </Typography>
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </TableContainer>
            )}

            {/* Scroll sentinel — loads older weeks one at a time as the user scrolls */}
            {isInGroup && (hasOlderEntries || fetchingOlderEntries) && (
              <LoadOlderSentinel
                onVisible={fetchOlderEntries}
                fetching={fetchingOlderEntries}
                hasMore={!!hasOlderEntries}
              />
            )}
          </TabPanel>

          {/* Settlements Tab */}
          <TabPanel value={tabValue} index={1}>
            <UnlinkedTeaSettlementsGroup
              rows={unlinkedSettlements}
              fallbackSiteId={selectedSite?.id}
              siteGroupId={isInGroup ? siteGroupId : undefined}
              onRowClick={(r) => {
                const original = (filteredSettlements ?? []).find(
                  (s: any) => s.id === r.id,
                );
                if (original) handleEditSettlement(original as TeaShopSettlement);
              }}
            />
            <Box sx={{ mb: 2 }}>
              <Chip
                label={`${filteredSettlements?.length || 0} records`}
                size="small"
                variant="outlined"
                sx={{ fontWeight: 500 }}
              />
            </Box>
            <TableContainer sx={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
              <Table size="small" sx={{ minWidth: 800 }}>
                <TableHead>
                  <TableRow sx={{ bgcolor: "action.selected" }}>
                    <TableCell sx={{ fontWeight: 700, fontSize: { xs: '0.7rem', sm: '0.875rem' } }}>Ref</TableCell>
                    {isInGroup && (
                      <TableCell sx={{ fontWeight: 700, fontSize: { xs: '0.7rem', sm: '0.875rem' } }}>Site</TableCell>
                    )}
                    <TableCell sx={{ fontWeight: 700, fontSize: { xs: '0.7rem', sm: '0.875rem' } }}>Payment Date</TableCell>
                    <TableCell sx={{ fontWeight: 700, fontSize: { xs: '0.7rem', sm: '0.875rem' } }} align="right">Amount</TableCell>
                    <TableCell sx={{ fontWeight: 700, fontSize: { xs: '0.7rem', sm: '0.875rem' } }} align="center">Paid By</TableCell>
                    <TableCell sx={{ fontWeight: 700, fontSize: { xs: '0.7rem', sm: '0.875rem' } }} align="center">Mode</TableCell>
                    <TableCell sx={{ fontWeight: 700, fontSize: { xs: '0.7rem', sm: '0.875rem' }, display: { xs: 'none', md: 'table-cell' } }}>Subcontract</TableCell>
                    <TableCell sx={{ fontWeight: 700, fontSize: { xs: '0.7rem', sm: '0.875rem' } }} align="center">Reimbursed</TableCell>
                    <TableCell sx={{ fontWeight: 700, fontSize: { xs: '0.7rem', sm: '0.875rem' } }} align="center">Proof</TableCell>
                    <TableCell sx={{ fontWeight: 700, fontSize: { xs: '0.7rem', sm: '0.875rem' } }} align="center">Actions</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {filteredSettlements.map((settlement) => {
                    const settlementAny = settlement as any;
                    const proofUrl = settlementAny.proof_url;
                    const subcontract = settlementAny.subcontracts;
                    const isEngineerSettled = settlementAny.is_engineer_settled;
                    const settlementRef = settlementAny.settlement_reference;
                    const settlementSiteName = settlementAny.site_name;
                    const settlementSource = settlementAny.source;

                    return (
                      <TableRow key={settlement.id} hover>
                        {/* Reference Code */}
                        <TableCell>
                          <Tooltip title={settlementRef || "No ref"}>
                            <Typography
                              variant="body2"
                              fontWeight={600}
                              sx={{
                                fontSize: { xs: '0.65rem', sm: '0.75rem' },
                                fontFamily: 'monospace',
                                color: 'text.secondary'
                              }}
                            >
                              {settlementRef ? settlementRef.slice(-7) : "-"}
                            </Typography>
                          </Tooltip>
                        </TableCell>

                        {/* Site Name - only in group mode */}
                        {isInGroup && (
                          <TableCell>
                            <Chip
                              label={settlementSiteName ? (settlementSiteName.length > 12 ? settlementSiteName.slice(0, 10) + "..." : settlementSiteName) : "?"}
                              size="small"
                              variant={settlementSource === "group" ? "filled" : "outlined"}
                              color={settlementSource === "group" ? "secondary" : "default"}
                              sx={{ fontSize: '0.65rem', height: 20 }}
                            />
                          </TableCell>
                        )}

                        {/* Payment Date */}
                        <TableCell>
                          <Typography variant="body2" fontWeight={600} sx={{ fontSize: { xs: '0.7rem', sm: '0.875rem' } }}>
                            {dayjs(settlement.payment_date).format("DD MMM YYYY")}
                          </Typography>
                        </TableCell>

                        {/* Amount Paid */}
                        <TableCell align="right">
                          <Typography fontWeight={600} color="success.main" sx={{ fontSize: { xs: '0.7rem', sm: '0.875rem' } }}>
                            ₹{(settlement.amount_paid || 0).toLocaleString()}
                          </Typography>
                        </TableCell>

                        {/* Paid By */}
                        <TableCell align="center">
                          <Chip
                            label={settlement.payer_type === "site_engineer" ? "Eng" : "Co"}
                            size="small"
                            color={settlement.payer_type === "site_engineer" ? "info" : "primary"}
                            variant="outlined"
                          />
                        </TableCell>

                        {/* Payment Mode */}
                        <TableCell align="center">
                          <Chip
                            label={settlement.payment_mode}
                            size="small"
                            variant="outlined"
                          />
                        </TableCell>

                        {/* Subcontract */}
                        <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>
                          {subcontract ? (
                            <Tooltip title={subcontract.title}>
                              <Chip
                                label={subcontract.title.length > 15 ? subcontract.title.slice(0, 15) + "..." : subcontract.title}
                                size="small"
                                variant="outlined"
                                color="secondary"
                              />
                            </Tooltip>
                          ) : (
                            <Typography variant="caption" color="text.disabled">-</Typography>
                          )}
                        </TableCell>

                        {/* Reimbursed (is_engineer_settled) */}
                        <TableCell align="center">
                          {settlement.payer_type === "site_engineer" ? (
                            isEngineerSettled ? (
                              <Tooltip title="Engineer has been reimbursed">
                                <CheckCircleIcon fontSize="small" color="success" />
                              </Tooltip>
                            ) : (
                              <Tooltip title="Not yet reimbursed to engineer">
                                <Chip label="Pending" size="small" color="warning" variant="outlined" />
                              </Tooltip>
                            )
                          ) : (
                            <Typography variant="caption" color="text.disabled">N/A</Typography>
                          )}
                        </TableCell>

                        {/* Proof */}
                        <TableCell align="center">
                          {proofUrl ? (
                            <IconButton aria-label="View"
                              size="small"
                              onClick={() => window.open(proofUrl, "_blank")}
                              color="primary"
                            >
                              <ViewIcon fontSize="small" />
                            </IconButton>
                          ) : (
                            <Typography variant="caption" color="text.disabled">-</Typography>
                          )}
                        </TableCell>

                        {/* Actions */}
                        <TableCell align="center">
                          <Box sx={{ display: "flex", gap: 0.5, justifyContent: "center" }}>
                            <IconButton aria-label="Edit"
                              size="small"
                              onClick={() => handleEditSettlement(settlement)}
                              disabled={!canEdit}
                            >
                              <Edit fontSize="small" />
                            </IconButton>
                            <IconButton aria-label="Delete"
                              size="small"
                              color="error"
                              onClick={() => handleDeleteSettlement(settlement.id, settlementSource)}
                              disabled={!canEdit}
                              sx={{ display: { xs: 'none', sm: 'inline-flex' } }}
                            >
                              <Delete fontSize="small" />
                            </IconButton>
                          </Box>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                  {filteredSettlements.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={isInGroup ? 10 : 9} align="center" sx={{ py: 4 }}>
                        <Typography color="text.secondary">
                          No settlements recorded yet
                        </Typography>
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          </TabPanel>
        </Paper>
      )}

      {/* Config Redirect Dialog */}
      <Dialog
        open={configDialogOpen}
        onClose={() => setConfigDialogOpen(false)}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle>Tea Shop Configuration</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary">
            To configure or modify tea shop settings, please visit the Company Tea Shops page.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfigDialogOpen(false)}>
            Cancel
          </Button>
          <Button
            variant="contained"
            onClick={() => {
              setConfigDialogOpen(false);
              router.push("/company/tea-shops");
            }}
          >
            Go to Tea Shops
          </Button>
        </DialogActions>
      </Dialog>

      {/* Group vs Site-Specific chooser — shown before adding an entry on a
          grouped site, matching the attendance page's entry-type flow. */}
      {isInGroup && companyTeaShop && (
        <TeaShopEntryModeDialog
          open={entryModeDialogOpen}
          onClose={() => setEntryModeDialogOpen(false)}
          siteName={selectedSite?.name ?? "this site"}
          groupSites={(siteGroup?.sites ?? []).map((s: any) => s.name)}
          onSelectGroupEntry={() => {
            setForceSiteSpecificEntry(false);
            setEntryModeDialogOpen(false);
            setEntryDialogOpen(true);
          }}
          onSelectSiteEntry={() => {
            setForceSiteSpecificEntry(true);
            setEntryModeDialogOpen(false);
            setEntryDialogOpen(true);
          }}
        />
      )}

      {/* Site-level dialogs - always use site dialogs, entries are site-specific */}
      {/* Create a compatible shop object from company tea shop if needed */}
      {(() => {
        // Get best available QR code and UPI ID from any source
        // Priority: site shop > group shop > company tea shop
        const bestQrCode = (shop as any)?.qr_code_url || groupShop?.qr_code_url || companyTeaShop?.qr_code_url || null;
        const bestUpiId = (shop as any)?.upi_id || groupShop?.upi_id || companyTeaShop?.upi_id || null;

        // Use legacy shop if available, otherwise create from company tea shop
        // Always override qr_code_url and upi_id with best available values
        const effectiveShop: TeaShopAccount | null = shop ? {
          ...shop,
          qr_code_url: bestQrCode,
          upi_id: bestUpiId,
        } : (companyTeaShop ? {
          id: companyTeaShop.id,
          site_id: selectedSite.id, // Use current site for entries
          shop_name: companyTeaShop.name,
          owner_name: companyTeaShop.owner_name,
          contact_phone: companyTeaShop.contact_phone,
          address: companyTeaShop.address,
          upi_id: bestUpiId,
          qr_code_url: bestQrCode,
          notes: companyTeaShop.notes,
          photo_url: (companyTeaShop as any).photo_url ?? null,
          is_active: companyTeaShop.is_active,
          is_group_shop: false,
          site_group_id: null,
          created_at: companyTeaShop.created_at,
          updated_at: companyTeaShop.updated_at,
        } : null);

        if (!effectiveShop) return null;

        return (
          <>
            <TeaShopEntryDialog
              open={entryDialogOpen}
              onClose={() => {
                setEntryDialogOpen(false);
                setEditingEntry(null);
                setInitialEntryDate(undefined);
              }}
              shop={effectiveShop}
              entry={editingEntry}
              initialDate={initialEntryDate}
              // New entry: honor the chooser. Editing: follow the entry's own type
              // (group entries → group mode, site entries → site-specific).
              forceSiteSpecific={editingEntry ? !(editingEntry as any).is_group_entry : forceSiteSpecificEntry}
              onSuccess={() => {
                setEntryDialogOpen(false);
                setEditingEntry(null);
                setInitialEntryDate(undefined);
                // In group mode the visible table is rendered from the combined-tea-shop
                // React Query cache (the infinite list + the all-time summary), which
                // fetchData() does NOT touch — and the dialog's single-site "new entry"
                // path doesn't invalidate anything. Without invalidating here, a freshly
                // added entry only appears after a manual page reload. Mirror the
                // settlement-delete handler so every save path refreshes reliably.
                if (siteGroupId) {
                  queryClient.invalidateQueries({ queryKey: queryKeys.combinedTeaShop.entries(siteGroupId) });
                  queryClient.invalidateQueries({ queryKey: queryKeys.combinedTeaShop.pending(siteGroupId) });
                  queryClient.invalidateQueries({ queryKey: queryKeys.combinedTeaShop.settlements(siteGroupId) });
                  queryClient.invalidateQueries({ queryKey: queryKeys.combinedTeaShop.unsettled(siteGroupId) });
                }
                queryClient.invalidateQueries({ queryKey: ["tea-shop"] });
                fetchData();
              }}
            />

            <TeaShopSettlementDialog
              open={settlementDialogOpen}
              onClose={() => {
                setSettlementDialogOpen(false);
                setEditingSettlement(null);
                setSettlementInitialAmount(undefined);
              }}
              shop={effectiveShop}
              pendingBalance={stats.pendingBalance}
              entries={entries}
              settlement={editingSettlement}
              isInGroup={isInGroup}
              siteGroupId={siteGroupId}
              filterBySiteId={effectiveFilterBySiteId}
              initialAmount={settlementInitialAmount}
              initialPaymentMode={settlementInitialAmount !== undefined ? "upi" : undefined}
              onSuccess={() => {
                setSettlementDialogOpen(false);
                setEditingSettlement(null);
                setSettlementInitialAmount(undefined);
                fetchData();
              }}
            />
          </>
        );
      })()}

      {/* Delete Settlement Confirmation Dialog */}
      <ConfirmDialog
        open={deleteConfirm.open}
        title="Delete Settlement"
        message="Are you sure you want to delete this settlement? This will affect the pending balance and remove all associated records."
        confirmText="Delete"
        confirmColor="error"
        isLoading={isDeleting}
        onConfirm={confirmDeleteSettlement}
        onCancel={() => setDeleteConfirm({ open: false, settlementId: null, source: null })}
      />

      {/* Mobile FAB - always rendered, visibility controlled by CSS */}
      <Fab
        color="primary"
        onClick={() => openAddEntry()}
        sx={{
          display: (shop || companyTeaShop) && canEdit ? { xs: 'flex', sm: 'none' } : 'none',
          position: "fixed",
          bottom: 16,
          right: 16,
          zIndex: 1000,
        }}
      >
        <AddIcon />
      </Fab>

      {/* Pay via UPI bottom sheet */}
      {(() => {
        const activeUpiId = (companyTeaShop as any)?.upi_id || (shop as any)?.upi_id || "";
        const shopDisplayName = companyTeaShop?.name || shop?.shop_name || "Tea Shop";
        return (
          <TeaShopPayBottomSheet
            open={payBottomSheetOpen}
            onClose={() => setPayBottomSheetOpen(false)}
            shopName={shopDisplayName}
            upiId={activeUpiId}
            pendingBalance={stats.pendingBalance}
            onRecordPayment={(amount) => {
              setSettlementInitialAmount(amount);
              setEditingSettlement(null);
              setSettlementDialogOpen(true);
            }}
          />
        );
      })()}
    </Box>
  );
}
