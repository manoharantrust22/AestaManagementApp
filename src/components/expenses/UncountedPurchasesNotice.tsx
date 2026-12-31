"use client";

import { useState } from "react";
import { Alert, Box, Button, Collapse, Typography } from "@mui/material";
import dayjs from "dayjs";
import { useUncountedPurchases } from "@/hooks/queries/useUncountedPurchases";

const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

/** Says which paid purchases are missing from the totals on this page. */
export default function UncountedPurchasesNotice({ siteId }: { siteId?: string }) {
  const [open, setOpen] = useState(false);
  const { data = [] } = useUncountedPurchases(siteId);
  if (data.length === 0) return null;

  const total = data.reduce((sum, p) => sum + p.amount, 0);
  const one = data.length === 1;

  return (
    <Alert
      severity="warning"
      sx={{ mb: 2, "& .MuiAlert-message": { flex: 1, minWidth: 0 } }}
    >
      <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1, alignItems: "center", justifyContent: "space-between" }}>
        <Typography variant="body2" sx={{ flex: "1 1 220px" }}>
          <b>{inr(total)}</b> is not in these totals: {data.length} paid material purchase{one ? "" : "s"} without
          a settlement, from any date.
        </Typography>
        <Button size="small" color="inherit" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
          {open ? "Hide list" : "Show list"}
        </Button>
      </Box>
      <Collapse in={open} unmountOnExit>
        <Box component="ul" sx={{ listStyle: "none", m: 0, mt: 1, p: 0, maxHeight: 280, overflowY: "auto" }}>
          {data.map((p) => (
            <Box
              component="li"
              key={p.id}
              sx={{ display: "flex", gap: 1.5, py: 0.75, borderTop: 1, borderColor: "divider" }}
            >
              <Typography variant="body2" sx={{ flexShrink: 0, width: 76 }}>
                {dayjs(p.purchase_date).format("D MMM YY")}
              </Typography>
              <Typography variant="body2" sx={{ flex: 1, minWidth: 0, overflowWrap: "anywhere" }}>
                {p.material_names.slice(0, 2).join(", ") || "Material"}
                {p.vendor_name ? `, ${p.vendor_name.trim()}` : ""}
                {p.ref_code ? ` (${p.ref_code})` : ""}
              </Typography>
              <Typography variant="body2" sx={{ flexShrink: 0, fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>
                {inr(p.amount)}
              </Typography>
            </Box>
          ))}
        </Box>
      </Collapse>
    </Alert>
  );
}
