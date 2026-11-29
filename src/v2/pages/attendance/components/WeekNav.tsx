import React, { useRef } from "react";
import dayjs from "dayjs";
import { Box, Button, IconButton, Typography } from "@mui/material";
import { ChevronLeft, ChevronRight, Event } from "@mui/icons-material";
import { weekStartStr } from "@/lib/utils/weekUtils";

export function weekLabel(weekStart: string): string {
  const s = dayjs(weekStart);
  const e = s.add(6, "day");
  return s.month() === e.month()
    ? `Sun ${s.format("D")} – Sat ${e.format("D MMM")}`
    : `Sun ${s.format("D MMM")} – Sat ${e.format("D MMM")}`;
}

export default function WeekNav({
  weekStart,
  onChange,
}: {
  weekStart: string;
  onChange: (weekStart: string) => void;
}) {
  const current = weekStartStr(dayjs());
  const dateRef = useRef<HTMLInputElement>(null);
  const shift = (n: number) => onChange(dayjs(weekStart).add(n, "week").format("YYYY-MM-DD"));
  const isFutureNext = dayjs(weekStart).add(1, "week").format("YYYY-MM-DD") > current;

  return (
    <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, minWidth: 0 }}>
      <IconButton aria-label="Previous week" onClick={() => shift(-1)} size="small">
        <ChevronLeft />
      </IconButton>
      <Typography fontWeight={700} noWrap sx={{ minWidth: 0 }}>
        {weekLabel(weekStart)}
      </Typography>
      <IconButton aria-label="Next week" onClick={() => shift(1)} size="small" disabled={isFutureNext}>
        <ChevronRight />
      </IconButton>
      <Box sx={{ flex: 1 }} />
      {weekStart !== current && (
        <Button size="small" onClick={() => onChange(current)} sx={{ whiteSpace: "nowrap" }}>
          This week
        </Button>
      )}
      <IconButton
        aria-label="Jump to a week"
        size="small"
        onClick={() => {
          const el = dateRef.current;
          if (!el) return;
          if (typeof el.showPicker === "function") el.showPicker();
          else el.click();
        }}
      >
        <Event fontSize="small" />
      </IconButton>
      <input
        ref={dateRef}
        type="date"
        aria-hidden
        tabIndex={-1}
        max={dayjs().format("YYYY-MM-DD")}
        value={weekStart}
        onChange={(e) => e.target.value && onChange(weekStartStr(e.target.value))}
        style={{ position: "absolute", opacity: 0, width: 1, height: 1, pointerEvents: "none" }}
      />
    </Box>
  );
}
