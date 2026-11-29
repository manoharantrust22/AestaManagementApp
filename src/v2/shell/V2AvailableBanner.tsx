"use client";

/**
 * Slim banner on OLD pages that already have a v2 version.
 * Driven by nav.ts (toV2Path) — no per-page wiring needed.
 */

import React, { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Box, Button, IconButton, Typography } from "@mui/material";
import { Close, AutoAwesome } from "@mui/icons-material";
import { switchTarget, toV2Path, writeAppPreference } from "./appSwitch";

const dismissKey = (path: string) => `aesta.v2banner.${path}`;

function isDismissed(path: string): boolean {
  try {
    return window.sessionStorage.getItem(dismissKey(path)) === "1";
  } catch {
    return false;
  }
}

export default function V2AvailableBanner() {
  const router = useRouter();
  const pathname = usePathname() ?? "";
  const hasV2 = toV2Path(pathname) !== null;
  // Hidden until mounted: sessionStorage only exists on the client, so reading it
  // during render would make the server HTML differ from the first client render.
  const [hidden, setHidden] = useState(true);

  useEffect(() => {
    setHidden(hasV2 ? isDismissed(pathname) : true);
  }, [pathname, hasV2]);

  if (!hasV2 || hidden) return null;

  const open = () => {
    writeAppPreference("v2");
    const query = typeof window !== "undefined" ? window.location.search : "";
    router.push(switchTarget(pathname + query, "v2"));
  };

  const hide = () => {
    try {
      window.sessionStorage.setItem(dismissKey(pathname), "1");
    } catch {
      // ignore — the banner just comes back next time
    }
    setHidden(true);
  };

  return (
    <Box
      role="status"
      sx={{
        display: "flex",
        alignItems: "center",
        gap: 1,
        px: 1.5,
        py: 0.5,
        mb: 1,
        borderRadius: 1.5,
        bgcolor: "primary.50",
        border: 1,
        borderColor: "primary.light",
        minWidth: 0,
      }}
    >
      <AutoAwesome fontSize="small" color="primary" />
      <Typography variant="body2" sx={{ flex: 1, minWidth: 0 }} noWrap>
        A new version of this page is ready
      </Typography>
      <Button size="small" variant="contained" onClick={open} sx={{ flexShrink: 0 }}>
        Open
      </Button>
      <IconButton size="small" aria-label="Hide" onClick={hide}>
        <Close fontSize="small" />
      </IconButton>
    </Box>
  );
}
