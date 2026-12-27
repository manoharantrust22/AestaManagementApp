-- /site/expenses (v_all_expenses): list a contract advance once, not twice.
--
-- The contract-salary branch takes every live settlement that has an under-contract
-- labor_payment, whatever its payment_type. The advance branch takes every live
-- settlement with payment_type = 'advance'. An advance that also has a contract
-- labor_payment therefore showed as both "Contract Salary" and "Advance", and was
-- added to the total twice.
--
-- Fix: the contract-salary branch leaves advances to the advance branch.
--
-- Surgical patch over the LIVE view body, same technique as 20260717140000: the live
-- body exists in no single migration file, so never rewrite it by hand.
-- RAISES unless the pattern matches exactly once.

DO $$
DECLARE
  v_def text := pg_get_viewdef('public.v_all_expenses'::regclass);
  v_old text := '(sg.contract_ref_kind IS DISTINCT FROM ''task_work''::text) AND (EXISTS (';
  v_add text := '(sg.payment_type IS DISTINCT FROM ''advance''::text) AND ';
  v_hits int;
BEGIN
  IF position(v_add || v_old IN v_def) > 0 THEN
    RETURN; -- already patched
  END IF;

  v_hits := (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old);
  IF v_hits <> 1 THEN
    RAISE EXCEPTION 'v_all_expenses contract-salary branch matched % times, expected 1 - aborting.', v_hits;
  END IF;

  EXECUTE 'CREATE OR REPLACE VIEW public.v_all_expenses AS '
    || replace(v_def, v_old, v_add || v_old);
END $$;
