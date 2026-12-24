import { describe, expect, it } from "vitest";

import {
  billExtractionSchema,
  extractionWarnings,
  isPipeLine,
  normalizeGstin,
  normalizeInvoiceNo,
  priceSourceForDocKind,
  spreadCharges,
  toPurchaseOutput,
  variantLabel,
} from "./schema";

const base = {
  doc_kind: "tax_invoice",
  vendor: { name: "Sri Ramesh Hardwares", phone: null, gst_number: "33 aahfs1234k1z5", city: "Pudukkottai" },
  invoice_no: "5199/26-27",
  bill_date: "2026-10-27",
  total_amount: 10000,
  items: [
    { name: "CPVC Elbow 90° 1 inch", quantity: 10, unit: "nos", unit_price: 50, line_total: 500 },
    { name: "Steel pipe", quantity: 13.6, unit: "kg", unit_price: null, line_total: 952 },
  ],
  confidence: { overall: 0.9, vendor: 0.95, total: 0.99, items: 0.85 },
};

describe("billExtractionSchema", () => {
  it("tolerates junk from the reader", () => {
    const x = billExtractionSchema.parse({
      doc_kind: "invoice-ish",
      vendor: { name: "  " },
      total_amount: "₹1,00,000.00",
      items: [{ name: "", quantity: "40", unit: "SHT", unit_price: "74" }],
      confidence: { overall: 7 },
    });
    expect(x.doc_kind).toBe("other");
    expect(x.vendor.name).toBeNull();
    expect(x.total_amount).toBe(100000);
    expect(x.items[0]).toMatchObject({ name: "Unreadable item", quantity: 40, unit: "nos", unit_price: 74 });
    expect(x.confidence.overall).toBe(1);
    expect(x.bill_date).toBeNull();
  });

  it("drops dates that are not ISO", () => {
    expect(billExtractionSchema.parse({ ...base, bill_date: "27/10/26" }).bill_date).toBeNull();
  });
});

describe("toPurchaseOutput", () => {
  it("derives a missing unit price from the line total", () => {
    const out = toPurchaseOutput(billExtractionSchema.parse(base));
    expect(out.items[1].unit_price).toBe(70);
    expect(out.vendor.gst_number).toBe("33AAHFS1234K1Z5");
    expect(out.total_amount).toBe(10000);
    expect(out.purchase_date).toBe("2026-10-27");
  });

  it("uses overrides for a pending shop name, the total and the date", () => {
    const x = billExtractionSchema.parse({ ...base, vendor: { name: null }, bill_date: null, total_amount: null });
    const out = toPurchaseOutput(x, { vendorName: " Local shop ", fallbackDate: "2026-11-03", totalAmount: 1400 });
    expect(out.vendor.name).toBe("Local shop");
    expect(out.purchase_date).toBe("2026-11-03");
    expect(out.total_amount).toBe(1400);
  });

  it("falls back to the line sum when no total was read, and skips lines with no numbers", () => {
    const x = billExtractionSchema.parse({
      ...base,
      total_amount: null,
      items: [...base.items, { name: "Heading text", quantity: null, unit: "nos", unit_price: null, line_total: null }],
    });
    const out = toPurchaseOutput(x);
    expect(out.items).toHaveLength(2);
    expect(out.total_amount).toBe(1452);
  });

  it("treats a line with only an amount as one unit", () => {
    const x = billExtractionSchema.parse({
      ...base,
      items: [{ name: "Unloading", quantity: null, unit: "nos", unit_price: null, line_total: 103 }],
    });
    expect(toPurchaseOutput(x).items[0]).toMatchObject({ quantity: 1, unit_price: 103 });
  });
});

describe("extractionWarnings", () => {
  it("accepts a total reached through discount and round-off", () => {
    const x = billExtractionSchema.parse({
      ...base,
      total_amount: 1400,
      discount: 52.38,
      round_off: 0.38,
    });
    expect(extractionWarnings(x).some((w) => w.startsWith("Lines add up"))).toBe(false);
  });

  it("warns when lines and total disagree", () => {
    const x = billExtractionSchema.parse({ ...base, total_amount: 5000 });
    expect(extractionWarnings(x).some((w) => w.startsWith("Lines add up"))).toBe(true);
  });

  it("asks for a shop name when none was read", () => {
    const x = billExtractionSchema.parse({ ...base, vendor: { name: null } });
    expect(extractionWarnings(x)[0]).toMatch(/Shop name not found/);
  });
});

describe("normalizers", () => {
  it("normalizes GSTIN or rejects it", () => {
    expect(normalizeGstin("33aanc s1234k1z9")).toBe("33AANCS1234K1Z9");
    expect(normalizeGstin("FOR OWN USE")).toBeNull();
  });

  it("compares invoice numbers loosely", () => {
    expect(normalizeInvoiceNo("No. 5198 / 26-27")).toBe("5198/26-27");
    expect(normalizeInvoiceNo("Invoice No: 5198/26-27")).toBe("5198/26-27");
    expect(normalizeInvoiceNo("C06615")).toBe("c06615");
    expect(normalizeInvoiceNo("  ")).toBeNull();
  });
});

describe("price book fields", () => {
  // L.R. Agency quotation, line 1: MRP 4,375 ex-tax, 43% discount, 9 nos, line 22,443.75.
  const lrAgency = {
    ...base,
    doc_kind: "quotation",
    total_amount: 79720,
    items: [
      {
        name: "EWC S-Trap",
        brand: "Parryware",
        model_code: "C02974H",
        variant: "Ivory",
        quantity: 9,
        unit: "nos",
        unit_price: null,
        list_rate: 4375,
        discount_pct: 43,
        line_total: 22443.75,
        rate_includes_gst: false,
        gst_rate: 18,
      },
    ],
  };

  it("reaches the net rate from list rate less discount", () => {
    const out = toPurchaseOutput(billExtractionSchema.parse(lrAgency));
    expect(out.items[0].unit_price).toBe(2493.75);
    expect(out.items[0].notes).toBe("List ₹4,375 less 43%");
    expect(out.items[0].price_includes_gst).toBe(false);
  });

  it("keeps the model code and the variant together", () => {
    const out = toPurchaseOutput(billExtractionSchema.parse(lrAgency));
    expect(out.items[0].variant).toBe("C02974H · Ivory");
    expect(out.items[0].brand).toBe("Parryware");
  });

  it("keeps a tile's size and design as its variant", () => {
    const tile = billExtractionSchema.parse({
      ...base,
      items: [
        {
          name: "Vitrified Floor Tile",
          brand: "Icon Granito",
          variant: "600x1200 mm · 8 mm · Endless Fen Grey · Express Polished",
          quantity: 210,
          unit: "box",
          unit_price: 1011.38,
          line_total: 212389.8,
        },
      ],
    });
    expect(toPurchaseOutput(tile).items[0].variant).toBe("600x1200 mm · 8 mm · Endless Fen Grey · Express Polished");
  });

  it("does not repeat a model code the variant already contains", () => {
    expect(variantLabel({ model_code: "C02974H", variant: "C02974H Ivory" })).toBe("C02974H Ivory");
    expect(variantLabel({ model_code: null, variant: null })).toBeNull();
  });

  it("files offers as quoted prices and sales as billed prices", () => {
    expect(priceSourceForDocKind("quotation")).toBe("quotation");
    expect(priceSourceForDocKind("estimate")).toBe("quotation");
    expect(priceSourceForDocKind("tax_invoice")).toBe("bill");
    expect(priceSourceForDocKind("cash_bill")).toBe("bill");
    expect(priceSourceForDocKind("unknown")).toBe("bill");
  });

  it("reads a GST-inclusive flag and other charges", () => {
    const x = billExtractionSchema.parse({
      ...base,
      other_charges: "2,336.29",
      items: [{ name: "Tape", quantity: 5, unit: "nos", unit_price: 12, rate_includes_gst: "true" }],
    });
    expect(x.other_charges).toBe(2336.29);
    expect(x.items[0].rate_includes_gst).toBe(true);
    expect(toPurchaseOutput(x).items[0].price_includes_gst).toBe(true);
  });

  it("gives lines without a brand the document's brand", () => {
    // Sri Ramesh 16987: a Parryware list where some lines print no brand.
    const x = billExtractionSchema.parse({
      ...base,
      document_brand: "Parryware",
      items: [
        { name: "UPVC Elbow 45° 1 inch", brand: null, quantity: 80, unit: "nos", unit_price: 14.5 },
        { name: "Brass Ball Valve 1 inch", brand: "Zoloto", quantity: 20, unit: "nos", unit_price: 845 },
      ],
    });
    const out = toPurchaseOutput(x);
    expect(out.items[0].brand).toBe("Parryware");
    expect(out.items[1].brand).toBe("Zoloto");
  });

  it("keeps another rate basis in the price note", () => {
    const x = billExtractionSchema.parse({
      ...base,
      items: [
        {
          name: "Vitrified Tile 600x600 mm",
          quantity: 35,
          unit: "box",
          unit_price: 697.5,
          list_rate: 775,
          discount_pct: 10,
          rate_basis: "₹484.38 per sqm · 4 pcs = 1.44 sqm per box",
        },
      ],
    });
    expect(toPurchaseOutput(x).items[0].notes).toBe("List ₹775 less 10%; ₹484.38 per sqm · 4 pcs = 1.44 sqm per box");
  });
});

describe("pipes and landed charges", () => {
  it("re-prices a pipe sold per pipe as per metre at the 3 m standard length", () => {
    const x = billExtractionSchema.parse({
      ...base,
      items: [{ name: "PVC Pipe 2 inch", quantity: 4, unit: "nos", unit_price: 245 }],
    });
    const out = toPurchaseOutput(x).items[0];
    expect(out).toMatchObject({ unit: "rmt", quantity: 12, unit_price: 81.67 });
    expect(out.notes).toBe("₹245 per pipe, taken as 3 m (10 ft) standard length");
  });

  it("uses the printed pipe length when there is one", () => {
    const x = billExtractionSchema.parse({
      ...base,
      items: [{ name: "SWR Pipe 110 mm", quantity: 2, unit: "nos", unit_price: 1450, pipe_length_m: 6 }],
    });
    expect(toPurchaseOutput(x).items[0]).toMatchObject({ unit: "rmt", quantity: 12, unit_price: 241.67 });
  });

  it("leaves fittings and pipes already priced by length alone", () => {
    expect(isPipeLine("CPVC Pipe 1 inch")).toBe(true);
    expect(isPipeLine("PVC Conduit Pipe 25 mm")).toBe(true);
    expect(isPipeLine("Pipe Clamp 1 inch")).toBe(false);
    expect(isPipeLine("CPVC Elbow 90° 1 inch")).toBe(false);
    const x = billExtractionSchema.parse({
      ...base,
      items: [{ name: "CPVC Pipe 1 inch", quantity: 30, unit: "rmt", unit_price: 95 }],
    });
    expect(toPurchaseOutput(x).items[0]).toMatchObject({ unit: "rmt", quantity: 30, unit_price: 95 });
  });

  it("spreads freight, insurance and packing over the lines by value", () => {
    expect(spreadCharges([{ quantity: 10, unit_price: 100 }, { quantity: 5, unit_price: 200 }], 300)).toEqual([15, 30]);
    expect(spreadCharges([{ quantity: 10, unit_price: 100 }], null)).toEqual([0]);
  });

  it("passes other charges through to the purchase", () => {
    const x = billExtractionSchema.parse({ ...base, other_charges: 2336.29 });
    expect(toPurchaseOutput(x).other_charges).toBe(2336.29);
  });
});
