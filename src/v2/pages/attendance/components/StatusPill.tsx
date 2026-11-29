import React from "react";
import { Chip, type ChipProps } from "@mui/material";
import type { DayStatus } from "../weekModel";

const PILL: Record<DayStatus, { label: string; color: ChipProps["color"]; variant?: ChipProps["variant"] }> = {
  confirmed: { label: "Done", color: "success" },
  morning: { label: "Morning only", color: "warning" },
  draft: { label: "Draft", color: "default" },
  holiday: { label: "Holiday", color: "info" },
  today: { label: "Today · not marked", color: "primary", variant: "outlined" },
  unmarked: { label: "Not marked", color: "error", variant: "outlined" },
  off: { label: "Sunday off", color: "default", variant: "outlined" },
  future: { label: "Upcoming", color: "default", variant: "outlined" },
  prestart: { label: "Before site start", color: "default", variant: "outlined" },
};

export default function StatusPill({ status }: { status: DayStatus }) {
  const p = PILL[status];
  return (
    <Chip
      size="small"
      label={p.label}
      color={p.color}
      variant={p.variant ?? "filled"}
      sx={{ height: 22, fontSize: 12, fontWeight: 600, "& .MuiChip-label": { px: 1, whiteSpace: "nowrap" } }}
    />
  );
}
