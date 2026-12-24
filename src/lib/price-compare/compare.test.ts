import { describe, expect, it } from "vitest";

import { dealerMatrix, filterRows, groupItems, parseListDiscount, topDealerPairs, type PriceCompareRow } from "./compare";

let n = 0;
function row(p: Partial<PriceCompareRow>): PriceCompareRow {
  n += 1;
  return {
    price_history_id: `ph${n}`,
    material_id: "ewc",
    material_name: "EWC S-Trap",
    material_unit: "nos",
    parent_material_id: null,
    parent_material_name: null,
    category_id: null,
    category_name: "Plumbing",
    brand_id: "b1",
    brand_name: "Parryware",
    variant_name: "C02974H · Ivory",
    vendor_id: "arm",
    vendor_name: "ARM Build Mart",
    vendor_city: null,
    vendor_state: null,
    price: 2712.5,
    unit: "nos",
    price_includes_gst: false,
    gst_rate: 18,
    transport_cost: null,
    source: "quotation",
    recorded_date: "2026-08-01",
    quantity: 1,
    notes: null,
    bill_url: null,
    bill_number: null,
    price_count: 1,
    previous_price: null,
    previous_date: null,
    ...p,
  };
}

const ewc = [
  row({ vendor_id: "arm", vendor_name: "ARM Build Mart", price: 2712.5 }),
  row({ vendor_id: "lr", vendor_name: "L.R. Agency", price: 2406.25, notes: "List ₹4,375 less 45%", source: "bill" }),
];

describe("groupItems", () => {
  it("ranks dealers for the same model and shows how much dearer the others are", () => {
    const [item] = groupItems(ewc, "ex_gst");
    expect(item.dealerCount).toBe(2);
    expect(item.best.row.vendor_name).toBe("L.R. Agency");
    expect(item.best.listRate).toBe(4375);
    expect(item.best.discountPct).toBe(45);
    expect(item.offers[1].aboveBestPct).toBe(12.73);
    expect(item.spread).toBe(306.25);
  });

  it("keeps different variants and units apart", () => {
    const items = groupItems(
      [...ewc, row({ vendor_id: "kamak", variant_name: "C02974H · White", price: 1860 }), row({ vendor_id: "x", unit: "set" })],
      "ex_gst",
    );
    expect(items).toHaveLength(3);
  });

  it("compares a GST-inclusive slip on its ex-GST rate", () => {
    const [item] = groupItems(
      [
        row({ vendor_id: "a", price: 118, price_includes_gst: true }),
        row({ vendor_id: "b", price: 105 }),
      ],
      "ex_gst",
    );
    expect(item.best.row.vendor_id).toBe("a");
    expect(item.best.netExGst).toBe(100);
  });

  it("adds a Morbi invoice's freight share to its rate", () => {
    const [item] = groupItems(
      [
        row({ material_id: "tile", vendor_id: "morbi", price: 899, transport_cost: 120 }),
        row({ material_id: "tile", vendor_id: "local", price: 980 }),
      ],
      "ex_gst",
    );
    expect(item.best.row.vendor_id).toBe("local");
    expect(item.offers[1].compared).toBe(1019);
  });

  it("adds GST on the incl. GST basis", () => {
    const [item] = groupItems([row({ price: 100, gst_rate: 18, transport_cost: 10 })], "incl_gst");
    expect(item.best.compared).toBe(128);
  });

  it("reports the change since the previous price", () => {
    const [item] = groupItems([row({ price: 110, previous_price: 100 })], "ex_gst");
    expect(item.best.changePct).toBe(10);
  });
});

describe("filters and dealer views", () => {
  it("filters billed or quoted prices and old prices", () => {
    expect(filterRows(ewc, { source: "billed" })).toHaveLength(1);
    expect(filterRows(ewc, { source: "quoted" })).toHaveLength(1);
    expect(filterRows(ewc, { since: "2026-09-01" })).toHaveLength(0);
  });

  it("suggests the dealers that priced the most of the same items", () => {
    const items = groupItems([...ewc, row({ material_id: "basin", vendor_id: "arm" }), row({ material_id: "basin", vendor_id: "lr" })], "ex_gst");
    const [pair] = topDealerPairs(items);
    expect(pair.common).toBe(2);
  });

  it("puts chosen dealers side by side on items both priced", () => {
    const items = groupItems(
      [...ewc, row({ material_id: "basin", vendor_id: "arm", price: 900 }), row({ material_id: "seat", vendor_id: "arm" })],
      "ex_gst",
    );
    const m = dealerMatrix(items, ["arm", "lr"]);
    expect(m.rows).toHaveLength(1);
    expect(m.rows[0].bestIndex).toBe(1);
    expect(m.columns[1]).toMatchObject({ vendorName: "L.R. Agency", priced: 1, cheapest: 1, avgAbovePct: 0 });
    expect(m.columns[0].avgAbovePct).toBe(12.73);
  });

  it("reads list rate and discount from a note", () => {
    expect(parseListDiscount("List ₹775 less 10%; ₹484.38 per sqm")).toEqual({ listRate: 775, discountPct: 10 });
    expect(parseListDiscount(null)).toEqual({ listRate: null, discountPct: null });
  });
});
