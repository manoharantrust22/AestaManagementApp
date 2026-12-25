import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import type { ContractLedgerEntry } from "@/hooks/queries/useContractPayments";

const useContractPayments = vi.fn();
vi.mock("@/hooks/queries/useContractPayments", () => ({
  useContractPayments: (id: string) => useContractPayments(id),
}));
vi.mock("@/hooks/queries/useSubcontractPayments", () => ({
  useDeleteSubcontractPayment: () => ({ mutate: vi.fn(), reset: vi.fn(), isPending: false, error: null }),
}));

vi.mock("./RemoveContractPaymentDialog", () => ({ RemoveContractPaymentDialog: () => null }));

import { PaymentsHistoryCard } from "./PaymentsHistoryCard";

const entry = (over: Partial<ContractLedgerEntry>): ContractLedgerEntry => ({
  id: "sp:1",
  source: "direct",
  amount: 5000,
  paymentDate: "2026-08-27",
  paymentType: "weekly_advance",
  paymentMode: "upi",
  paymentChannel: "direct",
  reference: null,
  notes: null,
  proofUrls: [],
  movedFromSite: null,
  ...over,
});

describe("PaymentsHistoryCard", () => {
  beforeEach(() => useContractPayments.mockReset());

  it("tags only the payment moved from another site", () => {
    useContractPayments.mockReturnValue({
      data: [
        entry({ id: "sp:1", movedFromSite: { id: "s1", name: "Padmavathy Apartments" } }),
        entry({ id: "sp:2" }),
      ],
      isLoading: false,
    });
    render(<PaymentsHistoryCard contractId="c1" />);
    expect(screen.getAllByText(/^From /)).toHaveLength(1);
    expect(screen.getByText("From Padmavathy Apartments")).toBeInTheDocument();
  });

  it("still tags the move when the other site's name is not readable", () => {
    useContractPayments.mockReturnValue({
      data: [entry({ movedFromSite: { id: "s1", name: null } })],
      isLoading: false,
    });
    render(<PaymentsHistoryCard contractId="c1" />);
    expect(screen.getByText("From another site")).toBeInTheDocument();
  });

  it("offers the screenshot only where there is one, and opens it", () => {
    useContractPayments.mockReturnValue({
      data: [
        entry({ id: "sp:1", proofUrls: ["https://example.test/a.png"] }),
        entry({ id: "sp:2", paymentMode: "cash" }),
      ],
      isLoading: false,
    });
    render(<PaymentsHistoryCard contractId="c1" />);
    const buttons = screen.getAllByRole("button", { name: /View the screenshot/ });
    expect(buttons).toHaveLength(1);
    fireEvent.click(buttons[0]);
    expect(screen.getByText("Payment screenshot")).toBeInTheDocument();
  });
});
