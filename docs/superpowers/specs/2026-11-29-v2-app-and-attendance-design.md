# Aesta v2 app: rebuild page by page, attendance first

## Context

**Why this change**
- The owner wants to rework most pages of the app. They don't want to patch them one at a time inside the old shell.
- The old app keeps running untouched while v2 is built. Both run against the same data, so each page can be compared side by side.
- When every page is good in v2, the whole app switches over and the old one is deleted.

**What exists today**
- Materials v2 already exists, but it was added as extra pages inside the old sidebar (a "Material-v2" section in `src/components/layout/MainLayout.tsx:270-300`).
- It shares the same database and wraps the v1 hooks and dialogs.

**What the owner chose**
- A **separate new app shell** (`/v2/...`) with a "Switch to new app / Back to old app" button. They did not want more "(new)" items added to the old sidebar.

**First page: `/site/attendance`**
- The design was agreed through the clickable mockup: https://claude.ai/artifact/2R73c6wXre99QAvC7Rifso (v2.1).
- The owner also asked me to check which existing features were left out of the mockup, and to keep the ones worth keeping. That list is in B3.

---

## Part A: the v2 app (applies to every page)

### A1. Where it lives
- **Routes:** a new route group `src/app/(v2)/v2/...` that mirrors today's paths, e.g. `/v2/site/attendance`, `/v2/site/payments`.
  - All providers (Auth, Site, Company, Query, Toast, Theme, PWA) live in `src/app/layout.tsx`, so v2 pages get them for free.
  - Login protection already covers `/v2`: `src/lib/supabase/middleware.ts` guards every path except login, dev-login and debug.
- **Shell:** a new `src/app/(v2)/layout.tsx` uses a new `src/v2/shell/V2Shell.tsx`.
  - It has its own clean sidebar on laptop and a bottom bar plus menu on phone.
  - It has a site picker.
  - It has **no global date-range calendar**; each page owns its own filters.
  - It does **not** reuse MainLayout. MainLayout is 1,567 lines with old-page rules built in.
- **Code:** all v2 UI goes in `src/v2/` (`shell/`, `pages/<page>/`, `ui/` for shared v2 building blocks such as the week card, day row, bottom sheet, crew chips, trade-coloured context banner and pills).
- **Data:** v2 never touches old components.
- **Nav config:** `src/v2/shell/nav.ts`. Each item has `{ label, icon, v2Path, oldPath, status: 'new' | 'old' }`.
  - Items not rebuilt yet open the **old page** (marked "old"), so v2 is usable from day one.

### A2. Switching and comparing
- **Switch button:** the user menu has "Switch to new app" in the old app and "Back to old app" in v2.
  - It keeps the current page when a v2 version exists; otherwise it goes to the v2 dashboard.
  - The choice is stored per user in localStorage (key `aesta.app`). There is no forced redirect until sign-off.
- **Banner on old pages:** an old page that has a finished v2 version shows a slim banner: "A new version of this page is ready → Open". It is driven by the same `nav.ts`.
- **Sign-off log:** `docs/v2/SIGNOFF.md` lists each page, its status (mockup → built → on-site check → signed off) and the date. It also lists features we kept or dropped deliberately.

### A3. Rules every v2 page follows
1. **Same database.** Schema changes are additive only, and there are no changes to salary, settlement or commission maths. Old and new must stay correct together.
2. **No new business logic in the UI.** Reuse the existing hooks, RPCs and services (`src/hooks/queries/*`, `src/lib/services/*`).
   - Where the old page holds write logic inside a component (e.g. `AttendanceDrawer.tsx` save), **lift it into a shared function** in `src/lib/...` that both the old page and v2 call. That way both write identical rows.
3. **Mockup first.** Each page gets a clickable mockup with real data before it is built, the owner signs it off, and only then is it built (the same flow as attendance).
4. **Phone-first.** It works at 360px with no sideways scrolling; laptop uses the same pieces in a wider layout.
5. **Recording vs paying stays split.** Recording pages only record; money is paid on the Payments page. Links carry the trade and crew context so a payment can't land on the wrong trade.
6. **Old features are reviewed one by one.** For each page, inventory what the old page does and record keep / move / drop in `SIGNOFF.md` before building.

### A4. Materials v2 (already built)
- It is re-hosted inside the v2 shell by thin route files, e.g. `src/app/(v2)/v2/site/materials/hub/page.tsx` re-exporting the existing hub page.
- I will check each one on screen. If a page depends on MainLayout behaviour, its nav item links to the current page (marked "old") until it is moved properly.

### A5. Page order (proposal; the owner can reorder)
1. Attendance
2. Payments / Salary Settlements (most linked from attendance)
3. Trades / contracts
4. Dashboard (site, then company)
5. Expenses
6. Tea shop
7. Wallet
8. Materials: absorb the existing v2 hub, then the remaining material pages
9. Company pages (laborers, vendors, equipment, settings)
10. Reports

Each page is its own brainstorm, mockup and plan cycle.

### A6. Final switch (after every page is signed off)
1. Middleware redirects each old path to its `/v2` path (per page as signed off, or all at once).
2. Leave it a week. Then move the `(v2)/v2/*` folders to the root paths and add permanent redirects `/v2/* → /*` (PWA installs, notification links and bookmarks keep working).
3. Delete the old components, `MainLayout.tsx`, `src/features/attendance/`, and dead routes such as `/site/attendance/trade-modes-demo`.

---

## Part B: Attendance v2 (first page)

### B1. Agreed in the mockup (owner feedback rounds 1–3)
- **Week view**
  - One week at a time (Sun–Sat), with ‹ › arrows and a jump-to-week control.
  - Trade tabs, **+ Trade**, and an **All** tab for the owner (spend per trade plus paid vs work for every lump-sum contract).
- **Week money card**
  - It shows total, Daily, Market, Company, Tea, man-days and settlement status, with a link to Payments scoped to the trade and week.
  - **On phone it is 3 lines**, with **Details** to expand.
- **Subcontracts sit as crews inside their trade** (Civil › In-house · Plastering · Water tank roof · **+ Subcontract**).
  - Each crew records by name, by headcount, or not at all (payments only).
  - A subcontract crew is **never** in the daily or weekly salary settlement. Its days only show work value.
  - **Pay the mesthri →** opens Payments already scoped: a trade-coloured banner reading Trade › Crew — mesthri that can only be changed by picking again by name.
  - Payment types are Advance / Part / Final. An advance counts towards that contract only.
  - The save button repeats who, how much and which trade.
- **No floating + button.**
  - Tap a day to open the day sheet (bottom sheet on phone, inline/right panel on laptop).
  - Today's row has a **Mark** button.
- **Day sheet:**
  - Morning (who came + planned work).
  - Evening (close the day + what got done).
  - Tea and day cost.
  - Edit times / Delete day / History in a ⋯ menu.
- **Voice work note:** Tamil or English → a 3-line English summary the engineer confirms; the transcript is kept. A server-only Gemini key.
- **Unmarked days**
  - Sundays show as "Sunday off".
  - "No work" covers one day or a date range, with a reason, whole site or one trade.
  - The week card asks once about unmarked working days.
  - Weeks that are already settled stop asking.
  - Lump-sum crews show "Not counted", not red.
- **Catch-up estimates for missed periods:**
  - days × average crew × rate.
  - Always "~est" and kept out of salary or settlement.
  - Replaceable later by real days.
- **Holidays:** plan holidays from the week view (whole site or this trade).
- **Removed:**
  - Work % input.
  - Per-row Settle / Settle Week / Pay / Undo.
  - Copy day.
  - Always-visible Edit/Delete.
  - The header calendar.

### B2. New data needed (additive)
- **No-work days:** a `site_no_work_days` table with `site_id`, `date`, `trade_category_id` (null = whole site), `reason` and `created_by` (via `userProfile.id`).
  - Alternative to check first: extend `site_holidays` with a `kind` column. The Stage 1 plan decides after reading the `site_holidays` readers.
- **Catch-up estimates:** an `attendance_estimates` table as in the earlier design, excluded from every salary or settlement reader.
- **+ Trade:** a `create_site_trade` RPC (category + workspace on + contract with Records/Pay settings). Re-allow headcount at trade level (`TrackingModeChooser.tsx`).
- **Voice:** a server route `src/app/api/v2/work-note/route.ts` using a server-only `GEMINI_API_KEY`. It saves to `daily_work_summary`.

### B3. Existing features: keep, move or drop (from the full inventory of today's page)
**Keep, as part of the day sheet's "edit a person" panel or the morning flow:**
- **Per person on the day:**
  - Day units 0.5–2.5 (the 1.5 time choice), custom in/out/lunch times, and "apply to all".
  - **Salary override with a reason.**
- **Working on (contract)**
  - The picker, plus "assign whole crew to a contract".
  - **Auto-tagging** a laborer who is the named mesthri of one active contract.
  - This is how named subcontract men stay out of salary.
- **Move a paid day to a contract package** (⋯ menu on a locked person, existing RPC `move_settled_day_to_package`).
- **Per-person paid lock.**
  - A paid person shows a "Paid · SS-xxxx" chip and can't be edited; the rest of the day stays editable.
  - Editing paid rows **is blocked**, with a link to Payments to undo the payment. Today's edit dialog silently resets settlement; v2 does not.
- **Section / floor picker** and the "Whole contract" checkbox.
- **Laborer picker filters:** search, team, category, language, select all, "+ All Hindi". The trade-scoped roster.
- **Market laborer groups:** role, count, rate, units, "add another group".
- **Morning and evening photos** in the work note (camera or gallery, compressed) and the photo viewer.
  - Per-task % is **dropped**, as agreed.
- **Draft vs confirmed:** "Save as draft", Morning → Confirm, and the save confirmation showing an overwrite warning.
- **Unsaved-work recovery:** 30 minutes of sessionStorage plus the leave-page warning.
  - Also fix today's bug: the work note isn't restored.
- **Tea:** reuse the existing site-vs-group tea dialog, including contract-aware group split.
- **Auto-sync of the labour expense to Daily Expenses** on save. This is invisible, keep it.
- **History:** created-by / updated-by and the old Inspect-pane audit tab, moved to ⋯ → History.
- **Deep links:**
  - `?date=` highlights and opens that day.
  - `?source=settlement` shows "Back to Salary Settlements".
  - `?contractId=` / `?trade=` open the right trade and crew.
  - Notifications and Payments already use these.
- **Audit-mode banner** for sites under legacy audit.
- **Role gating:** only admin, office and site_engineer can edit; others see it read-only (`src/lib/permissions.ts`).
- **Headcount entry for headcount crews:** reuse the logic in `HeadcountEntryInline` / `useContractHeadcount`.

**My proposal, new and small:**
- **"Start from yesterday's crew"** in the morning sheet. One tap pre-fills who came yesterday, and the engineer edits.
- It replaces Copy day, which was multi-date and confusing, while keeping the time saving.

**Drop:**
- Fullscreen mode (the phone list fits; laptop doesn't need it).
- The Holidays On/Off chip.
- The Snacks column (always saved as 0).
- The period summary's Paid/Pending counts (the week card's settlement status replaces them).
- View Summary dialog (the day sheet replaces it).
- The hidden "Detailed" table view.
- Unused settlement dialogs.
- The "Holiday coming soon" trade FAB.
- `features/attendance/` and `trade-modes-demo` (deleted at the final switch).

### B4. Stages (each shippable inside v2; the old page keeps working throughout)
0. **v2 shell:**
   - `(v2)` route group, `V2Shell` and `nav.ts`.
   - The switch button in both apps and the banner on old pages.
   - Materials hub re-exports.
   - `SIGNOFF.md`.
1. **Week view and day sheet for Civil in-house** (by name, morning/evening, tea, paid lock, edit-person panel, draft recovery). Save logic is lifted out of `AttendanceDrawer.tsx` into shared functions, and the old drawer is switched over to them.
2. **Trades and crews:** trade tabs, **+ Trade** RPC, Civil crews and **+ Subcontract**, the All tab, and links to Payments scoped to the trade and crew.
3. **Headcount crews and money checks:** headcount crews, paid vs work, catch-up estimates, "Not counted".
4. **No-work days, Sunday off, the one-time unmarked prompt, and holidays** in the week view.
5. **Voice work note.**
6. **On-site check and sign-off** of attendance in `SIGNOFF.md`. Then the next page (Payments) starts its own mockup cycle.

### B5. Reused pieces (not rewritten)
- **Weeks and coverage:**
  - `useAttendanceWeeksInfinite.ts`, `useAttendanceSummary.ts` / `get_attendance_summary`.
  - `useAttendanceDateCoverage`, `useContractPresence`.
- **Trades and money:**
  - `useSiteTrades` (`src/hooks/queries/useTrades.ts`), `src/lib/trades/visibleTradeWorkspaces.ts`.
  - `useTradeReconciliations`, `v_subcontract_reconciliation`, `src/lib/workforce/exposure.ts`.
- **Headcount:** `useContractHeadcount.ts`, `subcontract_role_rates`.
- **Dialogs:**
  - `HolidayConfirmDialog.tsx` logic.
  - `TeaShopEntryDialog.tsx` and the group tea dialog.
  - `LaborerSelectionDialog`, `MarketLaborerDialog`.
- **Payments page deep link:** `payments-content.tsx` already reads `?categoryId=&contractId=&trade=`; v2 adds a locked context banner there.

---

## Verification
- **Every stage:** `npm run test` (unit tests for week money, estimates, unmarked-day rules and nav switching) and `npm run build`.
- **Playwright** via `/dev-login` on `npm run dev:cloud`:
  - Screenshots at 360px and 1440px of `/v2/site/attendance` (week, day sheet, crews, pay link, no-work dialog).
  - Screenshots go to the scratchpad, not the repo root.
  - The console must be clean.
  - The old `/site/attendance` must still render and save.
- **Same-data check:** for the same week, the v2 week card totals equal the old page's period summary. A day saved in v2 shows identically in the old page and the reverse. Estimates never appear in Payments amounts.
- **Migrations:**
  - Dry-run through `set_config('request.jwt.claims')` rollback blocks first.
  - Prod applies only with the owner's OK, through plain `mcp__supabase__*` (Aesta, ocutbpoaibjxtyjkrnda), never `supabase-prod`.
- **Process:**
  - Before building, the design is saved to `docs/superpowers/specs/2026-11-29-v2-app-and-attendance-design.md`, after a builder check.
  - Then superpowers:writing-plans for Stage 0 and Stage 1.
