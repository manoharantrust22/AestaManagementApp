import React from "react";
import dayjs from "dayjs";
import { Box, Button, Typography } from "@mui/material";
import { inr } from "@/v2/ui/money";
import StatusPill from "./StatusPill";
import { dayLine } from "./dayText";
import type { DayModel } from "../weekModel";

/** Phone: one compact row per day. Tap a row to open the day. */
export default function DayList({
  days,
  canEdit,
  onOpen,
  onMarkToday,
}: {
  days: DayModel[];
  canEdit: boolean;
  onOpen: (date: string) => void;
  onMarkToday: (date: string) => void;
}) {
  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 0.75 }}>
      {days.map((d) => {
        const dj = dayjs(d.date);
        const muted = d.status === "off" || d.status === "future" || d.status === "prestart";
        return (
          <Box
            key={d.date}
            role="button"
            tabIndex={0}
            aria-label={`${dj.format("dddd D MMMM")}`}
            onClick={() => onOpen(d.date)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onOpen(d.date);
              }
            }}
            sx={{
              display: "flex",
              alignItems: "center",
              gap: 1.25,
              px: 1.25,
              py: 1,
              borderRadius: 2,
              border: 1,
              borderColor: d.status === "today" ? "primary.main" : "divider",
              bgcolor: "background.paper",
              opacity: muted ? 0.75 : 1,
              cursor: "pointer",
              minWidth: 0,
              "&:focus-visible": { outline: 2, outlineColor: "primary.main" },
            }}
          >
            <Box sx={{ width: 36, textAlign: "center", flexShrink: 0 }}>
              <Typography variant="caption" color="text.secondary" component="div" lineHeight={1.1}>
                {dj.format("ddd")}
              </Typography>
              <Typography fontWeight={700} lineHeight={1.2}>
                {dj.format("D")}
              </Typography>
            </Box>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <StatusPill status={d.status} />
              <Typography variant="body2" color="text.secondary" noWrap sx={{ mt: 0.25 }}>
                {dayLine(d)}
              </Typography>
            </Box>
            {d.cost > 0 && (
              <Box sx={{ textAlign: "right", flexShrink: 0 }}>
                <Typography fontWeight={700} sx={{ fontVariantNumeric: "tabular-nums" }}>
                  {inr(d.cost)}
                </Typography>
                {d.tea > 0 && (
                  <Typography variant="caption" color="text.secondary">
                    tea {inr(d.tea)}
                  </Typography>
                )}
              </Box>
            )}
            {d.status === "today" && canEdit && (
              <Button
                size="small"
                variant="contained"
                onClick={(e) => {
                  e.stopPropagation();
                  onMarkToday(d.date);
                }}
                sx={{ flexShrink: 0 }}
              >
                Mark
              </Button>
            )}
          </Box>
        );
      })}
    </Box>
  );
}
