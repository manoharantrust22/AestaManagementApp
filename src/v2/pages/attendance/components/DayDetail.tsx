import React from "react";
import Link from "next/link";
import dayjs from "dayjs";
import { Box, Button, Chip, Divider, Stack, Typography } from "@mui/material";
import { inr } from "@/v2/ui/money";
import StatusPill from "./StatusPill";
import type { DayModel } from "../weekModel";

export type MarkMode = "morning" | "evening" | "full";

const KIND_LABEL = { daily: "Daily", company: "Company", taskWork: "Task work" } as const;

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Box>
      <Typography variant="overline" color="text.secondary" sx={{ lineHeight: 2 }}>
        {title}
      </Typography>
      {children}
    </Box>
  );
}

export default function DayDetail({
  day,
  canEdit,
  onMark,
  onHoliday,
}: {
  day: DayModel;
  canEdit: boolean;
  onMark: (mode: MarkMode) => void;
  onHoliday: () => void;
}) {
  const recorded = day.namedCount + day.marketGroups.length > 0;
  const past = day.status !== "future";

  let actions: React.ReactNode = null;
  if (canEdit && day.status !== "prestart") {
    if (day.status === "future") {
      actions = <Button variant="outlined" onClick={onHoliday}>Plan a holiday</Button>;
    } else if (day.status === "holiday") {
      actions = <Button variant="outlined" onClick={onHoliday}>Holiday details</Button>;
    } else if (!recorded) {
      actions = (
        <>
          <Button variant="contained" onClick={() => onMark("morning")}>Mark who came</Button>
          <Button variant="outlined" onClick={() => onMark("full")}>Full day</Button>
          <Button variant="text" onClick={onHoliday}>Holiday</Button>
        </>
      );
    } else if (day.status === "morning" || day.status === "draft") {
      actions = (
        <>
          <Button variant="contained" onClick={() => onMark("evening")}>Close the day</Button>
          <Button variant="outlined" onClick={() => onMark("full")}>Edit day</Button>
        </>
      );
    } else {
      actions = <Button variant="outlined" onClick={() => onMark("full")}>Edit day</Button>;
    }
  }

  return (
    <Stack spacing={1.5} sx={{ minWidth: 0 }}>
      <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
        <Typography fontWeight={700}>{dayjs(day.date).format("dddd D MMMM")}</Typography>
        <StatusPill status={day.status} />
        {day.holidayReason && (
          <Typography variant="body2" color="text.secondary">
            {day.holidayReason}
          </Typography>
        )}
      </Box>

      {day.named.length > 0 && (
        <Section title={`Named · ${day.named.length}`}>
          <Stack divider={<Divider flexItem />} sx={{ border: 1, borderColor: "divider", borderRadius: 1.5 }}>
            {day.named.map((n) => (
              <Box key={n.id} sx={{ display: "flex", alignItems: "center", gap: 1, px: 1.25, py: 0.75, minWidth: 0 }}>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography variant="body2" fontWeight={600} noWrap>
                    {n.name}
                  </Typography>
                  <Typography variant="caption" color="text.secondary" noWrap component="div">
                    {[n.role, KIND_LABEL[n.kind], n.units !== 1 ? `${n.units} day` : null].filter(Boolean).join(" · ")}
                  </Typography>
                </Box>
                {n.paid && <Chip size="small" label="Paid" color="success" variant="outlined" sx={{ height: 20 }} />}
                <Typography variant="body2" fontWeight={600} sx={{ fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
                  {inr(n.amount)}
                </Typography>
              </Box>
            ))}
          </Stack>
          {day.named.some((n) => n.paid) && (
            <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 0.5 }}>
              Paid people can&apos;t be changed here. To fix one, undo the payment in{" "}
              <Link href="/site/payments?tab=salary">Salary Settlements</Link>.
            </Typography>
          )}
        </Section>
      )}

      {day.marketGroups.length > 0 && (
        <Section title="Market laborers">
          {day.marketGroups.map((g) => (
            <Box key={g.id} sx={{ display: "flex", gap: 1, alignItems: "center" }}>
              <Typography variant="body2" sx={{ flex: 1, minWidth: 0 }} noWrap>
                {g.role} × {g.count} @ {inr(g.rate)}
                {g.units !== 1 ? ` · ${g.units} day` : ""}
              </Typography>
              {g.paid && <Chip size="small" label="Paid" color="success" variant="outlined" sx={{ height: 20 }} />}
              <Typography variant="body2" fontWeight={600} sx={{ fontVariantNumeric: "tabular-nums" }}>
                {inr(g.amount)}
              </Typography>
            </Box>
          ))}
        </Section>
      )}

      {(recorded || day.workNote) && (
        <Section title={day.workNoteIsPlan ? "Planned work" : "Work done"}>
          <Typography variant="body2" color={day.workNote ? "text.primary" : "text.secondary"}>
            {day.workNote || "No work note yet."}
          </Typography>
        </Section>
      )}

      {past && (
        <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
          <Typography variant="body2" color="text.secondary">
            Tea
          </Typography>
          <Typography variant="body2" fontWeight={600}>
            {day.tea ? inr(day.tea) : "Not added"}
          </Typography>
          {canEdit && (
            <Button size="small" component={Link} href="/site/tea-shop">
              {day.tea ? "Change tea" : "Add tea"}
            </Button>
          )}
          <Box sx={{ flex: 1 }} />
          {recorded && (
            <Typography variant="body2">
              Day cost <b>{inr(day.cost + day.tea)}</b>
            </Typography>
          )}
        </Box>
      )}

      {actions && <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>{actions}</Box>}
      {!canEdit && (
        <Typography variant="caption" color="text.secondary">
          View only — your role can&apos;t change attendance.
        </Typography>
      )}
    </Stack>
  );
}
