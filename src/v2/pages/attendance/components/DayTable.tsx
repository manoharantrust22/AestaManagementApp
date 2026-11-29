import React, { Fragment, type ReactNode } from "react";
import dayjs from "dayjs";
import { Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Paper, Typography } from "@mui/material";
import { inr } from "@/v2/ui/money";
import StatusPill from "./StatusPill";
import { dayLine } from "./dayText";
import type { DayModel } from "../weekModel";

const nowrap = { whiteSpace: "nowrap" } as const;

/** Laptop: a compact one-line-per-day table; the open day expands inline. */
export default function DayTable({
  days,
  openDate,
  onOpen,
  renderDetail,
}: {
  days: DayModel[];
  openDate: string | null;
  onOpen: (date: string | null) => void;
  renderDetail: (day: DayModel) => ReactNode;
}) {
  return (
    <TableContainer component={Paper} variant="outlined" sx={{ borderRadius: 2 }}>
      <Table size="small">
        <TableHead>
          <TableRow>
            <TableCell sx={nowrap}>Day</TableCell>
            <TableCell sx={nowrap}>Status</TableCell>
            <TableCell sx={nowrap} align="right">Named</TableCell>
            <TableCell sx={nowrap} align="right">Market</TableCell>
            <TableCell sx={nowrap} align="right">Cost</TableCell>
            <TableCell sx={nowrap} align="right">Tea</TableCell>
            <TableCell sx={{ ...nowrap, width: "40%" }}>Work note</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {days.map((d) => {
            const open = openDate === d.date;
            const recorded = d.namedCount + d.marketCount > 0;
            return (
              <Fragment key={d.date}>
                <TableRow
                  hover
                  selected={open}
                  tabIndex={0}
                  onClick={() => onOpen(open ? null : d.date)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") onOpen(open ? null : d.date);
                  }}
                  sx={{ cursor: "pointer", "& td": { py: 0.75 } }}
                >
                  <TableCell sx={nowrap}>
                    <Typography fontWeight={700} component="span">
                      {dayjs(d.date).format("ddd D")}
                    </Typography>
                  </TableCell>
                  <TableCell sx={nowrap}>
                    <StatusPill status={d.status} />
                  </TableCell>
                  <TableCell align="right" sx={nowrap}>{recorded ? d.namedCount : "—"}</TableCell>
                  <TableCell align="right" sx={nowrap}>{recorded ? d.marketCount : "—"}</TableCell>
                  <TableCell align="right" sx={{ ...nowrap, fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>
                    {d.cost ? inr(d.cost) : ""}
                  </TableCell>
                  <TableCell align="right" sx={{ ...nowrap, fontVariantNumeric: "tabular-nums" }}>
                    {d.tea ? inr(d.tea) : ""}
                  </TableCell>
                  <TableCell sx={{ maxWidth: 0, overflow: "hidden", textOverflow: "ellipsis", ...nowrap, color: "text.secondary" }}>
                    {recorded ? d.workNote ?? "" : dayLine(d)}
                  </TableCell>
                </TableRow>
                {open && (
                  <TableRow>
                    <TableCell colSpan={7} sx={{ bgcolor: "action.hover", p: 2 }}>
                      {renderDetail(d)}
                    </TableCell>
                  </TableRow>
                )}
              </Fragment>
            );
          })}
        </TableBody>
      </Table>
    </TableContainer>
  );
}
