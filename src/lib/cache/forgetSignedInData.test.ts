import { beforeEach, describe, expect, it, vi } from "vitest";

const clear = vi.fn().mockResolvedValue(undefined);
vi.mock("./persistor", () => ({ clearPersistedCache: () => clear() }));

import { forgetSignedInData } from "./forgetSignedInData";

describe("forgetSignedInData", () => {
  beforeEach(() => {
    localStorage.clear();
    clear.mockClear();
  });

  it("removes the previous person's lists and saved pages, keeps the chosen site", async () => {
    localStorage.setItem("cachedSites", "[]");
    localStorage.setItem("cachedCompanies", "[]");
    localStorage.setItem("selectedSiteId", "abc");
    await forgetSignedInData();
    expect(localStorage.getItem("cachedSites")).toBeNull();
    expect(localStorage.getItem("cachedCompanies")).toBeNull();
    expect(localStorage.getItem("selectedSiteId")).toBe("abc");
    expect(clear).toHaveBeenCalledOnce();
  });
});
