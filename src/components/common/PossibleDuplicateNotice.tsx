"use client";

import { Alert, Box, Typography } from "@mui/material";
import dayjs from "dayjs";
import { usePossibleDuplicates } from "@/hooks/queries/usePossibleDuplicates";

interface Props {
  siteId?: string;
  amount: number;
  date: string;
  /** The entry being edited, so it is not reported as its own double. */
  excludeId?: string;
  enabled?: boolean;
}

/** Warns, without blocking, when the same amount is already recorded nearby. */
export function PossibleDuplicateNotice({ siteId, amount, date, excludeId, enabled }: Props) {
  const matches = usePossibleDuplicates({ siteId, amount, date, excludeId, enabled });
  if (matches.length === 0) return null;

  const shown = matches.slice(0, 3);
  return (
    <Alert severity="warning" sx={{ mb: 2 }}>
      <Typography variant="body2" sx={{ fontWeight: 600 }}>
        ₹{amount.toLocaleString("en-IN")} is already recorded near this date
      </Typography>
      <Box component="ul" sx={{ m: 0, mt: 0.5, pl: 2 }}>
        {shown.map((m) => (
          <Typography component="li" variant="body2" key={m.id} sx={{ overflowWrap: "anywhere" }}>
            {dayjs(m.date).format("D MMM")}: {m.vendor_name || m.description || m.expense_type}
            {m.entered_by ? `, by ${m.entered_by}` : ""}
          </Typography>
        ))}
      </Box>
      {matches.length > shown.length && (
        <Typography variant="body2">and {matches.length - shown.length} more</Typography>
      )}
      <Typography variant="body2" sx={{ mt: 0.5 }}>
        Save only if this is a separate payment.
      </Typography>
    </Alert>
  );
}

export default PossibleDuplicateNotice;
