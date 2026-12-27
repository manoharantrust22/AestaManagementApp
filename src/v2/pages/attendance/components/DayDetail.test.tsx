import React from "react";
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import DayDetail from "./DayDetail";
import type { DayModel } from "../weekModel";

function dayModel(over: Partial<DayModel> = {}): DayModel {
  return {
    date: "2026-11-23",
    status: "morning",
    holidayReason: null,
    namedCount: 1,
    marketCount: 0,
    manDays: 1,
    daily: 800,
    company: 0,
    taskWork: 0,
    market: 0,
    tea: 0,
    cost: 800,
    pending: 0,
    unpaidCompany: 0,
    notDueYet: 800,
    workNote: null,
    workNoteIsPlan: false,
    named: [
      { id: "a", laborerId: "l1", name: "Ramaiya", role: "Mason", kind: "daily", units: 1, amount: 800, paid: false, status: "morning_entry" },
    ],
    marketGroups: [],
    ...over,
  } as DayModel;
}

const noop = () => {};

describe("DayDetail work note", () => {
  it("labels a morning-only note as planned work", () => {
    render(<DayDetail day={dayModel({ workNote: "Brick work", workNoteIsPlan: true })} canEdit onMark={noop} onHoliday={noop} />);
    expect(screen.getByText("Planned work")).toBeInTheDocument();
    expect(screen.getByText("Brick work")).toBeInTheDocument();
    expect(screen.queryByText("Work done")).toBeNull();
  });

  it("labels an evening note as work done", () => {
    render(<DayDetail day={dayModel({ status: "confirmed", workNote: "Brick work finished" })} canEdit onMark={noop} onHoliday={noop} />);
    expect(screen.getByText("Work done")).toBeInTheDocument();
    expect(screen.getByText("Brick work finished")).toBeInTheDocument();
  });
});
