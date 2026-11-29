# Aesta v2 — page sign-off log

The v2 app lives at `/v2/...` beside the old app (same database, same login).
A page moves through: **mockup → built → on-site check → signed off**.
Only when every page is signed off does v2 become the default (see the design:
`docs/superpowers/specs/2026-11-29-v2-app-and-attendance-design.md`, A6).

| Page | Old path | v2 path | Status | Date | Notes |
|------|----------|---------|--------|------|-------|
| Attendance | `/site/attendance` | `/v2/site/attendance` | built (week view, Civil) | 2026-11-29 | Mockup: https://claude.ai/artifact/2R73c6wXre99QAvC7Rifso · writes still go through the old attendance drawer |
| Material Hub | `/site/materials/hub` | — | old link | — | Already a "v2" inside the old shell; re-host in the v2 shell pending |

## Attendance — kept / moved / dropped (from the full inventory of the old page)

**Keep:** per-person day units 0.5–2.5 and custom times · salary override with reason ·
"Working on" contract picker + assign whole crew + mesthri auto-tag · move a paid day to a
package · per-person paid lock (edits blocked, link to Payments) · section/floor picker ·
laborer picker filters · market laborer groups · morning/evening photos · draft vs confirmed ·
unsaved-work recovery · site/group tea dialog · auto-sync of labour expense · History
(created/updated by, audit) · deep links `?date=`, `?source=settlement`, `?contractId=` ·
audit-mode banner · role gating · headcount entry.

**New (small):** "Start from yesterday's crew" replaces Copy day.

**Drop:** fullscreen mode · Holidays On/Off chip · Snacks column (always 0) · period Paid/Pending
counts · View Summary dialog · hidden "Detailed" view · unused settlement dialogs · per-task % ·
per-row Settle / Settle Week / Pay / Undo · Copy day · always-visible Edit/Delete · header
calendar · `src/features/attendance/` and `trade-modes-demo` (deleted at the final switch).
