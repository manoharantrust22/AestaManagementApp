/**
 * Price comparison across dealers (client-safe, pure).
 *
 * Input is one row per vendor + material + brand/variant: that vendor's
 * current price (get_price_comparison). Rows are grouped into "items" (same
 * material, same brand/variant, same unit) so only like is compared with like.
 *
 * Basis:
 * - "ex_gst": net rate excluding GST plus the freight/insurance/packing share
 *   (Morbi tile invoices). This is the fair default: GST is claimable or the
 *   same at every shop.
 * - "incl_gst": the same plus GST, for cash purchases where GST is a cost.
 */

export interface PriceCompareRow {
  price_history_id: string;
  material_id: string;
  material_name: string;
  material_unit: string | null;
  parent_material_id: string | null;
  parent_material_name: string | null;
  category_id: string | null;
  category_name: string | null;
  brand_id: string | null;
  brand_name: string | null;
  variant_name: string | null;
  vendor_id: string;
  vendor_name: string;
  vendor_city: string | null;
  vendor_state: string | null;
  price: number;
  unit: string | null;
  price_includes_gst: boolean;
  gst_rate: number | null;
  transport_cost: number | null;
  source: string;
  recorded_date: string;
  quantity: number | null;
  notes: string | null;
  bill_url: string | null;
  bill_number: string | null;
  price_count: number;
  previous_price: number | null;
  previous_date: string | null;
}

export type CompareBasis = "ex_gst" | "incl_gst";
export type SourceFilter = "all" | "billed" | "quoted";

/** GST assumed when a price was saved without a rate. */
export const DEFAULT_GST_RATE = 18;

export interface Offer {
  row: PriceCompareRow;
  /** Net rate per unit, excluding GST. */
  netExGst: number;
  /** Freight / insurance / packing share per unit. */
  freight: number;
  /** GST per unit on the net rate. */
  gst: number;
  /** What the offer is ranked on for the chosen basis. */
  compared: number;
  quoted: boolean;
  listRate: number | null;
  discountPct: number | null;
  /** Percent above the cheapest offer for the item (0 for the cheapest). */
  aboveBestPct: number;
  isBest: boolean;
  /** Change since the vendor's previous price, in percent; null if none. */
  changePct: number | null;
}

export interface CompareItem {
  key: string;
  materialId: string;
  materialName: string;
  familyName: string | null;
  categoryName: string | null;
  brandName: string | null;
  variantName: string | null;
  unit: string;
  offers: Offer[];
  best: Offer;
  /** Distinct dealers with a price for this item. */
  dealerCount: number;
  /** Cheapest vs dearest, in rupees per unit and percent. */
  spread: number;
  spreadPct: number;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** "List ₹4,375 less 43%" in a price note → { listRate: 4375, discountPct: 43 }. */
export function parseListDiscount(notes: string | null | undefined): { listRate: number | null; discountPct: number | null } {
  if (!notes) return { listRate: null, discountPct: null };
  const list = notes.match(/List\s*₹\s*([\d,]+(?:\.\d+)?)/i);
  const disc = notes.match(/less\s*([\d.]+)\s*%/i);
  return {
    listRate: list ? Number(list[1].replace(/,/g, "")) : null,
    discountPct: disc ? Number(disc[1]) : null,
  };
}

export function isQuoted(source: string): boolean {
  return source === "quotation" || source === "enquiry";
}

export function toOffer(row: PriceCompareRow, basis: CompareBasis): Omit<Offer, "aboveBestPct" | "isBest"> {
  const rate = row.gst_rate ?? DEFAULT_GST_RATE;
  const netExGst = row.price_includes_gst && rate > 0 ? row.price / (1 + rate / 100) : row.price;
  const freight = row.transport_cost != null && row.transport_cost > 0 ? row.transport_cost : 0;
  const gst = (netExGst * rate) / 100;
  const compared = basis === "incl_gst" ? netExGst + gst + freight : netExGst + freight;
  const { listRate, discountPct } = parseListDiscount(row.notes);
  const changePct =
    row.previous_price != null && row.previous_price > 0 ? round2(((row.price - row.previous_price) / row.previous_price) * 100) : null;
  return {
    row,
    netExGst: round2(netExGst),
    freight: round2(freight),
    gst: round2(gst),
    compared: round2(compared),
    quoted: isQuoted(row.source),
    listRate,
    discountPct,
    changePct,
  };
}

const norm = (s: string | null | undefined) => (s ?? "").trim().toLowerCase();

/** Same material + same brand and variant + same unit. */
export function itemKey(row: PriceCompareRow): string {
  return [row.material_id, norm(row.brand_name), norm(row.variant_name), norm(row.unit ?? row.material_unit)].join("|");
}

export function filterRows(
  rows: PriceCompareRow[],
  opts: { source?: SourceFilter; since?: string | null } = {},
): PriceCompareRow[] {
  return rows.filter((r) => {
    if (opts.source === "billed" && isQuoted(r.source)) return false;
    if (opts.source === "quoted" && !isQuoted(r.source)) return false;
    if (opts.since && r.recorded_date < opts.since) return false;
    return true;
  });
}

/** Group rows into comparable items, cheapest offer first. */
export function groupItems(rows: PriceCompareRow[], basis: CompareBasis): CompareItem[] {
  const groups = new Map<string, PriceCompareRow[]>();
  for (const r of rows) {
    const k = itemKey(r);
    const g = groups.get(k);
    if (g) g.push(r);
    else groups.set(k, [r]);
  }
  const items: CompareItem[] = [];
  for (const [key, group] of groups) {
    const raw = group.map((r) => toOffer(r, basis)).sort((a, b) => a.compared - b.compared);
    const bestValue = raw[0].compared;
    const worstValue = raw[raw.length - 1].compared;
    const offers: Offer[] = raw.map((o) => ({
      ...o,
      isBest: o.compared === bestValue,
      aboveBestPct: bestValue > 0 ? round2(((o.compared - bestValue) / bestValue) * 100) : 0,
    }));
    const first = group[0];
    items.push({
      key,
      materialId: first.material_id,
      materialName: first.material_name,
      familyName: first.parent_material_name,
      categoryName: first.category_name,
      brandName: first.brand_name,
      variantName: first.variant_name,
      unit: first.unit ?? first.material_unit ?? "",
      offers,
      best: offers[0],
      dealerCount: new Set(group.map((r) => r.vendor_id)).size,
      spread: round2(worstValue - bestValue),
      spreadPct: bestValue > 0 ? round2(((worstValue - bestValue) / bestValue) * 100) : 0,
    });
  }
  return items.sort(
    (a, b) =>
      (a.familyName ?? a.materialName).localeCompare(b.familyName ?? b.materialName) ||
      a.materialName.localeCompare(b.materialName) ||
      (a.brandName ?? "").localeCompare(b.brandName ?? "") ||
      (a.variantName ?? "").localeCompare(b.variantName ?? ""),
  );
}

export interface DealerPair {
  a: { id: string; name: string };
  b: { id: string; name: string };
  common: number;
}

/** Dealer pairs that priced the most of the same items, for quick picks. */
export function topDealerPairs(items: CompareItem[], limit = 4): DealerPair[] {
  const names = new Map<string, string>();
  const counts = new Map<string, number>();
  for (const item of items) {
    const ids = [...new Set(item.offers.map((o) => o.row.vendor_id))].sort();
    item.offers.forEach((o) => names.set(o.row.vendor_id, o.row.vendor_name));
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        const k = `${ids[i]}|${ids[j]}`;
        counts.set(k, (counts.get(k) ?? 0) + 1);
      }
    }
  }
  return [...counts.entries()]
    .sort((x, y) => y[1] - x[1])
    .slice(0, limit)
    .map(([k, common]) => {
      const [a, b] = k.split("|");
      return { a: { id: a, name: names.get(a) ?? "" }, b: { id: b, name: names.get(b) ?? "" }, common };
    });
}

export interface DealerColumn {
  vendorId: string;
  vendorName: string;
  /** Items this dealer priced among the shown rows. */
  priced: number;
  /** Items where this dealer is the cheapest of the chosen dealers. */
  cheapest: number;
  /** Average percent above the cheapest chosen dealer, over items it priced. */
  avgAbovePct: number | null;
}

export interface DealerMatrix {
  rows: { item: CompareItem; cells: (Offer | null)[]; bestIndex: number }[];
  columns: DealerColumn[];
}

/**
 * Chosen dealers side by side, on the items at least two of them priced.
 * "Cheapest" is among the chosen dealers only.
 */
export function dealerMatrix(items: CompareItem[], vendorIds: string[]): DealerMatrix {
  const rows: DealerMatrix["rows"] = [];
  const stats = vendorIds.map(() => ({ priced: 0, cheapest: 0, aboveSum: 0 }));
  const names = new Map<string, string>();
  for (const item of items) {
    // A dealer may have priced the same item twice (e.g. two units); take its cheapest.
    const cells = vendorIds.map((id) => {
      const mine = item.offers.filter((o) => o.row.vendor_id === id);
      mine.forEach((o) => names.set(id, o.row.vendor_name));
      return mine.length ? mine.reduce((m, o) => (o.compared < m.compared ? o : m)) : null;
    });
    const present = cells.filter((c): c is Offer => c != null);
    if (present.length < 2) continue;
    const best = Math.min(...present.map((c) => c.compared));
    const bestIndex = cells.findIndex((c) => c != null && c.compared === best);
    cells.forEach((c, i) => {
      if (!c) return;
      stats[i].priced += 1;
      if (c.compared === best) stats[i].cheapest += 1;
      stats[i].aboveSum += best > 0 ? ((c.compared - best) / best) * 100 : 0;
    });
    rows.push({ item, cells, bestIndex });
  }
  return {
    rows,
    columns: vendorIds.map((id, i) => ({
      vendorId: id,
      vendorName: names.get(id) ?? "",
      priced: stats[i].priced,
      cheapest: stats[i].cheapest,
      avgAbovePct: stats[i].priced ? round2(stats[i].aboveSum / stats[i].priced) : null,
    })),
  };
}
