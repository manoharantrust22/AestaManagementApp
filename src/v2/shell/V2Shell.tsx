"use client";

/**
 * V2Shell — the layout for the new app at /v2/*.
 *
 * Deliberately NOT MainLayout: no global date-range picker (each v2 page owns
 * its own filters), a short nav driven by `nav.ts`, and a "Back to old app"
 * switch. Pages not rebuilt yet open the old page (marked "old").
 */

import React, { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  AppBar,
  Avatar,
  Box,
  Chip,
  Divider,
  Drawer,
  IconButton,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  ListSubheader,
  Menu,
  MenuItem,
  Toolbar,
  Typography,
} from "@mui/material";
import {
  AccountBalanceWallet,
  CalendarMonth,
  Construction,
  Dashboard,
  Engineering,
  Groups,
  Inventory2,
  Logout,
  Menu as MenuIcon,
  Payments,
  ReceiptLong,
  LocalCafe,
  SwapHoriz,
} from "@mui/icons-material";
import { useAuth } from "@/contexts/AuthContext";
import { useSessionRefresh } from "@/hooks/useSessionRefresh";
import SiteSelector from "@/components/layout/SiteSelector";
import StaleStateSnackbar from "@/components/layout/StaleStateSnackbar";
import ConnectionDegradedSnackbar from "@/components/layout/ConnectionDegradedSnackbar";
import { V2_NAV, type V2NavItem } from "./nav";
import { switchTarget, writeAppPreference } from "./appSwitch";

const NAV_WIDTH = 228;

const ICONS: Record<string, ReactNode> = {
  attendance: <CalendarMonth fontSize="small" />,
  dashboard: <Dashboard fontSize="small" />,
  payments: <Payments fontSize="small" />,
  trades: <Engineering fontSize="small" />,
  expenses: <ReceiptLong fontSize="small" />,
  tea: <LocalCafe fontSize="small" />,
  wallet: <AccountBalanceWallet fontSize="small" />,
  materials: <Inventory2 fontSize="small" />,
  laborers: <Groups fontSize="small" />,
};

function NavList({
  label,
  pathname,
  onNavigate,
}: {
  label: string;
  pathname: string;
  onNavigate?: () => void;
}) {
  const groups: Array<V2NavItem["group"]> = ["Site", "Company"];
  return (
    <Box component="nav" aria-label={label} sx={{ py: 1 }}>
      {groups.map((g) => (
        <List
          key={g}
          dense
          subheader={
            <ListSubheader disableSticky sx={{ bgcolor: "transparent", lineHeight: "32px" }}>
              {g}
            </ListSubheader>
          }
        >
          {V2_NAV.filter((n) => n.group === g).map((n) => {
            const href = n.v2Path ?? n.oldPath;
            const active = !!n.v2Path && pathname.startsWith(n.v2Path);
            return (
              <ListItemButton
                key={n.oldPath}
                component={Link}
                href={href}
                selected={active}
                onClick={onNavigate}
                sx={{ borderRadius: 1.5, mx: 1 }}
              >
                <ListItemIcon sx={{ minWidth: 34 }}>{ICONS[n.icon] ?? <Construction fontSize="small" />}</ListItemIcon>
                <ListItemText
                  primary={n.label}
                  primaryTypographyProps={{ noWrap: true, fontSize: 14 }}
                />
                {!n.v2Path && (
                  <Typography component="span" variant="caption" color="text.secondary" sx={{ ml: 1 }}>
                    old
                  </Typography>
                )}
              </ListItemButton>
            );
          })}
        </List>
      ))}
    </Box>
  );
}

export default function V2Shell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname() ?? "/v2";
  const { user, userProfile, loading, signOut } = useAuth();
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  useSessionRefresh();

  useEffect(() => {
    if (!loading && !user) router.replace("/login");
  }, [loading, user, router]);

  const goOld = () => {
    setMenuAnchor(null);
    writeAppPreference("old");
    const query = typeof window !== "undefined" ? window.location.search : "";
    router.push(switchTarget(pathname + query, "old"));
  };

  const handleSignOut = async () => {
    setMenuAnchor(null);
    try {
      await signOut();
    } catch (e) {
      console.error("[V2Shell] Sign out error:", e);
    }
    // A full page load, so nothing of this person stays in memory.
    window.location.assign("/login");
  };

  const initial = (userProfile?.name || "U").charAt(0).toUpperCase();

  return (
    <Box sx={{ display: "flex", minHeight: "100dvh", bgcolor: "background.default" }}>
      <AppBar
        position="fixed"
        color="inherit"
        elevation={0}
        // Default app-bar layer (below drawers): a day drawer must be able to cover this bar,
        // otherwise the bar hides the drawer's title and close button.
        sx={{ borderBottom: 1, borderColor: "divider" }}
      >
        <Toolbar variant="dense" sx={{ gap: 1, minHeight: 52 }}>
          <IconButton
            edge="start"
            aria-label="Open menu"
            onClick={() => setDrawerOpen(true)}
            sx={{ display: { md: "none" } }}
          >
            <MenuIcon />
          </IconButton>
          <Typography fontWeight={700} sx={{ whiteSpace: "nowrap" }}>
            Aesta
          </Typography>
          <Chip label="New" size="small" color="primary" variant="outlined" sx={{ height: 20 }} />
          <Box sx={{ minWidth: 0, flex: 1, display: "flex", justifyContent: { xs: "flex-end", md: "flex-start" }, ml: { md: 3 } }}>
            <SiteSelector />
          </Box>
          <IconButton aria-label="Account menu" onClick={(e) => setMenuAnchor(e.currentTarget)} size="small">
            <Avatar sx={{ width: 30, height: 30, fontSize: 14 }}>{initial}</Avatar>
          </IconButton>
          <Menu anchorEl={menuAnchor} open={!!menuAnchor} onClose={() => setMenuAnchor(null)}>
            <MenuItem onClick={goOld}>
              <ListItemIcon>
                <SwapHoriz fontSize="small" />
              </ListItemIcon>
              <ListItemText>Back to old app</ListItemText>
            </MenuItem>
            <Divider />
            <MenuItem onClick={handleSignOut}>
              <ListItemIcon>
                <Logout fontSize="small" />
              </ListItemIcon>
              <ListItemText>Sign out</ListItemText>
            </MenuItem>
          </Menu>
        </Toolbar>
      </AppBar>

      {/* Laptop: permanent nav. Kept in the DOM on phone (hidden by CSS). */}
      <Box
        sx={{
          display: { xs: "none", md: "block" },
          width: NAV_WIDTH,
          flexShrink: 0,
          borderRight: 1,
          borderColor: "divider",
          pt: "52px",
          position: "sticky",
          top: 0,
          height: "100dvh",
          overflowY: "auto",
        }}
      >
        <NavList label="Main" pathname={pathname} />
      </Box>

      {/* Phone: slide-in nav. */}
      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        sx={{ display: { md: "none" } }}
        PaperProps={{ sx: { width: 264 } }}
      >
        <NavList label="Main menu" pathname={pathname} onNavigate={() => setDrawerOpen(false)} />
      </Drawer>

      <Box component="main" sx={{ flex: 1, minWidth: 0, pt: "52px" }}>
        {children}
      </Box>

      {/* Same app-wide recovery prompts as MainLayout (stale state / degraded connection). */}
      <StaleStateSnackbar />
      <ConnectionDegradedSnackbar />
    </Box>
  );
}
