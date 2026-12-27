import React from "react";
import Link from "next/link";
import dayjs from "dayjs";
import { Box, Button, Chip, Paper, Typography } from "@mui/material";
import { inr } from "@/v2/ui/money";
import type { WeekModel } from "../weekModel";

const SETTLEMENTS_HREF = "/site/payments?tab=salary";

function parts(t: WeekModel["totals"]): Array<[string, number]> {
  const all: Array<[string, number]> = [
    ["Daily", t.daily],
    ["Market", t.market],
    ["Company", t.company],
    ["Task work", t.taskWork],
    ["Tea", t.tea],
  ];
  return all.filter(([, v]) => v > 0);
}

const fullyPaid = (t: WeekModel["totals"]) =>
  t.pending === 0 && t.unpaidCompany === 0 && t.notDueYet === 0 && t.labour > 0;

function SettlePill({ t }: { t: WeekModel["totals"] }) {
  if (t.pending > 0 || t.unpaidCompany > 0) return <Chip size="small" color="warning" label="Not settled" sx={{ height: 22 }} />;
  // Today's work is recorded but only becomes payable tomorrow — unpaid, yet nothing to settle today.
  if (t.notDueYet > 0) return <Chip size="small" color="warning" variant="outlined" label="Not paid yet" sx={{ height: 22 }} />;
  if (t.labour > 0) return <Chip size="small" color="success" label="All paid" sx={{ height: 22 }} />;
  return <Chip size="small" variant="outlined" label="Nothing yet" sx={{ height: 22 }} />;
}

function UnmarkedPrompt({ week }: { week: WeekModel }) {
  const t = week.totals;
  const n = week.unmarkedDates.length;
  if (n === 0 || fullyPaid(t)) return null;
  const list = week.unmarkedDates.map((d) => dayjs(d).format("ddd D")).join(", ");
  return (
    <Box
      sx={{
        mt: 1,
        px: 1.25,
        py: 0.75,
        borderRadius: 1.5,
        bgcolor: (th) => (th.palette.mode === "dark" ? "rgba(244,67,54,0.12)" : "#fdecea"),
        color: "error.main",
      }}
    >
      <Typography variant="body2" fontWeight={600}>
        {n} working day{n > 1 ? "s" : ""} not marked: {list}
      </Typography>
      <Typography variant="caption" color="text.secondary">
        Tap the day to mark who came, or mark it as a holiday.
      </Typography>
    </Box>
  );
}

export default function WeekCard({
  week,
  compact,
  onExpand,
}: {
  week: WeekModel;
  compact: boolean;
  onExpand: () => void;
}) {
  const t = week.totals;
  const p = parts(t);

  if (compact) {
    return (
      <Paper variant="outlined" sx={{ p: 1.5, borderRadius: 2 }}>
        <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1 }}>
          <Typography variant="caption" color="text.secondary" fontWeight={600} noWrap>
            Civil labour · this week
          </Typography>
          <SettlePill t={t} />
        </Box>
        <Box sx={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 1 }}>
          <Typography sx={{ fontSize: 22, fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>
            {inr(t.labour)}
          </Typography>
          {t.pending > 0 && (
            <Button component={Link} href={SETTLEMENTS_HREF} size="small" sx={{ minWidth: 0, px: 0.5 }}>
              Settle →
            </Button>
          )}
        </Box>
        {p.length > 0 && (
          <Typography variant="body2" color="text.secondary" noWrap>
            {p.map(([k, v]) => `${k} ${inr(v)}`).join(" · ")}
          </Typography>
        )}
        <UnmarkedPrompt week={week} />
        <Button size="small" onClick={onExpand} sx={{ mt: 0.5, px: 0, minWidth: 0 }}>
          Details ▾
        </Button>
      </Paper>
    );
  }

  const cells: Array<[string, string]> = [
    ["Daily", inr(t.daily)],
    ["Market", inr(t.market)],
    ["Company", inr(t.company)],
    ["Task work", inr(t.taskWork)],
    ["Tea", inr(t.tea)],
    ["Man-days", String(Math.round(t.manDays * 10) / 10)],
    ["Holidays", String(t.holidays)],
  ];

  return (
    <Paper variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
      <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "flex-start", justifyContent: "space-between", gap: 2 }}>
        <Box>
          <Typography variant="caption" color="text.secondary" fontWeight={600}>
            Civil labour · this week
          </Typography>
          <Typography sx={{ fontSize: 30, fontWeight: 700, fontVariantNumeric: "tabular-nums", lineHeight: 1.2 }}>
            {inr(t.labour)}
          </Typography>
          <Box sx={{ display: "flex", alignItems: "center", gap: 1, mt: 0.5, flexWrap: "wrap" }}>
            <SettlePill t={t} />
            {t.pending > 0 && (
              <Typography variant="body2" sx={{ fontVariantNumeric: "tabular-nums" }}>
                {inr(t.pending)} pending
              </Typography>
            )}
            <Button component={Link} href={SETTLEMENTS_HREF} size="small">
              Open Salary Settlements →
            </Button>
          </Box>
        </Box>
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: { xs: "repeat(2, minmax(0,1fr))", sm: "repeat(4, minmax(0,1fr))" },
            gap: 1.5,
            minWidth: 0,
            flex: "1 1 360px",
            maxWidth: 560,
          }}
        >
          {cells.map(([k, v]) => (
            <Box key={k} sx={{ minWidth: 0 }}>
              <Typography variant="caption" color="text.secondary" noWrap component="div">
                {k}
              </Typography>
              <Typography fontWeight={600} noWrap sx={{ fontVariantNumeric: "tabular-nums" }}>
                {v}
              </Typography>
            </Box>
          ))}
        </Box>
      </Box>
      <UnmarkedPrompt week={week} />
      <Button size="small" onClick={onExpand} sx={{ mt: 0.5, px: 0, minWidth: 0, display: { md: "none" } }}>
        Less ▴
      </Button>
    </Paper>
  );
}
