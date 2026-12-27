import React from "react";
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import WeekCard from "./WeekCard";
import type { WeekModel } from "../weekModel";

function week(over: Partial<WeekModel["totals"]> = {}, unmarked: string[] = []): WeekModel {
  return {
    weekStart: "2026-11-15",
    weekEnd: "2026-11-21",
    days: [],
    totals: {
      labour: 5850,
      daily: 1700,
      company: 1000,
      taskWork: 1200,
      market: 1950,
      tea: 0,
      manDays: 7,
      holidays: 0,
      pending: 2850,
      unpaidCompany: 0,
      notDueYet: 0,
      ...over,
    },
    unmarkedDates: unmarked,
  };
}

describe("WeekCard (compact)", () => {
  it("shows the total, settlement pill and non-zero parts only", () => {
    render(<WeekCard week={week()} compact onExpand={() => {}} />);
    expect(screen.getByText("₹5,850")).toBeInTheDocument();
    expect(screen.getByText("Not settled")).toBeInTheDocument();
    expect(screen.getByText(/Daily ₹1,700/)).toBeInTheDocument();
    expect(screen.queryByText(/Tea/)).toBeNull();
    expect(screen.getByRole("button", { name: /Details/ })).toBeInTheDocument();
  });

  it("asks about unmarked working days while the week is not settled", () => {
    render(<WeekCard week={week({}, ["2026-11-16"])} compact onExpand={() => {}} />);
    expect(screen.getByText(/1 working day not marked/)).toBeInTheDocument();
    expect(screen.getByText(/Mon 16/)).toBeInTheDocument();
  });

  it("stays quiet about unmarked days once the week is fully paid", () => {
    render(<WeekCard week={week({ pending: 0 }, ["2026-11-16"])} compact onExpand={() => {}} />);
    expect(screen.queryByText(/not marked/)).toBeNull();
    expect(screen.getByText("All paid")).toBeInTheDocument();
  });
});

describe("WeekCard (full)", () => {
  it("links to Salary Settlements with the pending amount", () => {
    render(<WeekCard week={week()} compact={false} onExpand={() => {}} />);
    expect(screen.getByText(/₹2,850 pending/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Open Salary Settlements/ })).toHaveAttribute(
      "href",
      "/site/payments?tab=salary"
    );
  });

  it("F5: is not 'All paid' while company pay is unpaid", () => {
    render(<WeekCard week={week({ pending: 0, unpaidCompany: 1000 })} compact onExpand={() => {}} />);
    expect(screen.queryByText("All paid")).toBeNull();
    expect(screen.getByText("Not settled")).toBeInTheDocument();
  });
});

describe("WeekCard when only today's work is unpaid", () => {
  const todayOnly = () => week({ pending: 0, notDueYet: 2350 }, ["2026-11-16"]);

  it("does not claim the week is all paid", () => {
    render(<WeekCard week={todayOnly()} compact onExpand={() => {}} />);
    expect(screen.queryByText("All paid")).toBeNull();
    expect(screen.getByText("Not paid yet")).toBeInTheDocument();
  });

  it("keeps asking about unmarked working days", () => {
    render(<WeekCard week={todayOnly()} compact onExpand={() => {}} />);
    expect(screen.getByText(/1 working day not marked/)).toBeInTheDocument();
  });
});
