import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { buildWeek } from "./weekModel";

const replace = vi.fn();
let search = "week=2026-11-22";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace, refresh: vi.fn(), back: vi.fn(), forward: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => "/v2/site/attendance",
  useSearchParams: () => new URLSearchParams(search),
}));
vi.mock("next/dynamic", () => ({ default: () => () => <div data-testid="lazy" /> }));
let selectedSite: { id: string; name: string } | null = { id: "site-1", name: "Padmavathy" };
let sitesLoading = false;
vi.mock("@/contexts/SiteContext", () => ({
  useSelectedSite: () => ({ selectedSite }),
  useSitesData: () => ({ sites: [], loading: sitesLoading, isInitialized: !sitesLoading, error: null }),
}));
let role = "site_engineer";
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ userProfile: { role } }) }));
vi.mock("@/hooks/useAttendanceData", () => ({ useInvalidateAttendanceData: () => vi.fn() }));
vi.mock("@/hooks/queries/useCivilCategoryId", () => ({ useCivilCategoryId: () => "civil" }));
vi.mock("@tanstack/react-query", () => ({ useQueryClient: () => ({ invalidateQueries: vi.fn() }) }));

const week = buildWeek(
  {
    dailyAttendance: [
      {
        id: "a",
        date: "2026-11-23",
        laborer_id: "l1",
        daily_earnings: 900,
        is_paid: false,
        task_work_package_id: null,
        attendance_status: "confirmed",
        day_units: 1,
        laborers: { name: "Murugan", laborer_type: "daily_wage", labor_roles: { name: "Mason" } },
      },
    ],
    marketAttendance: [],
    workSummaries: [{ date: "2026-11-23", subcontract_id: null, work_description: "Column shuttering" }],
    teaShopEntries: [],
    teaShopAllocations: [],
  },
  [],
  "2026-11-22",
  "2026-11-28",
  "civil"
);
vi.mock("./useAttendanceWeek", () => ({
  useAttendanceWeek: () => ({ week, holidays: [], isLoading: false, error: null, refetch: vi.fn() }),
}));

import AttendanceV2Page from "./AttendanceV2Page";

describe("AttendanceV2Page (phone)", () => {
  beforeEach(() => {
    replace.mockClear();
    search = "week=2026-11-22";
    role = "site_engineer";
    selectedSite = { id: "site-1", name: "Padmavathy" };
    sitesLoading = false;
  });

  it("shows a loading state, not 'Pick a site', while sites are still loading", () => {
    selectedSite = null;
    sitesLoading = true;
    render(<AttendanceV2Page />);
    expect(screen.queryByText(/Pick a site/)).toBeNull();
    expect(screen.getByText(/Loading sites/)).toBeInTheDocument();
  });

  it("asks to pick a site once sites have loaded and none is selected", () => {
    selectedSite = null;
    render(<AttendanceV2Page />);
    expect(screen.getByText(/Pick a site/)).toBeInTheDocument();
  });

  it("shows the week card and one row per day", () => {
    render(<AttendanceV2Page />);
    expect(screen.getAllByText("₹900").length).toBeGreaterThan(0);
    expect(screen.getByText(/Sun 22 – Sat 28 Nov/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Monday 23 November" })).toBeInTheDocument();
    expect(screen.getByText(/Column shuttering/)).toBeInTheDocument();
  });

  it("opens a day by putting it in the URL", () => {
    render(<AttendanceV2Page />);
    fireEvent.click(screen.getByRole("button", { name: "Monday 23 November" }));
    expect(replace).toHaveBeenCalledWith(
      "/v2/site/attendance?week=2026-11-22&date=2026-11-23",
      { scroll: false }
    );
  });

  it("shows the day sheet with edit actions for a ?date= link", () => {
    search = "week=2026-11-22&date=2026-11-23";
    render(<AttendanceV2Page />);
    expect(screen.getByText("Monday 23 November")).toBeInTheDocument();
    expect(screen.getByText("Murugan")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Edit day" })).toBeInTheDocument();
  });

  it("is view-only for roles without edit rights", () => {
    role = "viewer";
    search = "week=2026-11-22&date=2026-11-23";
    render(<AttendanceV2Page />);
    expect(screen.queryByRole("button", { name: "Edit day" })).toBeNull();
    expect(screen.getByText(/View only/)).toBeInTheDocument();
  });
});
