import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { renderToString } from "react-dom/server";

const push = vi.fn();
let pathname = "/site/attendance";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace: vi.fn(), refresh: vi.fn(), back: vi.fn(), forward: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => pathname,
}));

import V2AvailableBanner from "./V2AvailableBanner";

describe("V2AvailableBanner", () => {
  beforeEach(() => {
    push.mockClear();
    window.sessionStorage.clear();
  });

  it("offers the v2 page on an old page that has one", () => {
    pathname = "/site/attendance";
    render(<V2AvailableBanner />);
    expect(screen.getByText("A new version of this page is ready")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Open" }));
    expect(push).toHaveBeenCalledWith("/v2/site/attendance");
  });

  it("renders nothing on a page without a v2 version", () => {
    pathname = "/site/payments";
    const { container } = render(<V2AvailableBanner />);
    expect(container).toBeEmptyDOMElement();
  });

  it("stays hidden for the session once dismissed", () => {
    pathname = "/site/attendance";
    const { unmount } = render(<V2AvailableBanner />);
    fireEvent.click(screen.getByRole("button", { name: "Hide" }));
    expect(screen.queryByText("A new version of this page is ready")).toBeNull();
    unmount();
    render(<V2AvailableBanner />);
    expect(screen.queryByText("A new version of this page is ready")).toBeNull();
  });

  it("F2: renders nothing on the first (server) render so hydration matches", () => {
    pathname = "/site/attendance";
    window.sessionStorage.setItem("aesta.v2banner./site/attendance", "1");
    expect(renderToString(<V2AvailableBanner />)).toBe("");
    window.sessionStorage.clear();
    expect(renderToString(<V2AvailableBanner />)).toBe("");
  });
});
