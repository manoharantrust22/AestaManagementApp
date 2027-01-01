-- Two faults in get_multi_site_settlement_report:
--   1. Every week was shown one week early. The series starts on a Sunday, and
--      date_trunc('week', <Sunday>) goes back to the previous Monday.
--   2. Payments of cancelled settlements were still counted as paid.
-- Patches the live definition and stops if it is not the one expected.
DO $patch$
DECLARE
  v_def text := pg_get_functiondef(
    'public.get_multi_site_settlement_report(uuid[], date, date, uuid)'::regprocedure);
  v_old_weeks text := $q$      (date_trunc('week', g)::date - INTERVAL '1 day')::date AS week_start,
      (date_trunc('week', g)::date + INTERVAL '5 days')::date AS week_end
    FROM generate_series(
           date_trunc('week', p_date_from::timestamp)::date - INTERVAL '1 day',
           p_date_to::date,$q$;
  v_new_weeks text := $q$      g::date       AS week_start,
      (g::date + 6) AS week_end
    FROM generate_series(
           (p_date_from - EXTRACT(dow FROM p_date_from)::int)::timestamp,
           p_date_to::timestamp,$q$;
  v_old_paid text := $q$     AND lp.is_under_contract = true AND lp.is_archived = false$q$;
  v_new_paid text := $q$     AND lp.is_under_contract = true AND lp.is_archived = false
     AND NOT EXISTS (
       SELECT 1 FROM public.settlement_groups cg
       WHERE cg.id = lp.settlement_group_id AND cg.is_cancelled
     )$q$;
BEGIN
  v_def := replace(v_def, E'\r\n', E'\n');
  IF position(v_old_weeks IN v_def) = 0 OR position(v_old_paid IN v_def) = 0 THEN
    RAISE EXCEPTION 'get_multi_site_settlement_report is not the expected version; nothing changed';
  END IF;
  EXECUTE replace(replace(v_def, v_old_weeks, v_new_weeks), v_old_paid, v_new_paid);
END
$patch$;
