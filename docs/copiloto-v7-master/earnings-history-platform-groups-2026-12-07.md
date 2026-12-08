# EARNINGS history and platform grouping

Date: 2026-12-07

## Scope

This work adds a compact historical navigator to the existing mobile-first REGISTER / EARNINGS screen. It does not create a separate page and does not replace the existing platform grouping.

## Screen behavior

- The navigator sits at the top of the existing scroll area, below the REGISTER header.
- Default view is WEEK. The selected week shows its gross total directly above seven daily bars.
- DAY shows the selected date's gross.
- WEEK uses the application's existing Monday-start week convention (`weekStartOf`) and displays seven daily bars.
- MONTH displays weekly subtotals within the selected calendar month. Tapping a week opens that week.
- YEAR displays twelve monthly subtotals. Tapping a month opens that month.
- Previous / next controls move by the active period. The next-day control is disabled when the selected date is today or later.
- Drill-down is progressive: YEAR → MONTH → WEEK → DAY.
- Tapping a day selects that date in the existing screen and resets the existing trip filter to ALL.

## Grouping and detail

- The selected-day trip list remains grouped by platform using the existing `groupByPlatform(visible)` logic.
- Each platform group retains its gross, net, trip count, reconciliation difference, unpaid count, and individual trip cards with their times and routes.
- A compact TRIPS BY PLATFORM heading identifies the selected date and count before the existing filters and groups.
- The existing scanned-income review inbox remains separately grouped by detected platform. Pending scanned documents are not silently added to trip-ledger gross and cannot double-count a trip before owner review.
- The PRIOR-DAY UNRECONCILED section remains separate from selected-day production totals.

## Data and calculation rules

- History bars read only the existing saved `trips` supplied to REGISTER.
- Each amount is calculated from `grossOf(trip)` and assigned to the activity date returned by `tripDateOf(trip)`, not the scan/save date.
- Weekly, monthly and yearly totals are sums of those same daily buckets; the chart does not maintain a second ledger or cached totals.
- Zero-activity dates/months remain visible as zero bars.
- Corrections to saved trips naturally recalculate the affected day and every containing period on the next render.
- Scanned inbox entries with `pending_review` status remain in the review area and are not included in these trip-ledger totals.

## Boundaries

- No database migration or Supabase write.
- No scanner, AI extraction, private evidence archive, verified-save, edit-scan, or MONEY posting flow changes.
- No production deployment or merge.
- This branch is stacked on PR #162 so the existing scanner/save/edit work remains in its dependency chain.

## Verification still required

1. Exact-head GitHub Actions: TypeScript, `pnpm test:platform-income`, and synthetic Next.js build.
2. Vercel Preview for the exact branch head. Previous Preview attempts were blocked by the team's daily deployment quota; an older Preview must not be used as proof.
3. iPhone review: current week total and seven bars; navigate backward through month/year; tap month → week → day; confirm the selected date shows the existing platform groups and trip times; check no prior-day pending balance leaks into selected-day gross.
4. Repeat scanner capture → verified save → edit scan to ensure the inherited PR #160–#162 behavior remains intact.

## ÚLTIMO PASO

The history navigator and selected-day platform-group heading are committed on `feat/earnings-history-platform-groups`. The implementation is Draft-only. Do not merge or deploy Production. First confirm exact-head CI, then obtain a Preview when Vercel quota permits, and perform the iPhone checks above.
