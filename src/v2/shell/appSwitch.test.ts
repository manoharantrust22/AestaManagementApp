import { describe, it, expect, vi, afterEach } from "vitest";
import {
  toV2Path,
  toOldPath,
  switchTarget,
  readAppPreference,
  writeAppPreference,
} from "./appSwitch";

describe("toV2Path", () => {
  it("maps a rebuilt page to its /v2 path", () => {
    expect(toV2Path("/site/attendance")).toBe("/v2/site/attendance");
  });
  it("returns null for a page that has no v2 version yet", () => {
    expect(toV2Path("/site/payments")).toBeNull();
  });
});

describe("toOldPath", () => {
  it("strips the /v2 prefix", () => {
    expect(toOldPath("/v2/site/attendance")).toBe("/site/attendance");
  });
  it("sends the bare /v2 root to the old site dashboard", () => {
    expect(toOldPath("/v2")).toBe("/site/dashboard");
  });
});

describe("switchTarget", () => {
  it("lands on v2 attendance when the current page has no v2 version", () => {
    expect(switchTarget("/site/payments", "v2")).toBe("/v2/site/attendance");
  });
  it("keeps the query string when switching to v2", () => {
    expect(switchTarget("/site/attendance?date=2026-11-24", "v2")).toBe(
      "/v2/site/attendance?date=2026-11-24"
    );
  });
  it("keeps the query string when switching back to old", () => {
    expect(switchTarget("/v2/site/attendance?week=2026-11-22", "old")).toBe(
      "/site/attendance?week=2026-11-22"
    );
  });
});

describe("app preference storage", () => {
  afterEach(() => vi.restoreAllMocks());

  it("defaults to old and survives storage that throws", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(readAppPreference()).toBe("old");
    expect(() => writeAppPreference("v2")).not.toThrow();
  });

  it("round-trips a stored preference", () => {
    writeAppPreference("v2");
    expect(readAppPreference()).toBe("v2");
    writeAppPreference("old");
    expect(readAppPreference()).toBe("old");
  });
});
