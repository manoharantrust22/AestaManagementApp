# V2 Shell + Attendance v2 Week View — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a separate `/v2` app shell that sits beside the old app. Make its first page a week-at-a-time attendance view for Civil (in-house) that reads the same data as `/site/attendance`.

**Architecture:**
- A new Next.js route group, `src/app/(v2)/v2/...`, uses its own layout (`V2Shell`) and inherits the existing root providers (Auth, Site, Query, Toast, Theme).
- All v2 UI lives in `src/v2/`.
- The attendance page has three layers:
  - Data: a single-week fetch, reusing the existing week query.
  - Logic: a pure `buildWeek()` model, unit-tested against the old page's money rules.
  - Display: phone/laptop components.
- **Writes in this stage go through the existing `AttendanceDrawer`**, opened from v2 with `date` and `mode`. That guarantees both apps write identical rows. The phone-native entry sheet with lifted save logic is the next plan.

**Tech Stack:** Next.js 15 app router, MUI v7, React Query v5, dayjs, Vitest + RTL.

**Spec:** `docs/superpowers/specs/2026-11-29-v2-app-and-attendance-design.md`. This plan covers Stage 0 and the read/navigate half of Stage 1.

## Global Constraints
- **Database:** no schema changes and no new RPCs in this plan.
- **Weeks:** Sunday → Saturday. Use `weekStartStr` / `weekEndStr` from `src/lib/utils/weekUtils.ts`.
- **Money rules must equal the old page** (`attendance-content.tsx` ~1807–1990):
  - **Company:** named rows with `laborers.laborer_type === "contract"` and no `task_work_package_id`.
  - **Task work:** contract rows *with* a package.
  - **Daily:** every other named row.
  - **Market:** `total_cost` (or `count × rate_per_person × (day_units || work_days || 1)`).
  - **Tea:** the site's own entries' `total_amount` plus each group allocation, computed as `round(allocation_percentage/100 × entry.total_amount)`, falling back to `allocated_amount`.
  - **Pending:** only salary-settleable rows (daily named, not package) plus market rows, where `is_paid` is false.
- **Phone:** 360px wide, no horizontal scroll.
- **Laptop:** no wrapping headers (`whiteSpace: nowrap`).
- **No global date-range picker** in the v2 shell.
- **Edit rights:** only `admin`, `office` and `site_engineer` see edit actions (`hasEditPermission` in `src/lib/permissions.ts`).
- **App preference:** stored in localStorage under key `aesta.app` (`"old" | "v2"`). Every read and write is wrapped in try/catch.
- **Screenshots:** go to the scratchpad, never the repo root.

## Review Focus
1. **A day with only market laborers, or only tea, and no named rows.** It must still appear as a recorded day with the right money, not "Not marked". (Test in Task 4.)
2. **Group tea where the stored `allocated_amount` is stale.** It must use the percentage × total figure, like the old page. (Test in Task 4.)
3. **Opening a week before the site has any data, and the current week where future days exist.** Future days show "future" and are never counted as unmarked. (Test in Task 4.)
4. **A site-wide holiday versus a holiday scoped to another trade.** Civil treats a holiday with `trade_category_id` null, or equal to Civil's category, as a holiday; other trades' holidays are ignored. (Test in Task 4.)
5. **localStorage throwing in private mode.** The switch still navigates and the shell still renders. (Test in Task 1.)

---

### Task 1: Nav config and app switch helpers

**Files:**
- Create: `src/v2/shell/nav.ts`, `src/v2/shell/appSwitch.ts`
- Test: `src/v2/shell/appSwitch.test.ts`

**Interfaces:**
- Produces:
  - `type V2NavItem = { label: string; icon: string; oldPath: string; v2Path: string | null; group: 'Site' | 'Company' }`. A null `v2Path` means "not rebuilt yet; open the old page".
  - `V2_NAV: V2NavItem[]`. For now only Attendance has `v2Path: '/v2/site/attendance'`. Add old links for Dashboard, Payments, Trades, Expenses, Tea shop, My wallet, Material Hub (`/site/materials/hub`) and Company laborers.
  - `toV2Path(oldPath: string): string | null`
  - `toOldPath(v2Path: string): string`: strips `/v2`; returns `/site/dashboard` for `/v2`.
  - `readAppPreference(): 'old' | 'v2'` (default `'old'`) and `writeAppPreference(p): void`, both safe when storage throws.
  - `switchTarget(currentPath: string, to: 'old' | 'v2'): string`.
    - Going to v2, it returns the v2 path when one exists, else `'/v2/site/attendance'`.
    - Going to old, it returns `toOldPath`.

- [ ] **Step 1: Write the failing tests**
  - `toV2Path('/site/attendance') === '/v2/site/attendance'`
  - `toV2Path('/site/payments') === null`
  - `toOldPath('/v2/site/attendance') === '/site/attendance'`
  - `toOldPath('/v2') === '/site/dashboard'`
  - `switchTarget('/site/payments','v2') === '/v2/site/attendance'`
  - `switchTarget('/site/attendance?date=2026-11-24','v2') === '/v2/site/attendance?date=2026-11-24'`: the query string is kept.
  - With `localStorage.getItem` mocked to throw, `readAppPreference() === 'old'` and `writeAppPreference('v2')` does not throw.
- [ ] **Step 2:** `npx vitest run src/v2/shell/appSwitch.test.ts`. Expected: FAIL (module not found).
- [ ] **Step 3:** Implement both files.
- [ ] **Step 4:** Re-run. Expected: PASS.
- [ ] **Step 5:** Commit: `feat(v2): nav config and old/new app switch helpers`.

### Task 2: V2 shell and route group

**Files:**
- Create: `src/app/(v2)/layout.tsx`, `src/app/(v2)/v2/page.tsx` (redirects to `/v2/site/attendance`), `src/v2/shell/V2Shell.tsx`
- Test: `src/v2/shell/V2Shell.test.tsx`

**Interfaces:**
- Consumes: `V2_NAV`, `switchTarget` and `writeAppPreference` from Task 1. `useAuth()` from `src/contexts/AuthContext.tsx`. `useSite()` from `src/contexts/SiteContext`. `SiteSelector` from `src/components/layout/SiteSelector`.
- Produces: `<V2Shell>{children}</V2Shell>`.
  - **Top bar:** "Aesta" plus a small "New" chip, `SiteSelector`, and a user menu with "Back to old app" and "Sign out".
  - **Laptop (md+):** a permanent left nav, 220px.
  - **Phone:** a hamburger opening a temporary Drawer with the same nav.
  - Nav items whose `v2Path` is null render an "old" caption and link to `oldPath`.
  - **Auth:** redirects to `/login` when there's no user, after auth has loaded. Mirror `MainLayout.tsx:548-555`.
  - The layout file sets `export const dynamic = 'force-dynamic'`.

- [ ] **Step 1: Write the failing test.** Render `V2Shell` with mocked `useAuth` (a user with role `site_engineer`), a mocked `useSite`, and `next/navigation`. Assert:
  - "Attendance" links to `/v2/site/attendance`.
  - "Payments" links to `/site/payments` and shows "old".
  - Clicking "Back to old app" calls `router.push('/site/attendance')` when the pathname is `/v2/site/attendance`.
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3:** Implement the shell, layout and index redirect.
- [ ] **Step 4:** Run it. Expected: PASS.
- [ ] **Step 5:** Commit: `feat(v2): separate v2 app shell at /v2`.

### Task 3: Old-app entry points and sign-off log

**Files:**
- Modify: `src/components/layout/MainLayout.tsx`.
  - User menu (~1376): add a "Switch to new app" MenuItem before My Profile.
  - Above `{children}` (~1527): render `<V2AvailableBanner />`.
- Create: `src/v2/shell/V2AvailableBanner.tsx`, `docs/v2/SIGNOFF.md`
- Test: `src/v2/shell/V2AvailableBanner.test.tsx`

**Interfaces:**
- Consumes: `toV2Path`, `switchTarget`, `writeAppPreference`.
- Produces:
  - `V2AvailableBanner`: renders null unless `toV2Path(pathname)` is non-null. When shown, it is one slim line: "A new version of this page is ready" plus an "Open" button that keeps the query string. It has a dismiss ×, remembered for the session in sessionStorage under `aesta.v2banner.<path>`, inside try/catch.
  - `SIGNOFF.md` columns: Page | Old path | v2 path | Status (mockup / built / on-site check / signed off) | Date | Kept / dropped features. It has an Attendance row (status "built", with the B3 keep/drop list from the spec) and a Material Hub row (status "old link", re-host pending).

- [ ] **Step 1: Write the failing test**
  - Pathname `/site/attendance` → the banner is visible, and Open goes to `/v2/site/attendance`.
  - Pathname `/site/payments` → it renders nothing.
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3:** Implement the banner, the MainLayout edits and `SIGNOFF.md`.
- [ ] **Step 4:** Run the test (PASS), then `npx tsc --noEmit -p .` with no new errors in the touched files.
- [ ] **Step 5:** Commit: `feat(v2): switch-to-new-app menu item and "new version" banner`.

### Task 4: Pure week model

**Files:**
- Create: `src/v2/pages/attendance/weekModel.ts`
- Test: `src/v2/pages/attendance/weekModel.test.ts`

**Interfaces:**
- Consumes: `RawAttendanceData` from `src/hooks/useAttendanceData.ts`.
- Produces:
```ts
type HolidayRow = { date: string; reason: string | null; trade_category_id: string | null };
type DayStatus = 'holiday' | 'confirmed' | 'morning' | 'draft' | 'today' | 'unmarked' | 'off' | 'future';
interface DayModel {
  date: string; status: DayStatus; holidayReason: string | null;
  namedCount: number; marketCount: number; manDays: number;   // manDays = Σ named day_units(||work_days||1) + Σ market count×units
  daily: number; company: number; taskWork: number; market: number; tea: number; cost: number; // cost = daily+company+taskWork+market (tea separate)
  pending: number; workNote: string | null;
  named: Array<{ id: string; laborerId: string; name: string; role: string; kind: 'daily'|'company'|'taskWork'; units: number; amount: number; paid: boolean; status: string }>;
  marketGroups: Array<{ id: string; role: string; count: number; units: number; rate: number; amount: number; paid: boolean }>;
}
interface WeekModel {
  weekStart: string; weekEnd: string; days: DayModel[]; // 7 items, Sun..Sat
  totals: { labour: number; daily: number; company: number; taskWork: number; market: number; tea: number; manDays: number; holidays: number; pending: number };
  unmarkedDates: string[];
}
function buildWeek(raw: RawAttendanceData, holidays: HolidayRow[], weekStart: string, today: string, civilCategoryId: string | null): WeekModel
```
- **Status rules, in order:**
  1. **holiday:** there is a row with `trade_category_id` null or equal to `civilCategoryId`.
  2. **Recorded day.** Any named row, market row or tea entry counts as recorded.
     - If any named row's status is `draft` → `'draft'`.
     - Else if any is `morning_entry` → `'morning'`.
     - Else → `'confirmed'`. A market-only or tea-only day is `'confirmed'`.
  3. **future:** `date > today`.
  4. **today:** `date === today`.
  5. **off:** a Sunday.
  6. **unmarked:** anything else.
- **Work note:** `workSummaries` row with `subcontract_id == null` → its `work_description`.
- **`unmarkedDates`:** the days with status `'unmarked'`.

- [ ] **Step 1: Write the failing tests.** Each test builds a fixture `RawAttendanceData`.
  - **Classification and pending:** two daily named rows (₹900 unpaid, ₹800 paid), one contract row ₹1000, one contract row with a package ₹1200, and one market row (count 3, rate 650, units 1, total_cost 1950, unpaid) on Mon 23 Nov.
    - Expect `daily 1700`, `company 1000`, `taskWork 1200`, `market 1950`, `cost 5850`, `pending 900+1950`.
  - **Stale group tea:** a group allocation with `allocation_percentage 50`, `entry.total_amount 600` and stale `allocated_amount 100` → `tea 300`. A site entry of `total_amount 200` on the same day → `tea 500`.
  - **Market-only day:** status `'confirmed'`, `namedCount 0`.
  - **Today and future:** with `today = '2026-11-25'`:
    - Wed 25 with no rows is `'today'`.
    - Thu 26 is `'future'`.
    - Tue 24 with no rows is `'unmarked'`.
    - Sun 22 with no rows is `'off'`.
    - `unmarkedDates` equals `['2026-11-23','2026-11-24']` when Mon 23 is also empty.
  - **Holiday scope:** a holiday with `trade_category_id = 'other'` is ignored; null makes it `'holiday'`, with `holidayReason` set; equal to `civilCategoryId` also gives `'holiday'`.
  - **Morning and draft:** a day whose named rows include `attendance_status 'morning_entry'` → `'morning'`; including `'draft'` → `'draft'`.
- [ ] **Step 2:** `npx vitest run src/v2/pages/attendance/weekModel.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement `buildWeek`.
- [ ] **Step 4:** Re-run. Expected: PASS.
- [ ] **Step 5:** Commit: `feat(v2-attendance): pure week model matching old page money rules`.

### Task 5: Single-week data hook

**Files:**
- Modify: `src/hooks/useAttendanceWeeksInfinite.ts`: add `export` to `fetchAttendanceWeek`. No other change.
- Create: `src/v2/pages/attendance/useAttendanceWeek.ts`

**Interfaces:**
- Consumes:
  - `fetchAttendanceWeek(supabase, siteId, weekStart, weekEnd, null, null)`.
  - `buildWeek` from Task 4.
  - `useCivilCategoryId(siteId)`: find its export with `grep -rn "export function useCivilCategoryId" src` and import from there.
- Produces: `useAttendanceWeek(weekStart: string): { week: WeekModel | undefined; isLoading: boolean; error: Error | null; refetch(): void }`.
  - Query key `['attendance','site',siteId,'v2week',weekStart]`, so invalidating `['attendance','site',siteId]` refreshes it.
  - Holidays come from `site_holidays` (select `date, reason, trade_category_id`) for the site and week.
  - `today` = `dayjs().format('YYYY-MM-DD')`.
  - `staleTime` = `cacheTTL.transactional`.

- [ ] **Step 1:** Implement (a thin hook; its logic is covered by Task 4).
- [ ] **Step 2:** `npx tsc --noEmit -p .` with no new errors in these files.
- [ ] **Step 3:** Commit: `feat(v2-attendance): single-week data hook`.

### Task 6: Week view components

**Files:**
- Create in `src/v2/pages/attendance/components/`: `WeekNav.tsx`, `WeekCard.tsx`, `DayList.tsx` (phone), `DayTable.tsx` (laptop), `DayDetail.tsx`, `StatusPill.tsx`
- Create: `src/v2/ui/money.ts` (`inr(n): string` → `₹6,900`, using `en-IN` grouping)
- Test: `src/v2/pages/attendance/components/WeekCard.test.tsx`

**Interfaces:**
- Consumes: `WeekModel` and `DayModel` from Task 4.
- Produces:
  - **`WeekNav`:** `{ weekStart, onChange(weekStart) }`. ‹ ›, a label like "Sun 22 – Sat 28 Nov", a "This week" button when not on the current week, and a native `<input type="date">` jump that snaps to `weekStartStr`.
  - **`WeekCard`:** `{ week, compact: boolean, onExpand(): void }`.
    - **Compact (phone):** exactly 3 lines.
      1. "Civil labour · this week" plus a pill: "Not settled" when `pending > 0`, "All paid" when `pending === 0` and `labour > 0`, else "Nothing yet".
      2. The big `inr(labour)`.
      3. "Daily ₹x · Market ₹x · Company ₹x · Task work ₹x · Tea ₹x", leaving out parts that are zero.
      - Then a "Details ▾" button.
    - **Full:** each amount, man-days, holidays, and "₹{pending} pending" with "Open Salary Settlements →", linking `/site/payments?tab=salary`.
    - **Both:** when `unmarkedDates.length > 0` and `pending > 0 || labour === 0`, a prompt "N working days not marked: Mon 16, Tue 17". This stays quiet on fully paid weeks.
  - **`DayList` / `DayTable`:** `{ days, onOpen(date) }`.
    - **Phone row:** weekday and date, pill, line 2 (men count and the work note, or the holiday reason, or "Tap to mark"), and cost on the right. A today row with no records shows a `Mark` button.
    - **Laptop table columns:** Day · Status · Named · Market · Cost · Tea · Work note, all `nowrap`.
  - **`DayDetail`:** `{ day, canEdit, onMark(mode: 'morning'|'evening'|'full'), onHoliday() }`.
    - Named list: name, role, units, amount, and a "Paid" chip with no edit.
    - Market groups; work note; tea amount with an "Add tea" link to `/site/tea-shop`; day cost.
    - **Actions when `canEdit`:**
      - Empty past or today day: "Mark who came" (`morning`), "Full day" (`full`), "Holiday".
      - Morning day: "Close the day" (`evening`).
      - Otherwise: "Edit day" (`full`).
      - Future day: only "Holiday".

- [ ] **Step 1: Write the failing test.** Render `WeekCard` compact with a week of `labour 5850`, `daily 1700`, `market 1950`, `company 1000`, `taskWork 1200`, `tea 0` and `pending 2850`. Assert:
  - The text "₹5,850" and "Not settled" appear.
  - "Tea" is absent.
  - "Details" is present.
  - With `unmarkedDates ['2026-11-16']` the prompt "1 working day not marked" shows. With `pending 0` and `labour > 0` it does not.
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3:** Implement the components.
- [ ] **Step 4:** Run it. Expected: PASS.
- [ ] **Step 5:** Commit: `feat(v2-attendance): week nav, week card, day list/table and day detail`.

### Task 7: Attendance v2 page, writes and deep links

**Files:**
- Create: `src/app/(v2)/v2/site/attendance/page.tsx` (a thin client wrapper), `src/v2/pages/attendance/AttendanceV2Page.tsx`

**Interfaces:**
- Consumes: Tasks 4–6. `AttendanceDrawer` (props `open, onClose, siteId, date, mode, onSuccess, siteName`) from `src/components/attendance/AttendanceDrawer.tsx`. `HolidayConfirmDialog` (`mode 'mark'`, `site`, `date`, `tradeCategoryId`, `onSuccess`). `hasEditPermission(userProfile?.role)`.
- **Behaviour:**
  - **URL state:** the week comes from `?week=` (a Sunday) or `?date=`; it defaults to the current week.
  - **`?date=`:** also opens that day's detail.
  - **Phone (below md):** the detail opens in a bottom `Drawer` (`anchor="bottom"`, max height 85vh, rounded top).
  - **Laptop:** the row expands inline under the table row.
  - **onMark:** opens `AttendanceDrawer` with that date and mode. `onSuccess` invalidates `['attendance','site',siteId]` and `['holidays']`.
  - **Holiday:** opens `HolidayConfirmDialog` with Civil's category id.
  - **No site selected:** an empty state, "Pick a site".
  - **Header line on laptop:** "Recording only · payments happen in Salary Settlements".

- [ ] **Step 1:** Implement.
- [ ] **Step 2:** `npm run test` (all green) and `npm run build` (passes).
- [ ] **Step 3: Playwright verification** with `npm run dev:cloud`:
  - Go to `/dev-login`, then `/v2/site/attendance`.
  - Take screenshots to the scratchpad at 360×800 and 1440×900.
  - Open a day.
  - Go back one week and compare the week card's total with old `/site/attendance` for the same week. To do that, set the old page's range to that week and read its Period Total.
  - Check the console is clean.
  - Check `/site/attendance` shows the banner and the menu has "Switch to new app".
- [ ] **Step 4:** Fix whatever the verification finds, then commit: `feat(v2-attendance): /v2/site/attendance week view wired to existing drawer`.
