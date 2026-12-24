/**
 * Rules for recording a delivery, including one that happened in the past and
 * has no photo. Shared by the delivery dialog and the save hook so both apply
 * the same rule.
 */

/** Calendar day (YYYY-MM-DD) in the user's own time zone. */
export function localDateString(date: Date = new Date()): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

/** Returns the message to show, or null when the delivery may be saved. */
export function getDeliveryEntryError(input: {
  photoCount: number;
  isPastEntry?: boolean;
  reason?: string;
  deliveryDate: string;
  today: string;
  /** Photos stay optional outside production so the flow can be tested. */
  isProduction: boolean;
}): string | null {
  if (input.isPastEntry) {
    if (!input.deliveryDate) return "Enter the actual delivery date";
    if (input.deliveryDate >= input.today) {
      return "A past delivery needs a delivery date before today";
    }
    if (!input.reason?.trim()) return "Enter the reason there is no photo";
    return null;
  }
  if (input.photoCount === 0 && input.isProduction) {
    return "Please upload at least one photo of the delivered materials";
  }
  return null;
}

/** Notes to save. Past entries are marked so they are easy to tell apart. */
export function buildDeliveryNotes(input: {
  isPastEntry?: boolean;
  photoCount: number;
  reason?: string;
  notes?: string;
}): string | undefined {
  const notes = input.notes || undefined;
  if (!input.isPastEntry) return notes;
  const label = input.photoCount > 0 ? "Past entry" : "Past entry, no photo";
  const marker = `${label}: ${input.reason?.trim() ?? ""}`;
  return notes ? `${marker}\n${notes}` : marker;
}
