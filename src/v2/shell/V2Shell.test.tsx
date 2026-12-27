import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";

const push = vi.fn();
const replace = vi.fn();
let pathname = "/v2/site/attendance";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace, refresh: vi.fn(), back: vi.fn(), forward: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => pathname,
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({
    user: { id: "u1" },
    userProfile: { name: "Hari", role: "site_engineer" },
    loading: false,
    signOut: vi.fn(),
  }),
}));

vi.mock("@/hooks/useSessionRefresh", () => ({ useSessionRefresh: () => {} }));

vi.mock("@/components/layout/SiteSelector", () => ({
  default: () => <div data-testid="site-selector" />,
}));

vi.mock("@/components/layout/StaleStateSnackbar", () => ({ default: () => <div data-testid="stale-snackbar" /> }));
vi.mock("@/components/layout/ConnectionDegradedSnackbar", () => ({ default: () => <div data-testid="degraded-snackbar" /> }));

import V2Shell from "./V2Shell";

describe("V2Shell", () => {
  beforeEach(() => {
    push.mockClear();
    replace.mockClear();
    pathname = "/v2/site/attendance";
  });

  it("links rebuilt pages to v2 and the rest to the old app", () => {
    render(<V2Shell><p>page</p></V2Shell>);
    const nav = screen.getByRole("navigation", { name: "Main" });
    expect(within(nav).getByRole("link", { name: /^Attendance/ })).toHaveAttribute(
      "href",
      "/v2/site/attendance"
    );
    const payments = within(nav).getByRole("link", { name: /Salary Settlements/ });
    expect(payments).toHaveAttribute("href", "/site/payments");
    expect(payments).toHaveTextContent("old");
  });

  it("'Back to old app' goes to the same page in the old app", () => {
    render(<V2Shell><p>page</p></V2Shell>);
    fireEvent.click(screen.getByRole("button", { name: "Account menu" }));
    fireEvent.click(screen.getByRole("menuitem", { name: /Back to old app/ }));
    expect(push).toHaveBeenCalledWith("/site/attendance");
  });

  it("renders the page content", () => {
    render(<V2Shell><p>page body</p></V2Shell>);
    expect(screen.getByText("page body")).toBeInTheDocument();
  });

  it("F3: mounts the app-wide connection recovery prompts like the old app", () => {
    render(<V2Shell><p>page</p></V2Shell>);
    expect(screen.getByTestId("stale-snackbar")).toBeInTheDocument();
    expect(screen.getByTestId("degraded-snackbar")).toBeInTheDocument();
  });

  it("keeps the top bar below the drawer layer, so a day drawer's title and close button stay visible", () => {
    render(<V2Shell><p>page</p></V2Shell>);
    const bar = screen.getByRole("banner");
    // MUI drawers (the attendance day drawer, the phone menu) sit at z-index 1200.
    expect(Number(getComputedStyle(bar).zIndex)).toBeLessThan(1200);
  });
});
