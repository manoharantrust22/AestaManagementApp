-- One worker can be paid at random in either site's WhatsApp group, so a contract
-- payment is sometimes moved to the matching contract on a sibling site. Keep the
-- site it was first recorded on, so the contract page can say where it came from
-- and which site's group holds the original screenshot.

ALTER TABLE public.subcontract_payments
  ADD COLUMN IF NOT EXISTS moved_from_site_id uuid
  CONSTRAINT subcontract_payments_moved_from_site_id_fkey
  REFERENCES public.sites(id) ON DELETE SET NULL;

COMMENT ON COLUMN public.subcontract_payments.moved_from_site_id IS
  'Site this payment was first recorded on, when it now sits on another site''s contract. NULL = never moved between sites.';

CREATE INDEX IF NOT EXISTS idx_subcontract_payments_moved_from_site
  ON public.subcontract_payments (moved_from_site_id)
  WHERE moved_from_site_id IS NOT NULL;

-- SECURITY DEFINER: the caller may not be able to read the other site's contract.
CREATE OR REPLACE FUNCTION public.track_subcontract_payment_site_move()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_old_site uuid;
  v_new_site uuid;
BEGIN
  SELECT site_id INTO v_old_site FROM subcontracts WHERE id = OLD.contract_id;
  SELECT site_id INTO v_new_site FROM subcontracts WHERE id = NEW.contract_id;

  IF v_old_site IS DISTINCT FROM v_new_site THEN
    IF OLD.moved_from_site_id IS NULL THEN
      NEW.moved_from_site_id := v_old_site;
    ELSIF OLD.moved_from_site_id = v_new_site THEN
      NEW.moved_from_site_id := NULL;  -- back on its original site
    END IF;                            -- otherwise keep the first site
  END IF;
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.track_subcontract_payment_site_move() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_track_subcontract_payment_site_move ON public.subcontract_payments;
CREATE TRIGGER trg_track_subcontract_payment_site_move
  BEFORE UPDATE OF contract_id ON public.subcontract_payments
  FOR EACH ROW
  WHEN (OLD.contract_id IS DISTINCT FROM NEW.contract_id)
  EXECUTE FUNCTION public.track_subcontract_payment_site_move();
