"use client";

/**
 * Attendance v2 — one week at a time, Civil (in-house) view.
 *
 * Reading is new (week model + phone list / laptop table). Writing reuses the
 * old AttendanceDrawer and HolidayConfirmDialog so both apps write identical
 * rows; the phone-native entry sheet replaces the drawer in a later stage.
 */

import React, { useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import dayjs from "dayjs";
import {
  Alert,
  Box,
  Button,
  Drawer,
  Skeleton,
  Stack,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import { useSelectedSite, useSitesData } from "@/contexts/SiteContext";
import { useAuth } from "@/contexts/AuthContext";
import { hasEditPermission } from "@/lib/permissions";
import { weekStartStr } from "@/lib/utils/weekUtils";
import { useInvalidateAttendanceData } from "@/hooks/useAttendanceData";
import { useCivilCategoryId } from "@/hooks/queries/useCivilCategoryId";
import { useQueryClient } from "@tanstack/react-query";
import { useAttendanceWeek } from "./useAttendanceWeek";
import { pickHoliday } from "./weekModel";
import WeekNav from "./components/WeekNav";
import WeekCard from "./components/WeekCard";
import DayList from "./components/DayList";
import DayTable from "./components/DayTable";
import DayDetail, { type MarkMode } from "./components/DayDetail";

// The old drawer is heavy (4.7k lines); load it only when first opened.
const AttendanceDrawer = dynamic(() => import("@/components/attendance/AttendanceDrawer"), { ssr: false });
const HolidayConfirmDialog = dynamic(() => import("@/components/attendance/HolidayConfirmDialog"), { ssr: false });

const ISO = /^\d{4}-\d{2}-\d{2}$/;

export default function AttendanceV2Page() {
  const theme = useTheme();
  const laptop = useMediaQuery(theme.breakpoints.up("md"));
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const { selectedSite } = useSelectedSite();
  const { loading: sitesLoading, isInitialized: sitesReady } = useSitesData();
  const { userProfile } = useAuth();
  const canEdit = hasEditPermission(userProfile?.role);
  const civilCategoryId = useCivilCategoryId(selectedSite?.id);
  const invalidateAttendance = useInvalidateAttendanceData();
  const queryClient = useQueryClient();

  // Week + open day live in the URL so links (?date=) and back/forward work.
  const dateParam = params.get("date");
  const weekParam = params.get("week");
  const weekStart = useMemo(() => {
    if (weekParam && ISO.test(weekParam)) return weekStartStr(weekParam);
    if (dateParam && ISO.test(dateParam)) return weekStartStr(dateParam);
    return weekStartStr(dayjs());
  }, [weekParam, dateParam]);
  const openDate = dateParam && ISO.test(dateParam) && weekStartStr(dateParam) === weekStart ? dateParam : null;

  const setUrl = useCallback(
    (next: { week?: string; date?: string | null }) => {
      const sp = new URLSearchParams(params.toString());
      if (next.week !== undefined) sp.set("week", next.week);
      if (next.date === null) sp.delete("date");
      else if (next.date) sp.set("date", next.date);
      router.replace(`${pathname}?${sp.toString()}`, { scroll: false });
    },
    [params, pathname, router]
  );

  const { week, holidays, isLoading, error, refetch } = useAttendanceWeek(weekStart);

  const [cardOpen, setCardOpen] = useState(false);
  const [drawer, setDrawer] = useState<{ date: string; mode: MarkMode } | null>(null);
  const [holidayFor, setHolidayFor] = useState<string | null>(null);

  // Collapse the phone card again when the week changes.
  useEffect(() => setCardOpen(false), [weekStart]);

  const openDay = (date: string | null) => setUrl({ week: weekStart, date });
  const mark = (date: string, mode: MarkMode) => setDrawer({ date, mode });

  if (!selectedSite) {
    // After a reload the site list arrives a few seconds after the page;
    // don't tell the user to pick a site they already picked.
    const stillLoading = sitesLoading || !sitesReady;
    return (
      <Box sx={{ p: 3 }}>
        <Typography color="text.secondary">
          {stillLoading ? "Loading sites…" : "Pick a site to see its attendance."}
        </Typography>
      </Box>
    );
  }

  const day = week && openDate ? week.days.find((d) => d.date === openDate) ?? null : null;
  // Only Civil/site-wide holidays — never open (and so never revoke) another trade's.
  const existingHoliday = holidayFor ? pickHoliday(holidays, holidayFor, civilCategoryId) : null;

  const detail = (d: NonNullable<typeof day>) => (
    <DayDetail
      day={d}
      canEdit={canEdit}
      onMark={(mode) => mark(d.date, mode)}
      onHoliday={() => setHolidayFor(d.date)}
    />
  );

  return (
    <Box sx={{ px: { xs: 2, md: 3 }, py: { xs: 1.5, md: 2.5 }, maxWidth: 1200, mx: "auto" }}>
      <Box sx={{ display: "flex", alignItems: "baseline", gap: 1.5, mb: 1, flexWrap: "wrap" }}>
        <Typography variant="h6" fontWeight={700}>
          Attendance
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ display: { xs: "none", md: "block" } }}>
          Recording only · payments happen in Salary Settlements
        </Typography>
      </Box>

      <WeekNav weekStart={weekStart} onChange={(w) => setUrl({ week: w, date: null })} />

      {error && (
        <Alert severity="error" sx={{ my: 1.5 }} action={<Button onClick={refetch}>Retry</Button>}>
          Couldn&apos;t load this week. {error.message}
        </Alert>
      )}

      {isLoading || !week ? (
        <Stack spacing={1} sx={{ mt: 1.5 }}>
          <Skeleton variant="rounded" height={laptop ? 120 : 96} />
          {Array.from({ length: 7 }).map((_, i) => (
            <Skeleton key={i} variant="rounded" height={52} />
          ))}
        </Stack>
      ) : (
        <Stack spacing={1.5} sx={{ mt: 1.5 }}>
          <WeekCard week={week} compact={!laptop && !cardOpen} onExpand={() => setCardOpen((o) => !o)} />
          {laptop ? (
            <DayTable days={week.days} openDate={openDate} onOpen={openDay} renderDetail={detail} />
          ) : (
            <DayList
              days={week.days}
              canEdit={canEdit}
              onOpen={(d) => openDay(d)}
              onMarkToday={(d) => mark(d, "morning")}
            />
          )}
        </Stack>
      )}

      {/* Phone: the day opens as a bottom sheet. */}
      {!laptop && (
        <Drawer
          anchor="bottom"
          open={!!day}
          onClose={() => openDay(null)}
          PaperProps={{ sx: { maxHeight: "85vh", borderTopLeftRadius: 16, borderTopRightRadius: 16, p: 2, pb: 3 } }}
        >
          <Box sx={{ width: 36, height: 4, bgcolor: "divider", borderRadius: 2, mx: "auto", mb: 1.5 }} />
          {day && detail(day)}
        </Drawer>
      )}

      {drawer && (
        <AttendanceDrawer
          open
          onClose={() => setDrawer(null)}
          siteId={selectedSite.id}
          date={drawer.date}
          mode={drawer.mode}
          siteGroupId={(selectedSite as { site_group_id?: string }).site_group_id}
          siteName={selectedSite.name}
          onSuccess={() => {
            invalidateAttendance();
            setDrawer(null);
          }}
        />
      )}

      {holidayFor && (
        <HolidayConfirmDialog
          open
          onClose={() => setHolidayFor(null)}
          mode={existingHoliday ? "revoke" : "mark"}
          site={{ id: selectedSite.id, name: selectedSite.name }}
          existingHoliday={existingHoliday}
          date={holidayFor}
          tradeCategoryId={civilCategoryId}
          onSuccess={() => {
            invalidateAttendance();
            queryClient.invalidateQueries({ queryKey: ["holidays"] });
            setHolidayFor(null);
          }}
        />
      )}
    </Box>
  );
}
