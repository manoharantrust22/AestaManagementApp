-- copy_day_attendance with overwrite must not empty the target day when the source day
-- has nothing to copy: it reports an error and leaves the target exactly as it was.
--
-- Needs a LOCAL database with the app schema. Everything is rolled back.
--   docker exec -i supabase_db_AestaManagementApp psql -U postgres -d postgres -v ON_ERROR_STOP=1 -At \
--     < supabase/tests/copy_day_attendance_empty_source.test.sql
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET LOCAL search_path TO public, extensions;
SELECT plan(9);

-- Fixtures ------------------------------------------------------------------
INSERT INTO companies (id, name, code) VALUES ('c0000000-0000-4000-8000-000000000001', 'copy-day test co', 'COPYDAYTEST');
INSERT INTO sites (id, company_id, name)
VALUES ('c0000000-0000-4000-8000-000000000002', 'c0000000-0000-4000-8000-000000000001', 'copy-day test site');
INSERT INTO labor_categories (id, company_id, name)
VALUES ('c0000000-0000-4000-8000-000000000003', 'c0000000-0000-4000-8000-000000000001', 'copy-day test trade');
INSERT INTO labor_roles (id, company_id, category_id, name)
VALUES ('c0000000-0000-4000-8000-000000000004', 'c0000000-0000-4000-8000-000000000001',
        'c0000000-0000-4000-8000-000000000003', 'copy-day test role');
INSERT INTO laborers (id, company_id, category_id, role_id, name)
SELECT ('c0000000-0000-4000-8000-00000000000' || n)::uuid, 'c0000000-0000-4000-8000-000000000001',
       'c0000000-0000-4000-8000-000000000003', 'c0000000-0000-4000-8000-000000000004', 'copy-day laborer ' || n
FROM generate_series(5, 6) n;
INSERT INTO subcontracts (id, site_id, title, contract_type, total_value)
VALUES ('c0000000-0000-4000-8000-000000000007', 'c0000000-0000-4000-8000-000000000002', 'copy-day trade contract', 'mesthri', 10000);

-- 2031-03-01 has no attendance at all. 2031-03-02 has one worker, outside the trade contract.
-- 2031-03-10 and 03-11 are targets that already hold a named worker, a market group,
-- a work summary, a labour expense and its link.
INSERT INTO daily_attendance (site_id, laborer_id, date, work_days, daily_rate_applied, daily_earnings, subcontract_id)
VALUES
  ('c0000000-0000-4000-8000-000000000002', 'c0000000-0000-4000-8000-000000000005', '2031-03-02', 1, 800, 800, NULL),
  ('c0000000-0000-4000-8000-000000000002', 'c0000000-0000-4000-8000-000000000006', '2031-03-10', 1, 650, 650, NULL),
  ('c0000000-0000-4000-8000-000000000002', 'c0000000-0000-4000-8000-000000000006', '2031-03-11', 1, 650, 650, 'c0000000-0000-4000-8000-000000000007');
INSERT INTO market_laborer_attendance (site_id, date, role_id, count, work_days, rate_per_person, total_cost, entered_by)
SELECT 'c0000000-0000-4000-8000-000000000002', d, 'c0000000-0000-4000-8000-000000000004', 2, 1, 500, 1000, 'test'
FROM unnest(ARRAY['2031-03-10', '2031-03-11']::date[]) d;
INSERT INTO daily_work_summary (site_id, date, subcontract_id, total_laborer_count, total_salary, entered_by, work_description)
VALUES
  ('c0000000-0000-4000-8000-000000000002', '2031-03-10', NULL, 3, 1650, 'test', 'Brick work'),
  ('c0000000-0000-4000-8000-000000000002', '2031-03-11', 'c0000000-0000-4000-8000-000000000007', 3, 1650, 'test', 'Trade work');
INSERT INTO expenses (id, module, category_id, date, amount, site_id, description, payment_mode)
SELECT 'e0000000-0000-4000-8000-000000000101', 'labor', (SELECT id FROM expense_categories WHERE module = 'labor' LIMIT 1),
       '2031-03-10', 1650, 'c0000000-0000-4000-8000-000000000002', 'Daily labor - 3 laborers (Salary: ₹1,650)', 'cash';
INSERT INTO attendance_expense_sync (attendance_date, site_id, expense_id, total_laborers, total_work_days, total_amount, synced_by)
VALUES ('2031-03-10', 'c0000000-0000-4000-8000-000000000002', 'e0000000-0000-4000-8000-000000000101', 3, 3, 1650, 'test');

-- Every row the function can write for a day, as one value.
CREATE FUNCTION pg_temp.day(p_date date) RETURNS jsonb LANGUAGE sql AS $$
  SELECT jsonb_build_object(
    'named',   (SELECT jsonb_agg(to_jsonb(t) ORDER BY id) FROM public.daily_attendance t WHERE site_id = 'c0000000-0000-4000-8000-000000000002' AND date = p_date),
    'market',  (SELECT jsonb_agg(to_jsonb(t) ORDER BY id) FROM public.market_laborer_attendance t WHERE site_id = 'c0000000-0000-4000-8000-000000000002' AND date = p_date),
    'summary', (SELECT jsonb_agg(to_jsonb(t) ORDER BY id) FROM public.daily_work_summary t WHERE site_id = 'c0000000-0000-4000-8000-000000000002' AND date = p_date),
    'expense', (SELECT jsonb_agg(to_jsonb(t) ORDER BY id) FROM public.expenses t WHERE site_id = 'c0000000-0000-4000-8000-000000000002' AND date = p_date),
    'link',    (SELECT jsonb_agg(to_jsonb(t) ORDER BY id) FROM public.attendance_expense_sync t WHERE site_id = 'c0000000-0000-4000-8000-000000000002' AND attendance_date = p_date));
$$;
CREATE FUNCTION pg_temp.copy(p_from date, p_to date[], p_contract uuid DEFAULT NULL, p_trade uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE sql AS $$
  SELECT public.copy_day_attendance('c0000000-0000-4000-8000-000000000002', p_from, p_to, p_contract, p_trade, true, NULL, 'Tester') -> 'results';
$$;
CREATE TEMP TABLE before_day AS SELECT d, pg_temp.day(d) AS v FROM unnest(ARRAY['2031-03-10', '2031-03-11']::date[]) d;

-- Whole site ----------------------------------------------------------------
SELECT is(pg_temp.copy('2031-03-01', '{2031-03-10,2031-03-20}'),
  '[{"date":"2031-03-10","status":"error","message":"Source day has no laborers in this scope"},
    {"date":"2031-03-20","status":"error","message":"Source day has no laborers in this scope"}]'::jsonb,
  'empty source: every target reports the same clear error');
SELECT is(pg_temp.day('2031-03-10'), (SELECT v FROM before_day WHERE d = '2031-03-10'), 'empty source: the target day is exactly as before');
SELECT is(pg_temp.day('2031-03-20'), '{"named":null,"market":null,"summary":null,"expense":null,"link":null}'::jsonb, 'empty source: an empty target stays empty');

-- One trade: the source day has a worker, but none of this trade ------------
SELECT is(pg_temp.copy('2031-03-02', '{2031-03-11}', 'c0000000-0000-4000-8000-000000000007', 'c0000000-0000-4000-8000-000000000003'),
  '[{"date":"2031-03-11","status":"error","message":"Source day has no laborers in this scope"}]'::jsonb,
  'no worker of this trade: clear error');
SELECT is(pg_temp.day('2031-03-11'), (SELECT v FROM before_day WHERE d = '2031-03-11'), 'no worker of this trade: the target day is exactly as before');

-- A source with workers still overwrites ------------------------------------
SELECT is(pg_temp.copy('2031-03-02', '{2031-03-10}'),
  '[{"date":"2031-03-10","status":"copied","named":1,"market":0}]'::jsonb, 'normal overwrite: copied');
SELECT is((SELECT string_agg(laborer_id || ' ' || daily_earnings::int, ',') FROM daily_attendance WHERE site_id = 'c0000000-0000-4000-8000-000000000002' AND date = '2031-03-10'),
  'c0000000-0000-4000-8000-000000000005 800', 'normal overwrite: the old worker is replaced');
SELECT is((SELECT count(*)::int FROM market_laborer_attendance WHERE site_id = 'c0000000-0000-4000-8000-000000000002' AND date = '2031-03-10'), 0, 'normal overwrite: the old market group is gone');
SELECT is((SELECT amount::int FROM expenses WHERE id = 'e0000000-0000-4000-8000-000000000101'), 800, 'normal overwrite: the labour expense follows');

SELECT * FROM finish();
ROLLBACK;
