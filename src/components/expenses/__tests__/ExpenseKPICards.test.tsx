import React from "react";
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { ExpenseKPICards } from "../ExpenseKPICards";

const financial = {
  baseContract: 3000000,
  additionalWorksConfirmed: 0,
  totalContract: 3000000,
  clientPaid: 2923500,
  remainingFromClient: 76500,
  supervisorCost: 210000,
  netInHand: 2713500, // clientPaid - supervisorCost: NOT the cash position
  progressPct: 97,
};
const burnRate = { burnPerWeek: 0, burnTrend: [], runwayWeeks: null };

function renderCards(allTimeSpent: number | undefined, total = 50000) {
  render(
    <ExpenseKPICards
      total={total}
      allTimeSpent={allTimeSpent}
      totalCount={3}
      financial={financial}
      burnRate={burnRate}
    />,
  );
}

describe("ExpenseKPICards cash position", () => {
  it("is collected minus all-time spend, even when the page shows one month", () => {
    renderCards(1786650);
    expect(screen.getByText("+₹11.37L")).toBeInTheDocument();
    expect(screen.getByText("₹29.23L in / ₹17.87L out")).toBeInTheDocument();
  });

  it("shows a minus when more was spent than collected", () => {
    renderCards(3023500);
    expect(screen.getByText("−₹1.00L")).toBeInTheDocument();
  });

  it("shows a dash, not a wrong figure, until all-time spend is known", () => {
    renderCards(undefined);
    expect(screen.getByText("₹29.23L in / — out")).toBeInTheDocument();
  });
});
