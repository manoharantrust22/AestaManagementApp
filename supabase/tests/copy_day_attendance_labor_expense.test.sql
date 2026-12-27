-- copy_day_attendance must only ever write the day's AUTOMATIC labour expense
-- ("Daily labor - ..."). Salary payments share module 'labor' and the date.
--
-- Needs a LOCAL database with the app schema. Everything is rolled back.
--   docker exec -i supabase_db_AestaManagementApp psql -U postgres -d postgres -v ON_ERROR_STOP=1 -At \
--     < supabase/tests/copy_day_attendance_labor_expense.test.sql
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET LOCAL search_path TO public, extensions;
SELECT plan(24);

-- Fixtures ------------------------------------------------------------------
INSERT INTO companies (id, name, code) VALUES ('c0000000-0000-4000-8000-000000000001', 'copy-day test co', 'COPYDAYTEST');
INSERT INTO sites (id, company_id, name)
VALUES ('c0000000-0000-4000-8000-000000000002', 'c0000000-0000-4000-8000-000000000001', 'copy-day test site');
INSERT INTO labor_categories (id, company_id, name)
VALUES ('c0000000-0000-4000-8000-000000000003', 'c0000000-0000-4000-8000-000000000001', 'copy-day test cat');
INSERT INTO labor_roles (id, company_id, category_id, name)
VALUES ('c0000000-0000-4000-8000-000000000004', 'c0000000-0000-4000-8000-000000000001',
        'c0000000-0000-4000-8000-000000000003', 'copy-day test role');
INSERT INTO laborers (id, company_id, category_id, role_id, name)
VALUES ('c0000000-0000-4000-8000-000000000005', 'c0000000-0000-4000-8000-000000000001',
        'c0000000-0000-4000-8000-000000000003', 'c0000000-0000-4000-8000-000000000004', 'copy-day test laborer');

INSERT INTO daily_attendance (site_id, laborer_id, date, work_days, daily_rate_applied, daily_earnings)
VALUES
  ('c0000000-0000-4000-8000-000000000002', 'c0000000-0000-4000-8000-000000000005', '2031-02-01', 1, 800, 800),
  -- 02-03 already has unsettled attendance, so it is an overwrite
  ('c0000000-0000-4000-8000-000000000002', 'c0000000-0000-4000-8000-000000000005', '2031-02-03', 1, 500, 500);

CREATE FUNCTION pg_temp.add_expense(p_id uuid, p_date date, p_amount numeric, p_desc text,
                                    p_created timestamptz, p_deleted boolean DEFAULT false)
RETURNS void LANGUAGE sql AS $$
  INSERT INTO public.expenses (id, module, category_id, date, amount, site_id, description,
                               payment_mode, created_at, is_deleted)
  SELECT p_id, 'labor', (SELECT id FROM public.expense_categories WHERE module = 'labor' LIMIT 1),
         p_date, p_amount, 'c0000000-0000-4000-8000-000000000002', p_desc, 'upi', p_created, p_deleted;
$$;

-- 02-02: only a salary payment
SELECT pg_temp.add_expense('e0000000-0000-4000-8000-000000000021', '2031-02-02', 3500, 'Laborer salary (5 daily) - Direct by Company', '2031-02-02 08:00+00');
-- 02-03: an OLDER salary payment + the linked automatic row
SELECT pg_temp.add_expense('e0000000-0000-4000-8000-000000000031', '2031-02-03', 4100, 'Laborer salary (4 daily) - Direct by Company', '2031-02-03 08:00+00');
SELECT pg_temp.add_expense('e0000000-0000-4000-8000-000000000032', '2031-02-03', 500, 'Daily labor - 1 laborers (Salary: ₹500)', '2031-02-03 09:00+00');
INSERT INTO attendance_expense_sync (attendance_date, site_id, expense_id, total_laborers, total_work_days, total_amount, synced_by)
VALUES ('2031-02-03', 'c0000000-0000-4000-8000-000000000002', 'e0000000-0000-4000-8000-000000000032', 1, 1, 500, 'test');
-- 02-04: only a deleted automatic row
SELECT pg_temp.add_expense('e0000000-0000-4000-8000-000000000041', '2031-02-04', 650, 'Daily labor - 1 laborers (Salary: ₹650)', '2031-02-04 08:00+00', true);
-- 02-05: nothing at all
-- 02-06: an automatic row an interrupted save never linked
SELECT pg_temp.add_expense('e0000000-0000-4000-8000-000000000061', '2031-02-06', 700, 'Daily labor - 1 laborers (Salary: ₹700)', '2031-02-06 08:00+00');
-- 02-07: a link that wrongly points at a salary payment
SELECT pg_temp.add_expense('e0000000-0000-4000-8000-000000000071', '2031-02-07', 5200, 'Laborer salary (6 daily) - Direct by Company', '2031-02-07 08:00+00');
INSERT INTO attendance_expense_sync (attendance_date, site_id, expense_id, total_laborers, total_work_days, total_amount, synced_by)
VALUES ('2031-02-07', 'c0000000-0000-4000-8000-000000000002', 'e0000000-0000-4000-8000-000000000071', 1, 1, 5200, 'test');
-- 02-08: two automatic rows; the link names the NEWER one
SELECT pg_temp.add_expense('e0000000-0000-4000-8000-000000000081', '2031-02-08', 111, 'Daily labor - 1 laborers (Salary: ₹111)', '2031-02-08 08:00+00');
SELECT pg_temp.add_expense('e0000000-0000-4000-8000-000000000082', '2031-02-08', 222, 'Daily labor - 1 laborers (Salary: ₹222)', '2031-02-08 09:00+00');
INSERT INTO attendance_expense_sync (attendance_date, site_id, expense_id, total_laborers, total_work_days, total_amount, synced_by)
VALUES ('2031-02-08', 'c0000000-0000-4000-8000-000000000002', 'e0000000-0000-4000-8000-000000000082', 1, 1, 222, 'test');

CREATE TEMP TABLE before_rows AS
  SELECT * FROM expenses WHERE site_id = 'c0000000-0000-4000-8000-000000000002';
CREATE TEMP TABLE outcome AS
  SELECT copy_day_attendance(
    'c0000000-0000-4000-8000-000000000002', '2031-02-01',
    ARRAY['2031-02-02','2031-02-03','2031-02-04','2031-02-05','2031-02-06','2031-02-07','2031-02-08']::date[],
    NULL, NULL, true, NULL, 'Tester') AS r;

CREATE FUNCTION pg_temp.unchanged(p_id uuid) RETURNS boolean LANGUAGE sql AS $$
  SELECT to_jsonb(b) = to_jsonb(e) FROM before_rows b JOIN public.expenses e USING (id) WHERE b.id = p_id;
$$;
-- live automatic rows of a day, as "amount/linked?"
CREATE FUNCTION pg_temp.auto_rows(p_date date) RETURNS text LANGUAGE sql AS $$
  SELECT string_agg(e.amount::int || CASE WHEN s.id IS NULL THEN '' ELSE ' linked' END, ', ' ORDER BY e.amount)
  FROM public.expenses e
  LEFT JOIN public.attendance_expense_sync s ON s.expense_id = e.id AND s.attendance_date = e.date AND s.site_id = e.site_id
  WHERE e.site_id = 'c0000000-0000-4000-8000-000000000002' AND e.date = p_date
    AND e.module = 'labor' AND NOT e.is_deleted AND e.description LIKE 'Daily labor - %';
$$;

-- Assertions ----------------------------------------------------------------
SELECT is(x->>'status', 'copied', 'copied ' || (x->>'date')) FROM outcome, jsonb_array_elements(r->'results') x;

SELECT ok(pg_temp.unchanged('e0000000-0000-4000-8000-000000000021'), 'payment only: the salary payment is untouched');
SELECT is(pg_temp.auto_rows('2031-02-02'), '800 linked', 'payment only: a separate automatic row is added and linked');

SELECT ok(pg_temp.unchanged('e0000000-0000-4000-8000-000000000031'), 'older payment + linked row: the salary payment is untouched');
SELECT is(pg_temp.auto_rows('2031-02-03'), '800 linked', 'older payment + linked row: exactly one automatic row, new amount');
SELECT is((SELECT amount::int FROM expenses WHERE id = 'e0000000-0000-4000-8000-000000000032'), 800, 'older payment + linked row: updated in place');

SELECT ok(pg_temp.unchanged('e0000000-0000-4000-8000-000000000041'), 'deleted row: stays as it was');
SELECT is(pg_temp.auto_rows('2031-02-04'), '800 linked', 'deleted row: the cost goes to a visible row');

SELECT is(pg_temp.auto_rows('2031-02-05'), '800 linked', 'empty day: automatic row added and linked');

SELECT is(pg_temp.auto_rows('2031-02-06'), '800 linked', 'unlinked row: reused, no second copy');
SELECT is((SELECT amount::int FROM expenses WHERE id = 'e0000000-0000-4000-8000-000000000061'), 800, 'unlinked row: same row id');

SELECT ok(pg_temp.unchanged('e0000000-0000-4000-8000-000000000071'), 'wrong link: the salary payment is untouched');
SELECT is(pg_temp.auto_rows('2031-02-07'), '800 linked', 'wrong link: repointed at the automatic row');

SELECT ok(pg_temp.unchanged('e0000000-0000-4000-8000-000000000081'), 'two rows: the unlinked older one is untouched');
SELECT is(pg_temp.auto_rows('2031-02-08'), '111, 800 linked', 'two rows: the linked one is updated');

SELECT is((SELECT count(*)::int FROM daily_attendance WHERE site_id = 'c0000000-0000-4000-8000-000000000002' AND daily_earnings = 800), 8, 'attendance itself is copied to all 7 days');
SELECT is((SELECT count(*)::int FROM attendance_expense_sync WHERE site_id = 'c0000000-0000-4000-8000-000000000002'), 7, 'one link per day');
SELECT is((SELECT sum(amount)::int FROM expenses WHERE site_id = 'c0000000-0000-4000-8000-000000000002' AND NOT is_deleted AND description NOT LIKE 'Daily labor - %'), 12800, 'salary payments total unchanged');

SELECT * FROM finish();
ROLLBACK;
