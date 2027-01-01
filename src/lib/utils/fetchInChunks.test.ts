import { describe, expect, it, vi } from "vitest";
import { fetchInChunks } from "./fetchInChunks";

describe("fetchInChunks", () => {
  const ids = Array.from({ length: 250 }, (_, i) => `id-${i}`);

  it("splits long lists and returns every row in order", async () => {
    const fetcher = vi.fn(async (c: string[]) => ({ data: c, error: null }));
    expect(await fetchInChunks(ids, fetcher)).toEqual(ids);
    expect(fetcher.mock.calls.map(([c]) => c.length)).toEqual([100, 100, 50]);
  });

  it("asks nothing for an empty list", async () => {
    const fetcher = vi.fn(async () => ({ data: [], error: null }));
    expect(await fetchInChunks([], fetcher)).toEqual([]);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("throws when any group fails, instead of returning part of the rows", async () => {
    const fetcher = async (c: string[]) =>
      c.includes("id-240")
        ? { data: null, error: { message: "too long" } }
        : { data: c, error: null };
    await expect(fetchInChunks(ids, fetcher)).rejects.toEqual({ message: "too long" });
  });
});
