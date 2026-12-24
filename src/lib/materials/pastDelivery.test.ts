import { describe, expect, it } from "vitest";
import {
  buildDeliveryNotes,
  getDeliveryEntryError,
  localDateString,
} from "./pastDelivery";

const base = {
  photoCount: 0,
  isPastEntry: false,
  reason: "",
  deliveryDate: "2026-12-16",
  today: "2026-12-24",
  isProduction: true,
};

describe("getDeliveryEntryError", () => {
  it("refuses a normal delivery without a photo in production", () => {
    expect(getDeliveryEntryError(base)).toMatch(/at least one photo/i);
  });

  it("allows a normal delivery with a photo, or without one outside production", () => {
    expect(getDeliveryEntryError({ ...base, photoCount: 1 })).toBeNull();
    expect(getDeliveryEntryError({ ...base, isProduction: false })).toBeNull();
  });

  it("does not skip the photo just because the date is old", () => {
    expect(
      getDeliveryEntryError({ ...base, deliveryDate: "2026-01-01" })
    ).toMatch(/at least one photo/i);
  });

  it("allows a past entry without a photo when date and reason are given", () => {
    expect(
      getDeliveryEntryError({ ...base, isPastEntry: true, reason: "Not taken" })
    ).toBeNull();
  });

  it("requires a non-blank reason for a past entry", () => {
    expect(
      getDeliveryEntryError({ ...base, isPastEntry: true, reason: "  " })
    ).toMatch(/reason/i);
  });

  it.each(["", "2026-12-24", "2026-12-25"])(
    "refuses a past entry dated %j",
    (deliveryDate) => {
      expect(
        getDeliveryEntryError({
          ...base,
          isPastEntry: true,
          reason: "Not taken",
          deliveryDate,
        })
      ).toMatch(/date/i);
    }
  );
});

describe("buildDeliveryNotes", () => {
  it("leaves normal delivery notes alone", () => {
    expect(
      buildDeliveryNotes({ isPastEntry: false, photoCount: 1, notes: "ok" })
    ).toBe("ok");
    expect(
      buildDeliveryNotes({ isPastEntry: false, photoCount: 1, notes: "" })
    ).toBeUndefined();
  });

  it("marks a past entry, with and without a photo", () => {
    expect(
      buildDeliveryNotes({
        isPastEntry: true,
        photoCount: 0,
        reason: " Not taken ",
        notes: "30 bags",
      })
    ).toBe("Past entry, no photo: Not taken\n30 bags");
    expect(
      buildDeliveryNotes({ isPastEntry: true, photoCount: 1, reason: "Late" })
    ).toBe("Past entry: Late");
  });
});

describe("localDateString", () => {
  it("uses the local calendar day", () => {
    expect(localDateString(new Date(2026, 11, 4, 0, 30))).toBe("2026-12-04");
  });
});
