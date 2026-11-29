/**
 * Navigation for the v2 app shell.
 *
 * Every page of the app is listed here once. `v2Path` is set only for pages
 * that have been rebuilt in v2; the rest link to the old page (`oldPath`) so
 * the new app is usable end-to-end while pages are rebuilt one at a time.
 * The same list drives the "new version available" banner on old pages.
 */

export type V2NavGroup = "Site" | "Company";

export interface V2NavItem {
  label: string;
  /** Short MUI icon key, resolved by the shell. */
  icon: string;
  oldPath: string;
  /** null = not rebuilt yet; the nav opens the old page. */
  v2Path: string | null;
  group: V2NavGroup;
}

export const V2_NAV: V2NavItem[] = [
  { label: "Attendance", icon: "attendance", oldPath: "/site/attendance", v2Path: "/v2/site/attendance", group: "Site" },
  { label: "Dashboard", icon: "dashboard", oldPath: "/site/dashboard", v2Path: null, group: "Site" },
  { label: "Salary Settlements", icon: "payments", oldPath: "/site/payments", v2Path: null, group: "Site" },
  { label: "Trades & contracts", icon: "trades", oldPath: "/site/trades", v2Path: null, group: "Site" },
  { label: "Expenses", icon: "expenses", oldPath: "/site/expenses", v2Path: null, group: "Site" },
  { label: "Tea shop", icon: "tea", oldPath: "/site/tea-shop", v2Path: null, group: "Site" },
  { label: "My wallet", icon: "wallet", oldPath: "/site/my-wallet", v2Path: null, group: "Site" },
  { label: "Material Hub", icon: "materials", oldPath: "/site/materials/hub", v2Path: null, group: "Site" },
  { label: "Laborers", icon: "laborers", oldPath: "/company/laborers", v2Path: null, group: "Company" },
];
