import { Box, Button, Typography } from "@mui/material";

export default function NotFound() {
  return (
    <Box
      sx={{
        minHeight: "100dvh",
        p: 3,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        textAlign: "center",
      }}
    >
      <Typography variant="h4" component="h1" gutterBottom>
        Page not found
      </Typography>
      <Typography color="text.secondary">
        This address does not exist, or the page has moved.
      </Typography>
      <Button href="/site/dashboard" variant="contained" sx={{ mt: 3 }}>
        Go to dashboard
      </Button>
    </Box>
  );
}
