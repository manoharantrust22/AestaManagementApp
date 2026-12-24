/**
 * Material Management Types
 * Type definitions for the Material Management System
 */

import type { Database } from "./database.types";
import type { GraniteLine } from "./spaces.types";

// ============================================
// TABLE TYPE ALIASES
// ============================================

// These will work after running supabase gen types
// For now, define them manually based on migration schema

export type MaterialUnit =
  | "kg"
  | "g"
  | "ton"
  | "liter"
  | "ml"
  | "piece"
  | "bag"
  | "bundle"
  | "sqft"
  | "sqm"
  | "cft"
  | "cum"
  | "nos"
  | "rmt"
  | "ft"
  | "box"
  | "set";

export type POStatus =
  | "draft"
  | "pending_approval"
  | "approved"
  | "ordered"
  | "partial_delivered"
  | "delivered"
  | "cancelled";

export type DeliveryStatus =
  | "pending"
  | "in_transit"
  | "partial"
  | "delivered"
  | "rejected";

export type MaterialRequestStatus =
  | "draft"
  | "pending"
  | "approved"
  | "rejected"
  | "ordered"
  | "partial_fulfilled"
  | "fulfilled"
  | "cancelled";

export type StockTransactionType =
  | "purchase"
  | "usage"
  | "transfer_in"
  | "transfer_out"
  | "adjustment"
  | "return"
  | "wastage"
  | "initial";

export type RequestPriority = "low" | "normal" | "high" | "urgent";

export type VendorType = "shop" | "dealer" | "manufacturer" | "individual" | "rental_store";

export type DeliveryVerificationStatus = "pending" | "verified" | "disputed" | "rejected";

export type PaymentSource = "company" | "site_cash" | "engineer_own";

export type PriceSource = "purchase" | "enquiry" | "quotation" | "manual" | "bill";

// ============================================
// BASE TABLE TYPES
// ============================================

export interface Vendor {
  id: string;
  name: string;
  code: string | null;
  contact_person: string | null;
  phone: string | null;
  alternate_phone: string | null;
  whatsapp_number: string | null;
  email: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  pincode: string | null;
  gst_number: string | null;
  pan_number: string | null;
  bank_name: string | null;
  bank_account_number: string | null;
  bank_ifsc: string | null;
  payment_terms_days: number | null;
  credit_limit: number | null;
  notes: string | null;
  rating: number | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  created_by: string | null;
  updated_by: string | null;
  // New vendor enhancement fields
  vendor_type: VendorType;
  shop_name: string | null;
  has_physical_store: boolean;
  store_address: string | null;
  store_city: string | null;
  store_pincode: string | null;
  latitude: number | null;
  longitude: number | null;
  provides_transport: boolean;
  provides_loading: boolean;
  provides_unloading: boolean;
  min_order_amount: number | null;
  delivery_radius_km: number | null;
  specializations: string[] | null;
  accepts_upi: boolean;
  accepts_cash: boolean;
  accepts_credit: boolean;
  credit_days: number | null;
  upi_id: string | null;
  qr_code_url: string | null;
  shop_photo_url: string | null;
  google_business_url: string | null;
  serving_locations: string[] | null;
  bill_policy: VendorBillPolicy;
  is_draft?: boolean;
}

export type VendorBillPolicy = "always_bills" | "bills_unless_cash" | "no_bills";

/**
 * One row per vendor that has at least one quote or one purchase against a
 * material (or any of its active variant children). Backed by the RPC
 * public.get_material_vendor_summary(uuid).
 */
export interface VariantPriceEntry {
  variant_id: string;
  variant_name: string;
  variant_code: string | null;
  /** Cheapest raw quoted price for this variant. */
  price: number;
  /** Cheapest landed price (price + transport/loading/unloading + GST when stated). */
  landed_price: number;
}

export interface MaterialVendorSummary {
  vendor_id: string;
  vendor_name: string;
  shop_name: string | null;
  vendor_type: string;
  bill_policy: VendorBillPolicy;
  accepts_cash: boolean;
  accepts_upi: boolean;
  accepts_credit: boolean;
  gst_number: string | null;
  quote_count: number;
  /**
   * How many of this vendor's quotes fail the material's own price-scoping
   * declaration — no brand on a brand-priced material, or bound to the parent
   * on a variant-priced one. Already respects the declaration (the RPC reads
   * price_varies_by_*), so sand and cement report 0 rather than flagging every
   * legacy row. Drives the "Unscoped" chip on the Vendors tab.
   */
  unscoped_quote_count: number;
  brand_chips: string[];
  distinct_brands_count: number;
  /** Lowest raw quoted price across this vendor's quotes (base, pre-transport/GST). */
  min_price: number | null;
  /** Lowest landed price across this vendor's quotes (the comparison figure). */
  min_landed_price: number | null;
  /** Raw quoted price of the cheapest-landed quote (for the breakdown tooltip). */
  min_landed_base: number | null;
  /** GST added on the cheapest-landed quote (0 when none stated). */
  min_landed_gst_extra: number | null;
  /** Transport + loading + unloading added on the cheapest-landed quote. */
  min_landed_transport_extra: number | null;
  latest_quote_updated: string | null;
  last_purchase_date: string | null;
  last_purchase_amount: number | null;
  /**
   * bill_url from the chronologically-latest purchase from this vendor for
   * this material. Populated from material_purchase_expenses.bill_url —
   * `null` when the vendor has no purchases or the latest one was recorded
   * without a bill attached.
   */
  last_bill_url: string | null;
  total_purchased_value: number | null;
  total_purchased_qty: number | null;
  purchase_count: number;
  /**
   * Per-variant breakdown of the vendor's quotes, when the parent material
   * has variants and this vendor quoted at least one of them. Empty array
   * for materials without variants or when the vendor only quoted the parent.
   * Sorted by variant name.
   */
  variant_prices: VariantPriceEntry[];
}

// ============================================
// SITE GROUPS & COMMON STOCK
// ============================================

export interface SiteGroup {
  id: string;
  name: string;
  description: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  created_by: string | null;
}

export interface GroupStockInventory {
  id: string;
  site_group_id: string;
  material_id: string;
  brand_id: string | null;
  location_id: string | null;
  current_qty: number;
  reserved_qty: number;
  available_qty: number; // computed
  avg_unit_cost: number;
  total_value: number; // computed
  last_received_date: string | null;
  last_used_date: string | null;
  reorder_level: number | null;
  reorder_qty: number | null;
  created_at: string;
  updated_at: string;
}

export interface GroupStockTransaction {
  id: string;
  site_group_id: string;
  inventory_id: string;
  material_id: string;
  brand_id: string | null;
  transaction_type: StockTransactionType;
  transaction_date: string;
  quantity: number;
  unit_cost: number | null;
  total_cost: number | null;
  payment_source: PaymentSource | null;
  payment_source_site_id: string | null;
  usage_site_id: string | null;
  work_description: string | null;
  reference_type: string | null;
  reference_id: string | null;
  batch_ref_code: string | null;
  notes: string | null;
  created_by: string | null;
  created_at: string;
}

// ============================================
// INTER-SITE SETTLEMENT
// ============================================

export type InterSiteSettlementStatus =
  | "draft"
  | "pending"
  | "approved"
  | "settled"
  | "cancelled";

export type SettlementPaymentMode = "cash" | "bank_transfer" | "upi" | "adjustment";

export interface InterSiteSettlement {
  id: string;
  settlement_code: string;
  site_group_id: string;
  from_site_id: string; // Creditor site (paid for materials)
  to_site_id: string; // Debtor site (used the materials)
  batch_ref_code: string | null; // NEW: Reference to the batch being settled
  year: number;
  week_number: number;
  period_start: string;
  period_end: string;
  total_amount: number;
  paid_amount: number;
  pending_amount: number;
  status: InterSiteSettlementStatus;
  notes: string | null;
  created_by: string | null;
  approved_by: string | null;
  approved_at: string | null;
  settled_by: string | null;
  settled_at: string | null;
  cancelled_by: string | null;
  cancelled_at: string | null;
  cancellation_reason: string | null;
  created_at: string;
  updated_at: string;
}

export interface InterSiteSettlementItem {
  id: string;
  settlement_id: string;
  material_id: string;
  brand_id: string | null;
  batch_code: string | null;
  quantity_used: number;
  unit: string;
  unit_cost: number;
  total_cost: number;
  transaction_id: string | null;
  usage_date: string;
  notes: string | null;
  created_at: string;
}

export interface InterSiteSettlementPayment {
  id: string;
  settlement_id: string;
  payment_date: string;
  amount: number;
  payment_mode: SettlementPaymentMode;
  reference_number: string | null;
  notes: string | null;
  recorded_by: string | null;
  created_at: string;
}

// Pending balance between sites (calculated from transactions)
export interface InterSiteBalance {
  site_group_id: string;
  group_name: string;
  creditor_site_id: string;
  creditor_site_name: string;
  debtor_site_id: string;
  debtor_site_name: string;
  year: number;
  week_number: number;
  week_start: string;
  week_end: string;
  transaction_count: number;
  material_count: number;
  total_quantity: number;
  total_amount_owed: number;
  settlement_id?: string;
  settlement_status?: InterSiteSettlementStatus;
  is_settled: boolean;
  /** True if any batch in this balance has vendor unpaid (creditor hasn't settled with vendor) */
  has_unpaid_vendor?: boolean;
  /** Material-level breakdown of the balance */
  material_breakdown: InterSiteBalanceMaterial[];
}

// Material-level breakdown within an inter-site balance
export interface InterSiteBalanceMaterial {
  material_id: string;
  material_name: string;
  material_code: string;
  total_amount: number;
  quantity: number;
  unit: string;
  transaction_count: number;
  has_unpaid_vendor: boolean;
}

// Site settlement summary (aggregated view)
export interface SiteSettlementSummary {
  site_id: string;
  site_name: string;
  group_id: string;
  group_name: string;
  total_owed_to_you: number; // Sum of what other sites owe this site (unsettled only)
  total_you_owe: number; // Sum of what this site owes others (unsettled only)
  net_balance: number; // total_owed_to_you - total_you_owe
  pending_settlements_count: number; // Number of pending settlement records
  unsettled_count: number; // Number of unsettled usage records (not yet in a settlement)
  owed_to_you_count: number; // Number of unsettled records where others owe this site
  you_owe_count: number; // Number of unsettled records where this site owes others
}

// ============================================
// VENDOR INVENTORY & PRICE HISTORY
// ============================================

export interface VendorInventory {
  id: string;
  vendor_id: string;
  material_id: string | null;
  custom_material_name: string | null;
  brand_id: string | null;
  current_price: number | null;
  pricing_mode: 'per_piece' | 'per_kg';
  price_includes_gst: boolean;
  gst_rate: number | null;
  price_includes_transport: boolean;
  transport_cost: number | null;
  loading_cost: number | null;
  unloading_cost: number | null;
  is_available: boolean;
  min_order_qty: number | null;
  unit: string | null;
  lead_time_days: number | null;
  last_price_update: string | null;
  price_source: PriceSource | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface PriceHistory {
  id: string;
  vendor_id: string;
  material_id: string;
  brand_id: string | null;
  price: number;
  price_includes_gst: boolean;
  gst_rate: number | null;
  transport_cost: number | null;
  loading_cost: number | null;
  unloading_cost: number | null;
  total_landed_cost: number | null;
  recorded_date: string;
  source: PriceSource;
  source_reference: string | null;
  quantity: number | null;
  unit: string | null;
  recorded_by: string | null;
  notes: string | null;
  created_at: string;
  // Bill provenance — populated by AI ingest, AddHistoricalPurchaseDialog,
  // and manual vendor-rate entry on the catalog (when a bill is attached).
  bill_url: string | null;
  bill_number: string | null;
  bill_date: string | null;
}

// ============================================
// PRICE ALERTS
// ============================================

export type PriceAlertType = "price_drop" | "price_increase" | "threshold_below" | "threshold_above";

export interface PriceAlert {
  id: string;
  material_id: string;
  brand_id: string | null;
  alert_type: PriceAlertType;
  threshold_value: number | null; // For threshold_below/threshold_above
  threshold_percent: number | null; // For price_drop/price_increase
  is_active: boolean;
  last_triggered_at: string | null;
  trigger_count: number;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface PriceAlertWithDetails extends PriceAlert {
  material?: Material;
  brand?: MaterialBrand | null;
  created_by_user?: { name: string } | null;
}

export interface PriceAlertTriggered {
  id: string;
  alert_id: string;
  triggered_at: string;
  old_price: number;
  new_price: number;
  change_percent: number;
  vendor_id: string | null;
  source_reference: string | null;
  acknowledged: boolean;
  acknowledged_by: string | null;
  acknowledged_at: string | null;
}

export interface PriceAlertTriggeredWithDetails extends PriceAlertTriggered {
  alert?: PriceAlert;
  vendor?: Vendor;
}

// ============================================
// DELIVERY VERIFICATION ENHANCEMENTS
// ============================================

export interface DeliveryDiscrepancy {
  item_id: string;
  expected_qty: number;
  received_qty: number;
  issue: "damaged" | "missing" | "wrong_spec" | "short";
  notes?: string;
}

export interface MaterialCategory {
  id: string;
  name: string;
  code: string | null;
  description: string | null;
  parent_id: string | null;
  display_order: number;
  icon: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Material {
  id: string;
  name: string;
  code: string | null;
  local_name: string | null;
  category_id: string | null;
  parent_id: string | null; // For material variants
  description: string | null;
  unit: MaterialUnit;
  secondary_unit: MaterialUnit | null;
  conversion_factor: number | null;
  hsn_code: string | null;
  gst_rate: number | null;
  specifications: Record<string, unknown> | null;
  weight_per_unit: number | null; // Weight per unit piece (e.g., 0.395 kg for 8mm TMT)
  weight_unit: string | null; // Unit for weight measurement (kg, g, ton)
  length_per_piece: number | null; // Standard length per piece (e.g., 12m for TMT bars)
  length_unit: string | null; // Unit for length measurement (m, ft, mm)
  rods_per_bundle: number | null; // Number of rods per bundle (e.g., 10 for 8mm TMT)
  min_order_qty: number | null;
  reorder_level: number | null;
  image_url: string | null;
  /**
   * When true, this material is sold ONLY in fixed standard cans/containers
   * (see MaterialPack). Requests and POs are constrained to whole cans, while
   * stock and usage remain free-form in the base `unit`.
   */
  sold_in_packs: boolean;
  /**
   * Parent materials only. When true, a vendor quote must name the brand it
   * prices. Declared per-material rather than per-category because one category
   * holds both kinds: within Wood & Timber, Teak's price turns on brand while
   * sand's does not. Seeded from the category — see
   * `defaultsForCategoryCode` in @/lib/material-price-scoping-defaults.
   */
  price_varies_by_brand: boolean;
  /**
   * Parent materials only. When true, a vendor quote must be bound to a variant
   * (vendor_inventory.material_id points at the variant row, not the parent).
   */
  price_varies_by_variant: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  created_by: string | null;
  is_draft?: boolean;
}

export interface MaterialBrand {
  id: string;
  material_id: string;
  brand_name: string;
  variant_name: string | null; // Brand sub-variant (e.g., "DSP" for Dalmia DSP, "Grade" for Ramco Grade)
  is_preferred: boolean;
  quality_rating: number | null;
  notes: string | null;
  image_url: string | null;
  is_active: boolean;
  created_at: string;
}

export interface MaterialBrandVariantLink {
  id: string;
  brand_id: string;
  variant_id: string;
  is_active: boolean;
  image_url: string | null;
  created_at: string;
}

/**
 * A standard can/container size for a material that is `sold_in_packs`.
 * E.g. a "5 L can" of Dr. Fixit 301: contents_qty = 5 (in the material's base
 * unit), price = 1620 (per can). Requests/POs pick a pack + integer count;
 * the base-unit quantity stored downstream is always contents_qty × count.
 */
export interface MaterialPack {
  id: string;
  material_id: string;
  label: string; // e.g. "5 L can"
  contents_qty: number; // amount inside, in the material's base unit (e.g. 5 litres)
  price: number | null; // per-can price (e.g. 1620)
  coverage: string | null; // free-form coverage claim for this pack size, e.g. "30-35 sqft/bag"
  price_includes_gst: boolean | null;
  gst_rate: number | null;
  is_active: boolean;
  display_order: number;
  created_at: string;
  updated_at: string;
}

export interface BrandWithVariantLinks extends MaterialBrand {
  material_brand_variant_links: MaterialBrandVariantLink[];
}

// Helper type for grouped brand display with variants
export interface BrandWithVariants {
  id?: string;
  brand_name: string;
  is_preferred: boolean;
  variants: Array<{
    id: string;
    variant_name: string | null;
    quality_rating: number | null;
    notes: string | null;
    image_url: string | null;
    is_active: boolean;
  }>;
}

export interface VendorMaterialCategory {
  id: string;
  vendor_id: string;
  category_id: string;
  is_primary: boolean;
  created_at: string;
}

export interface MaterialVendor {
  id: string;
  material_id: string;
  vendor_id: string;
  brand_id: string | null;
  unit_price: number;
  min_order_qty: number | null;
  lead_time_days: number | null;
  is_preferred: boolean;
  notes: string | null;
  is_active: boolean;
  last_price_update: string | null;
  created_at: string;
  updated_at: string;
}

export interface VendorPriceHistory {
  id: string;
  material_vendor_id: string;
  old_price: number;
  new_price: number;
  effective_date: string;
  reason: string | null;
  recorded_by: string | null;
  created_at: string;
}

export interface StockLocation {
  id: string;
  site_id: string;
  name: string;
  code: string | null;
  description: string | null;
  location_type: string;
  is_default: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface StockInventory {
  id: string;
  site_id: string;
  location_id: string | null;
  material_id: string;
  brand_id: string | null;
  current_qty: number;
  reserved_qty: number;
  available_qty: number; // computed
  avg_unit_cost: number | null;
  last_received_date: string | null;
  last_issued_date: string | null;
  reorder_level: number | null;
  reorder_qty: number | null;
  created_at: string;
  updated_at: string;
}

export interface StockTransaction {
  id: string;
  site_id: string;
  inventory_id: string;
  transaction_type: StockTransactionType;
  transaction_date: string;
  quantity: number;
  unit_cost: number | null;
  total_cost: number | null;
  reference_type: string | null;
  reference_id: string | null;
  section_id: string | null;
  notes: string | null;
  created_at: string;
  created_by: string | null;
}

export interface StockTransfer {
  id: string;
  transfer_number: string | null;
  from_site_id: string;
  to_site_id: string;
  from_location_id: string | null;
  to_location_id: string | null;
  transfer_date: string;
  status: "pending" | "in_transit" | "received" | "cancelled";
  notes: string | null;
  initiated_by: string | null;
  initiated_at: string | null;
  approved_by: string | null;
  approved_at: string | null;
  received_by: string | null;
  received_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface StockTransferItem {
  id: string;
  transfer_id: string;
  material_id: string;
  brand_id: string | null;
  quantity_sent: number;
  quantity_received: number | null;
  unit_cost: number | null;
  notes: string | null;
  created_at: string;
}

export interface PurchaseOrder {
  id: string;
  po_number: string;
  site_id: string;
  vendor_id: string;
  status: POStatus;
  order_date: string;
  expected_delivery_date: string | null;
  delivery_address: string | null;
  delivery_location_id: string | null;
  subtotal: number | null;
  tax_amount: number | null;
  discount_amount: number | null;
  transport_cost: number | null;
  other_charges: number | null;
  total_amount: number | null;
  payment_terms: string | null;
  payment_timing: "advance" | "on_delivery";
  advance_paid: number | null;
  quotation_url: string | null;
  po_document_url: string | null;
  notes: string | null;
  internal_notes: string | null;
  approved_by: string | null;
  approved_at: string | null;
  cancelled_by: string | null;
  cancelled_at: string | null;
  cancellation_reason: string | null;
  created_at: string;
  updated_at: string;
  created_by: string | null;
  // Bill verification fields
  vendor_bill_url: string | null;
  bill_verified: boolean;
  bill_verified_by: string | null;
  bill_verified_at: string | null;
  bill_verification_notes: string | null;
  // Source material request (if converted from a request)
  source_request_id: string | null;
  // Group stock PO: links to a site_group for cross-site visibility
  site_group_id: string | null;
}

export interface PurchaseOrderItem {
  id: string;
  po_id: string;
  material_id: string;
  brand_id: string | null;
  description: string | null;
  quantity: number;
  unit_price: number;
  tax_rate: number | null;
  tax_amount: number | null;
  discount_percent: number | null;
  discount_amount: number | null;
  total_amount: number;
  received_qty: number;
  pending_qty: number; // computed
  notes: string | null;
  created_at: string;
  // Pricing mode and weight tracking
  pricing_mode: 'per_piece' | 'per_kg';
  calculated_weight: number | null;
  actual_weight: number | null;
  actual_weight_per_piece: number | null; // Derived: actual_weight / quantity for brand weight learning
  /**
   * Pack-only materials: the can size + count ordered. quantity stays the
   * base-unit total (contents × pack_count) and unit_price stays per base unit,
   * so all existing money/stock math is unchanged. Null for ordinary materials.
   */
  pack_id: string | null;
  pack_count: number | null;
  /**
   * Area materials (sqft/sqm): the slabs ACTUALLY bought, which routinely differ
   * from what the request asked for — vendor stock is never the exact size, so
   * bigger slabs get cut to fit. quantity is the derived sq.ft the vendor is paid
   * on; the gap vs the request's lines is offcut. Empty for other materials.
   */
  granite_lines: GraniteLine[];
}

export interface Delivery {
  id: string;
  grn_number: string;
  po_id: string | null;
  site_id: string;
  vendor_id: string;
  location_id: string | null;
  delivery_date: string;
  delivery_status: DeliveryStatus;
  challan_number: string | null;
  challan_date: string | null;
  challan_url: string | null;
  vehicle_number: string | null;
  driver_name: string | null;
  driver_phone: string | null;
  received_by: string | null;
  verified: boolean;
  verified_by: string | null;
  verified_at: string | null;
  inspection_notes: string | null;
  invoice_number: string | null;
  invoice_date: string | null;
  invoice_amount: number | null;
  invoice_url: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  created_by: string | null;
  // Verification enhancement fields
  verification_status: DeliveryVerificationStatus;
  verification_photos: string[] | null;
  verification_notes: string | null;
  discrepancies: DeliveryDiscrepancy[] | null;
  engineer_verified_by: string | null;
  engineer_verified_at: string | null;
  requires_verification: boolean;
  // Delivery recording tracking fields
  delivery_photos: string[] | null;
  recorded_by: string | null;
  recorded_at: string | null;
  // Yellow-bill capture (weight-based / TMT): gross bill total + GST treatment
  bill_total: number | null;
  bill_includes_gst: boolean | null;
  bill_gst_rate: number | null;
}

export interface DeliveryItem {
  id: string;
  delivery_id: string;
  po_item_id: string | null;
  material_id: string;
  brand_id: string | null;
  ordered_qty: number | null;
  received_qty: number;
  accepted_qty: number | null;
  rejected_qty: number | null;
  rejection_reason: string | null;
  unit_price: number | null;
  batch_number: string | null;
  expiry_date: string | null;
  notes: string | null;
  created_at: string;
  // Weight-based (TMT) delivery actuals — from the yellow bill, this installment
  pricing_mode: 'per_piece' | 'per_kg';
  actual_weight: number | null;
  line_amount: number | null;
}

export interface PurchasePayment {
  id: string;
  vendor_id: string;
  site_id: string | null;
  payment_date: string;
  amount: number;
  payment_mode: "cash" | "upi" | "bank_transfer" | "cheque" | "card";
  reference_number: string | null;
  bank_name: string | null;
  receipt_url: string | null;
  notes: string | null;
  is_advance: boolean;
  created_at: string;
  created_by: string | null;
}

export interface DailyMaterialUsage {
  id: string;
  site_id: string;
  section_id: string | null;
  usage_date: string;
  usage_date_end?: string | null;
  material_id: string;
  brand_id: string | null;
  quantity: number;
  unit_cost: number | null;
  total_cost: number | null;
  work_description: string | null;
  work_area: string | null;
  used_by: string | null;
  is_verified: boolean;
  verified_by: string | null;
  verified_at: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  created_by: string | null;
  usage_group_id?: string | null;
}

export interface MaterialRequest {
  id: string;
  request_number: string;
  site_id: string;
  section_id: string | null;
  requested_by: string;
  request_date: string;
  required_by_date: string | null;
  priority: RequestPriority;
  status: MaterialRequestStatus;
  notes: string | null;
  purchase_type: 'own_site' | 'group_stock';
  delivery_type: 'one_time' | 'bulk';
  /** Cluster this group_stock request belongs to (null for own_site). */
  site_group_id: string | null;
  /** For group_stock requests: the payer site (whose money funds the buy).
   *  The request's site_id stays the originating/debtor site. */
  payment_source_site_id: string | null;
  approved_by: string | null;
  approved_at: string | null;
  rejection_reason: string | null;
  converted_to_po_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface MaterialRequestItem {
  id: string;
  request_id: string;
  material_id: string;
  brand_id: string | null;
  requested_qty: number;
  approved_qty: number | null;
  fulfilled_qty: number;
  estimated_cost: number | null;
  notes: string | null;
  created_at: string;
  suggested_vendor_id: string | null;
  suggested_unit_price: number | null;
  /**
   * Pack-only materials: the chosen can size and how many cans. requested_qty
   * is always the base-unit total (pack.contents_qty × pack_count). Null for
   * ordinary materials.
   */
  pack_id: string | null;
  pack_count: number | null;
  /**
   * Area materials (sqft/sqm): the finished pieces the site asked for.
   * requested_qty is the derived sq.ft (graniteSqft), never stored twice, and
   * notes is the flattened graniteSizeNote summary. Empty for other materials.
   */
  granite_lines: GraniteLine[];
}

// ============================================
// EXTENDED TYPES WITH RELATIONSHIPS
// ============================================

export interface VendorWithCategories extends Vendor {
  categories?: MaterialCategory[];
}

export interface MaterialCategoryWithChildren extends MaterialCategory {
  children?: MaterialCategory[];
}

export interface MaterialWithDetails extends Material {
  category?: MaterialCategory | null;
  brands?: MaterialBrand[];
  parent_material?: { id: string; name: string; code: string | null } | null;
  variants?: MaterialWithDetails[];
  variant_count?: number;
  /** Number of shared visual designs (e.g. tile patterns) on this material. */
  design_count?: number;
  /** Standard can/container sizes when this material is `sold_in_packs`. */
  packs?: MaterialPack[];
}

/**
 * Search option for Material autocomplete with smart auto-fill
 * Supports searching by material name, variant name, or brand name
 */
export interface MaterialSearchOption {
  /** Unique ID for the option (material_id, variant_id, or brand_id) */
  id: string;
  /** Type determines what gets auto-filled on selection */
  type: "material" | "variant" | "brand";
  /** Display name shown in the dropdown */
  displayName: string;
  /** All searchable terms (name, code, local_name, brand names) */
  searchTerms: string[];
  /** The parent/standalone material to auto-fill */
  material: MaterialWithDetails;
  /** The variant to auto-fill (only for type='variant' or brand on variant) */
  variant: MaterialWithDetails | null;
  /** The brand to auto-fill (only for type='brand') */
  brand: MaterialBrand | null;
  /** Context label shown below the name (e.g., "Brand of Cement") */
  contextLabel: string;
  /** Unit of the material */
  unit: string;
  /** Number of brands available */
  brandCount: number;
  /** Number of variants available (only for parent materials) */
  variantCount: number;
}

export interface MaterialVendorWithDetails extends MaterialVendor {
  vendor?: Vendor;
  material?: Material;
  brand?: MaterialBrand | null;
}

export interface StockInventoryWithDetails extends StockInventory {
  material?: Material;
  brand?: MaterialBrand | null;
  location?: StockLocation | null;
  site?: { name: string };
}

export interface StockTransactionWithDetails extends StockTransaction {
  inventory?: StockInventory;
  material?: Material;
  section?: { name: string } | null;
}

export interface PurchaseOrderWithDetails extends PurchaseOrder {
  vendor?: Vendor;
  site?: { name: string };
  items?: PurchaseOrderItemWithMaterial[];
  deliveries?: Delivery[];
  // Source material request (if created from a request)
  source_request?: SourceRequestInfo | null;
}

export interface PurchaseOrderItemWithMaterial extends PurchaseOrderItem {
  material?: Material;
  brand?: MaterialBrand | null;
}

export interface DeliveryWithDetails extends Delivery {
  vendor?: Vendor;
  site?: { name: string };
  po?: PurchaseOrder | null;
  items?: DeliveryItemWithMaterial[];
}

export interface DeliveryItemWithMaterial extends DeliveryItem {
  material?: Material;
  brand?: MaterialBrand | null;
}

export interface MaterialRequestWithDetails extends MaterialRequest {
  site?: { name: string };
  section?: { name: string } | null;
  requested_by_user?: { name: string; email: string };
  approved_by_user?: { name: string } | null;
  items?: MaterialRequestItemWithMaterial[];
  // Linked purchase orders (from source_request_id on POs)
  linked_purchase_orders?: LinkedPurchaseOrderSummary[];
}

export interface MaterialRequestItemWithMaterial extends MaterialRequestItem {
  material?: Material;
  brand?: MaterialBrand | null;
}

// ============================================
// REQUEST-TO-PO LINKING TYPES
// ============================================

/**
 * Junction record linking PO items to Request items
 * Tracks which portion of a request item is allocated to which PO item
 */
export interface PurchaseOrderRequestItem {
  id: string;
  po_item_id: string;
  request_item_id: string;
  quantity_allocated: number;
  created_at: string;
}

/**
 * Linked PO summary for display in Request Details
 */
export interface LinkedPurchaseOrderSummary {
  id: string;
  po_number: string;
  status: POStatus;
  vendor_name: string;
  total_amount: number | null;
  order_date: string;
  item_count: number;
}

/**
 * PO summary for Material Requests table - shows at-a-glance PO linkage info
 */
export interface RequestPOSummary {
  requestId: string;
  linkedPOs: {
    id: string;
    po_number: string;
    status: POStatus;
    vendor_name: string;
    total_amount: number | null;
  }[];
  totalLinkedPOs: number;
  hasRemainingItems: boolean;
  remainingItemCount: number;
  totalApprovedQty: number;
  totalOrderedQty: number;
}

/**
 * Source request info for display in PO Details
 */
export interface SourceRequestInfo {
  id: string;
  request_number: string;
  status: MaterialRequestStatus;
  priority: RequestPriority;
  required_by_date: string | null;
  requested_by_user?: { name: string } | null;
}

/**
 * View model for items in the Convert to PO dialog
 * Includes calculated remaining quantities
 */
export interface RequestItemForConversion {
  id: string;
  material_id: string;
  material_name: string;
  material_code: string | null;
  unit: string;
  brand_id: string | null;
  brand_name: string | null;
  requested_qty: number;
  approved_qty: number;
  already_ordered_qty: number;
  remaining_qty: number;
  estimated_cost: number | null;
  // Form state
  selected: boolean;
  quantity_to_order: number;
  unit_price: number;
  tax_rate: number;
  // Enhanced fields for office staff to select variant/brand
  // These allow office to decide on specific variant and brand when supervisors request parent material
  has_variants?: boolean;
  variants?: Array<{ id: string; name: string }>;
  selected_variant_id?: string | null;
  selected_variant_name?: string | null;
  selected_brand_id?: string | null;
  selected_brand_name?: string | null;
  // Weight-based pricing fields (for TMT steel and other weight-based materials)
  weight_per_unit?: number | null;
  weight_unit?: string | null;
  length_per_piece?: number | null;
  length_unit?: string | null;
  standard_piece_weight?: number | null;
  // Pricing mode form state
  pricing_mode: "per_piece" | "per_kg";
  calculated_weight?: number | null;
  actual_weight?: number | null;
  // Suggestions carried over from the request (e.g. the cost calculator's vendor + price pick)
  suggested_vendor_id?: string | null;
  suggested_vendor_name?: string | null;
  suggested_unit_price?: number | null;
  // Pack-only materials: carried from the request so the PO line stays in whole cans.
  pack_id?: string | null;
  pack_count?: number | null;
  /**
   * The request item's note. For area materials this is the flattened slab
   * summary the site asked for — the read-only reference shown at PO time, and
   * the only record of sizes for rows created before granite_lines existed.
   */
  notes?: string | null;
  /** Area materials: the finished pieces the site asked for. Never edited here. */
  granite_lines?: GraniteLine[];
  /**
   * Form state — the slabs ACTUALLY being bought. Seeded as a deep copy of
   * granite_lines (never an alias: sharing the array would mutate the request's
   * lines in the query cache and destroy the reference we're comparing against).
   * quantity_to_order = graniteSqft(actual_granite_lines).
   */
  actual_granite_lines?: GraniteLine[];
}

/**
 * Form data for converting a material request to purchase order
 */
export interface ConvertRequestToPOFormData {
  request_id: string;
  vendor_id: string;
  /** public.users.id of the acting user. Required to auto-approve a still-
   *  pending request during conversion (Approve + PO are one combined step). */
  approver_user_id?: string;
  items: Array<{
    request_item_id: string;
    material_id: string;
    brand_id?: string;
    quantity: number;
    unit_price: number;
    tax_rate?: number;
    pricing_mode?: "per_piece" | "per_kg";
    calculated_weight?: number | null;
    actual_weight?: number | null;
    /** Pack-only materials: carried to the PO line. quantity = contents × pack_count. */
    pack_id?: string | null;
    pack_count?: number | null;
  }>;
  expected_delivery_date?: string;
  delivery_address?: string;
  delivery_location_id?: string;
  payment_terms?: string;
  payment_timing?: "advance" | "on_delivery";
  transport_cost?: number;
  notes?: string;
}

export interface DailyMaterialUsageWithDetails extends DailyMaterialUsage {
  material?: Material;
  brand?: MaterialBrand | null;
  section?: { name: string } | null;
  created_by_user?: { name: string };
  // Added for shared stock usage tracking
  is_shared_usage?: boolean; // True when using material from another site's stock
  paid_by_site_name?: string | null; // Name of site that paid for the material
}

/** A grouped usage row that aggregates 1-N FIFO-split records from a single user action */
export interface GroupedUsageRecord {
  /** The usage_group_id (or the single record's id if ungrouped) */
  group_id: string;
  /** True if this group contains 2+ records (FIFO was split across batches) */
  is_grouped: boolean;
  /** Number of child records in this group */
  child_count: number;
  /** The first child record (used as the "representative" for metadata) */
  representative: DailyMaterialUsageWithDetails;
  /** All child records in this group */
  children: DailyMaterialUsageWithDetails[];
  /** Aggregated totals */
  total_quantity: number;
  total_cost: number;
  /** Common fields from representative (same across all children) */
  usage_date: string;
  material_id: string;
  material?: Material;
  brand?: MaterialBrand | null;
  brand_id: string | null;
  work_description: string | null;
  section?: { name: string } | null;
  section_id: string | null;
  is_shared_usage: boolean;
  paid_by_site_name: string | null;
  site_id: string;
  created_by: string | null;
  created_at: string;
}

export interface StockTransferWithDetails extends StockTransfer {
  from_site?: { name: string };
  to_site?: { name: string };
  from_location?: StockLocation | null;
  to_location?: StockLocation | null;
  items?: StockTransferItemWithMaterial[];
}

export interface StockTransferItemWithMaterial extends StockTransferItem {
  material?: Material;
  brand?: MaterialBrand | null;
}

// New extended types for vendor enhancements
export interface SiteGroupWithSites extends SiteGroup {
  sites?: Array<{ id: string; name: string }>;
}

export interface GroupStockInventoryWithDetails extends GroupStockInventory {
  material?: Material;
  brand?: MaterialBrand | null;
  site_group?: SiteGroup;
}

export interface GroupStockTransactionWithDetails extends GroupStockTransaction {
  material?: Material;
  brand?: MaterialBrand | null;
  site_group?: SiteGroup;
  usage_site?: { id: string; name: string } | null;
  payment_source_site?: { id: string; name: string } | null;
}

export interface InterSiteSettlementWithDetails extends InterSiteSettlement {
  from_site?: { id: string; name: string };
  to_site?: { id: string; name: string };
  site_group?: SiteGroup;
  items?: InterSiteSettlementItemWithDetails[];
  payments?: InterSiteSettlementPayment[];
}

export interface InterSiteSettlementItemWithDetails extends InterSiteSettlementItem {
  material?: Material;
  brand?: MaterialBrand | null;
}

export interface VendorInventoryWithDetails extends VendorInventory {
  vendor?: Vendor;
  material?: Material | null;
  brand?: MaterialBrand | null;
  total_landed_cost?: number;
}

// ============================================
// STORE CATALOG TYPES
// ============================================

export interface LowestCompetingPrice {
  price: number;
  vendorName: string;
  vendorId: string;
}

export interface StoreCatalogItem extends VendorInventoryWithDetails {
  lowestCompetingPrice?: LowestCompetingPrice | null;
  isBestPrice: boolean;
  category?: MaterialCategory | null;
}

export interface StoreCatalogFilter {
  categoryId?: string | null;
  searchQuery?: string;
  sortBy?: 'price_asc' | 'price_desc' | 'name' | 'recent';
}

export interface PriceHistoryWithDetails extends PriceHistory {
  vendor?: Vendor;
  material?: Material;
  brand?: MaterialBrand | null;
  recorded_by_user?: { name: string } | null;
}

export interface DeliveryWithVerification extends Delivery {
  vendor?: Vendor;
  site?: { name: string };
  po?: PurchaseOrder | null;
  items?: DeliveryItemWithMaterial[];
  verified_by_user?: { name: string } | null;
}

// ============================================
// FORM DATA TYPES
// ============================================

export interface VendorFormData {
  name: string;
  code?: string;
  contact_person?: string;
  phone?: string;
  alternate_phone?: string;
  whatsapp_number?: string;
  email?: string;
  address?: string;
  city?: string;
  state?: string;
  pincode?: string;
  gst_number?: string;
  pan_number?: string;
  bank_name?: string;
  bank_account_number?: string;
  bank_ifsc?: string;
  payment_terms_days?: number;
  credit_limit?: number;
  notes?: string;
  rating?: number;
  category_ids?: string[];
  // New vendor enhancement fields
  vendor_type?: VendorType;
  shop_name?: string;
  has_physical_store?: boolean;
  store_address?: string;
  store_city?: string;
  store_pincode?: string;
  latitude?: number;
  longitude?: number;
  provides_transport?: boolean;
  provides_loading?: boolean;
  provides_unloading?: boolean;
  min_order_amount?: number;
  delivery_radius_km?: number;
  specializations?: string[];
  accepts_upi?: boolean;
  accepts_cash?: boolean;
  accepts_credit?: boolean;
  credit_days?: number;
  upi_id?: string;
  qr_code_url?: string;
  shop_photo_url?: string;
  google_business_url?: string;
  // Spot-purchase flow: site engineers can quick-add draft vendors.
  // Office un-drafts via /company/vendors drafts filter (Task M-3).
  is_draft?: boolean;
}

export interface MaterialFormData {
  name: string;
  code?: string;
  local_name?: string;
  category_id?: string;
  parent_id?: string | null; // For material variants
  description?: string;
  unit: MaterialUnit;
  secondary_unit?: MaterialUnit;
  conversion_factor?: number;
  hsn_code?: string;
  gst_rate?: number;
  specifications?: Record<string, unknown>;
  weight_per_unit?: number | null;
  weight_unit?: string;
  length_per_piece?: number | null;
  length_unit?: string;
  rods_per_bundle?: number | null; // Number of rods per bundle
  min_order_qty?: number;
  reorder_level?: number;
  image_url?: string;
  /** Sold only in fixed standard cans/containers (see MaterialPack). */
  sold_in_packs?: boolean;
  /** Vendor quotes for this material must name a brand. */
  price_varies_by_brand?: boolean;
  /** Vendor quotes for this material must be bound to a variant. */
  price_varies_by_variant?: boolean;
  // Spot-purchase flow: site engineers can quick-add draft materials.
  // Office un-drafts via /company/materials drafts filter (Task M-2).
  is_draft?: boolean;
}

// Variant creation form data for inline variant table
export interface VariantFormData {
  name: string;
  code?: string;
  local_name?: string;
  // Legacy fields (for backward compatibility with TMT materials)
  weight_per_unit?: number | null;
  length_per_piece?: number | null;
  rods_per_bundle?: number | null;
  /**
   * Units for the two legacy scalars above, carried from the spec template's
   * field definition. Without them these columns keep their DB defaults ('kg' /
   * 'm') regardless of what the value actually is — a 40 ft TMT rod would read
   * back as 40 metres.
   */
  weight_unit?: string;
  length_unit?: string;
  // Dynamic specifications based on category template
  specifications?: Record<string, unknown>;
  // Image (gallery filename mapped to /Material_Photo/{file})
  image_url?: string | null;
  // Optional first-vendor quote captured in the inline Add Variant card.
  // When present, useAddVariantToMaterial chains an upsert into vendor_inventory
  // against the newly-created variant's material_id.
  initial_vendor_id?: string | null;
  initial_vendor_price?: number | null;
  initial_vendor_notes?: string | null;
  /**
   * Brand this first quote is for. Required when the parent material declares
   * `price_varies_by_brand`. Without it the chained vendor_inventory and
   * price_history rows are recorded brandless — the same unscoped price the
   * quote dialog now refuses.
   */
  initial_vendor_brand_id?: string | null;
  /**
   * Optional bill PDF/image URL backing the manually-entered vendor rate.
   * Uploaded to the `purchase-documents` storage bucket. Persisted as a
   * `price_history` row with `source='manual'` so the bill surfaces wherever
   * `bill_url` is rendered (catalog row, vendor inspect, price history tab).
   */
  initial_vendor_bill_url?: string | null;
  /**
   * Every standard pack/container size this variant is sold in — e.g. a 20kg
   * bag AND a 40kg bag, each with its own price. When present, the create hook
   * marks the variant `sold_in_packs` and writes one `material_packs` row per
   * entry. The vendor quote (`vendor_inventory.current_price`) is derived from
   * a single "representative" pack (smallest priced contents_qty) so
   * downstream money math stays per-base-unit even with multiple sizes.
   */
  packs?: ParentPackInput[];
}

// A "design" is a purely-visual pattern/colour belonging to the PARENT
// material (e.g. a tile design). Shared across all thickness variants —
// uploaded once, not priced, not tied to a thickness. Stored in the
// material_designs table.
export interface MaterialDesign {
  id: string;
  material_id: string;
  image_url: string;
  name: string | null;
  display_order: number;
  is_active: boolean;
  created_at: string;
  created_by?: string | null;
}

// Form shape for adding a design to a material (gallery uploader output).
export interface MaterialDesignFormData {
  image_url: string;
  name?: string | null;
  display_order?: number;
}

/**
 * A standard container/can size the generic PARENT material is sold in — the
 * "menu" engineers request from (e.g. a 20 L can). Distinct from a variant's
 * priced pack: the parent pack carries the SIZE (and drives the request picker
 * + catalog per-can price); the exact per-can price for a chosen brand/variant
 * is filled at PO grading from the vendor's quote. Leave `price` null so the
 * catalog card shows an estimate from the cheapest variant's landed cost.
 */
export interface ParentPackInput {
  label: string;
  contents_qty: number;
  price?: number | null;
  coverage?: string | null;
}

// Extended form data for creating a material with variants in one operation
export interface CreateMaterialWithVariantsData extends MaterialFormData {
  variants?: VariantFormData[];
  // Shared visual designs attached to the parent material (e.g. tile patterns).
  designs?: MaterialDesignFormData[];
  /**
   * Standard container/can sizes the generic PARENT is sold in. When present the
   * parent is marked `sold_in_packs` and these become `material_packs` rows on
   * the parent — the request picker and catalog card key off them.
   */
  parent_packs?: ParentPackInput[];
  /**
   * Branded-product flow: when set, a `material_brands` row is created on the
   * parent (and auto-linked to every variant). Presence of this OR a variant
   * pack also makes the hook record a dated `price_history` quote row.
   */
  brand_name?: string | null;
  /** Whether the entered per-variant prices already include GST. Default true. */
  price_includes_gst?: boolean;
  /** Date (YYYY-MM-DD) to stamp on the price_history quote rows. Default today. */
  quote_recorded_date?: string;
}

// Weight calculation result
export interface WeightCalculation {
  pieces: number;
  totalWeight: number;
  weightUnit: string;
  weightPerUnit: number;
  displayText: string; // e.g., "100 pcs = 39.5 kg"
}

export interface MaterialBrandFormData {
  material_id: string;
  brand_name: string;
  variant_name?: string | null; // Brand sub-variant (e.g., "DSP", "Regular", "Grade")
  is_preferred?: boolean;
  quality_rating?: number;
  notes?: string;
  image_url?: string | null;
}

export interface StockAdjustmentFormData {
  inventory_id: string;
  adjustment_qty: number;
  adjustment_type: "adjustment" | "wastage" | "return";
  notes?: string;
}

export interface UsageEntryFormData {
  site_id: string;
  section_id?: string;
  usage_date: string;
  material_id: string;
  brand_id?: string;
  quantity: number;
  work_description?: string;
  work_area?: string;
  notes?: string;
}

export interface MaterialRequestFormData {
  site_id: string;
  section_id?: string;
  requested_by?: string;
  request_date?: string;
  required_by_date?: string;
  priority: RequestPriority;
  status?: MaterialRequestStatus;
  notes?: string;
  purchase_type?: 'own_site' | 'group_stock';
  delivery_type?: 'one_time' | 'bulk';
  /** For group_stock requests: the payer site (whose money funds the buy).
   *  The request's site_id stays the originating/debtor site; this pre-fills
   *  the PO dialog's paying site. */
  payment_source_site_id?: string | null;
  items: MaterialRequestItemFormData[];
}

export interface MaterialRequestItemFormData {
  material_id: string;
  brand_id?: string;
  requested_qty: number;
  notes?: string;
  estimated_cost?: number;
  /** Vendor picked at request time (e.g. by the cost calculator). Pre-fills the PO approval dialog. */
  suggested_vendor_id?: string | null;
  /** Unit price (excl. GST) captured at request time. Pre-fills the PO approval dialog when vendor matches. */
  suggested_unit_price?: number | null;
  /** Pack-only materials: chosen can size + count. requested_qty = contents × count. */
  pack_id?: string | null;
  pack_count?: number | null;
  /**
   * Area materials (sqft/sqm): the finished pieces needed, entered by dimension.
   * requested_qty = graniteSqft(granite_lines) and notes = graniteSizeNote(...).
   */
  granite_lines?: GraniteLine[];
}

export interface PurchaseOrderFormData {
  site_id: string;
  vendor_id: string;
  expected_delivery_date?: string;
  delivery_address?: string;
  delivery_location_id?: string;
  payment_terms?: string;
  payment_timing?: "advance" | "on_delivery";
  transport_cost?: number;
  notes?: string;
  internal_notes?: string; // For storing group stock info as JSON
  items: PurchaseOrderItemFormData[];
  // For historical purchases - allow overriding defaults
  order_date?: string; // Override default (today's date)
  status?: string; // Override default ("draft")
  vendor_bill_url?: string; // Vendor bill/invoice URL
  // Source material request (if converted from a request)
  source_request_id?: string;
  // Whether unit prices include GST (for TMT rod bills etc.)
  price_includes_gst?: boolean;
}

export interface PurchaseOrderItemFormData {
  material_id: string;
  brand_id?: string;
  quantity: number;
  unit_price: number;
  tax_rate?: number;
  discount_percent?: number;
  notes?: string;
  // Pricing mode and weight tracking
  pricing_mode?: 'per_piece' | 'per_kg';
  calculated_weight?: number | null;
  actual_weight?: number | null;
  actual_weight_per_piece?: number | null; // Derived: actual_weight / quantity
  // Link to material request item (for POs created from requests)
  request_item_id?: string;
  // Pack-only materials: can size + count. quantity = contents × pack_count.
  pack_id?: string | null;
  pack_count?: number | null;
  /** Area materials (sqft/sqm): the slabs actually bought. quantity = graniteSqft(...). */
  granite_lines?: GraniteLine[];
  /**
   * Request-linked lines: how much of the request item this PO consumes.
   * Defaults to `quantity`. Area units may order MORE than remaining (bigger
   * slabs → offcut), but the allocation must never exceed what the request still
   * needs, or the fulfilment trigger's LEAST(received, allocated) leaves the
   * request permanently short-fulfilled.
   */
  quantity_allocated?: number;
}

export interface DeliveryFormData {
  po_id?: string;
  site_id: string;
  vendor_id: string;
  location_id?: string;
  delivery_date: string;
  challan_number?: string;
  challan_date?: string;
  vehicle_number?: string;
  driver_name?: string;
  driver_phone?: string;
  delivery_photos?: string[];
  notes?: string;
  items: DeliveryItemFormData[];
}

export interface DeliveryItemFormData {
  po_item_id?: string;
  material_id: string;
  brand_id?: string;
  ordered_qty?: number;
  received_qty: number;
  accepted_qty?: number;
  rejected_qty?: number;
  rejection_reason?: string;
  unit_price?: number;
  notes?: string;
  // Weight-based (TMT) actuals captured at delivery from the yellow bill
  pricing_mode?: 'per_piece' | 'per_kg';
  actual_weight?: number | null;
  calculated_weight?: number | null;
  line_amount?: number | null;
  tax_rate?: number | null;
}

/**
 * Combined Record & Verify Delivery form data
 * Used for the unified flow that records delivery and creates stock in one step
 */
export interface RecordAndVerifyDeliveryFormData {
  po_id?: string;
  site_id: string;
  vendor_id: string;
  location_id?: string;
  delivery_date: string;
  challan_number?: string;
  challan_date?: string;
  challan_url?: string;
  vehicle_number?: string;
  driver_name?: string;
  driver_phone?: string;
  // At least 1 required (delivery + verification), unless is_past_entry is set
  photos: string[];
  // Delivery recorded late with no photo; needs a reason and a date before today
  is_past_entry?: boolean;
  past_entry_reason?: string;
  notes?: string;
  items: DeliveryItemFormData[];
  // Inspection checklist - optional tracking of what was verified
  inspectionChecklist?: {
    qualityOk: boolean;
    quantityMatches: boolean;
    noDamage: boolean;
    specsCorrect: boolean;
  };
  // If issues are flagged, creates "disputed" status instead of "verified"
  issues?: DeliveryDiscrepancy[];
  hasIssues: boolean;
  // Yellow-bill capture for weight-based (TMT) deliveries — gross bill + GST
  bill_total?: number;
  bill_includes_gst?: boolean;
  bill_gst_rate?: number;
}

export interface StockTransferFormData {
  from_site_id: string;
  to_site_id: string;
  from_location_id?: string;
  to_location_id?: string;
  transfer_date: string;
  notes?: string;
  items: StockTransferItemFormData[];
}

export interface StockTransferItemFormData {
  material_id: string;
  brand_id?: string;
  quantity_sent: number;
  unit_cost?: number;
  notes?: string;
}

export interface SiteGroupFormData {
  name: string;
  description?: string;
}

export interface VendorInventoryFormData {
  vendor_id: string;
  material_id?: string;
  custom_material_name?: string;
  brand_id?: string;
  current_price: number;
  pricing_mode?: 'per_piece' | 'per_kg';
  price_includes_gst?: boolean;
  gst_rate?: number;
  price_includes_transport?: boolean;
  transport_cost?: number;
  loading_cost?: number;
  unloading_cost?: number;
  is_available?: boolean;
  min_order_qty?: number;
  unit?: string;
  lead_time_days?: number;
  price_source?: PriceSource;
  notes?: string;
}

export interface PriceEntryFormData {
  vendor_id: string;
  material_id: string;
  brand_id?: string;
  price: number;
  price_includes_gst?: boolean;
  gst_rate?: number;
  transport_cost?: number;
  loading_cost?: number;
  unloading_cost?: number;
  source: PriceSource;
  source_reference?: string;
  quantity?: number;
  unit?: string;
  recorded_date?: string; // ISO date "YYYY-MM-DD"; defaults to today if omitted
  notes?: string;
}

export interface DeliveryVerificationFormData {
  delivery_id: string;
  verification_photos: string[];
  verification_notes?: string;
  discrepancies?: DeliveryDiscrepancy[];
  verification_status: DeliveryVerificationStatus;
}

// Form data for historical group stock purchase entry
export interface HistoricalPurchaseFormData {
  group_id: string;
  payment_source_site_id: string;
  purchase_date: string;
  vendor_id?: string;
  vendor_name?: string;
  transport_cost?: number;
  notes?: string;
  items: Array<{
    material_id: string;
    brand_id?: string;
    quantity: number;
    unit_price: number;
  }>;
}

// Form data for weekly usage report entry
export interface WeeklyUsageReportFormData {
  group_id: string;
  week_start: string;
  week_end: string;
  entries: Array<{
    material_id: string;
    brand_id?: string;
    quantity: number;
    usage_site_id: string;
    work_description?: string;
    usage_date?: string;
  }>;
}

// Form data for generating a settlement
export interface GenerateSettlementFormData {
  site_group_id: string;
  from_site_id: string; // Creditor
  to_site_id: string; // Debtor
  year: number;
  week_number: number;
}

// Form data for recording settlement payment
export interface SettlementPaymentFormData {
  settlement_id: string;
  amount: number;
  payment_date: string;
  payment_mode: SettlementPaymentMode;
  payment_source?: string;
  reference_number?: string;
  notes?: string;
  /** For payment_mode='adjustment' offsets: the material_purchase_expenses row
   *  the debtor funded that this payment offsets against (audit + no double-use). */
  offset_expense_id?: string | null;
}

// Form data for creating/updating price alerts
export interface PriceAlertFormData {
  material_id: string;
  brand_id?: string;
  alert_type: PriceAlertType;
  threshold_value?: number;
  threshold_percent?: number;
}

// ============================================
// VIEW TYPES
// ============================================

export interface SiteStockSummary {
  site_id: string;
  site_name: string;
  material_id: string;
  material_name: string;
  material_code: string | null;
  category_name: string | null;
  unit: MaterialUnit;
  total_qty: number;
  total_reserved: number;
  total_available: number;
  avg_cost: number;
  total_value: number;
}

export interface LowStockAlert {
  id: string;
  site_id: string;
  site_name: string;
  material_id: string;
  material_name: string;
  material_code: string | null;
  unit: MaterialUnit;
  current_qty: number;
  reorder_level: number;
  shortage_qty: number;
  avg_unit_cost: number | null;
}

export interface MaterialUsageBySection {
  site_id: string;
  section_id: string | null;
  section_name: string | null;
  material_id: string;
  material_name: string;
  unit: MaterialUnit;
  total_quantity: number;
  total_cost: number;
  first_usage: string;
  last_usage: string;
  usage_count: number;
}

// ============================================
// NOTIFICATION TYPES FOR MATERIALS
// ============================================

export type MaterialNotificationType =
  | "stock_low"
  | "stock_critical"
  | "material_request_new"
  | "material_request_approved"
  | "material_request_rejected"
  | "po_created"
  | "po_pending_approval"
  | "po_approved"
  | "po_rejected"
  | "delivery_expected"
  | "delivery_arrived"
  | "delivery_discrepancy"
  | "price_update";

// ============================================
// UTILITY TYPES
// ============================================

export const MATERIAL_UNIT_LABELS: Record<MaterialUnit, string> = {
  kg: "Kilogram",
  g: "Gram",
  ton: "Ton",
  liter: "Liter",
  ml: "Milliliter",
  piece: "Piece",
  bag: "Bag",
  bundle: "Bundle",
  sqft: "Square Feet",
  sqm: "Square Meter",
  cft: "Cubic Feet",
  cum: "Cubic Meter",
  nos: "Numbers",
  rmt: "Running Meter",
  ft: "Running Feet",
  box: "Box",
  set: "Set",
};

export const PO_STATUS_LABELS: Record<POStatus, string> = {
  draft: "Draft",
  pending_approval: "Pending Approval",
  approved: "Approved",
  ordered: "Ordered",
  partial_delivered: "Partially Delivered",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

export const DELIVERY_STATUS_LABELS: Record<DeliveryStatus, string> = {
  pending: "Pending",
  in_transit: "In Transit",
  partial: "Partial",
  delivered: "Delivered",
  rejected: "Rejected",
};

export const REQUEST_STATUS_LABELS: Record<MaterialRequestStatus, string> = {
  draft: "Draft",
  pending: "Pending",
  approved: "Approved",
  rejected: "Rejected",
  ordered: "Ordered",
  partial_fulfilled: "Partially Fulfilled",
  fulfilled: "Fulfilled",
  cancelled: "Cancelled",
};

export const PRIORITY_LABELS: Record<RequestPriority, string> = {
  low: "Low",
  normal: "Normal",
  high: "High",
  urgent: "Urgent",
};

export const PRIORITY_COLORS: Record<RequestPriority, "default" | "info" | "warning" | "error"> = {
  low: "default",
  normal: "info",
  high: "warning",
  urgent: "error",
};

export const VENDOR_TYPE_LABELS: Record<VendorType, string> = {
  shop: "Shop",
  dealer: "Dealer",
  manufacturer: "Manufacturer",
  individual: "Individual",
  rental_store: "Rental Store",
};

export const VENDOR_TYPE_ICONS: Record<VendorType, string> = {
  shop: "store",
  dealer: "local_shipping",
  manufacturer: "factory",
  individual: "person",
  rental_store: "handyman",
};

export const DELIVERY_VERIFICATION_STATUS_LABELS: Record<DeliveryVerificationStatus, string> = {
  pending: "Pending Verification",
  verified: "Verified",
  disputed: "Disputed",
  rejected: "Rejected",
};

export const DELIVERY_VERIFICATION_STATUS_COLORS: Record<DeliveryVerificationStatus, "warning" | "success" | "error" | "default"> = {
  pending: "warning",
  verified: "success",
  disputed: "error",
  rejected: "error",
};

export const PAYMENT_SOURCE_LABELS: Record<PaymentSource, string> = {
  company: "Company Account",
  site_cash: "Site Cash",
  engineer_own: "Engineer's Own Money",
};

export const PRICE_SOURCE_LABELS: Record<PriceSource, string> = {
  purchase: "Purchase",
  enquiry: "Enquiry",
  quotation: "Quotation",
  manual: "Manual Entry",
  bill: "Bill",
};

export const SETTLEMENT_STATUS_LABELS: Record<InterSiteSettlementStatus, string> = {
  draft: "Draft",
  pending: "Pending",
  approved: "Approved",
  settled: "Settled",
  cancelled: "Cancelled",
};

export const SETTLEMENT_STATUS_COLORS: Record<InterSiteSettlementStatus, "default" | "warning" | "info" | "success" | "error"> = {
  draft: "default",
  pending: "warning",
  approved: "info",
  settled: "success",
  cancelled: "error",
};

export const SETTLEMENT_PAYMENT_MODE_LABELS: Record<SettlementPaymentMode, string> = {
  cash: "Cash",
  bank_transfer: "Bank Transfer",
  upi: "UPI",
  adjustment: "Adjustment",
};

export const PRICE_ALERT_TYPE_LABELS: Record<PriceAlertType, string> = {
  price_drop: "Price Drop",
  price_increase: "Price Increase",
  threshold_below: "Below Threshold",
  threshold_above: "Above Threshold",
};

export const PRICE_ALERT_TYPE_DESCRIPTIONS: Record<PriceAlertType, string> = {
  price_drop: "Alert when price drops by a percentage",
  price_increase: "Alert when price increases by a percentage",
  threshold_below: "Alert when price falls below a fixed value",
  threshold_above: "Alert when price exceeds a fixed value",
};

export const PRICE_ALERT_TYPE_COLORS: Record<PriceAlertType, "success" | "error" | "info" | "warning"> = {
  price_drop: "success",
  price_increase: "error",
  threshold_below: "info",
  threshold_above: "warning",
};

// ============================================
// MATERIAL PURCHASE EXPENSE TRACKING (PHASE 7)
// ============================================

export type MaterialPurchaseType = "own_site" | "group_stock" | "spot";

export type MaterialBatchStatus = "in_stock" | "partial_used" | "completed" | "converted" | "recorded";

export type MaterialPaymentMode = "cash" | "upi" | "bank_transfer" | "cheque" | "credit";

export interface MaterialPurchaseExpense {
  id: string;
  site_id: string;
  ref_code: string;
  purchase_type: MaterialPurchaseType;

  // Purchase details
  vendor_id: string | null;
  vendor_name: string | null;
  purchase_date: string;

  // Financial
  total_amount: number;
  transport_cost: number;

  // Payment
  payment_mode: MaterialPaymentMode | null;
  payment_reference: string | null;
  payment_screenshot_url: string | null;
  is_paid: boolean;
  paid_date: string | null;
  amount_paid: number | null; // Actual amount paid after bargaining

  // Documents
  bill_url: string | null;

  // Status
  status: MaterialBatchStatus;

  // Settlement fields (for Material Settlement flow)
  settlement_reference: string | null;
  settlement_date: string | null;
  settlement_payer_source: string | null;
  settlement_payer_name: string | null;
  // Phase 4: multi-source payer split (set when settlement_payer_source === "split")
  payer_source_split?: Array<{ source: string; name?: string; amount: number }> | null;
  // Wallet linkage — set when the settlement was paid via an engineer wallet.
  payment_channel?: "direct" | "engineer_wallet" | null;
  engineer_transaction_id?: string | null;

  // For group stock: tracks if converted to own site
  converted_from_group: boolean;
  original_batch_code: string | null;

  // Links
  purchase_order_id: string | null;
  group_stock_transaction_id: string | null;
  site_group_id: string | null;
  /** Optional subcontract this material was bought under (null = unlinked).
   *  When set on a paid row the amount counts toward the subcontract's spend. */
  subcontract_id: string | null;

  // Batch tracking fields (for group stock)
  paying_site_id: string | null;
  original_qty: number | null;
  used_qty: number | null;
  remaining_qty: number | null;
  self_used_qty: number | null;
  self_used_amount: number | null;

  // Metadata
  notes: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface MaterialPurchaseExpenseItem {
  id: string;
  purchase_expense_id: string;
  material_id: string;
  brand_id: string | null;
  quantity: number;
  unit_price: number;
  total_price: number; // computed: quantity * unit_price
  notes: string | null;
  created_at: string;
}

export interface BatchAllocation {
  site_id: string;
  site_name: string;
  quantity_used: number;
  amount: number;
  usage_percent: number;
}

export interface GroupStockBatch {
  batch_code: string;
  ref_code: string;
  purchase_date: string;
  vendor_id: string | null;
  vendor_name: string | null;
  payment_source_site_id: string | null;
  payment_source_site_name: string | null;
  total_amount: number;
  amount_paid: number | null; // Actual amount paid after bargaining
  is_paid: boolean;
  original_quantity: number;
  remaining_quantity: number;
  delivered_quantity: number;  // bags physically arrived at site so far
  in_stock_quantity: number;   // bags currently in warehouse (delivered minus used)
  status: MaterialBatchStatus;
  bill_url: string | null;
  payment_mode: MaterialPaymentMode | null;
  payment_reference: string | null;
  payment_screenshot_url: string | null;
  notes: string | null;
  items: Array<{
    material_id: string;
    material_name: string;
    material_code: string | null;
    brand_id: string | null;
    brand_name: string | null;
    quantity: number;
    unit: string;
    unit_price: number;
  }>;
  allocations: BatchAllocation[];
  // Site allocations with settlement status (from useBatchesWithUsage hook)
  site_allocations?: BatchSiteAllocation[];
  // Actual usage recorded from sites
  site_usage?: Array<{
    site_id: string;
    site_name: string;
    quantity_used: number;
    amount: number;
  }>;
  // Optional joined data
  material?: { id: string; name: string; code: string | null; unit: string };
  brand?: { id: string; brand_name: string };
  paying_site?: { id: string; name: string };
  id?: string;
  site_id?: string;
  site_group_id?: string | null;
  inventory_id?: string;
  material_id?: string;
}

// Extended types with relationships
export interface MaterialPurchaseExpenseWithDetails extends MaterialPurchaseExpense {
  site?: { id: string; name: string };
  paying_site?: { id: string; name: string } | null;
  vendor?: Vendor | null;
  site_group?: SiteGroup | null;
  purchase_order?: {
    id: string;
    po_number: string;
    vendor_bill_url?: string | null;
    bill_verified?: boolean;
    subtotal?: number | null;
    tax_amount?: number | null;
    discount_amount?: number | null;
    transport_cost?: number | null;
    other_charges?: number | null;
    total_amount?: number;
  } | null;
  items?: MaterialPurchaseExpenseItemWithDetails[];
  created_by_user?: { name: string } | null;
}

export interface MaterialPurchaseExpenseItemWithDetails extends MaterialPurchaseExpenseItem {
  material?: Material;
  brand?: MaterialBrand | null;
}

// Form data for creating/updating material purchase expenses
export interface MaterialPurchaseExpenseFormData {
  site_id: string;
  purchase_type: MaterialPurchaseType;
  site_group_id?: string; // Required for group_stock type

  // Purchase details
  vendor_id?: string;
  vendor_name?: string;
  purchase_date: string;

  // Financial
  transport_cost?: number;

  // Payment
  payment_mode?: MaterialPaymentMode;
  payment_reference?: string;
  payment_screenshot_url?: string;
  is_paid?: boolean;
  paid_date?: string;

  // Documents
  bill_url?: string;

  // For group_stock type
  payment_source_site_id?: string; // Site that paid for the materials

  // Link to purchase order (for cascade delete)
  purchase_order_id?: string;

  // Metadata
  notes?: string;

  // Items
  items: MaterialPurchaseExpenseItemFormData[];
}

export interface MaterialPurchaseExpenseItemFormData {
  material_id: string;
  brand_id?: string;
  quantity: number;
  unit_price: number;
  notes?: string;
}

// Form data for completing a group stock batch
export interface CompleteBatchFormData {
  batch_code: string;
  allocations: Array<{
    site_id: string;
    amount: number;
    usage_percent: number;
  }>;
}

// Form data for converting group to own site
export interface ConvertToOwnSiteFormData {
  batch_code: string;
  target_site_id: string;
}

// Labels
export const MATERIAL_PURCHASE_TYPE_LABELS: Record<MaterialPurchaseType, string> = {
  own_site: "Own Site Purchase",
  group_stock: "Group Stock Purchase",
  spot: "Spot Purchase",
};

export const MATERIAL_BATCH_STATUS_LABELS: Record<MaterialBatchStatus, string> = {
  recorded: "Recorded",
  in_stock: "In Stock",
  partial_used: "Partially Used",
  completed: "Completed",
  converted: "Converted",
};

export const MATERIAL_BATCH_STATUS_COLORS: Record<MaterialBatchStatus, "default" | "info" | "warning" | "success" | "error"> = {
  recorded: "default",
  in_stock: "info",
  partial_used: "warning",
  completed: "success",
  converted: "default",
};

export const MATERIAL_PAYMENT_MODE_LABELS: Record<MaterialPaymentMode, string> = {
  cash: "Cash",
  upi: "UPI",
  bank_transfer: "Bank Transfer",
  cheque: "Cheque",
  credit: "Credit",
};

// ============================================
// BATCH USAGE & SETTLEMENT TYPES
// ============================================

export type BatchUsageSettlementStatus = "pending" | "in_settlement" | "settled" | "self_use";

export interface BatchUsageRecord {
  id: string;
  batch_ref_code: string;
  site_group_id: string | null;
  usage_site_id: string;
  material_id: string;
  brand_id: string | null;
  quantity: number;
  unit: string;
  unit_cost: number;
  total_cost: number;
  usage_date: string;
  work_description: string | null;
  is_self_use: boolean;
  settlement_status: BatchUsageSettlementStatus;
  settlement_id: string | null;
  group_stock_transaction_id: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface BatchUsageRecordWithDetails extends BatchUsageRecord {
  usage_site?: { id: string; name: string };
  material?: Material;
  brand?: MaterialBrand | null;
  settlement?: InterSiteSettlement | null;
}

export interface SettlementExpenseAllocation {
  id: string;
  settlement_id: string;
  batch_ref_code: string;
  creditor_site_id: string;
  creditor_expense_id: string | null;
  creditor_original_amount: number | null;
  creditor_self_use_amount: number | null;
  debtor_site_id: string;
  debtor_expense_id: string | null;
  debtor_settled_amount: number | null;
  created_at: string;
}

export interface BatchSiteAllocation {
  site_id: string;
  site_name: string;
  quantity_used: number;
  amount: number;
  is_payer: boolean;
  settlement_status: BatchUsageSettlementStatus;
  usage_records?: Array<{
    id: string;
    quantity: number;
    total_cost: number;
    usage_date: string;
    settlement_status: string;
  }>;
}

export interface BatchSettlementSummary {
  batch_ref_code: string;
  paying_site_id: string;
  paying_site_name: string;
  total_amount: number;
  original_qty: number;
  used_qty: number;
  remaining_qty: number;
  site_allocations: BatchSiteAllocation[];
}

// Form data for recording batch usage
export interface RecordBatchUsageFormData {
  batch_ref_code: string;
  usage_site_id: string;
  material_id: string;
  brand_id?: string | null;
  quantity: number;
  usage_date: string;
  work_description?: string;
}

// Per-variant breakdown for a group batch (from get_batch_variant_summary RPC)
export interface BatchVariantSummary {
  material_id: string;
  brand_id: string | null;
  material_name: string;
  brand_name: string | null;
  unit: string;
  unit_cost: number;
  original_qty: number;
  used_qty: number;
  remaining_qty: number;
}

// Form data for initiating batch settlement
export interface InitiateBatchSettlementFormData {
  batch_ref_code: string;
  debtor_site_id: string;
  payment_mode: string;
  payment_date: string;
  payment_reference?: string;
  /** Debtor money source for the settlement (own_money, amma_money, client_money,
   *  trust_account, other_site_money, custom). Persisted on the BEXP-* row so
   *  /site/expenses can show who actually paid the inter-site settlement.
   *  Phase 4: the literal "split" sentinel signals payer_source_split is used. */
  settlement_payer_source?: string;
  /** Free-text label for `custom` / `other_site_money` payer sources. */
  settlement_payer_name?: string;
  /** Phase 4: multi-source breakdown (2-3 rows). When present, the RPC
   *  validates server-side and forces settlement_payer_source='split' /
   *  settlement_payer_name=NULL on the BEXP-* row. */
  payer_source_split?: Array<{ source: string; name?: string; amount: number }> | null;
}

// Response from process_batch_settlement function
export interface BatchSettlementResult {
  settlement_id: string;
  debtor_expense_id: string;
  settlement_code: string;
}

// Labels for batch usage settlement status
export const BATCH_USAGE_SETTLEMENT_STATUS_LABELS: Record<BatchUsageSettlementStatus, string> = {
  pending: "Pending Settlement",
  in_settlement: "Settlement Pending",
  settled: "Settled",
  self_use: "Self Use",
};

export const BATCH_USAGE_SETTLEMENT_STATUS_COLORS: Record<BatchUsageSettlementStatus, "warning" | "success" | "info" | "primary"> = {
  pending: "warning",
  in_settlement: "primary",
  settled: "success",
  self_use: "info",
};

// ============================================
// WEIGHT PREDICTION TYPES
// ============================================

/**
 * Weight prediction statistics for a vendor/material/brand combination
 * Aggregated from historical TMT weight data
 */
export interface WeightPredictionStats {
  vendorId: string;
  materialId: string;
  brandId: string | null;
  avgWeightPerPiece: number;
  sampleCount: number;
  totalPiecesSampled: number;
  weightStddev: number | null;
  minWeight: number;
  maxWeight: number;
  avgDeviationPercent: number | null;
  lastRecordedDate: string;
}

/**
 * Result of weight prediction calculation
 */
export interface PredictedWeight {
  /** Source of the prediction: 'historical' uses past data, 'standard' uses material specs */
  source: 'historical' | 'standard';
  /** Weight per piece in kg */
  weightPerPiece: number;
  /** Total weight in kg */
  totalWeight: number;
  /** Confidence level based on sample count and variance */
  confidenceLevel: 'high' | 'medium' | 'low' | 'none';
  /** Number of historical samples used for prediction */
  sampleCount: number;
  /** Deviation from standard weight as percentage (null if no standard) */
  deviationFromStandard: number | null;
  /** Human-readable display text */
  displayText: string;
}

export type WeightConfidenceLevel = 'high' | 'medium' | 'low' | 'none';

export const WEIGHT_CONFIDENCE_LABELS: Record<WeightConfidenceLevel, string> = {
  high: 'High Confidence',
  medium: 'Medium Confidence',
  low: 'Low Confidence',
  none: 'Standard Weight',
};

export const WEIGHT_CONFIDENCE_COLORS: Record<WeightConfidenceLevel, 'success' | 'info' | 'warning' | 'default'> = {
  high: 'success',
  medium: 'info',
  low: 'warning',
  none: 'default',
};

// ============================================
// BILL VERIFICATION TYPES
// ============================================

/**
 * Bill verification status for a purchase order
 */
export interface BillVerificationStatus {
  hasVendorBill: boolean;
  isVerified: boolean;
  verifiedBy: string | null;
  verifiedAt: string | null;
  verificationNotes: string | null;
}

/**
 * Form data for verifying a bill
 */
export interface BillVerificationFormData {
  poId: string;
  notes?: string;
}

/**
 * TMT weight history record from database
 */
export interface TmtWeightHistory {
  id: string;
  vendor_id: string;
  material_id: string;
  brand_id: string | null;
  actual_weight_per_piece: number;
  standard_weight_per_piece: number | null;
  deviation_percent: number | null;
  source_po_id: string | null;
  source_po_item_id: string | null;
  quantity_in_sample: number;
  total_weight: number;
  recorded_date: string;
  created_at: string;
}

// ---------- Spot Purchase ----------

export type PurchaseType = "own_site" | "group_stock" | "spot";

export interface SpotPurchaseAllocation {
  id: string;
  batch_id: string;
  site_id: string;
  percentage: number;
  is_final: boolean;
  finalized_at: string | null;
  finalized_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface SpotPurchaseItemInput {
  material_id?: string;
  new_material?: { name: string; category_id?: string; unit: string };
  qty: number;
  rate: number;
}

export interface SpotPurchaseVendorInput {
  id?: string;
  name?: string;
}

export interface SpotPurchasePayload {
  site_id: string;
  allocation_mode: "own_site" | "group";
  total_amount: number;
  payment_mode: "cash" | "upi" | "bank_transfer" | "cheque" | "credit";
  vendor: SpotPurchaseVendorInput;
  items: SpotPurchaseItemInput[];
  bill_url?: string | null;
  payment_screenshot_url?: string | null;
  provisional_split?: Array<{ site_id: string; percentage: number }>;
  notes?: string;
  purchase_date?: string;
  /**
   * How the purchase is paid. `engineer_wallet` (default) debits the site
   * engineer's wallet. `direct` is for admin/office — no wallet; the payer
   * source below records whose money was used.
   */
  payment_channel?: "engineer_wallet" | "direct";
  /** Direct payments only: which money paid for it (e.g. own_money, client_money). */
  payer_source?: string | null;
  /** Direct payments only: free-text name for custom/other-site sources. */
  payer_name?: string | null;
}

export interface SpotPurchaseResult {
  batch_id: string;
  ref_code: string;
  vendor_id: string;
  /** Null for direct (non-wallet) admin/office payments. */
  engineer_transaction_id: string | null;
}

