-- A salary settlement can cover named laborers (daily_attendance) AND market
-- laborers (market_laborer_attendance) on the same day. The recompute trigger
-- only summed daily_attendance, so linking the named rows overwrote the correct
-- total with a smaller one: All Site Expenses understated every mixed day while
-- the wallet transaction kept the full amount.
--
-- Fix: total = named + market, recomputed when either side changes.

CREATE OR REPLACE FUNCTION public.recompute_settlement_group_totals(p_groups uuid[])
RETURNS void
LANGUAGE sql
SET search_path TO 'public', 'pg_temp'
AS $$
  UPDATE settlement_groups sg
  SET total_amount =
        COALESCE((SELECT SUM(d.daily_earnings)
                  FROM daily_attendance d
                  WHERE d.settlement_group_id = sg.id AND d.is_deleted = false), 0)
      + COALESCE((SELECT SUM(m.total_cost)
                  FROM market_laborer_attendance m
                  WHERE m.settlement_group_id = sg.id), 0),
      updated_at = NOW()
  WHERE sg.id = ANY(p_groups)
    AND sg.is_cancelled = false;
$$;

CREATE OR REPLACE FUNCTION public.recompute_settlement_total_after_attendance()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_groups uuid[];
BEGIN
  IF TG_OP = 'INSERT' THEN
    v_groups := ARRAY[NEW.settlement_group_id];
  ELSIF TG_OP = 'DELETE' THEN
    v_groups := ARRAY[OLD.settlement_group_id];
  ELSIF (OLD.settlement_group_id IS DISTINCT FROM NEW.settlement_group_id)
     OR (OLD.daily_earnings IS DISTINCT FROM NEW.daily_earnings)
     OR (OLD.is_deleted IS DISTINCT FROM NEW.is_deleted) THEN
    v_groups := ARRAY[OLD.settlement_group_id, NEW.settlement_group_id];
  END IF;

  v_groups := array_remove(v_groups, NULL);
  IF COALESCE(array_length(v_groups, 1), 0) > 0 THEN
    PERFORM recompute_settlement_group_totals(v_groups);
  END IF;
  RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.recompute_settlement_total_after_market_attendance()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_groups uuid[];
BEGIN
  IF TG_OP = 'INSERT' THEN
    v_groups := ARRAY[NEW.settlement_group_id];
  ELSIF TG_OP = 'DELETE' THEN
    v_groups := ARRAY[OLD.settlement_group_id];
  ELSIF (OLD.settlement_group_id IS DISTINCT FROM NEW.settlement_group_id)
     OR (OLD.total_cost IS DISTINCT FROM NEW.total_cost) THEN
    v_groups := ARRAY[OLD.settlement_group_id, NEW.settlement_group_id];
  END IF;

  v_groups := array_remove(v_groups, NULL);
  IF COALESCE(array_length(v_groups, 1), 0) > 0 THEN
    PERFORM recompute_settlement_group_totals(v_groups);
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS recompute_settlement_total_after_market_attendance_trigger
  ON public.market_laborer_attendance;
CREATE TRIGGER recompute_settlement_total_after_market_attendance_trigger
AFTER INSERT OR UPDATE OR DELETE ON public.market_laborer_attendance
FOR EACH ROW EXECUTE FUNCTION public.recompute_settlement_total_after_market_attendance();
