/**
 * What to send for one optional settlement field (bill, screenshot, reference,
 * notes), given what the form holds now and the stored value it was shown.
 *
 *   undefined → leave the saved value alone
 *   null      → the user saw the saved value and removed it
 *   string    → save this
 *
 * Settling used to write null for every blank field, which erased a bill
 * attached when the purchase was entered.
 */
export function settlementFieldPatch(
  current: string | null | undefined,
  shown: string | null | undefined,
): string | null | undefined {
  const now = current || null;
  const before = shown || null;
  return now === before ? undefined : now;
}

/** Drops undefined entries, so an UPDATE only touches fields that were decided. */
export function withoutUndefined(fields: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== undefined));
}
