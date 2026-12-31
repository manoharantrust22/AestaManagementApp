import { Box, Skeleton } from "@mui/material";

/** Immediate answer to a menu tap while the page is on its way. */
export default function Loading() {
  return (
    <Box sx={{ p: { xs: 2, sm: 3 } }} aria-busy="true" aria-label="Loading page">
      <Skeleton variant="text" width={220} height={40} />
      <Skeleton variant="rounded" height={96} sx={{ my: 2 }} />
      {[0, 1, 2, 3, 4].map((i) => (
        <Skeleton key={i} variant="rounded" height={48} sx={{ mb: 1 }} />
      ))}
    </Box>
  );
}
