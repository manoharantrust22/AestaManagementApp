"use client";

import { useEffect } from "react";
import { Box, Button, Paper, Stack, Typography } from "@mui/material";

/** Shown in place of a page that crashed; the menu stays usable around it. */
export default function PageError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Page error:", error);
  }, [error]);

  return (
    <Box sx={{ p: { xs: 2, sm: 3 } }}>
      <Paper sx={{ p: { xs: 3, sm: 4 }, textAlign: "center" }}>
        <Typography variant="h5" component="h1" gutterBottom>
          This page could not open
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
          Your saved entries are safe. Check the internet connection and try again.
        </Typography>
        <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} justifyContent="center">
          <Button variant="contained" onClick={reset}>Try again</Button>
          <Button variant="outlined" onClick={() => window.location.assign("/site/dashboard")}>
            Go to dashboard
          </Button>
        </Stack>
        {error.digest && (
          <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 2 }}>
            Error code {error.digest}
          </Typography>
        )}
      </Paper>
    </Box>
  );
}
