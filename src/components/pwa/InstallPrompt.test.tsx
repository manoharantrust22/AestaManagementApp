import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";

let pwa = { canInstall: true, isInstalled: false, isIOS: false, isDismissed: false };

vi.mock("./PWAProvider", () => ({
  usePWA: () => ({ ...pwa, promptInstall: vi.fn(), dismissInstall: vi.fn() }),
}));

import InstallPrompt from "./InstallPrompt";

// MUI layers: drawer 1200 (bottom sheets, side drawers), modal 1300 (dialogs).
const DRAWER_LAYER = 1200;

const barLayer = () => {
  const root = screen.getByRole("alert").closest(".MuiSnackbar-root") as HTMLElement;
  return Number(getComputedStyle(root).zIndex);
};

describe("InstallPrompt layering", () => {
  beforeEach(() => {
    pwa = { canInstall: true, isInstalled: false, isIOS: false, isDismissed: false };
  });

  it("sits below drawers and bottom sheets, so it never covers their buttons", () => {
    render(<InstallPrompt />);
    expect(screen.getByText(/Install Aesta for a better experience/)).toBeInTheDocument();
    expect(barLayer()).toBeLessThan(DRAWER_LAYER);
  });

  it("does the same for the iPhone instructions bar", () => {
    pwa = { canInstall: false, isInstalled: false, isIOS: true, isDismissed: false };
    render(<InstallPrompt />);
    expect(barLayer()).toBeLessThan(DRAWER_LAYER);
  });
});
