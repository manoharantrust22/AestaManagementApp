-- Price book ingest: bills and quotations saved as price references.
--
-- 1. price_history.purchase_document_id links each price to the bill file it
--    came from (Bill Inbox), so a bill's prices can be traced and removed.
-- 2. _ai_ingest_resolve_brand gains a variant-aware overload. Variant text
--    (tile size/design, sanitary model code, colour) lands on
--    material_brands.variant_name instead of being lost.
-- 3. ingest_purchase_atomic:
--    - price_history.source comes from the payload ('bill' | 'quotation'),
--      so quotes stay distinguishable from billed prices.
--    - writes price_includes_gst, gst_rate, notes and purchase_document_id.
--    - vendor_inventory.current_price only moves when the new price is the
--      CURRENT best for that vendor+material+brand (latest date; a bill beats
--      a quote on the same date). Before this, saving an older bill or a quote
--      after a newer bill overwrote the newer price.
--    - refuses to save the same bill document twice.
--    - items[].transport_cost (per unit) = the line's share of the bill's
--      freight, insurance and packing; stored on price_history.transport_cost
--      and carried to vendor_inventory so the landed price includes it.
-- 4. remove_bill_prices(document_id): undo for a price-only save.
--
-- Same signature for ingest_purchase_atomic; body is prod's 20260510190000
-- version (verified identical via pg_get_functiondef on 2026-12-03) plus the
-- changes above.

-- ---------------------------------------------------------------------------
-- 1. Traceability column
-- ---------------------------------------------------------------------------
ALTER TABLE public.price_history
  ADD COLUMN IF NOT EXISTS purchase_document_id uuid NULL
    REFERENCES public.purchase_documents(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_price_history_purchase_document
  ON public.price_history (purchase_document_id)
  WHERE purchase_document_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_price_history_vendor_material_brand_date
  ON public.price_history (vendor_id, material_id, brand_id, recorded_date DESC);

-- ---------------------------------------------------------------------------
-- 2. Variant-aware brand resolver (2-arg version kept for other callers)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public._ai_ingest_resolve_brand(
  p_material_id uuid,
  p_brand_name text,
  p_variant_name text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_id UUID;
  v_variant TEXT := NULLIF(TRIM(COALESCE(p_variant_name, '')), '');
BEGIN
  IF v_variant IS NULL THEN
    RETURN public._ai_ingest_resolve_brand(p_material_id, p_brand_name);
  END IF;
  IF p_brand_name IS NULL OR LENGTH(TRIM(p_brand_name)) = 0 OR p_material_id IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT id INTO v_id
  FROM material_brands
  WHERE material_id = p_material_id
    AND LOWER(TRIM(brand_name)) = LOWER(TRIM(p_brand_name))
    AND LOWER(TRIM(variant_name)) = LOWER(v_variant)
  LIMIT 1;
  IF v_id IS NOT NULL THEN RETURN v_id; END IF;

  INSERT INTO material_brands (material_id, brand_name, variant_name, is_active)
  VALUES (p_material_id, TRIM(p_brand_name), v_variant, TRUE)
  ON CONFLICT ON CONSTRAINT material_brands_unique_brand_variant DO NOTHING
  RETURNING id INTO v_id;

  IF v_id IS NULL THEN
    SELECT id INTO v_id
    FROM material_brands
    WHERE material_id = p_material_id
      AND brand_name = TRIM(p_brand_name)
      AND variant_name = v_variant
    LIMIT 1;
  END IF;
  RETURN v_id;
END;
$function$;

REVOKE ALL ON FUNCTION public._ai_ingest_resolve_brand(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public._ai_ingest_resolve_brand(uuid, text, text) TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 3a. Recompute vendor_inventory for one vendor+material+brand from history.
--     The current price is the latest recorded_date; on a tie a bill/purchase
--     beats a quote; then the newest entry. p_only_if_id: when given, update
--     only if that price_history row is the winner (used right after an
--     insert so an older bill never displaces a newer price).
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public._refresh_vendor_inventory_price(
  p_vendor_id uuid,
  p_material_id uuid,
  p_brand_id uuid,
  p_only_if_id uuid DEFAULT NULL,
  p_delete_if_empty boolean DEFAULT FALSE
)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path TO 'public'
AS $function$
DECLARE
  v_best price_history%ROWTYPE;
  v_inv_id UUID;
BEGIN
  IF p_vendor_id IS NULL OR p_material_id IS NULL THEN
    RETURN;
  END IF;

  SELECT * INTO v_best
  FROM price_history
  WHERE vendor_id = p_vendor_id
    AND material_id = p_material_id
    AND brand_id IS NOT DISTINCT FROM p_brand_id
  ORDER BY recorded_date DESC,
           (source <> 'quotation') DESC,
           created_at DESC
  LIMIT 1;

  SELECT id INTO v_inv_id
  FROM vendor_inventory
  WHERE vendor_id = p_vendor_id
    AND material_id = p_material_id
    AND brand_id IS NOT DISTINCT FROM p_brand_id
  LIMIT 1;

  IF v_best.id IS NULL THEN
    -- No history left. Drop only rows this pipeline creates.
    IF p_delete_if_empty AND v_inv_id IS NOT NULL THEN
      DELETE FROM vendor_inventory
      WHERE id = v_inv_id AND price_source IN ('bill', 'quotation');
    END IF;
    RETURN;
  END IF;

  IF p_only_if_id IS NOT NULL AND v_best.id <> p_only_if_id THEN
    -- A newer (or same-day billed) price already exists. Still create the
    -- inventory row if missing so the vendor shows up for this material.
    IF v_inv_id IS NOT NULL THEN
      RETURN;
    END IF;
  END IF;

  IF v_inv_id IS NOT NULL THEN
    UPDATE vendor_inventory
    SET current_price = v_best.price,
        price_source = CASE WHEN v_best.source IN ('purchase','enquiry','quotation','manual','bill')
                            THEN v_best.source ELSE 'bill' END,
        price_includes_gst = COALESCE(v_best.price_includes_gst, FALSE),
        gst_rate = COALESCE(v_best.gst_rate, gst_rate),
        unit = COALESCE(v_best.unit, unit),
        -- Freight / insurance / packing share from the winning bill (Morbi
        -- tile invoices); local bills carry none.
        transport_cost = v_best.transport_cost,
        price_includes_transport = FALSE,
        last_price_update = NOW(),
        updated_at = NOW()
    WHERE id = v_inv_id;
  ELSE
    INSERT INTO vendor_inventory (
      vendor_id, material_id, brand_id, current_price, unit,
      price_includes_gst, gst_rate, transport_cost, price_source, last_price_update
    )
    VALUES (
      p_vendor_id, p_material_id, p_brand_id, v_best.price, v_best.unit,
      COALESCE(v_best.price_includes_gst, FALSE), v_best.gst_rate, v_best.transport_cost,
      CASE WHEN v_best.source IN ('purchase','enquiry','quotation','manual','bill')
           THEN v_best.source ELSE 'bill' END,
      NOW()
    );
  END IF;
END;
$function$;

-- Invoker rights: vendor_inventory RLS applies exactly as it did when
-- ingest_purchase_atomic wrote the row inline.
REVOKE ALL ON FUNCTION public._refresh_vendor_inventory_price(uuid, uuid, uuid, uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public._refresh_vendor_inventory_price(uuid, uuid, uuid, uuid, boolean) TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 3b. ingest_purchase_atomic
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.ingest_purchase_atomic(p_payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  v_site_id UUID;
  v_purchase_date DATE;
  v_total_amount NUMERIC;
  v_transport_cost NUMERIC;
  v_invoice_no TEXT;
  v_bill_url TEXT;
  v_payment_mode TEXT;
  v_purchase_type TEXT;
  v_vendor_id UUID;
  v_vendor_name TEXT;
  v_purchase_id UUID;
  v_ref_code TEXT;
  v_item JSONB;
  v_item_index INT := 0;
  v_items_array JSONB;
  v_category_id UUID;
  v_parent_cat_id UUID;
  v_material_id UUID;
  v_brand_id UUID;
  v_qty NUMERIC;
  v_unit TEXT;
  v_unit_price NUMERIC;
  v_item_ids UUID[] := ARRAY[]::UUID[];
  v_new_item_id UUID;
  v_catalog_only BOOLEAN;
  v_public_user_id UUID;
  v_price_source TEXT;
  v_document_id UUID;
  v_ph_id UUID;
  v_item_notes TEXT;
  v_item_extra NUMERIC;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT id INTO v_public_user_id
  FROM public.users
  WHERE auth_id = auth.uid()
  LIMIT 1;

  v_site_id := (p_payload->>'site_id')::UUID;
  v_purchase_date := (p_payload->>'purchase_date')::DATE;
  v_total_amount := (p_payload->>'total_amount')::NUMERIC;
  v_transport_cost := COALESCE((p_payload->>'transport_cost')::NUMERIC, 0);
  v_invoice_no := NULLIF(TRIM(COALESCE(p_payload->>'invoice_no', '')), '');
  v_bill_url := NULLIF(TRIM(COALESCE(p_payload->>'bill_url', '')), '');
  v_payment_mode := NULLIF(TRIM(COALESCE(p_payload->>'payment_mode', '')), '');
  v_purchase_type := COALESCE(p_payload->>'purchase_type', 'own_site');
  v_items_array := p_payload->'items';
  v_price_source := CASE WHEN p_payload->>'price_source' = 'quotation' THEN 'quotation' ELSE 'bill' END;
  v_document_id := NULLIF(TRIM(COALESCE(p_payload->>'purchase_document_id', '')), '')::UUID;

  v_catalog_only := (v_site_id IS NULL);

  IF v_purchase_date IS NULL THEN
    RAISE EXCEPTION 'purchase_date is required';
  END IF;
  IF v_total_amount IS NULL OR v_total_amount <= 0 THEN
    RAISE EXCEPTION 'total_amount must be > 0';
  END IF;
  IF v_items_array IS NULL OR jsonb_array_length(v_items_array) = 0 THEN
    RAISE EXCEPTION 'items array must be non-empty';
  END IF;
  IF NOT v_catalog_only AND v_purchase_type NOT IN ('own_site', 'group_stock') THEN
    RAISE EXCEPTION 'purchase_type must be own_site or group_stock';
  END IF;
  IF NOT v_catalog_only AND v_price_source = 'quotation' THEN
    RAISE EXCEPTION 'A quotation cannot be saved as a site purchase';
  END IF;
  IF v_document_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM price_history WHERE purchase_document_id = v_document_id
  ) THEN
    RAISE EXCEPTION 'Prices from this bill are already saved';
  END IF;

  v_vendor_id := _ai_ingest_resolve_vendor(p_payload->'vendor');
  SELECT name INTO v_vendor_name FROM vendors WHERE id = v_vendor_id;

  IF NOT v_catalog_only THEN
    IF v_purchase_type = 'group_stock' THEN
      v_ref_code := generate_group_stock_purchase_reference(v_site_id);
    ELSE
      v_ref_code := generate_material_purchase_reference(v_site_id);
    END IF;

    -- created_by -> auth.users(id): use auth.uid()
    -- is_paid stays false (default) -- user settles via Material Settlements UI
    -- source='ai_ingest' enables the Origin filter on /site/material-expenses
    INSERT INTO material_purchase_expenses (
      site_id, ref_code, purchase_type, vendor_id, vendor_name,
      purchase_date, total_amount, transport_cost, payment_mode,
      payment_reference, bill_url, status, notes, created_by, source
    )
    VALUES (
      v_site_id, v_ref_code, v_purchase_type, v_vendor_id, v_vendor_name,
      v_purchase_date, v_total_amount, v_transport_cost, v_payment_mode,
      v_invoice_no, v_bill_url, 'recorded',
      NULLIF(TRIM(COALESCE(p_payload->>'notes', '')), ''),
      auth.uid(), 'ai_ingest'
    )
    RETURNING id INTO v_purchase_id;
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(v_items_array)
  LOOP
    v_qty := (v_item->>'quantity')::NUMERIC;
    v_unit := COALESCE(v_item->>'unit', 'piece');
    v_unit_price := (v_item->>'unit_price')::NUMERIC;
    v_item_notes := NULLIF(TRIM(COALESCE(v_item->>'notes', '')), '');
    -- Per-unit share of the bill's freight / insurance / packing (landed cost).
    v_item_extra := NULLIF(GREATEST(COALESCE((v_item->>'transport_cost')::NUMERIC, 0), 0), 0);

    IF v_qty IS NULL OR v_qty <= 0 THEN
      RAISE EXCEPTION 'Item % has invalid quantity', v_item_index;
    END IF;
    IF v_unit_price IS NULL OR v_unit_price < 0 THEN
      RAISE EXCEPTION 'Item % has invalid unit_price', v_item_index;
    END IF;

    v_parent_cat_id := NULL;
    v_category_id := NULL;
    IF v_item ? 'category' AND jsonb_typeof(v_item->'category') = 'object' THEN
      v_category_id := (v_item->'category'->>'id')::UUID;
      IF v_category_id IS NULL THEN
        IF (v_item->'category'->>'parent_name') IS NOT NULL THEN
          v_parent_cat_id := _ai_ingest_resolve_category(
            v_item->'category'->>'parent_name', NULL
          );
        END IF;
        IF (v_item->'category'->>'child_name') IS NOT NULL THEN
          v_category_id := _ai_ingest_resolve_category(
            v_item->'category'->>'child_name', v_parent_cat_id
          );
        ELSE
          v_category_id := v_parent_cat_id;
        END IF;
      END IF;
    END IF;

    v_material_id := (v_item->>'material_id')::UUID;
    IF v_material_id IS NULL THEN
      v_material_id := _ai_ingest_resolve_material(
        v_item->>'name',
        v_item->>'local_name',
        v_category_id,
        v_unit,
        v_item->>'hsn_code',
        NULLIF(v_item->>'gst_rate', '')::NUMERIC
      );
    END IF;

    v_brand_id := NULL;
    IF v_item ? 'brand' AND jsonb_typeof(v_item->'brand') = 'object' THEN
      v_brand_id := (v_item->'brand'->>'id')::UUID;
      IF v_brand_id IS NULL THEN
        v_brand_id := _ai_ingest_resolve_brand(
          v_material_id,
          v_item->'brand'->>'name',
          v_item->'brand'->>'variant_name'
        );
      END IF;
    END IF;

    IF NOT v_catalog_only THEN
      INSERT INTO material_purchase_expense_items (
        purchase_expense_id, material_id, brand_id, quantity, unit_price, notes
      )
      VALUES (
        v_purchase_id, v_material_id, v_brand_id, v_qty, v_unit_price, v_item_notes
      )
      RETURNING id INTO v_new_item_id;
      v_item_ids := array_append(v_item_ids, v_new_item_id);
    END IF;

    -- recorded_by FKs to public.users(id) -- use v_public_user_id (nullable)
    INSERT INTO price_history (
      vendor_id, material_id, brand_id, price, price_includes_gst, gst_rate,
      recorded_date, source, source_reference, quantity, unit, transport_cost, total_landed_cost,
      bill_url, bill_number, bill_date, recorded_by, notes, purchase_document_id
    )
    VALUES (
      v_vendor_id, v_material_id, v_brand_id, v_unit_price,
      COALESCE((v_item->>'price_includes_gst')::BOOLEAN, FALSE),
      NULLIF(v_item->>'gst_rate', '')::NUMERIC,
      v_purchase_date, v_price_source, v_ref_code, v_qty, v_unit, v_item_extra,
      v_qty * (v_unit_price + COALESCE(v_item_extra, 0)),
      v_bill_url, v_invoice_no, v_purchase_date, v_public_user_id,
      v_item_notes, v_document_id
    )
    RETURNING id INTO v_ph_id;

    -- Move the vendor's current price only if this entry is now the current
    -- one (latest date; bills beat quotes on the same day).
    PERFORM _refresh_vendor_inventory_price(v_vendor_id, v_material_id, v_brand_id, v_ph_id, FALSE);

    v_item_index := v_item_index + 1;
  END LOOP;

  RETURN jsonb_build_object(
    'purchase_id', v_purchase_id,
    'ref_code', v_ref_code,
    'vendor_id', v_vendor_id,
    'item_ids', to_jsonb(v_item_ids),
    'items_count', v_item_index,
    'expense_created', NOT v_catalog_only,
    'price_source', v_price_source
  );
END;
$function$;

-- Was executable by anon/PUBLIC; the body already requires auth.uid().
REVOKE ALL ON FUNCTION public.ingest_purchase_atomic(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ingest_purchase_atomic(jsonb) TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 4. Undo a price-only save
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.remove_bill_prices(p_document_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_doc purchase_documents%ROWTYPE;
  v_key RECORD;
  v_deleted INT := 0;
  v_keys JSONB := '[]'::jsonb;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_doc FROM purchase_documents WHERE id = p_document_id FOR UPDATE;
  IF v_doc.id IS NULL THEN
    RAISE EXCEPTION 'Bill not found';
  END IF;
  IF v_doc.site_id IS NOT NULL AND NOT public.can_access_site(v_doc.site_id) THEN
    RAISE EXCEPTION 'Not allowed';
  END IF;
  IF v_doc.purchase_expense_id IS NOT NULL THEN
    RAISE EXCEPTION 'This bill was saved as a site purchase. Remove it from material expenses instead.';
  END IF;

  SELECT COUNT(*) INTO v_deleted FROM price_history WHERE purchase_document_id = p_document_id;

  -- Remember which vendor+material+brand prices to recompute, then delete.
  FOR v_key IN
    SELECT DISTINCT vendor_id, material_id, brand_id
    FROM price_history
    WHERE purchase_document_id = p_document_id
  LOOP
    v_keys := v_keys || jsonb_build_object('v', v_key.vendor_id, 'm', v_key.material_id, 'b', v_key.brand_id);
  END LOOP;

  DELETE FROM price_history WHERE purchase_document_id = p_document_id;

  FOR v_key IN SELECT * FROM jsonb_array_elements(v_keys) AS e(k) LOOP
    PERFORM _refresh_vendor_inventory_price(
      (v_key.k->>'v')::uuid, (v_key.k->>'m')::uuid, NULLIF(v_key.k->>'b', '')::uuid, NULL, TRUE
    );
  END LOOP;

  UPDATE purchase_documents
  SET status = 'needs_review', confirmed_at = NULL, confirmed_by = NULL, updated_at = NOW()
  WHERE id = p_document_id;

  RETURN jsonb_build_object('document_id', p_document_id, 'prices_removed', v_deleted, 'keys_refreshed', jsonb_array_length(v_keys));
END;
$function$;

REVOKE ALL ON FUNCTION public.remove_bill_prices(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.remove_bill_prices(uuid) TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 5. Price comparison (/company/price-compare)
--    The current price per vendor + material + brand/variant (latest date; a
--    bill beats a quote on the same day, as in _refresh_vendor_inventory_price)
--    with the price before it, so the screen can rank dealers per item and
--    show how a price moved. Invoker rights: price_history RLS applies.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_price_comparison(
  p_category_id uuid DEFAULT NULL,
  p_search text DEFAULT NULL,
  p_since date DEFAULT NULL
)
RETURNS TABLE (
  price_history_id uuid,
  material_id uuid,
  material_name text,
  material_unit text,
  parent_material_id uuid,
  parent_material_name text,
  category_id uuid,
  category_name text,
  brand_id uuid,
  brand_name text,
  variant_name text,
  vendor_id uuid,
  vendor_name text,
  vendor_city text,
  vendor_state text,
  price numeric,
  unit text,
  price_includes_gst boolean,
  gst_rate numeric,
  transport_cost numeric,
  source text,
  recorded_date date,
  quantity numeric,
  notes text,
  bill_url text,
  bill_number text,
  price_count integer,
  previous_price numeric,
  previous_date date
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path TO 'public'
AS $function$
WITH RECURSIVE cats AS (
  SELECT c.id FROM material_categories c WHERE c.id = p_category_id
  UNION
  SELECT c.id FROM material_categories c JOIN cats ON c.parent_id = cats.id
),
ranked AS (
  SELECT
    ph.*,
    ROW_NUMBER() OVER w AS rn,
    COUNT(*) OVER (PARTITION BY ph.vendor_id, ph.material_id, ph.brand_id) AS n
  FROM price_history ph
  JOIN materials m ON m.id = ph.material_id
  WHERE ph.vendor_id IS NOT NULL
    AND ph.price IS NOT NULL
    AND ph.price > 0
    AND m.is_active = TRUE
    AND (p_category_id IS NULL OR m.category_id IN (SELECT id FROM cats))
    AND (p_since IS NULL OR ph.recorded_date >= p_since)
  WINDOW w AS (
    PARTITION BY ph.vendor_id, ph.material_id, ph.brand_id
    ORDER BY ph.recorded_date DESC, (ph.source <> 'quotation') DESC, ph.created_at DESC
  )
)
SELECT
  r.id,
  m.id,
  m.name,
  m.unit::text,
  pm.id,
  pm.name,
  c.id,
  c.name,
  b.id,
  b.brand_name,
  b.variant_name,
  v.id,
  v.name,
  v.city,
  v.state,
  r.price,
  COALESCE(r.unit, m.unit::text),
  COALESCE(r.price_includes_gst, FALSE),
  r.gst_rate,
  r.transport_cost,
  r.source,
  r.recorded_date,
  r.quantity,
  r.notes,
  r.bill_url,
  r.bill_number,
  r.n::int,
  prev.price,
  prev.recorded_date
FROM ranked r
JOIN materials m ON m.id = r.material_id
LEFT JOIN materials pm ON pm.id = m.parent_id
LEFT JOIN material_categories c ON c.id = m.category_id
LEFT JOIN material_brands b ON b.id = r.brand_id
JOIN vendors v ON v.id = r.vendor_id
LEFT JOIN ranked prev
  ON prev.vendor_id = r.vendor_id
 AND prev.material_id = r.material_id
 AND prev.brand_id IS NOT DISTINCT FROM r.brand_id
 AND prev.rn = 2
WHERE r.rn = 1
  AND (
    p_search IS NULL OR TRIM(p_search) = ''
    OR m.name ILIKE '%' || TRIM(p_search) || '%'
    OR pm.name ILIKE '%' || TRIM(p_search) || '%'
    OR b.brand_name ILIKE '%' || TRIM(p_search) || '%'
    OR b.variant_name ILIKE '%' || TRIM(p_search) || '%'
    OR v.name ILIKE '%' || TRIM(p_search) || '%'
  )
ORDER BY COALESCE(pm.name, m.name), m.name, b.brand_name NULLS LAST, b.variant_name NULLS LAST, r.price;
$function$;

REVOKE ALL ON FUNCTION public.get_price_comparison(uuid, text, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_price_comparison(uuid, text, date) TO authenticated, service_role;
