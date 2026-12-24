"use client";

import { useMemo, useState } from "react";
import NextLink from "next/link";
import dayjs from "dayjs";
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Checkbox,
  Chip,
  FormControlLabel,
  IconButton,
  InputAdornment,
  Link,
  MenuItem,
  Paper,
  Skeleton,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from "@mui/material";
import { alpha } from "@mui/material/styles";
import {
  ReceiptLong as BillIcon,
  Search as SearchIcon,
  TrendingDown as DownIcon,
  TrendingUp as UpIcon,
} from "@mui/icons-material";

import { useMaterialCategories } from "@/hooks/queries/useMaterials";
import { usePriceComparison } from "@/hooks/queries/usePriceComparison";
import {
  dealerMatrix,
  filterRows,
  groupItems,
  topDealerPairs,
  type CompareBasis,
  type CompareItem,
  type Offer,
  type SourceFilter,
} from "@/lib/price-compare/compare";
import type { MaterialCategory } from "@/types/material.types";

const PAGE = 40;
/** Prices older than this are flagged as possibly out of date. */
const OLD_DAYS = 180;

const inr = (n: number) => `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const BASIS_LABEL: Record<CompareBasis, string> = {
  ex_gst: "Rate + freight (excl. GST)",
  incl_gst: "Rate + GST + freight",
};

function SourceChip({ offer }: { offer: Offer }) {
  return offer.quoted ? (
    <Chip label="Quoted" size="small" color="info" variant="outlined" />
  ) : (
    <Chip label="Billed" size="small" color="success" variant="outlined" />
  );
}

function PriceDate({ date }: { date: string }) {
  const old = dayjs().diff(dayjs(date), "day") > OLD_DAYS;
  return (
    <Tooltip title={old ? "Older than 6 months. Ask for a fresh rate." : ""}>
      <Typography variant="body2" color={old ? "warning.main" : "text.secondary"} sx={{ whiteSpace: "nowrap" }}>
        {dayjs(date).format("DD MMM YY")}
      </Typography>
    </Tooltip>
  );
}

function Change({ pct }: { pct: number | null }) {
  if (pct == null || pct === 0) return null;
  const up = pct > 0;
  return (
    <Tooltip title={`${up ? "Up" : "Down"} ${Math.abs(pct)}% from this dealer's previous price`}>
      <Box component="span" sx={{ display: "inline-flex", alignItems: "center", color: up ? "error.main" : "success.main", ml: 0.5 }}>
        {up ? <UpIcon sx={{ fontSize: 16 }} /> : <DownIcon sx={{ fontSize: 16 }} />}
        <Typography component="span" variant="caption">
          {Math.abs(pct)}%
        </Typography>
      </Box>
    </Tooltip>
  );
}

function BillLink({ url }: { url: string | null }) {
  if (!url || !/^https?:\/\//.test(url)) return null;
  return (
    <Tooltip title="Open the bill">
      <IconButton size="small" href={url} target="_blank" rel="noopener noreferrer" aria-label="Open the bill">
        <BillIcon fontSize="small" />
      </IconButton>
    </Tooltip>
  );
}

function ItemTitle({ item }: { item: CompareItem }) {
  return (
    <Box sx={{ minWidth: 0 }}>
      <Link component={NextLink} href={`/company/materials/${item.materialId}`} underline="hover" color="inherit">
        <Typography variant="subtitle2" component="span">
          {item.materialName}
        </Typography>
      </Link>
      <Typography variant="caption" color="text.secondary" component="div">
        {[item.brandName, item.variantName].filter(Boolean).join(" · ") || "Any brand"} · per {item.unit}
      </Typography>
    </Box>
  );
}

function ItemCard({ item, basis }: { item: CompareItem; basis: CompareBasis }) {
  const showFreight = item.offers.some((o) => o.freight > 0);
  const showList = item.offers.some((o) => o.listRate != null || o.discountPct != null);
  return (
    <Paper variant="outlined" sx={{ p: 1.5 }}>
      <Stack direction="row" spacing={1} alignItems="flex-start" justifyContent="space-between" sx={{ mb: 1 }}>
        <ItemTitle item={item} />
        {item.dealerCount >= 2 && item.spread > 0 ? (
          <Chip
            size="small"
            color="success"
            label={`Save ${inr(item.spread)} / ${item.unit} (${item.spreadPct}%)`}
            sx={{ flexShrink: 0 }}
          />
        ) : item.dealerCount < 2 ? (
          <Chip size="small" variant="outlined" label="1 dealer" sx={{ flexShrink: 0 }} />
        ) : null}
      </Stack>
      <Box sx={{ overflowX: "auto" }}>
        <Table size="small" sx={{ "& td, & th": { px: 1 } }}>
          <TableHead>
            <TableRow>
              <TableCell>Dealer</TableCell>
              <TableCell align="right">Rate</TableCell>
              {showList && <TableCell align="right">List · disc.</TableCell>}
              {showFreight && <TableCell align="right">Freight</TableCell>}
              <TableCell align="right">{BASIS_LABEL[basis]}</TableCell>
              <TableCell align="right">vs cheapest</TableCell>
              <TableCell>From</TableCell>
              <TableCell>Date</TableCell>
              <TableCell padding="none" />
            </TableRow>
          </TableHead>
          <TableBody>
            {item.offers.map((o) => (
              <TableRow
                key={o.row.price_history_id}
                sx={o.isBest && item.offers.length > 1 ? { bgcolor: (t) => alpha(t.palette.success.main, 0.08) } : undefined}
              >
                <TableCell>
                  <Typography variant="body2" fontWeight={o.isBest ? 600 : 400}>
                    {o.row.vendor_name}
                  </Typography>
                  {(o.row.vendor_city || o.row.price_includes_gst) && (
                    <Typography variant="caption" color="text.secondary">
                      {[o.row.vendor_city, o.row.price_includes_gst ? `slip rate ${inr(o.row.price)} incl. GST` : null]
                        .filter(Boolean)
                        .join(" · ")}
                    </Typography>
                  )}
                </TableCell>
                <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                  {inr(o.netExGst)}
                  <Change pct={o.changePct} />
                </TableCell>
                {showList && (
                  <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                    {o.listRate != null ? inr(o.listRate) : "—"}
                    {o.discountPct != null ? ` · ${o.discountPct}%` : ""}
                  </TableCell>
                )}
                {showFreight && <TableCell align="right">{o.freight > 0 ? inr(o.freight) : "—"}</TableCell>}
                <TableCell align="right" sx={{ fontWeight: 600, whiteSpace: "nowrap" }}>
                  {inr(o.compared)}
                </TableCell>
                <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                  {o.isBest ? (
                    item.offers.length > 1 ? (
                      <Chip size="small" color="success" label="Cheapest" />
                    ) : (
                      "—"
                    )
                  ) : (
                    <Typography variant="body2" color="error.main">
                      +{o.aboveBestPct}%
                    </Typography>
                  )}
                </TableCell>
                <TableCell>
                  <SourceChip offer={o} />
                </TableCell>
                <TableCell>
                  <PriceDate date={o.row.recorded_date} />
                </TableCell>
                <TableCell padding="none">
                  <BillLink url={o.row.bill_url} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Box>
      {item.offers.some((o) => o.row.notes) && (
        <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 0.5 }}>
          {item.offers
            .filter((o) => o.row.notes)
            .map((o) => `${o.row.vendor_name}: ${o.row.notes}`)
            .join(" | ")}
        </Typography>
      )}
    </Paper>
  );
}

function DealersSideBySide({ items, basis }: { items: CompareItem[]; basis: CompareBasis }) {
  const vendors = useMemo(() => {
    const m = new Map<string, string>();
    items.forEach((i) => i.offers.forEach((o) => m.set(o.row.vendor_id, o.row.vendor_name)));
    return [...m.entries()].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
  }, [items]);
  const pairs = useMemo(() => topDealerPairs(items), [items]);
  const [chosen, setChosen] = useState<{ id: string; name: string }[]>([]);
  // Drop dealers that the current filters no longer show.
  const picked = chosen.filter((c) => vendors.some((v) => v.id === c.id));
  const matrix = useMemo(() => dealerMatrix(items, picked.map((p) => p.id)), [items, picked]);

  return (
    <Stack spacing={1.5}>
      <Autocomplete
        multiple
        options={vendors}
        value={picked}
        onChange={(_, v) => setChosen(v.slice(0, 4))}
        getOptionLabel={(o) => o.name}
        isOptionEqualToValue={(a, b) => a.id === b.id}
        getOptionDisabled={(o) => picked.length >= 4 && !picked.some((p) => p.id === o.id)}
        renderInput={(params) => <TextField {...params} size="small" label="Dealers to compare (2 to 4)" />}
      />
      {pairs.length > 0 && (
        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap alignItems="center">
          <Typography variant="caption" color="text.secondary">
            Dealers that priced the same items:
          </Typography>
          {pairs.map((p) => (
            <Chip
              key={`${p.a.id}|${p.b.id}`}
              size="small"
              variant="outlined"
              label={`${p.a.name} vs ${p.b.name} · ${p.common}`}
              onClick={() => setChosen([p.a, p.b])}
            />
          ))}
        </Stack>
      )}
      {picked.length < 2 ? (
        <Alert severity="info">Pick at least two dealers to see their rates side by side.</Alert>
      ) : matrix.rows.length === 0 ? (
        <Alert severity="info">These dealers have not priced any of the same items (same material, brand, variant and unit).</Alert>
      ) : (
        <Paper variant="outlined" sx={{ overflowX: "auto" }}>
          <Table size="small" sx={{ "& td, & th": { px: 1 } }}>
            <TableHead>
              <TableRow>
                <TableCell>Item</TableCell>
                {matrix.columns.map((c) => (
                  <TableCell key={c.vendorId} align="right">
                    {c.vendorName}
                  </TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {matrix.rows.map(({ item, cells, bestIndex }) => (
                <TableRow key={item.key}>
                  <TableCell>
                    <ItemTitle item={item} />
                  </TableCell>
                  {cells.map((c, i) => (
                    <TableCell
                      key={matrix.columns[i].vendorId}
                      align="right"
                      sx={i === bestIndex ? { bgcolor: (t) => alpha(t.palette.success.main, 0.1) } : undefined}
                    >
                      {c ? (
                        <>
                          <Typography variant="body2" fontWeight={i === bestIndex ? 700 : 400} sx={{ whiteSpace: "nowrap" }}>
                            {inr(c.compared)}
                          </Typography>
                          <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: "nowrap" }}>
                            {c.quoted ? "Quoted" : "Billed"} · {dayjs(c.row.recorded_date).format("MMM YY")}
                          </Typography>
                        </>
                      ) : (
                        <Typography variant="body2" color="text.disabled">
                          —
                        </Typography>
                      )}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
              <TableRow sx={{ "& td": { borderTop: 2, borderColor: "divider" } }}>
                <TableCell>
                  <Typography variant="subtitle2">Cheapest on</Typography>
                  <Typography variant="caption" color="text.secondary">
                    {BASIS_LABEL[basis]}
                  </Typography>
                </TableCell>
                {matrix.columns.map((c) => (
                  <TableCell key={c.vendorId} align="right">
                    <Typography variant="subtitle2">
                      {c.cheapest} of {c.priced}
                    </Typography>
                    {c.avgAbovePct != null && c.avgAbovePct > 0 && (
                      <Typography variant="caption" color="error.main">
                        avg +{c.avgAbovePct}%
                      </Typography>
                    )}
                  </TableCell>
                ))}
              </TableRow>
            </TableBody>
          </Table>
        </Paper>
      )}
    </Stack>
  );
}

export default function PriceCompareView() {
  const [search, setSearch] = useState("");
  const [categoryId, setCategoryId] = useState<string>("");
  const [source, setSource] = useState<SourceFilter>("all");
  const [period, setPeriod] = useState<"all" | "6" | "12">("all");
  const [basis, setBasis] = useState<CompareBasis>("ex_gst");
  const [view, setView] = useState<"items" | "dealers">("items");
  const [multiOnly, setMultiOnly] = useState(false);
  const [shown, setShown] = useState(PAGE);

  const { data: rows = [], isLoading, error } = usePriceComparison(categoryId || null);
  const { data: categories = [] } = useMaterialCategories();

  const categoryOptions = useMemo(() => {
    const cats = categories as MaterialCategory[];
    const parents = cats.filter((c) => !c.parent_id);
    return parents.flatMap((p) => [
      { id: p.id, label: p.name, child: false },
      ...cats.filter((c) => c.parent_id === p.id).map((c) => ({ id: c.id, label: c.name, child: true })),
    ]);
  }, [categories]);

  const items = useMemo(() => {
    const since = period === "all" ? null : dayjs().subtract(Number(period), "month").format("YYYY-MM-DD");
    const term = search.trim().toLowerCase();
    const filtered = filterRows(rows, { source, since }).filter(
      (r) =>
        !term ||
        [r.material_name, r.parent_material_name, r.brand_name, r.variant_name, r.vendor_name, r.category_name]
          .filter(Boolean)
          .some((s) => (s as string).toLowerCase().includes(term)),
    );
    return groupItems(filtered, basis);
  }, [rows, source, period, search, basis]);

  const visible = useMemo(() => (multiOnly ? items.filter((i) => i.dealerCount >= 2) : items), [items, multiOnly]);
  const multiCount = items.filter((i) => i.dealerCount >= 2).length;
  const dealerCount = new Set(items.flatMap((i) => i.offers.map((o) => o.row.vendor_id))).size;

  return (
    <Stack spacing={2}>
      <Paper variant="outlined" sx={{ p: 1.5 }}>
        <Stack spacing={1.5}>
          <Stack direction={{ xs: "column", md: "row" }} spacing={1.5}>
            <TextField
              size="small"
              placeholder="Search material, brand, model code or dealer"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setShown(PAGE);
              }}
              sx={{ flex: 2 }}
              slotProps={{
                input: {
                  startAdornment: (
                    <InputAdornment position="start">
                      <SearchIcon fontSize="small" />
                    </InputAdornment>
                  ),
                },
              }}
            />
            <TextField
              select
              size="small"
              label="Category"
              value={categoryId}
              onChange={(e) => {
                setCategoryId(e.target.value);
                setShown(PAGE);
              }}
              sx={{ flex: 1, minWidth: 180 }}
              slotProps={{ inputLabel: { shrink: true }, select: { displayEmpty: true } }}
            >
              <MenuItem value="">All categories</MenuItem>
              {categoryOptions.map((c) => (
                <MenuItem key={c.id} value={c.id} sx={c.child ? { pl: 4 } : { fontWeight: 600 }}>
                  {c.label}
                </MenuItem>
              ))}
            </TextField>
            <TextField
              select
              size="small"
              label="Prices from"
              value={source}
              onChange={(e) => setSource(e.target.value as SourceFilter)}
              sx={{ flex: 1, minWidth: 150 }}
            >
              <MenuItem value="all">Bills and quotes</MenuItem>
              <MenuItem value="billed">Bills only</MenuItem>
              <MenuItem value="quoted">Quotes only</MenuItem>
            </TextField>
            <TextField
              select
              size="small"
              label="Period"
              value={period}
              onChange={(e) => setPeriod(e.target.value as "all" | "6" | "12")}
              sx={{ flex: 1, minWidth: 130 }}
            >
              <MenuItem value="all">All time</MenuItem>
              <MenuItem value="6">Last 6 months</MenuItem>
              <MenuItem value="12">Last 12 months</MenuItem>
            </TextField>
          </Stack>
          <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} alignItems={{ sm: "center" }} flexWrap="wrap" useFlexGap>
            <ToggleButtonGroup size="small" exclusive value={view} onChange={(_, v) => v && setView(v)}>
              <ToggleButton value="items">By item</ToggleButton>
              <ToggleButton value="dealers">Dealers side by side</ToggleButton>
            </ToggleButtonGroup>
            <ToggleButtonGroup size="small" exclusive value={basis} onChange={(_, v) => v && setBasis(v)}>
              <ToggleButton value="ex_gst">Excl. GST</ToggleButton>
              <ToggleButton value="incl_gst">Incl. GST</ToggleButton>
            </ToggleButtonGroup>
            {view === "items" && (
              <FormControlLabel
                control={<Checkbox size="small" checked={multiOnly} onChange={(e) => setMultiOnly(e.target.checked)} />}
                label={`Only items with 2+ dealers (${multiCount})`}
              />
            )}
          </Stack>
          <Typography variant="caption" color="text.secondary">
            Each dealer&apos;s latest price. Rates are compared excluding GST unless you choose Incl. GST; freight, insurance
            and packing on Morbi tile invoices are added per unit. Quoted = offer or estimate, Billed = actually bought.
          </Typography>
        </Stack>
      </Paper>

      {error ? (
        <Alert severity="error">{(error as Error).message}</Alert>
      ) : isLoading ? (
        <Stack spacing={1}>
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} variant="rounded" height={120} />
          ))}
        </Stack>
      ) : items.length === 0 ? (
        <Alert severity="info">
          No prices match. Add bills and quotations from Bill Inbox (&quot;Save prices only&quot;) to build the price book.
        </Alert>
      ) : view === "dealers" ? (
        <DealersSideBySide items={items} basis={basis} />
      ) : (
        <Stack spacing={1.5}>
          <Typography variant="body2" color="text.secondary">
            {items.length} items from {dealerCount} dealers · {multiCount} priced by 2 or more dealers
          </Typography>
          {visible.slice(0, shown).map((item) => (
            <ItemCard key={item.key} item={item} basis={basis} />
          ))}
          {visible.length > shown && (
            <Button onClick={() => setShown((s) => s + PAGE)} sx={{ alignSelf: "center" }}>
              Show more ({visible.length - shown} left)
            </Button>
          )}
        </Stack>
      )}
    </Stack>
  );
}
