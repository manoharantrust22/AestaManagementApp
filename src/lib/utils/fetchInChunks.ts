/**
 * Reads rows for a long list of ids in groups.
 *
 * `.in("col", ids)` puts every id in the web address, so a long list can be
 * refused, and the API returns at most 1,000 rows per call. Any failed group
 * throws: a partial list must never be shown as a total.
 */
export async function fetchInChunks<T>(
  ids: string[],
  fetchChunk: (
    chunk: string[]
  ) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
  chunkSize = 100
): Promise<T[]> {
  const unique = [...new Set(ids)];
  const chunks: string[][] = [];
  for (let i = 0; i < unique.length; i += chunkSize) {
    chunks.push(unique.slice(i, i + chunkSize));
  }
  const results = await Promise.all(chunks.map((c) => fetchChunk(c)));
  return results.flatMap(({ data, error }) => {
    if (error) throw error;
    return data ?? [];
  });
}
