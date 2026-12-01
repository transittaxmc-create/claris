"use client"

/**
 * Procedures manual — Island City Transit / Copiloto.
 * Access: MORE → HOW IT WORKS
 * Organized by topic. Update it every time a rule or flow changes.
 */

export function HowItWorksScreen() {
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-[#08111F] px-3 pb-8 pt-3 font-barlow">
      <header className="mb-4">
        <p className="text-[10px] font-bold uppercase tracking-widest text-[#F1F5FB]/55">
          Island City Transit
        </p>
        <h1 className="font-barlow-condensed text-2xl font-bold text-[#F1F5FB]">Copiloto — Procedures Manual</h1>
        <p className="mt-1 text-[12px] leading-snug text-[#F1F5FB]/55">
          Every amount saves automatically. Everything is editable. Nothing counts as done until
          verified on the phone.
        </p>
      </header>

      <Section title="INDEX — the one index for this whole manual">
        <P>
          <B>Rule (Miguel, 2026-11-26):</B> this manual has <B>ONE single index</B> — this one. A
          topic that is already listed here is updated <B>in its own section</B>, never in a new
          one; a genuinely new topic is added to this index <B>once</B>, with its section. Every
          deployment updates this index and its sections in the same deployment. (Older sections
          keep the numbers they were written with — two historical series overlap; the date in
          each title tells them apart. Nothing was renumbered, so no older note breaks.)
        </P>
        <P><B>Daily use</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li>§1 TODAY — daily trip entries · §2 Tolls — automatic E-ZPass detection · §3 TOLL AUDIT — E-ZPass reconciliation · §4 EARNINGS — daily jobs and receivables · §5 MONEY — registers and projections · §6 REPORTS · §7 MORE</li>
          <li>§8 DATA &amp; BACKUP — where data lives and how to switch phones · §9 TAXES 2026 — Schedule C and self-employment · §10 Standing rules</li>
        </ul>
        <P><B>CRM</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li>§11 CRM COPILOTO V7 — official project continuity (2026-11-25) · §13 CRM RESERVATIONS — airport flight tracking &amp; address navigation (2026-11-25) · §17 SUPABASE CRM AUTH + DATABASE (2026-11-25) · §18 CRM AUTH + TABLES (2026-11-25) · §18 (second) REAL PROGRESS — CRM tables created, Auth pending (2026-11-25)</li>
          <li>§19 CRM CLOUD — Phase 1 in production (2026-11-26) · §20 CRM PHASES 2–5 — account number, photos, message tray, reminders (2026-11-26)</li>
          <li>§25 CRM NEW DESIGN — the prototype inside Claris (2026-11-28)</li>
          <li>§26 CRM REPAIR BATCH P0–P4 — sync integrity, data that travels, function and finish (2026-11-28)</li>
          <li>§27 WHOLE-APP INVENTORY FIXES — one home for every number (2026-11-28)</li>
          <li>§28 COPILOTO AI (GEMINI) — the Agente Loco chat: the single door for receipts &amp; statements (2026-11-28)</li>
          <li>§29 TRIP DETAIL — CRM schema, disposable PostgreSQL integration tests and remaining Supabase E2E gate (2026-11-30)</li>
          <li>§37 SQUARE TERMINAL — sandbox-first card-present payments, receipt actions and activation gates (2026-11-30)</li>
        </ul>
        <P><B>Communications, continuity and incidents</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li>§10 (second) TWILIO SMS — continuity and security (2026-11-25) · §14 COMMUNICATIONS &amp; COPILOT PLAN — email, SMS, messaging and notices (2026-11-25/26) · §11 (second) CONTINUITY AUDIT (2026-11-25) · §12 PRODUCTION TECHNICAL TEST (2026-11-25/26) · §15 VERCEL BUILD INCIDENT — CRM import (2026-11-25/26) · §16 PREVIOUS CHAT RECOVERY &amp; HANDOFF BETWEEN CHATS (2026-11-25/26)</li>
        </ul>
        <P><B>Priorities</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li>§21 PRIORITY LIST — what is open, in plain language, updated with every deployment</li>
          <li>§22 APPLICATION INVENTORY &amp; ARCHITECTURE AUDIT — complete source map, integrations, database state, verified gaps and agent handoff (2026-11-27)</li>
          <li>§23 CRM COPILOT V7 — technical audit &amp; verified gaps (2026-11-27)</li>
          <li>§24 AGENT INTEGRATION &amp; COORDINATION — Claude/Amani, ChatGPT, Gemini and Copiloto V7 as the coordination hub (2026-11-27)</li>
        </ul>
      </Section>

      <Section title="1. TODAY — daily trip entries">
        <ul className="list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li>
            <B>Top strip:</B> shift timer (<B>START / PAUSE / RESUME / END</B>), live mileage
            counter, and <B>GROSS TODAY</B> — hidden on open (privacy in front of the passenger), tap
            to show/hide.
          </li>
          <li>
            <B>TODAY | REGISTER</B> line: two totals under the strip. The <B>TODAY</B> total is
            always visible — no dots mask (Miguel's order, 2026-11-20); the <B>REGISTER</B> total
            starts hidden and shows/hides with its own tap.
          </li>
          <li>
            <B>Header:</B> greeting + your live location with neighborhood, e.g.{" "}
            <B>Midtown · 5th Ave, New York</B>. Refreshes automatically.
          </li>
          <li>
            <B>PLATFORM</B> → <B>ECONOMY</B> → <B>LOCATIONS</B> → <B>NOTES</B> →{" "}
            <B>REGISTER | SAVE</B>.
          </li>
          <li>
            <B>ECONOMY</B> colors: <B>FARE</B>, <B>EXTRA CASH</B>, <B>TIPS</B> in green;{" "}
            <B>TOLLS</B> in amber; <B>FEE</B> in red.
          </li>
          <li>
            <B>LOCATIONS:</B> capture pickup/dropoff with GPS. Capturing the <B>pickup</B> starts
            toll detection (no need to press START).
          </li>
          <li>
            <B>Quick platform row:</B> the first box always shows the first platform in the list
            (<B>Eco Ride</B>). Tapping a quick button only changes the trip's platform (yellow
            frame) — it never moves the first box and never duplicates the platform. The selector
            also carries <B>Jurny</B>, <B>Curb</B> and <B>CO-OP Drive</B> (with the blue
            ACCESS-A-RIDE badge) and the delivery platforms <B>Dasher</B> and <B>Spark Driver</B>,
            each with its own logo.
          </li>
          <li>
            <B>Camera button:</B> the floating camera fills the trip from a photo of the dispatch
            or job screen. The button never hides under the iPhone's Dynamic Island — a saved
            position that ends up too high rescues itself on open.
          </li>
          <li>
            <B>Top and bottom frame (fixed 2026-11-26):</B> the phone's status bar is now{" "}
            <B>solid black</B> and the app starts below it — the old translucent style laid the
            app UNDER a transparent skin at the top, and the light document background behind
            it showed as the gray/white strip Miguel photographed; a matching edge showed at
            the bottom. The document background is now black end to end, so no content hides
            under a strip at the top or the bottom of any screen: the first and last elements
            are always fully visible. (Miguel's correction, 2026-11-26: it only happened in
            this app, so it was the app — not the phone.)
          </li>
          <li>
            <B>DASHBOARD:</B> opened from MORE → DASHBOARD (its old pill in TODAY's header was replaced by the SCAN button — see §27, 2026-11-29) — the hub — the day's money
            line from Projections (out today / earned today / shortfall, or the next outgoing
            with its date), the <B>HOURLY</B> card (moved here from EARNINGS) and the{" "}
            <B>E-ZPASS · SUMMARY</B> card (today/shift, week, year, plus what is payable and the
            TOLL AUDIT reconciliation). Starting a <B>NEW SHIFT</B> zeroes the shift counters
            (dashboard earnings, E-ZPass today, miles) — a closed shift's figures keep showing
            until the next START; week and year stay calendar-based and the register is never
            touched.
          </li>
        </ul>
      </Section>

      <Section title="2. Tolls — automatic E-ZPass detection">
        <ul className="list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li>
            With the pickup captured, each GPS fix is checked against <B>25 NY/NJ plazas</B> (2026
            E-ZPass discounted rates).
          </li>
          <li>
            When you pass a plaza, the amount appears <B>live in the TOLLS box</B> and accumulates if
            you pass more than one. A blue notice shows plaza + amount.
          </li>
          <li>
            Each toll is written to <B>NOTES</B>: <B>[HH:MM] Plaza name - $X.XX</B> — this is the
            payment record.
          </li>
          <li>
            <B>Uber / Lyft rule:</B> the toll IS recorded in TOLLS (for control), but it is{" "}
            <B>NOT added to GROSS</B> — Uber/Lyft already pay it inside the fare. Counting it would
            double-count.
          </li>
          <li>
            <B>All other trips:</B> the toll IS added to GROSS.
          </li>
          <li>
            <B>GROSS</B> = fare + extra cash + tips (+ toll, except Uber/Lyft). <B>NET</B> = GROSS −
            FEE.
          </li>
          <li>
            If a toll wasn't detected, type it manually in TOLLS and add the{" "}
            <B>[HH:MM] Plaza - $X.XX</B> line in NOTES so the record is complete.
          </li>
        </ul>
      </Section>

      <Section title="3. TOLL AUDIT (MORE) — E-ZPass reconciliation">
        <P>
          A register <B>only for E-ZPass</B>. Nothing to do with the bank.
        </P>
        <ul className="list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li>
            <B>GPS toll log:</B> automatic, built from the trip notes.
          </li>
          <li>
            <B>Scan statements:</B> extracts date, time, plaza, amount and <B>reference number</B>{" "}
            per charge. Same reference scanned twice = merged (not a duplicate).
          </li>
          <li>
            <B>Reconciliation</B> statement ↔ GPS: <B>MATCHED</B> · <B>DUPLICATE</B> ·{" "}
            <B>NO GPS MATCH</B> · <B>NOT ON STATEMENT</B>. <B>Copy report</B> button for the plain-text
            report.
          </li>
          <li>
            <B>Weekly bill:</B> detected tolls accumulate into <B>ONE bill due Friday</B> (not one
            per day). Partial payments before Friday deduct from it.
          </li>
        </ul>
      </Section>

      <Section title="4. EARNINGS — daily jobs and receivables">
        <ul className="list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li>Each completed trip appears here, grouped by platform.</li>
          <li><B>GROSS</B> / <B>NET</B> for the day, trip count, and weekly total (Mon–Sun).</li>
          <li>Trip status: <B>PENDING</B>, <B>MATCHED</B>, <B>SHORT</B>, <B>OVER</B>.</li>
          <li><B>Update receivables → Money</B> (⋯ menu) sends the day's net by platform to MONEY.</li>
          <li>Hourly rate shows on TODAY next to the daily total (green if on pace).</li>
          <li>Quick platform buttons on TODAY for faster entry; BREAK is in the ⋯ menu.</li>
          <li>
            <B>Edit trip:</B> amounts use the rolling decimal — type the digits and the point
            places itself (4025 → $40.25), in FARE and in every Edit trip box. The platform list
            in Edit trip is the same as TODAY's: same order, same clean logos, yellow frame on
            the selected one.
          </li>
          <li>
            <B>NO SHOW / CANCELED:</B> in the trip editor, a job that did not happen can be
            closed without deleting it — <B>NO SHOW</B> sets the trip to <B>$5.00</B> (it counts
            as earned) and <B>CANCELED</B> sets it to <B>$0</B>. The trip stays in the list as a
            record, marked; tap the mark again to undo. The editor also shows a discreet{" "}
            <B>Received: date · time</B> line — when that job was received/uploaded.
          </li>
          <li>
            <B>Per-hour, one single source:</B> the $/h chip on TODAY counts from the moment the
            shift starts (<B>START</B>) and uses the exact same calculation as the DASHBOARD, so
            both always agree.
          </li>
          <li>
            <B>Fixing an earlier day:</B> if you correct a trip from a previous day, that day's
            receivable in MONEY updates by itself, as long as the receivable is still in MONEY.
            A receivable you deleted never comes back on its own — only that day's{" "}
            <B>Update receivables → Money</B> button brings it back.
          </li>
        </ul>
      </Section>

      <Section title="5. MONEY — registers and projections">
        <ul className="list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li>
            <B>One register per account</B> (Quicken style). The <B>★ main account</B> is the one
            you pick in <B>DATA → ACCOUNTS</B> — tap the ★ on any account there to make it the main
            one, and use its switch to choose which accounts show in MONEY and count in
            Projections. Accounts are hidden, never deleted.
          </li>
          <li>
            <B>Real bank balance first, projected second — never mixed</B> in the same view. Only
            the projected balance may go negative.
          </li>
          <li>
            <B>Projected register:</B> OPENING BALANCE (real bank) → movements → DAY CLOSE per day
            → CLOSING BALANCE.
          </li>
          <li>
            <B>Recurring rows:</B> tap for <B>Skip this day</B> / <B>$0 this day</B>. Changing the
            date with <B>Just this time</B> moves that occurrence. Frequencies: one-time, daily,
            weekly, monthly.
          </li>
          <li>
            <B>Transfers NEVER inflate income.</B> <B>Who pays mandates:</B> platforms (Uber, Lyft,
            Empower, Gallant, AKI Mobility, TG TEXPORT, CTG, Aventus Ride) = real income. Your own
            cards/accounts moving money (UBER PRO CARD, BRANCH, bank-to-bank) = internal transfer.
          </li>
          <li>
            <B>Balance by hand:</B> tap an account's balance in MONEY and type the real balance —
            the box opens empty (placeholder $0.00), the value saves, and it counts into
            Projections' starting balance like any other balance.
          </li>
          <li>
            <B>Projections summary line:</B> the top of Projections is one line —{" "}
            <B>REAL BANK | STARTING | ENDING</B>. Tap it and the full detail opens (REAL BANK |
            PROJECTED MONTH plus the five-column strip); tap again to close it.
          </li>
          <li>
            <B>Balance Account row:</B> the first row of the Projections register is one discreet
            line, <B>Balance Account</B>. Tap it to see every switched-on account with its
            balance — the ★ main account first — and the total, which is the same starting
            balance as the strip above. Accounts switched off do not appear and do not count.
          </li>
          <li>
            <B>Checks and reconciliation:</B> a projected income row stays in the list, counting,
            past its day — until the money lands in the bank (then it leaves by itself) or you
            tap its check circle. A checked row stays visible that day marked{" "}
            <B>✓ CHECKED · NO LONGER COUNTS</B> and counts $0; from the next day it is gone, and
            tapping again the same day undoes it. When bank money matches a projection, the row
            is written under <B>✓ RECONCILED WITH THE BANK — RECORD ONLY</B> with Projected vs
            Arrived and the Difference when it is not $0.
          </li>
          <li>
            <B>Weekly band:</B> after the last row of each week (Mon–Sun) the register shows that
            week's band — <B>WEEK IN / OUT / NET</B> — plus the <B>WEEKLY TOLLS</B> line. Tolls
            live only on the WEEKLY TOLLS line and never count inside the band's OUT. Every week
            that has rows shows its band.
          </li>
          <li>
            <B>PAYABLES · LIABILITIES:</B> every recurrent bill carries its own liability
            account. Categorizing a bank payment with that bill's category writes the payment
            into the bill and subtracts from what it owes — a paid bill stays paid, and each
            account keeps its annual record (total paid and number of payments).
          </li>
          <li>
            <B>Projections palette and columns (2026-11-29):</B> the net reads in the main text
            color (<B>#F1F5FB</B>) everywhere — running balances, the monthly net dots and
            labels, and the waterfall's End bar. Blue survives only as a second data tint when
            two series share one chart; it never appears on buttons, borders or icons, and the
            cash-floor line is told apart by its dashed line, not by color. The{" "}
            <B>+ Recurrente</B> button is neutral: transparent, light border, white text. In
            the bank report, an uncategorized vendor wears a dashed neutral tag that reads{" "}
            <B>UNCATEGORIZED</B> — the word itself, not color alone. The register's columns are{" "}
            <B>DATE | DESCRIPTION | AMOUNT | RUNNING BAL.</B> with fixed minimum widths for the
            money columns, and an amount is never cut off with an ellipsis: a long amount steps
            down to 12px instead.
          </li>
        </ul>
      </Section>

      <Section title="6. REPORTS">
        <ul className="list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li>
            <B>Financial Statement:</B> income/expenses from real bank data, by date range.
          </li>
          <li>
            <B>Schedule C (DRAFT):</B> IRS form draft — a CPA must review before filing. Mileage
            fills automatically from the log.
          </li>
          <li>
            <B>Mileage log:</B> IRS format (date, destination, business purpose, miles). Starts when
            you press START; every saved trip adds pickup → dropoff.
          </li>
          <li>
            <B>Weekly vendor report:</B> spending by vendor and category, weeks grouped by month.
          </li>
          <li>
            <B>Mile modes:</B> miles are counted continuously while you move and split by mode —{" "}
            <B>business</B>, <B>commute</B> and <B>personal</B>. A home geofence (Set home) can
            mark the commute automatically.
          </li>
        </ul>
      </Section>

      <Section title="7. MORE">
        <P>
          <B>Expenses</B> (receipt scan + manual) · <B>Envelopes</B> (rent, leasing, phone) ·{" "}
          <B>Pending deposits</B> (money held by platforms) · <B>Data</B> (backup, sync, reset) ·
          this manual.
        </P>
        <P>
          <B>Menu structure (Miguel, 2026-11-29):</B> the bottom bar has six — TODAY ·
          EARNINGS · MONEY · CRM · REPORTS · MORE. Active More holds EXPENSES, CREDIT,
          DASHBOARD, COPILOT AI, DATA &amp; BACKUP, TOLL AUDIT, HOW IT WORKS and{" "}
          <B>TAX 2026</B>. At the end of More, the collapsible <B>En espera · Cajón</B>{" "}
          keeps SUMMARY and ENVELOPES saved — nothing is deleted; each opens with one
          tap when needed. <B>TAX 2026 is NOT in the Cajón:</B> by Miguel's final
          decision (2026-11-29, following Claude's design verdict) it lives in active
          More, reachable directly; when the Libro is integrated, TAX 2026 moves from
          More to <B>Libro → Fiscal</B>.
        </P>
        <ul className="list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li>
            <B>CREDIT (MORE):</B> the register of credit accounts — balance, due day, frequency
            and a payoff plan per account. An overdue account shows <B>OVERDUE</B> with its date.
          </li>
          <li>
            <B>Daily goal:</B> in <B>DATA → BOARD GOALS</B> the goal field is free-writing — erase
            the whole number and type yours; it saves when you leave the field.
          </li>
        </ul>
      </Section>

      {/* ───────────────────────────────────────────────────────────── */}
      <Section title="8. DATA & BACKUP — where data lives and how to switch phones">
        <P>
          <B>Implemented: 2026-11-13 · Author: Miguel / Copiloto V7</B>
        </P>

        <P>
          <B>Where each datum lives:</B>
        </P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li>
            <B>Trips:</B> on this phone — localStorage{" "}
            <code className="rounded bg-[#1E3558] px-1 text-[11px] text-[#F1F5FB]">ic_tip_tracker</code>{" "}
            + a copy in IndexedDB. If the browser clears the cache, IndexedDB returns the trips when
            the app opens.
          </li>
          <li>
            <B>Expenses:</B>{" "}
            <code className="rounded bg-[#1E3558] px-1 text-[11px] text-[#F1F5FB]">ic_expenses</code>{" "}
            (localStorage) + IndexedDB copy.
          </li>
          <li>
            <B>Ledger / projections / recurrings:</B>{" "}
            <code className="rounded bg-[#1E3558] px-1 text-[11px] text-[#F1F5FB]">claris_cash_flow_entries</code>{" "}
            ·{" "}
            <code className="rounded bg-[#1E3558] px-1 text-[11px] text-[#F1F5FB]">claris_scheduled_entries</code>{" "}
            (localStorage).
          </li>
          <li>
            <B>Receipt and statement photos:</B> Vercel Blob server (Vercel's file
            store). They are uploaded via{" "}
            <code className="rounded bg-[#1E3558] px-1 text-[11px] text-[#F1F5FB]">/api/receipt-image</code>{" "}
            when scanning. Each image's ID is stored inside{" "}
            <code className="rounded bg-[#1E3558] px-1 text-[11px] text-[#F1F5FB]">claris_receipts_v1</code>.
            For an IRS audit, the photos can also be uploaded to Google Drive (see step 3
            below).
          </li>
          <li>
            <B>Full backups (backup JSON):</B> the user's Google Drive — folder{" "}
            <code className="rounded bg-[#1E3558] px-1 text-[11px] text-[#F1F5FB]">
              Copiloto_Auditoria_Recibos
            </code>
            . The file includes ALL the app's data: trips, expenses, ledger, accounts,
            configuration.
          </li>
          <li>
            <B>Sync between phones (private code):</B> Vercel Blob — encrypted file{" "}
            <code className="rounded bg-[#1E3558] px-1 text-[11px] text-[#F1F5FB]">
              claris-sync-&lt;hash&gt;.enc
            </code>
            . The server only sees the hash and ciphertext; it never sees the data in clear.
          </li>
          <li>
            <B>AUTOMATIC sync between the two phones (2026-11-26):</B> no code — when Copiloto
            opens, each phone downloads the other's data and publishes its own, merged per item (the
            newest version wins; deleted items travel as a tombstone and do NOT resurrect). It covers trips,
            expenses and MONEY (ledger + recurrings). Transport: Supabase — its own table{" "}
            <code className="rounded bg-[#1E3558] px-1 text-[11px] text-[#F1F5FB]">
              finance_sync_doc
            </code>{" "}
            in the CRM project, with Miguel's session and RLS per owner (no service key);
            routes{" "}
            <code className="rounded bg-[#1E3558] px-1 text-[11px] text-[#F1F5FB]">
              /api/data/publish
            </code>{" "}
            and{" "}
            <code className="rounded bg-[#1E3558] px-1 text-[11px] text-[#F1F5FB]">
              /api/data/snapshot
            </code>{" "}
            with the usual publish key. Miguel's order (2026-11-26): do NOT wait for
            Vercel — the Blob was suspended and the finance project frozen (402), so the
            transport lives in Supabase. If a phone has no CRM session open or the cloud
            does not answer, the sync stays asleep and does NOT touch any local data. UPLOAD/RESTORE stays
            intact as a manual backup.
          </li>
          <li>
            <B>Bank (Plaid):</B> Vercel Blob — snapshot in{" "}
            <code className="rounded bg-[#1E3558] px-1 text-[11px] text-[#F1F5FB]">bank-snapshot.json</code>.
            It refreshes automatically every 5 minutes in the app.
          </li>
          <li>
            <B>Bank feed down — the accounts list never gets stuck (Miguel, 2026-11-28):</B> the
            snapshot route{" "}
            <code className="rounded bg-[#1E3558] px-1 text-[11px] text-[#F1F5FB]">/api/bank/snapshot</code>{" "}
            never answers an empty 500 again: if every source fails (Blob suspended, Supabase quota
            used up, Plaid down), it answers a valid empty snapshot flagged{" "}
            <code className="rounded bg-[#1E3558] px-1 text-[11px] text-[#F1F5FB]">feedDown</code>.
            The phone keeps the <B>last good snapshot</B> it received (
            <code className="rounded bg-[#1E3558] px-1 text-[11px] text-[#F1F5FB]">
              claris_bank_snapshot_cache_v1
            </code>
            ) and, while the feed is down, MONEY and DATA → ACCOUNTS paint that copy with its date —
            “Showing last bank data from Nov 18 — bank feed is down” — instead of dropping the bank
            accounts from every list. Tapping an account that only exists in the bank feed while it
            is down shows that same explanation on screen (the tap never dies in silence anymore),
            and every account <B>switch keeps working with or without a balance and with or without
            the feed</B> — manual accounts stay listed even at $0; the ★ primary still only moves by
            making another account primary first. Snapshot reads on the phone also carry a timeout,
            so they can never hang forever.
          </li>
          <li>
            <B>Google Drive tokens:</B> Vercel Blob —{" "}
            <code className="rounded bg-[#1E3558] px-1 text-[11px] text-[#F1F5FB]">gdrive-tokens.json</code>
            . Only the server reads them; the phone only sees whether it is connected or not.
          </li>
        </ul>

        <P>
          <B>Procedure to switch phones (step by step):</B>
        </P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li>
            <B>Step 1 — Connect Google Drive (first time only):</B> go to DATA → BACKUP →
            PHONE TRANSFER section. Tap <B>Connect Drive →</B> (small grey button at the top
            right). Google asks permission to "see and manage only the files this
            app created". Accept. The app returns and the button changes to{" "}
            <B>✓ Drive · disconnect</B>.
          </li>
          <li>
            <B>Step 2 — UPLOAD to Drive:</B> tap <B>UPLOAD TO DRIVE</B>. The app builds the
            full backup and uploads it directly to Google Drive without downloading anything to the phone.
            The file stays in the folder{" "}
            <code className="rounded bg-[#1E3558] px-1 text-[11px] text-[#F1F5FB]">
              Copiloto_Auditoria_Recibos
            </code>{" "}
            with name{" "}
            <code className="rounded bg-[#1E3558] px-1 text-[11px] text-[#F1F5FB]">
              copiloto-respaldo-YYYY-MM-DD.json
            </code>
            . If a file with the same name already exists, it is overwritten.
          </li>
          <li>
            <B>Step 3 — On the other phone, open the app and connect Drive:</B> same as step
            1. Use the same Google account.
          </li>
          <li>
            <B>Step 4 — RESTORE from Drive:</B> tap <B>RESTORE DRIVE</B>. The app lists
            the available backups in the folder. Choose the desired file (the most recent
            appears first). A summary is shown: date, # entries, # expenses, # trips. Tap{" "}
            <B>YES, RESTORE</B> to confirm. The app reloads and ends up identical to the original
            phone.
          </li>
          <li>
            <B>Without Drive connected:</B> the UPLOAD button downloads the JSON file to the phone (same
            as before). The RESTORE button asks to choose a local file. Both modes keep
            working.
          </li>
        </ul>

        <P>
          <B>Procedure for receipt and statement photos (IRS audit):</B>
        </P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li>
            Scan a receipt or statement with the camera from EXPENSES → camera button. The photo is
            uploaded to Vercel Blob automatically and the AI extracts amount, date, vendor.
          </li>
          <li>
            To have them in Google Drive (recommended for audit): upload the full backup
            with UPLOAD TO DRIVE — the backup JSON contains the IDs of all the images, which are on
            the Vercel Blob server. The photos themselves can be downloaded from DOWNLOAD ALL (FULL
            BACKUP) or from the expense register.
          </li>
          <li>
            <B>Folder in Drive:</B>{" "}
            <code className="rounded bg-[#1E3558] px-1 text-[11px] text-[#F1F5FB]">
              Copiloto_Auditoria_Recibos
            </code>{" "}
            — a name designed to immediately identify that it is audit documentation.
          </li>
        </ul>

        <P>
          <B>New API routes (implemented 2026-11-13):</B>
        </P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li>
            <code className="rounded bg-[#1E3558] px-1 text-[11px] text-[#F1F5FB]">GET /api/gdrive/status</code>{" "}
            → whether Drive is connected.
          </li>
          <li>
            <code className="rounded bg-[#1E3558] px-1 text-[11px] text-[#F1F5FB]">GET /api/gdrive/auth</code>{" "}
            → starts the Google OAuth2 flow.
          </li>
          <li>
            <code className="rounded bg-[#1E3558] px-1 text-[11px] text-[#F1F5FB]">GET /api/gdrive/callback</code>{" "}
            → Google redirects here after authorizing; saves tokens in Vercel Blob.
          </li>
          <li>
            <code className="rounded bg-[#1E3558] px-1 text-[11px] text-[#F1F5FB]">POST /api/gdrive/upload</code>{" "}
            → uploads a file to the Drive folder.
          </li>
          <li>
            <code className="rounded bg-[#1E3558] px-1 text-[11px] text-[#F1F5FB]">GET /api/gdrive/restore</code>{" "}
            → lists or downloads Drive backups.
          </li>
          <li>
            <code className="rounded bg-[#1E3558] px-1 text-[11px] text-[#F1F5FB]">DELETE /api/gdrive/disconnect</code>{" "}
            → deletes the tokens (disconnects Drive).
          </li>
          <li>
            <code className="rounded bg-[#1E3558] px-1 text-[11px] text-[#F1F5FB]">
              GET/POST/DELETE /api/sync
            </code>{" "}
            → sync between phones. <B>Fixed 2026-11-13</B>: it previously used Supabase (quota
            exhausted); now it uses Vercel Blob.
          </li>
        </ul>

        <P>
          <B>Environment variables required in Vercel (for Google Drive):</B>
        </P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li>
            <code className="rounded bg-[#1E3558] px-1 text-[11px] text-[#F1F5FB]">GOOGLE_CLIENT_ID</code>{" "}
            — from Google Cloud Console, OAuth2 project.
          </li>
          <li>
            <code className="rounded bg-[#1E3558] px-1 text-[11px] text-[#F1F5FB]">GOOGLE_CLIENT_SECRET</code>{" "}
            — same project.
          </li>
          <li>
            <code className="rounded bg-[#1E3558] px-1 text-[11px] text-[#F1F5FB]">GOOGLE_REDIRECT_URI</code>{" "}
            = https://claris-lime.vercel.app/api/gdrive/callback
          </li>
          <li>
            <code className="rounded bg-[#1E3558] px-1 text-[11px] text-[#F1F5FB]">BLOB_READ_WRITE_TOKEN</code>{" "}
            — Vercel Blob (already configured; also used by bank snapshot and receipt images).
          </li>
        </ul>

        <P>
          <B>Security notes:</B> the backup JSON is not encrypted (it is a private file in your
          personal Drive). The sync between phones IS encrypted with AES-GCM-256 derived from your
          private code — the server never sees the data in clear. The Drive tokens are stored
          in Vercel Blob with an unguessable name and only the server reads them.
        </P>
      </Section>

      <Section title="9. TAXES 2026 — Schedule C and self-employment">
        <P>All figures come from trips and business-classified expenses. A CPA must review before filing.</P>
        <ul className="list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li><B>Official forms:</B> Schedule C, Schedule SE, Form 1040, Form 8995. Open from REPORTS → Tax Worksheet.</li>
          <li><B>Tax Worksheet:</B> REPORTS shows auto-filled lines you can edit. PDFs open in a new tab.</li>
          <li><B>Mileage 2026:</B> $0.725/mi (Jan–Jun), $0.76/mi (Jul–Dec).</li>
          <li><B>SE tax:</B> 15.3% on net profit. Half is deductible.</li>
          <li><B>QBI:</B> 20% deduction on qualified business income.</li>
          <li><B>Social Security wage base 2026:</B> $184,500.</li>
          <li><B>Vehicle:</B> choose standard mileage OR actual expenses — not both.</li>
          <li><B>Always deductible:</B> tolls, parking, platform fees, transfer fees, business supplies.</li>
          <li><B>Data flow:</B> trips → line 1; fees → line 10; business expenses → category lines; net → Schedule SE.</li>
          <li><B>Weekly:</B> REPORTS → This week / Last week. Set aside ~25–30% of net for taxes.</li>
          <li>Only <B>business</B> expenses count. Personal and unclassified do not.</li>
          <li>Outstanding receivables are not income until received.</li>
        </ul>
      </Section>

      <Section title="10. Standing rules">
        <ul className="list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li>
            <B>Steady:</B> screens are fixed — no lateral shifting when typing, on every screen.
          </li>
          <li>
            <B>Privacy:</B> money amounts start hidden (••••••); each one shows with its own tap.
          </li>
          <li>
            <B>One place per fact:</B> each piece of data lives in a single place, no duplicates
            across views.
          </li>
          <li>
            <B>Approval first:</B> the assistant suggests; bulk changes to the ledger wait for your
            approval.
          </li>
          <li>
            <B>Deployed ≠ done:</B> done = you see it and confirm it on your phone.
          </li>
        </ul>
      </Section>


      <Section title="11. CRM COPILOTO V7 — OFFICIAL PROJECT CONTINUITY">
        <P>
          <B>Updated: 2026-11-26 · Reference document for Miguel and all agents.</B>
          This section is the CRM's continuity source. Read it fully before researching,
          modifying code, databases, permissions or deployments. Do not assume or invent states.
        </P>

        <P>
          <B>Current CRM cloud status — 2026-11-26:</B> Phase 1 is live in production. Section 19
          is the controlling record for the CRM cloud connection. Earlier statements in sections
          11–18 that describe CRM cloud sync, Supabase access or Auth as pending were written before
          that deployment and are superseded for the clients/reservations connection; they remain
          dated history for the other features they discuss.
        </P>

        <P><B>Module identity and location:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li>Canonical name: <B>CRM Copiloto V7</B>. “B7” was a dictation/writing confusion; use V7.</li>
          <li>The CRM is a module inside Copiloto V7 / the Claris application; do not create a separate application.</li>
          <li>Identified repository: <B>transittaxmc-create/claris</B>. Main interface file: <B>components/copiloto/crm-screen.tsx</B>.</li>
          <li>User access: open <B>More → Client management → CRM</B>. The CRM stays inside More; do NOT add it as a new icon to the bottom menu or alter the existing options.</li>
          <li>This official record is in <B>More → Help → How it works</B>, in the file <B>components/copiloto/how-it-works-screen.tsx</B>.</li>
        </ul>

        <P><B>Master file — initial conversation, agreed vision and scope:</B></P>
        <P>
          The starting point on 2026-11-25 was to add a CRM function to the Claris application
          that already exists and store client information there. The owner's decision
          was to continue inside that same application and repository: do NOT create another application,
          another repository or a parallel system. The correct name is <B>Copiloto V7 CRM</B>.
          This CRM must be developed as its own module, without interfering with the financial product
          that already works in Claris.
        </P>
        <P>
          The recovered initial vision contemplates centralized management of clients and contacts,
          files/cases, services, documents, appointments, tasks, activities and history. The
          business entities proposed to structure that base were profiles,
          organizations, memberships, clients, contacts, services, transportation jobs,
          tax cases, documents, appointments, tasks and activity records. <B>Important:</B>
          that list was a structure proposal; it does not mean those tables are already created
          in Supabase. Verify the real schema before claiming it exists.
        </P>
        <P>
          The planned experience must make it possible to know who each client is, how to contact them,
          what service or matter they have, what was discussed, what documents are missing, what the next
          action is and when to contact them again. The history must give continuity to each
          relationship and avoid losing conversations or follow-ups. The files,
          documents, appointments, tasks and activity functions are part of the scope to develop; the first
          current CRM screen does not yet implement all of that scope.
        </P>

        <P><B>Communication channels and integrations — record as pending scope:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li><B>Calls and email:</B> the current version already allows opening the phone dialer through tel: and email through mailto: from the client record. Do not confuse these actions with a phone switchboard or an integrated email system.</li>
          <li><B>SMS / text messages:</B> must be contemplated as a CRM communication channel for conversations and follow-up with clients. There is no provider, sending number, credentials, API or verified send/receive flow in the project as of 2026-11-25. Do not claim SMS is connected.</li>
          <li><B>WhatsApp Business:</B> must be contemplated as a business messaging integration, separate from personal WhatsApp. The Meta account/Business Portfolio, business number, verification, official provider/API, templates when applicable, client consent, reply reception and conversation recording in the history must be researched and defined. There is no confirmed provider, account, number, credentials or connection yet.</li>
          <li><B>Unified history:</B> design objective: that registered calls, emails, SMS and WhatsApp messages that get integrated stay associated with the contact/client and their activity, with date, channel, direction (inbound/outbound) and result. This is a product specification pending implementation, not a current capability.</li>
          <li><B>Automations:</B> plan reminders and follow-up tasks related to contact dates, appointments, pending documents and overdue tasks. Define rules, times, time zone, preferences and consent before activating automatic sends.</li>
          <li><B>Notifications:</B> a first local version documented below already exists: manual test on this device and notice of overdue/today follow-ups when the CRM is opened. This does NOT yet equal automatic appointment reminders or scheduled remote push with the app closed.</li>
          <li><B>Providers:</B> do not select or invent Twilio, Meta Cloud API or another provider as a decision taken. Research options and costs when the time comes; document the decision and its credentials as server secret variables, never on the client.</li>
        </ul>

        <P><B>Map of locations, projects and reference links:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li><B>Existing application:</B> <a className="text-[#4C8DFF] underline" href="https://claris-lime.vercel.app/" target="_blank" rel="noreferrer">https://claris-lime.vercel.app/</a> — Claris URL previously shared by the owner. Do not assume this domain automatically receives every deployment of the Vercel project called claris.</li>
          <li><B>GitHub — repository:</B> <a className="text-[#4C8DFF] underline" href="https://github.com/transittaxmc-create/claris" target="_blank" rel="noreferrer">https://github.com/transittaxmc-create/claris</a> — owner/organization <B>transittaxmc-create</B>, repository <B>claris</B>, observed production branch <B>main</B>.</li>
          <li><B>CRM UI:</B> <a className="text-[#4C8DFF] underline" href="https://github.com/transittaxmc-create/claris/blob/main/components/copiloto/crm-screen.tsx" target="_blank" rel="noreferrer">components/copiloto/crm-screen.tsx</a>.</li>
          <li><B>This manual / continuity:</B> <a className="text-[#4C8DFF] underline" href="https://github.com/transittaxmc-create/claris/blob/main/components/copiloto/how-it-works-screen.tsx" target="_blank" rel="noreferrer">components/copiloto/how-it-works-screen.tsx</a>.</li>
          <li><B>Container component:</B> <B>CopilotoApp</B> inside the Next.js 16 application. The CRM entry must follow the already agreed navigation <B>More → Client management → CRM</B>.</li>
          <li><B>Vercel — project deployed in this session:</B> <a className="text-[#4C8DFF] underline" href="https://vercel.com/island-city/claris" target="_blank" rel="noreferrer">https://vercel.com/island-city/claris</a> — name <B>claris</B>, ID <B>prj_EaOp8GqqgF0i4BBEp3CJSY8phcKW</B>, connected to the GitHub repository above.</li>
          <li><B>Last registered production deployment:</B> <a className="text-[#4C8DFF] underline" href="https://claris-lime.vercel.app/" target="_blank" rel="noreferrer">https://claris-lime.vercel.app/</a> — alias of the Vercel project <B>claris</B>; deployment <B>dpl_DyeTiM8ricAkko4eREZSVJPG51nT</B>, status READY; commit <B>21a0a86230ffca0b9675194c36ab2f86c80d28c6</B>. Preview: <a className="text-[#4C8DFF] underline" href="https://claris-9g25myvvb-island-city.vercel.app" target="_blank" rel="noreferrer">claris-9g25myvvb-island-city.vercel.app</a>.</li>
          <li><B>Other Vercel project:</B> <B>claris-lime</B> is a separate project in Vercel connected to the same repository. It must not be said that the last deployment updated claris-lime; verify the project and its last deployment before publishing there or changing domains.</li>
          <li><B>CRM-exclusive Supabase:</B> Project ID <B>mimgwleghecseoymgdug</B>; project URL <a className="text-[#4C8DFF] underline" href="https://mimgwleghecseoymgdug.supabase.co" target="_blank" rel="noreferrer">https://mimgwleghecseoymgdug.supabase.co</a>. Direct dashboard access: <a className="text-[#4C8DFF] underline" href="https://supabase.com/dashboard/project/mimgwleghecseoymgdug" target="_blank" rel="noreferrer">open CRM project</a>. This is the CRM-only Supabase project used by the production CRM CLOUD connection described in section 19.</li>
          <li><B>Finance Supabase (do NOT use for CRM):</B> Project ID <B>zrcnpmipdhpjdjkfrrgt</B>. It belongs to Claris / Island City Transit and must remain isolated.</li>        </ul>

        <P><B>Personal operating model — single owner and human approval:</B></P>
        <P>
          This CRM is designed mainly for Miguel as the individual operator of his client
          portfolio, not for a large company with hundreds of employees. The first version must
          prioritize simplicity, speed on the phone, low operating cost, privacy and direct
          control. Prepare roles and permissions to grow later, but do not introduce unnecessary
          enterprise complexity into the initial experience.
        </P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li><B>Unified inbox:</B> objective of receiving in a single record the incoming messages by SMS and WhatsApp Business and, when integrated, email. Show client, channel, date, conversation and history.</li>
          <li><B>Reply assistant:</B> when a message arrives, the AI can summarize it and prepare a reply draft using the client's history and permitted data. Miguel reviews, edits and taps <B>APPROVE &amp; SEND</B>. By default, the AI does NOT send external replies automatically. Human approval is mandatory unless Miguel later authorizes specific, limited automations.</li>
          <li><B>Owner notification:</B> notify Miguel of a new conversation, upcoming appointment, new order/request, received document and overdue follow-up. The notification must open the corresponding record or conversation directly.</li>
          <li><B>Client notification:</B> confirmations and reminders through the channel the client chose and authorized. Keep internal owner notices and external client messages separate.</li>
          <li><B>Appointments:</B> when creating or changing an appointment, save date, time, time zone, client, service, location and status. Schedule an internal reminder to Miguel; offer confirmation/reminder to the client only if consent and an enabled channel exist. Handle cancellation and rescheduling.</li>
          <li><B>Follow-ups:</B> each client can have a next action, date/time, owner (initially Miguel), priority and status. The CRM must create notices before the due date and show a list of today's/overdue tasks.</li>
          <li><B>Consent record:</B> save per contact and per channel whether they authorized SMS, WhatsApp and email; date/time, method and scope (transactional/service or marketing), plus opt-outs and preferences. Do not assume that having the phone number or having written once equals accepting promotional campaigns.</li>
          <li><B>Broadcast/campaigns:</B> allow selecting a group of clients and preparing a campaign, but validate consent per channel, exclusions, opt-outs, limits and content before sending. Include preview, recipients, count, a test to Miguel and final confirmation. Never send to the whole address book by default.</li>
        </ul>

        <P><B>Digital card and QR — functional requirement:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li>Create a professional digital card for Miguel/the business with name, brand/logo, services, phone, email, website and contact buttons. It must look good on mobile and be shareable by SMS, WhatsApp or email.</li>
          <li>Generate a secure public link and a QR that opens that card. Offer actions to share the link/QR and for the client to save the contact as a vCard (.vcf).</li>
          <li>Allow scanning another person's QR or card to start creating a contact, show the detected data and ask for confirmation before saving it. Avoid duplicates and do not import data silently.</li>
          <li>Define which card data is public and allow updating it without changing the QR/link. Do not expose private notes or CRM data on the public card.</li>
        </ul>

        <P><B>Orders, services, payments and routes — connected flow to review:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li>The owner indicated there is another work/project started, still incomplete, related to receiving requests/orders, payments and route calculation. Before creating a second function, locate and audit that existing work in the repository and in the history.</li>
          <li>Target flow: client sends request/order → CRM creates a pending record → receipt confirmation to the client (if the channel is authorized) → notice to Miguel → Miguel reviews and calls/prepares a quote → calculates route/price per the existing rules → sends proposal → records acceptance/payment → updates the job status → follow-up and closing.</li>
          <li>The initial confirmation must say the request was received, not that the service is confirmed or paid. Separate states: received, in review, quoted, awaiting approval, approved, payment pending, paid, scheduled, in progress, completed and cancelled, adjusted to the existing project.</li>
          <li>Integrate payments only after identifying the provider and the module already started. Do not store full card numbers or sensitive payment data in CRM tables; use the provider's checkout/tokenization. Do not touch Claris's personal finance functions.</li>
          <li>Route, distance, time and price calculation must reuse the existing project if applicable. Do not invent fares or duplicate a route engine without first auditing the existing files and rules.</li>
        </ul>

        <P><B>Notification architecture — product definition:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li><B>Push to the owner:</B> web push from the server through device subscription, explicit permission, service worker and keys/credentials stored only on the server. Each notification must include event type, related record, date and internal link. Save several subscriptions if Miguel uses more than one device.</li>
          <li><B>iPhone:</B> to receive Web Push from this web application on iOS/iPadOS, the user must add the web app to the home screen and accept notifications; Apple documents Web Push for web apps added to the Home Screen since iOS 16.4. Test on the real iPhone. Do not promise delivery if the user does not install/authorize or the system blocks notices.</li>
          <li><B>Scheduling:</B> appointments and follow-ups require server-side scheduled jobs and the correct time zone; do not depend on the page being open or on browser timers. Avoid duplicate notices with idempotent keys and allow snoozing/completing.</li>
          <li><B>Independent channels:</B> push is for the owner/app; SMS, WhatsApp and email are external channels for the client. A failure of one channel must not delete the event or prevent it from appearing in the CRM inbox.</li>
          <li><B>Audit:</B> record event created, recipient, channel, verified consent, approved message, provider, send ID, status/delivery/failure and opt-out. Protect personal data and do not store tokens in the frontend.</li>
        </ul>

        <P><B>Practical US messaging rules — validate before activating campaigns:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li>For application-to-person SMS to US numbers through a local 10-digit number, providers/carriers require A2P 10DLC registration. The brand and campaign, purpose, samples and verifiable consent process must be configured before sending production traffic. See the official guide: https://www.twilio.com/docs/messaging/compliance/a2p-10dlc.</li>
          <li>Save and respect STOP/UNSUBSCRIBE and other opt-outs; do not send campaigns again to anyone who opted out. Keep sender identification and a HELP/STOP mechanism per channel/provider. Service and marketing messaging must be labeled separately and reviewed under the applicable rules.</li>
          <li>WhatsApp Business Platform requires configuring the business account, number, permissions and approved templates when applicable; review Meta's current rules before programming sends outside the permitted window. Do not confuse WhatsApp Business App with API access to integrate it into the CRM.</li>
          <li>Email must also record preferences, opt-outs and bounces; separate service messages from promotions and keep identification/sender and opt-out links for commercial communications under the applicable regulations.</li>
          <li>The application must block sending if required consent is missing, the channel is opted out or the recipient is not eligible. A broadcast always requires recipient review and Miguel's final approval.</li>
        </ul>


        <P><B>Local implementation record — PWA and owner notices (2026-11-25):</B></P>
        <P>
          This update supersedes the previous state that indicated there were still no
          manifest or service worker. The local base is being built first, without waiting for the
          CRM Supabase authorization. Client information keeps being stored in the existing
          key <B>claris_crm_clients_v1</B>; this update does not migrate, delete or replace
          those data and does not modify the finance module.
        </P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li><B>Manifest:</B> <B>app/manifest.ts</B> is added, published by Next.js as <B>/manifest.webmanifest</B>, with name Copiloto V7, standalone mode, theme color and root start point. app/layout.tsx declares the manifest and keeps the existing Apple configuration.</li>
          <li><B>Service worker:</B> <B>public/sw.js</B> is added with install/activation, push event reception, notification display and tap action to open the indicated route. The worker is client infrastructure; by itself it does not send notifications or schedule appointments.</li>
          <li><B>CRM panel:</B> <B>components/copiloto/crm-notifications.tsx</B> registers the worker, shows the support/permission state, requests permission only after the user taps the button and allows sending a local test notification. It is integrated in <B>components/copiloto/crm-screen.tsx</B>.</li>
          <li><B>Real scope of this phase:</B> service worker registration and test notification require a compatible browser and granted permission. Also, when the CRM is opened, if there are nextContact dates overdue or today, a grouped local notice is presented at most once a day. This check only runs when the CRM is open; it is not a background scheduler. On iPhone, Web Push requires installing Copiloto on the home screen and granting permission from the installed web app. It has not yet been tested on the physical iPhone.</li>
          <li><B>Remote push still pending:</B> there is still no server-persisted Push subscription, VAPID keys, send endpoint, appointment cron/job or delivery provider. Therefore no notice with the application closed is promised for real events until that backend phase is completed. Appointment/follow-up events are not created at this stage either.</li>
          <li><B>Security and limits:</B> the browser contains no secrets; no SDK is installed and Supabase is not accessed; no SMS, WhatsApp or email are sent. The AI does not send external messages. Existing CRM data remains in local storage.</li>
          <li><B>Files changed in this advance:</B> <B>app/manifest.ts</B> (new), <B>public/sw.js</B> (new), <B>components/copiloto/crm-notifications.tsx</B> (new), <B>app/layout.tsx</B>, <B>components/copiloto/crm-screen.tsx</B> and this manual.</li>
          <li><B>Publication of this phase:</B> commit <B>67f2cb32ff4f8dd43cf01fb2dae8d2db4017fb02</B>, Vercel deployment of the <B>claris</B> project in <B>READY</B> state; production alias includes <B>https://claris-lime.vercel.app</B>. The build reported successful compilation and generated the <B>/manifest.webmanifest</B> route. The separate Vercel project called <B>claris-lime</B> has no Git connected and is not the deployment serving that alias; its independent attempt failed while provisioning resources, so it is not considered a production source.</li>
          <li><B>External verification pending:</B> the production build confirmed compilation and generation of the manifest route, but the HTTP reading tools could not inspect the published endpoints. Confirm in the iPhone browser that <B>/manifest.webmanifest</B> and <B>/sw.js</B> answer, activate permission and tap the test. Remote push delivery and notices with the app closed remain pending VAPID, subscription persistence and a backend job.</li>

        </ul>

        <P><B>Stack and configuration to verify before continuing:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li>Application: Next.js 16, React and main component <B>CopilotoApp</B>, in the repository <B>transittaxmc-create/claris</B>.</li>
          <li><B>Supabase client stack:</B> <B>@supabase/supabase-js</B> and <B>@supabase/ssr</B> are installed and locked. The CRM uses browser/server Supabase clients and <B>proxy.ts</B> to refresh the CRM session; do not reinstall or duplicate them.</li>
          <li><B>CRM cloud variables:</B> Vercel uses <B>NEXT_PUBLIC_CRM_SUPABASE_URL</B> and <B>NEXT_PUBLIC_CRM_SUPABASE_PUBLISHABLE_KEY</B> for the CRM-only project <B>mimgwleghecseoymgdug</B>. No CRM service-role key is used in the browser or by the CRM state route. Never copy the finance project credentials or expose secret keys to the browser.</li>
          <li><B>CRM Supabase access:</B> verified for Phase 1. The production app connects only to the CRM project <B>mimgwleghecseoymgdug</B>; the finance project remains separate and untouched.</li>
        </ul>

        <P><B>Decision state — confirmed, proposed and pending:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li><B>Confirmed by the owner:</B> CRM inside the existing Claris; name V7; separate Supabase for CRM; finance and Plaid intact; access through More → Client management → CRM; do not add an option to the bottom menu.</li>
          <li><B>Implemented and verified in code:</B> initial clients screen with create/edit/delete, search, filters, statuses, notes, follow-up date, tel: and mailto: buttons, local storage in <B>claris_crm_clients_v1</B>, <B>CRM CLOUD</B> panel, Auth and sync with the CRM's exclusive Supabase.</li>
          <li><B>Proposed, not confirmed as created:</B> future relational expansion with profiles, organizations, memberships, contacts, services, transportation jobs, tax cases, documents, appointments, tasks and activity. The current clients/reservations tables, Auth and RLS are created and connected.</li>
          <li><B>Still pending:</B> the owner’s own account sign-in and visual confirmation on his phone; complete client files/documents/appointments/tasks; SMS and WhatsApp Business; automatic reminders; and a background push test. CRM cloud access, Auth, RLS and the idempotent upload of local clients/reservations are no longer pending for Phase 1.</li>
          <li><B>Not decided / not recovered:</B> SMS provider, WhatsApp provider/API, business number, Meta accounts/credentials, costs, templates, campaign rules and detailed consent. Do not ask the owner again for information that already appears in chats or links; first review the history and the available connected accounts.</li>
        </ul>

        <P><B>Objective and scope:</B></P>
        <P>
          Build a professional CRM to organize clients and prospects, contacts,
          conversations, notes, follow-up, appointments, documents and tasks. The CRM must be an
          independent module in its data and permissions, even though it shares the application and its
          navigation. Keep the experience light: do not read or load CRM records until
          the user opens the module. The screen mounts when tab === CRM; do not claim that
          bundle division/code-splitting exists without verifying it.
        </P>

        <P><B>What currently exists — verified in the code:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li><B>components/copiloto/crm-screen.tsx</B> implements client create, edit and delete; search by name, company, phone and email; filters and counters.</li>
          <li>Current fields: name, company, phone, email, status, source, notes/interaction history, next contact date and creation date.</li>
          <li>Current statuses: Lead, Active, Follow-up and Inactive. Sources: Referral, Website, Social media, Returning client, Walk-in and Other.</li>
          <li>Available actions: call by phone, send email, open detail, edit and delete client.</li>
          <li><B>Local cache:</B> clients still use <B>claris_crm_clients_v1</B> in localStorage as the on-device cache. The cloud connection never deletes localStorage.</li>
          <li><B>CRM CLOUD:</B> with an active session, clients sync with the CRM-only Supabase project. Local-only clients upload with the same ids; when the same id exists in both places, the cloud version controls. Without a session, the CRM remains fully local.</li>
        </ul>

        <P><B>Supabase — mandatory separation:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li>Supabase project destined exclusively to CRM V7, per the owner's information: <B>mimgwleghecseoymgdug</B>. Access and project identity must be verified before running changes.</li>
          <li>Claris / Island City Transit finance project: <B>zrcnpmipdhpjdjkfrrgt</B>. It is different and must NOT be used to store CRM data.</li>
          <li><B>Current status:</B> CRM Supabase access and the production connection are verified. The earlier 2026-11-25 access problem is superseded by section 19.</li>
          <li>The independent CRM tables <B>public.crm_clients</B> and <B>public.crm_reservations</B>, their relations and indexes, Auth and the per-owner RLS policies are already created and connected. Do not recreate or duplicate them.</li>
          <li>The upload from localStorage is idempotent: local-only records upload with the same ids and localStorage is kept as cache. Verify counts when connecting the owner's real account; do not delete local records.</li>
        </ul>

        <P><B>NOTIFICATIONS AND MESSAGING REPORT — updated 2026-11-25:</B></P>
        <P>
          This section records both the technical push-to-owner implementation and the agreed
          workflow to centralize client messages. Always differentiate what already
          exists in code from what still requires a physical test, calendar or external provider.
        </P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li><B>PWA base and permission:</B> <B>app/manifest.ts</B> defines Copiloto V7 as an installable web app; <B>app/layout.tsx</B> declares the manifest and Apple metadata; <B>public/sw.js</B> registers install/activation, push reception and notification click. On iPhone, Copiloto must be added to the Home Screen, the installed app opened and permission granted from an owner action.</li>
          <li><B>Local test kept:</B> <B>components/copiloto/crm-notifications.tsx</B> keeps a local test through <B>showNotification</B>. This only tests the notification generated on the device; it does not prove remote delivery.</li>
          <li><B>Remote push implemented in code:</B> <B>lib/crm-push.ts</B> generates an ES256 VAPID JWT and encrypts the Web Push content with AES-128-GCM in the <B>aes128gcm</B> format. No npm dependency was added; it uses <B>node:crypto</B> and the <B>@vercel/blob</B> package that was already installed.</li>
          <li><B>Subscriptions:</B> <B>POST /api/crm/push/subscribe</B> saves the device subscription; <B>DELETE</B> allows removing it. The subscriptions file is encrypted with AES-256-GCM before being saved in Vercel Blob. The Blob document is public under the existing storage mode, but it contains only encrypted data; the encryption key remains a server secret variable. Current limit: 10 devices.</li>
          <li><B>Public configuration:</B> <B>GET /api/crm/push/config</B> delivers only the public VAPID key and the configuration state; it never exposes the private VAPID key or the encryption key.</li>
          <li><B>Remote push test:</B> <B>POST /api/crm/push/test</B> sends a notification from the server directly to the subscription of the device requesting the test. A positive HTTP response confirms acceptance by the push service, but final delivery must be verified by seeing the notice on the real iPhone.</li>
          <li><B>Reliable backend sending:</B> <B>POST /api/crm/push/send</B> sends to the registered subscriptions and requires <B>Authorization: Bearer</B> with <B>CRM_PUSH_SEND_SECRET</B>. This endpoint is for future automations/webhooks; that secret must not be placed in the browser.</li>
          <li><B>Vercel variables created for the correct project:</B> <B>CRM_PUSH_VAPID_PUBLIC_KEY</B>, <B>CRM_PUSH_VAPID_PRIVATE_KEY</B>, <B>CRM_PUSH_STORE_SECRET</B>, <B>CRM_PUSH_SUBJECT</B> and <B>CRM_PUSH_SEND_SECRET</B>. They were configured in Production, Preview and Development. The private values are not copied into this manual or GitHub. <B>BLOB_READ_WRITE_TOKEN</B> already existed and is reused. Supabase was not changed and the finance Supabase was not used.</li>
          <li><B>CRM interface:</B> <B>components/copiloto/crm-notifications.tsx</B> registers the service worker, requests permission only after a button tap, creates/recovers the PushManager subscription, registers it on the server and offers separate buttons for remote test and local test. If a subscription already exists on the phone, it tries to sync it with the server when the CRM is opened.</li>
          <li><B>Route protection:</B> the subscription and test endpoints verify that the request origin is the same site. The remote test sends only to the subscription that requests it, not to all devices. General sending requires the backend secret. Subscriptions are encrypted at rest.</li>
          <li><B>Verification state — updated 2026-11-25:</B> Miguel confirmed a successful physical LOCAL test on his iPhone: he activated <B>Enable Testing</B>, tapped <B>Local Test</B> and received the device notification. This verifies that the service worker / showNotification can show a local notification on that iPhone. <B>Do not confuse with a remote test:</B> remote delivery server → Push Service → iPhone still requires independent explicit confirmation; it also does not yet prove automatic notifications for appointments, messages or tasks.</li>
          <li><B>iPhone and persistent banner:</B> iOS controls the presentation and duration of notifications. A PWA cannot draw a permanent floating banner/bubble on top of another application or keep its own light outside Claris. <B>requireInteraction</B> is requested where the system admits it, but iOS may ignore it. Closing/dismissing a system notification must not mean the future CRM message is resolved; the persistent inbox and its counter must live inside the CRM.</li>
          <li><B>Existing follow-ups:</B> <B>components/copiloto/crm-screen.tsx</B> checks <B>claris_crm_clients_v1</B> when the CRM opens/mounts and notifies of non-inactive clients whose <B>nextContact</B> date is today or earlier, at most once a day with <B>claris_crm_followup_notice_v1</B>. This check does not run in the background while the CRM is closed.</li>
          <li><B>Appointments and trips:</B> there is still no appointment/event model connected to push, no finished CRM calendar, no scheduled job/cron and no automatic reminder 30 minutes before a pickup. The send endpoint already serves as a secure base, but no scheduling or appointment rules are implemented.</li>
        </ul>

        <P><B>Device test record — 2026-11-25:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li><B>Action performed by Miguel:</B> he activated the <B>Enable Testing</B> control and ran <B>Local Test</B> from the CRM notifications screen.</li>
          <li><B>Reported result:</B> the notification appeared and was received on the physical iPhone. Result: <B>LOCAL TEST = PASS (confirmed by the owner)</B>.</li>
          <li><B>Scope:</B> local device test; it is not evidence of remote delivery or automatic triggers by appointments. Do not record as an approved remote test.</li>
          <li><B>Next validation:</B> run and confirm <B>Remote Push Test</B> separately; then test a real appointment event with the app closed and verify time, recipient, link to the record and absence of duplicates.</li>
        </ul>

        <P><B>Message workflow — requirements confirmed by the owner:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li><B>Single inbox:</B> the objective is to centralize incoming SMS and WhatsApp Business messages inside the CRM, so Miguel does not have to check different applications while working with another platform. Each message must create a conversation/pending item associated with the client, with channel, sender, date/time, original message and status.</li>
          <li><B>Never lose pending items:</B> dismissing or closing the iPhone banner/notification must never delete or resolve the message. The message must remain in a CRM inbox with a visible counter until Miguel answers it or explicitly closes it.</li>
          <li><B>Alert during another app:</B> when a message arrives, the server must send push even if Claris is closed. The system notification may be seen over the work application; iOS decides whether it appears as a banner, how long it lasts and whether it stays in Notification Center. Do not promise a persistent floating overlay on top of all apps.</li>
          <li><B>Reply with approval:</B> the CRM can prepare and queue an editable draft only after Miguel approves it. The current control is <B>Approve &amp; Queue — NOT SENT</B>; no SMS is transmitted until a real sender is connected and verified. He can postpone, ignore or call the client.</li>
          <li><B>Reservation confirmation:</B> the draft must explain precisely what is confirmed: date/day, time, pickup address, destination if provided and service type. If an essential datum is missing, warn and request clarification; do not confirm an incomplete reservation or invent details.</li>
          <li><B>Alternative action:</B> allow calling the client directly. If Miguel marks the call as made, record the action and result in the history, without sending an automatic SMS/WhatsApp.</li>
          <li><B>Minimum states:</B> pending, in review, waiting for client data, draft ready, sent (with provider ID/status when it exists), call made and closed/cancelled. Only mark sent after the provider accepts the send; delivery/read is recorded only if the provider reports it.</li>
          <li><B>Pending reminders:</B> order by urgency/age and allow configurable later notices. Closing the alert does not change the message's state. Add an “I am driving” mode so no phone interaction is required during a trip.</li>
          <li><B>Discreet indicator:</B> inside the CRM there must be a counter/indicator of pending messages and a list that survives the app closing. The icon badge or additional reminders will only be used if iOS and the PWA really support them; do not assume a universal floating dot exists.</li>
          <li><B>SMS privacy:</B> SMS arriving in the iPhone's personal Messages app cannot be automatically imported into a web PWA. To centralize them, a business number/channel and an SMS provider/API with webhooks will be needed. WhatsApp requires WhatsApp Business Platform/API; the personal WhatsApp app does not automatically connect to the CRM.</li>
          <li><B>Providers not decided:</B> Twilio, another SMS provider or a WhatsApp provider is not selected. Research options, costs, business number, Meta configuration, consents and applicable rules before activating real messages.</li>
          <li><B>Channel separation:</B> push is the private notice for Miguel; SMS/WhatsApp are external conversations with the client. Push does not send a reply to the client. The reply only goes out after explicit approval.</li>
        </ul>

        <P><B>Next steps, in this order:</B></P>
        <ol className="mb-3 list-decimal space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li>Publish the push code and this manual together; check that Vercel finishes the production build in READY state.</li>
          <li><B>LOCAL TEST completed on 2026-11-25:</B> Enable Testing → Local Test; Miguel confirmed he received the notification on his iPhone. Do not repeat this test as pending.</li>
          <li><B>Pending:</B> confirm the Remote Push Test on the physical iPhone and record the result separately.</li>
          <li>If the remote test fails, review HTTP response, runtime logs, subscription, permission and VAPID keys without exposing secrets; do not mark push as finished until visual confirmation is received on the iPhone.</li>
          <li>Afterwards, create the events/appointments model, configurable reminders (for example 30 minutes before), server queue and scheduling with time zone, deduplication and idempotency; connect the push click to the related record.</li>
          <li>Choose and configure an SMS provider and official WhatsApp Business; implement inbound webhooks and outbound with consent, STOP/HELP, template rules and state records.</li>
          <li>Build the unified persistent inbox, editable drafts, approval before sending, detailed pickup confirmation, call option, “I am driving” mode, counter and pending reminders.</li>
        </ol>
        <P><B>Finance module protection — critical rule for all agents:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li>The CRM must not modify screens, logic, tables, credentials, environment variables or data of the finance module.</li>
          <li>Do not touch Plaid, balances, bank transactions, projections, ledger, expenses, income, bank sync or reconciliation rules to develop the CRM.</li>
          <li>Do not change the schema or credentials of <B>zrcnpmipdhpjdjkfrrgt</B> as part of CRM work. Use exclusively the authorized CRM project.</li>
          <li>Do not run reset, truncate, mass deletes, general migrations or shared configuration changes without explicit authorization and a verified backup.</li>
          <li>Prefer small, isolated changes in CRM files. Review the diff to confirm that finance modules or unrelated navigation were not modified.</li>
        </ul>

        <P><B>Next steps, in this order:</B></P>
        <ol className="mb-3 list-decimal space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li>Confirm on the owner's phone his real CRM CLOUD panel account and the counts after the first sync; keep using only the CRM Supabase <B>mimgwleghecseoymgdug</B>, never the finance one.</li>
          <li>Inspect the code and the project's real state; document what already exists before changing it.</li>
          <li>Preserve the CRM schema, Auth and RLS already created and connected; do not recreate or duplicate them.</li>
          <li>Test with the owner's real account creates, edits, searches, permissions and persistence across devices, always preserving the local data.</li>
          <li>Design and implement push notifications for the agreed events, and test delivery with the application closed on compatible devices with permission granted.</li>
          <li>Verify the result in the real application and update this section with date, files changed, tests, results and next task.</li>
        </ol>

        <P><B>Mandatory protocol for the next agent:</B></P>
        <P>
          Before acting, read this section and review the current code. Continue from the verified
          state, not from assumptions or isolated messages. Do not rebuild the CRM,
          do not duplicate existing functions, do not move the CRM out of More, do not change the bottom menu
          and do not touch the finance module. If an access or state cannot be verified, stop that
          change and document the block. After each session, update this section with completed work, real tests, pending items and the exact point to continue. When closing each task or deployment, expressly confirm to the owner whether the documentation was updated, whether the notification result was recorded and what the real deployment state is. Do not claim something was documented or deployed without verifying it.
        </P>
      </Section>


      <Section title="10. TWILIO SMS — continuity and security (2026-11-25)">
        <P>
          <B>Objective confirmed by Miguel:</B> first connect SMS with Twilio to CRM Copiloto V7;
          afterwards evaluate and integrate WhatsApp Business. The CRM is for a small, personal operation,
          so the first version must be simple, secure and easy to operate from the iPhone.
        </P>
        <P><B>Real state at the close of this session:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li>The Twilio account was already created by the owner and its Account SID was identified. Do not save the full SID or secrets in this documentation.</li>
          <li>The owner accidentally shared an Auth Token in the chat. Treat that token as exposed and never copy it again, show it, or include it in code, GitHub, documentation or messages.</li>
          <li>The previous review of Vercel environment variables found no TWILIO_* variables and no Twilio SMS integration in the code. Therefore, <B>Twilio is still NOT connected to the CRM</B>; no SMS sending or receiving from Copiloto has been confirmed.</li>
          <li>It was clarified that terminal <B>export</B> commands are not needed for Miguel to run from the iPhone. The integration will be configured through the backend and Vercel secret variables.</li>
          <li>He was told to open <B>https://console.twilio.com/</B> and navigate to <B>Account → API keys &amp; tokens → Auth Tokens</B>. The next security step is to request <B>Request a secondary token</B>. Miguel must not paste or send that token in the chat.</li>
          <li>After creating the secondary token, do not promote it yet until confirming whether another application or service uses the current Twilio credential. When the new token is promoted, the old one stops working; first update and test every integration that depends on it.</li>
          <li>Rotating the Auth Token does not cancel or close the Twilio account. It is an API credential change. Activate MFA/2FA and review Usage, Messaging Logs and Billing to detect unknown activity or charges.</li>
          <li>Store credentials only in Vercel Environment Variables of the correct project, never in the frontend, repository, screenshots or chat. Planned variables: <B>TWILIO_ACCOUNT_SID</B> and <B>TWILIO_AUTH_TOKEN</B>; the values must not appear in documentation. Evaluate a restricted API Key for production when applicable.</li>
        </ul>
        <P><B>Agreed test — first Twilio, then CRM:</B></P>
        <ol className="mb-3 list-decimal space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li>From Safari on the iPhone, enter the Twilio Console and locate <B>Messaging → Try out SMS</B> (the label may vary by console).</li>
          <li>Run a controlled test from Twilio's test tool to his own phone, following the verification restrictions Twilio shows. Do not consider this a CRM integration yet.</li>
          <li>Once the Twilio test works, implement in the Copiloto V7 backend sending and receiving through secure endpoints/webhooks; persist conversations, messages and provider states.</li>
          <li>Configure a business number and check US commercial messaging registration requirements, including A2P 10DLC if a local 10-digit number is used for traffic subject to that requirement.</li>
          <li>Test outbound SMS, inbound SMS, delivery/error states, association with the correct client, consent, STOP/HELP and duplicate prevention. Do not send real campaigns before verifying compliance and consent.</li>
          <li>Create a persistent message inbox in the CRM. Push notifications are private notices for Miguel; SMS/WhatsApp are external channels with clients. Closing a banner must not delete or resolve a message.</li>
          <li>Drafts generated by the CRM always require Miguel's review and explicit approval before sending. Do not confirm a reservation if essential data is missing.</li>
        </ol>
        <P><B>WhatsApp — decision and safety limit:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li>Miguel currently uses WhatsApp Business App on his iPhone and wants to keep that number and its normal use. <B>Do not migrate, disconnect or register that number in the API</B> without first explaining the consequences and receiving express authorization.</li>
          <li>For a first future test, evaluate the Twilio WhatsApp Sandbox with a test number. Research coexistence between WhatsApp Business App and WhatsApp Business Platform before proposing a migration of the real number.</li>
          <li>WhatsApp is addressed after SMS is integrated and tested. Respect consent, approved templates and platform rules.</li>
        </ul>
        <P><B>Test state and exact next continuation point:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li><B>Twilio Console:</B> account created; the secondary token request and an SMS test have not yet been completed in this session.</li>
          <li><B>Credential rotation:</B> pending; do not declare it resolved until the new token is created, every integration that uses it is updated and it is promoted safely. Do not ask the owner for the secret.</li>
          <li><B>Twilio SMS test:</B> pending; no PASS result reported yet.</li>
          <li><B>SMS integration in CRM:</B> pending implementation and tests; no evidence of an active connection.</li>
          <li><B>WhatsApp:</B> pending, with no migration of the personal WhatsApp Business App number.</li>
          <li><B>Push:</B> keep the previous section's state: LOCAL iPhone test confirmed; REMOTE test and automatic appointment triggers remain pending and must be reported separately.</li>
          <li><B>Next action when resuming:</B> guide Miguel from Safari, step by step, to the Auth Tokens screen to request the secondary token without sharing it; then check whether he uses Twilio in another application. Then return to the Twilio Console for the SMS test. Do not ask him for terminal commands.</li>
        </ul>
        <P>
          <B>Closing rule:</B> only mark Twilio as connected when secure credentials exist in
          Vercel, endpoints/webhooks are implemented, a correct deployment exists and real tests of inbound
          and outbound SMS are recorded. Update this section together with each code change.
        </P>
      </Section>

      <Section title="11. CONTINUITY AUDIT — 2026-11-25">
        <P>
          <B>Objective:</B> leave a verifiable recovery point so the next session
          continues from the repository's real state, without rebuilding or repeating work.
        </P>
        <P><B>Verified identity and code backup:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li>Canonical repository: <B>transittaxmc-create/claris</B>; production branch: <B>main</B>; Vercel project: <B>claris</B> (Next.js), ID <B>prj_EaOp8GqqgF0i4BBEp3CJSY8phcKW</B>.</li>
          <li>Last commit reviewed before this update: <B>e29fca99fd45e317742bd90297da1167ea90b9d8</B> — “Docs: document Twilio SMS continuity and CRM security”. The GitHub combined status check returned Vercel check = success.</li>
          <li>Corresponding production deployment: <B>dpl_E5knNR2e6rgLmkNSMPtktcb8PpfW</B>, commit <B>e29fca99</B>, status <B>READY</B>; production alias includes <B>https://claris-lime.vercel.app</B>.</li>
          <li>The audit confirmed that the CRM and push files exist in <B>main</B>: <B>components/copiloto/crm-screen.tsx</B>, <B>components/copiloto/crm-notifications.tsx</B>, <B>lib/crm-push.ts</B> and the routes <B>/api/crm/push/config</B>, <B>/subscribe</B>, <B>/test</B> and <B>/send</B>.</li>
          <li>This section's update is documentation only; it does not change CRM logic, finance, Supabase or credentials. The commit/deployment resulting from this update must be verified and added to this record.</li>
        </ul>
        <P><B>Push — configuration and test inventory:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li>The Vercel variable-name inspection found <B>CRM_PUSH_VAPID_PUBLIC_KEY</B>, <B>CRM_PUSH_VAPID_PRIVATE_KEY</B>, <B>CRM_PUSH_STORE_SECRET</B>, <B>CRM_PUSH_SEND_SECRET</B> and <B>CRM_PUSH_SUBJECT</B>, targeted at Production, Preview and Development. The secret values were neither read nor copied.</li>
          <li><B>LOCAL TEST = PASS</B>, confirmed by Miguel on the physical iPhone on 2026-11-25.</li>
          <li><B>REMOTE PUSH TEST = PENDING</B>: Miguel still has to confirm that the server-sent notice physically appeared on the iPhone. The existence of the route and the variables does not prove delivery.</li>
          <li>Automatic appointment reminders, scheduled events, cron/queue and test with the app closed = <B>PENDING</B>.</li>
        </ul>
        <P><B>CRM, persistence and Supabase:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li>The current CRM uses <B>claris_crm_clients_v1</B> in the device's localStorage. The audit found no evidence of enabled CRM cloud persistence; do not assume sync between phones.</li>
          <li>The expected CRM Supabase project is <B>mimgwleghecseoymgdug</B>; the finance Supabase is <B>zrcnpmipdhpjdjkfrrgt</B> and reusing it for the CRM is forbidden.</li>
          <li>The direct access query to the CRM project returned a lack of permissions during this audit. Status: <B>access and target project not yet verified</B>; do not run migrations or SQL until authorization is recovered and the project ref is checked.</li>
          <li>Environment variables with SUPABASE_* names were found in Vercel, but their values were not inspected. Therefore, <B>which project they point to is not verified</B>. Before using them, confirm the target without showing secrets and avoid any accidental connection to the finance project.</li>
        </ul>
        <P><B>Twilio SMS and WhatsApp:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li>The Vercel variable inspection found no <B>TWILIO_*</B> variable. The reviewed code also contains no confirmed Twilio SMS integration. Twilio is not connected to the CRM.</li>
          <li>The Twilio account exists, but the Auth Token shared earlier must be treated as exposed. Do not copy it again or ask for it by chat. Request a secondary token and first check whether another service uses the current credential; do not promote/rotate until the safe update of all dependencies is planned.</li>
          <li>SMS test from the Twilio Console, SMS endpoints/webhooks, inbound/outbound SMS and delivery states = <B>PENDING</B>. WhatsApp Business API is also pending; do not migrate or disconnect the current WhatsApp Business App number without express authorization.</li>
        </ul>
        <P><B>Continuation order for the next chat:</B></P>
        <ol className="mb-3 list-decimal space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li>First read sections 8, 10 and 11 of this manual and verify the last <B>main</B> commit and the last real Vercel deployment; do not assume the previous SHA is still the latest after this update.</li>
          <li>Complete the <B>Remote Push Test</B> from the iPhone and record PASS/FAIL based on physical evidence; if it fails, review endpoint, permission, subscription, VAPID and logs without revealing secrets.</li>
          <li>Guide Miguel in Safari to request the Twilio secondary token; before promoting it, confirm whether the previous credential is used in another system. Then run the controlled SMS test in the Twilio Console.</li>
          <li>Recover authorization for the CRM Supabase project, confirm project ref <B>mimgwleghecseoymgdug</B> and safely verify the target of the Vercel variables. Do not touch the finance Supabase.</li>
          <li>Design CRM cloud persistence/Auth/RLS and migration from localStorage only after having access, a reviewed schema and a backup of the local data. Do not delete or overwrite existing records.</li>
          <li>Then implement appointment automations and the persistent message inbox; test each flow on the iPhone before marking it finished.</li>
        </ol>
        <P>
          <B>Backup and closing rule:</B> GitHub <B>main</B> keeps the versioned code and documentation;
          a READY deployment confirms the code's publication, but it is not a backup
          of the device's client data. Do not declare a CRM data backup until an
          export/restore or cloud persistence with verified counts is tested. At the end of each session,
          update this manual with date, commit, deployment (READY/BUILDING/FAILED), files
          modified, tests PASS/FAIL/PENDING, blocks and the exact next step. Expressly
          confirm to the owner that the documentation was updated or state that it could not be.
        </P>
      </Section>

      <Section title="12. PRODUCTION TECHNICAL TEST — 2026-11-25/26">
        <P>
          <B>Deployment:</B> commit <B>4f47fda0989afb5b9581c0007c92122910b31c7d</B>
          was published to production in deployment <B>dpl_7Np1m8P125YmC4JEwq1xsudE9knZ</B>,
          final status <B>READY</B>. The alias <B>https://claris-lime.vercel.app</B> is associated
          with that deployment. This publication contains the section 11 documentation audit.
        </P>
        <P><B>HTTP checks run from the published deployment:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li><B>PASS:</B> the main page answers HTTP 200 and delivers the Copiloto V7 application.</li>
          <li><B>PASS:</B> <B>/api/crm/push/config</B> answers HTTP 200 and returns <B>enabled=true</B> with a public VAPID key present. No private keys or secrets were copied.</li>
          <li><B>PASS:</B> <B>/sw.js</B> answers HTTP 200 and contains the <B>push</B> and <B>notificationclick</B> event handlers.</li>
          <li><B>NOT VERIFIED:</B> end-to-end remote delivery to the iPhone. The test requires a real push subscription generated and registered from Miguel's device; a test must not be sent with an invented subscription or marked PASS just because the server is configured.</li>
          <li><B>PENDING:</B> Miguel must open Copiloto from the installed home-screen icon on the iPhone, enter the CRM notifications panel and tap <B>Send remote push test</B> if the device already appears registered. If it is not registered, first tap <B>Enable remote push</B> and accept the permission. Confirm whether the “Copiloto CRM — push test” notice physically appears.</li>
        </ul>
        <P>
          <B>Overall result:</B> push configuration infrastructure and endpoints available;
          local test previously confirmed PASS; physical remote test still pending; appointment
          automations and tests with the app closed remain pending. Do not declare the notification system
          fully operational until reception on the iPhone is confirmed and the automatic triggers are tested.
        </P>
        <P>
          <B>Observability note:</B> the 24-hour runtime log query was not accepted by
          the Hobby plan's retention; a query of the last 30 minutes returned no records.
          This is not proof of an absence of errors and does not replace the device's functional test.
        </P>
      </Section>

      <Section title="13. CRM RESERVATIONS — AIRPORT FLIGHT TRACKING & ADDRESS NAVIGATION (2026-11-25)">
        <P>
          <B>Objective confirmed by the owner:</B> document the scope of the CRM Copiloto V7
          reservations. This section records agreed requirements; <B>it does not mean they
          are implemented or deployed</B>.
        </P>
        <P><B>A. Pickup and drop-off addresses in the CRM order:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li>The trip GPS flow that already exists in Copiloto is independent and must not be duplicated or modified by this requirement.</li>
          <li>Inside each CRM reservation, show the pickup and drop-off addresses that belong to that order.</li>
          <li>The original address saved in the order is shown unchanged by default. It is only edited manually if a change or correction appears; editing is never forced and it never changes automatically. If there are no changes, it stays intact. The navigation button always uses the current address saved in the order.</li>
          <li>Add a small navigation button in the corner or beside each address. The pickup button opens the browser/GPS with the pickup address already loaded; the drop-off button opens the browser/GPS with the destination address already loaded.</li>
          <li>The action must avoid copying, rewriting or manually typing the address in the maps app. It does not replace or alter the address saved in the order.</li>
          <li>Allow opening Apple Maps or Google Maps through device-compatible navigation links. If both options are offered, the choice must be clear and fast.</li>
          <li>Navigation starts only when the user taps the button; never start GPS or navigation automatically when opening a reservation.</li>
        </ul>
        <P><B>B. Normal pickup versus airport pickup:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li>For a normal address pickup, keep the usual pickup and drop-off flow; do not ask for a flight number or airport fields.</li>
          <li>When the pickup type is airport, the reservation must request and save the necessary flight information, including airline, flight number, date and airport, plus the scheduled time when available.</li>
          <li>Include in the same order a <B>Track Flight</B> action to look up the flight and show its status, for example: on time, delayed, in flight, landed or cancelled.</li>
          <li>Automatic tracking or periodic updates require selecting and integrating a flight data provider. Until an integration with a valid, recent response exists, do not present statuses as confirmed or promise automatic updates.</li>
          <li>The flight record must stay associated with the corresponding reservation. Consider changes of time, local date, terminal and gate when the provider has that data.</li>
        </ul>
        <P><B>C. Implementation limits and rules:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li>This scope belongs to the CRM and its reservation orders; do not create a second generic pickup/drop-off module or duplicate the existing trip GPS record.</li>
          <li>Before programming, inspect the real reservation structure and current fields to integrate the buttons without losing or overwriting existing data.</li>
          <li>Test that editing an address keeps the new value and that each button opens the correct destination: pickup opens pickup and drop-off opens drop-off.</li>
          <li>Test separately a reservation with a normal address and one with an airport pickup, including the Track Flight action.</li>
          <li>Research coverage, update frequency, costs and terms of a flight provider before contracting it or activating charges. Make no purchases without the owner's approval.</li>
          <li>The SMS and push channels have their pending states documented in sections 10–12; do not claim that flight alerts or client messages work until each channel is implemented and tested.</li>
        </ul>
        <P>
          <B>Initial implementation — 2026-11-25:</B> a <B>Reservations</B> tab was added inside
          the CRM, separate from the Clients tab and from the existing trip GPS. The component is
          in <B>components/copiloto/crm-screen.tsx</B>. It allows creating, viewing, editing and deleting
          reservations; associating them with an existing client or registering the passenger directly;
          saving service date/time, passengers, status, pickup, drop-off and notes.
        </P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li><B>Addresses:</B> original pickup and drop-off are shown unchanged. They are only modified when the reservation is expressly edited and saved. In the detail there are separate links to Apple Maps and Google Maps for each address; navigation only starts when the owner taps the link.</li>
          <li><B>Normal pickup:</B> does not show or require flight fields.</li>
          <li><B>Airport pickup:</B> enables airport/code, airline, flight number, flight date, scheduled arrival time, terminal and gate. Requires airport, number and date to save.</li>
          <li><B>Preconfigured airports:</B> JFK, LGA, EWR, ISP (Long Island MacArthur), BDL (Bradley International, Connecticut), HVN (Tweed New Haven, Connecticut) and HPN (Westchester County, nearby NY area). A manual airport option is kept.</li>
          <li><B>Track Flight:</B> now runs a manual lookup to the server-side ADSB.lol endpoint (<B>app/api/crm/flights/track/route.ts</B>) and searches for the ICAO callsign corresponding to the flight number and airline. If it detects the aircraft, it shows in flight, ground signal or last position not recent, with position, altitude, speed and heading when available. FlightAware remains as an alternative external link.</li>
          <li><B>Current storage:</B> reservations use localStorage with key <B>claris_crm_reservations_v1</B> as the device cache. With an active CRM CLOUD session, they also sync with the CRM's exclusive Supabase; reservations upload when the Reservations tab is opened with the session active.</li>
          <li><B>CRM base:</B> project <B>mimgwleghecseoymgdug</B> is verified and connected for clients and reservations. No new database was created and the finance project <B>zrcnpmipdhpjdjkfrrgt</B> was not touched.</li>
          <li><B>Free provider chosen (2026-11-25):</B> ADSB.lol API, base https://api.adsb.lol/v2, no API key or account for the anonymous tier; 500 requests/day per IP without a key. It has aircraft search by callsign. Its API declares an ODbL 1.0 license. The ODbL expressly allows commercial use; it requires attribution in public use and share-alike if an adapted database is published. Visible attribution is shown in the CRM. ADSB.lol warns that the data is provided “as is” and does not guarantee accuracy, punctuality, completeness or availability. Official sources: https://www.adsb.lol/docs/open-data/api ; https://www.adsb.lol/docs/privacy-license ; https://opendatacommons.org/licenses/odbl/1-0/ ; https://opendatacommons.org/licenses/odbl/summary/.</li>
          <li><B>ADSB.lol implementation:</B> manual on-demand integration, no API key, account or monthly fee. The CRM converts airline/flight number to an ICAO callsign for the common airlines and queries only when Track Flight is tapped; automatic polling is avoided. The API does not by itself offer scheduled times, delay/cancellation confirmation, gate, terminal or passenger availability. A no-signal result does not mean cancellation. FlightAware is kept as an external link. The lookup is limited by the provider (500/day/IP without a key) and uses a brief 15-second cache.</li>
          <li><B>Free integration build:</B> commit <B>0ce3125ba9fab8dca5c69693863cb24e42c6db26</B> obtained Vercel deployment <B>dpl_Fxaior9uKQ2TFJMP1YxhapvhNPn7</B>, status <B>READY</B>, production alias https://claris-lime.vercel.app. The build compiled correctly and the route inventory confirmed <B>/api/crm/flights/track</B>. The project keeps <B>typescript.ignoreBuildErrors=true</B>, so Vercel skips TypeScript validation; the READY status does not replace runtime tests. The documentation of this integration was updated on GitHub; the deployment of that last update will be verified after the documentation commit.</li>
          <li><B>Pending tests after the ADSB.lol integration:</B> no real flight lookup has been run from the iPhone and coverage/identification for the owner's flights has not been confirmed. On the device, test a test reservation, choose one of the preconfigured airports, enter airline and flight number, tap Track Flight and record whether it returns aircraft/position or “no signal”. Repeat with the usual airlines and review callsign mapping. Also test create/edit/reopen, addresses and Apple/Google Maps links, normal pickup and the FlightAware fallback. A READY build only confirms compilation and deployment, not the external provider's result.</li>
        </ul>
        <P>
          <B>Phase status:</B> reservation interface, navigation and free manual ADS-B position lookup implemented in code. Pending: physically verify on iPhone that the API answers with real flights of the airlines used, validate callsign mappings and coverage at the listed airports. The lookup does not confirm delays/cancellations and does not replace airline/airport information. Cloud persistence of clients/reservations is already in production per section 19; automatic alerts remain pending because there is no connected scheduled event feed. Do not alter or duplicate the trip GPS; keep changes isolated from the finance module.
        </P>
      </Section>


      <Section title="29. COPILOTO V7 — TRIP DETAIL HANDOUT IMPLEMENTATION (2026-11-30)">
        <P>
          <B>Fuente de autoridad:</B> el PDF original de tres páginas
          <B>Instrucciones_x5f_Copiloto_x5f_V7.pdf</B> y sus capturas anotadas. Mantener colores,
          tipografía, estructura y flujos existentes; este trabajo es una corrección incremental,
          no un rediseño.
        </P>
        <P><B>Estado verificado — rama feat/copiloto-v7-trip-detail-handout / PR #91 Draft:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li>Especificación consolidada: docs/copiloto-v7-master/TRIP-DETAIL-SPEC-2026-11-30.md.</li>
          <li>Primer pase de UI en components/copiloto/crm/reservas.tsx: acción Call junto al pasajero si existe teléfono; FULL ROUTE como botón ancho; se ocultan Tolls y Change en cero; identificación de vehículo con marca/modelo/año y placa.</li>
          <li>La migración copiloto_v7_trip_detail_fields_20261130 fue aplicada al Supabase exclusivo del CRM mimgwleghecseoymgdug con autorización expresa. Se añadieron 24 columnas; el conteo de reservas siguió en 2 antes/después; RLS quedó habilitado y las cuatro políticas propias conservaron sus expresiones/roles. No se cambiaron grants, ownership ni políticas. Seis constraints nuevas siguen NOT VALID.</li>
          <li>app/api/crm/state/route.ts ahora hace un único upsert completo de reservas: si falla, devuelve error y no confirma IDs como escritos; ya no degrada quitando columnas.</li>
          <li>lib/crm/crm-cloud.ts y components/copiloto/crm/types.ts incluyen los campos de propina, maletas, coordenadas, estado del vuelo y timestamps de aterrizaje/llegada.</li>
          <li>GitHub Actions #499 terminó correctamente: 4/4 pruebas de push y 3/3 pruebas nuevas Trip Detail; typecheck acotado de los archivos CRM modificados aprobado; build Next.js sin credenciales Production aprobado. Evidencia: https://github.com/transittaxmc-create/claris/actions/runs/46372538072.</li>
          <li>La auditoría TypeScript de todo el repositorio registra 64 errores fuera del alcance Trip Detail. Ninguno aparece en los cuatro archivos del typecheck acotado. La aplicación mantiene una deuda global de tipos; no presentar el repositorio completo como type-clean.</li>
          <li>PR #91 continúa abierto como Draft. No se ha hecho merge ni despliegue Production. PR #90 y su rama de auditoría permanecen intactos.</li>
        </ul>
        <P><B>Persistencia: alcance demostrado y límite pendiente</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li>Las pruebas sintéticas verifican mapeo modelo → columnas, reconstrucción columnas → modelo y que reservas antiguas no reciban datos inventados.</li>
          <li>No se ha ejecutado todavía POST/GET real de /api/crm/state con usuario/reserva sintéticos, ni reapertura desde otra sesión/dispositivo. No se escribió ninguna reserva de prueba en el CRM activo.</li>
          <li>Se intentó crear una rama de desarrollo aislada en Supabase, pero el proveedor exigió confirmación de costo. Para obtener el precio se necesita el ID de organización Supabase; crear la rama requiere aprobación explícita del costo. No se creó la rama ni se hicieron escrituras de prueba en Production.</li>
        </ul>
        <P><B>Auditoría funcional — no marcar como completado:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li>El seguimiento de vuelo actual es una consulta manual de posición ADS-B; no confirma de forma fiable Aterrizó/Retrasado/Cancelado. No inventar el evento ni su hora.</li>
          <li>Las etapas existentes enroute → arrived → onboard y el cobro existen, pero no se ha implementado/verificado una barrera server-side de GPS válido a menos de 100 m ni el cambio automático de destino.</li>
          <li>waitMinutes es una duración editable; no hay timer durable verificado anclado a flightLandedAt/arrivedAt.</li>
          <li>La elección del recibo aparece en PaySheet después del cobro; falta un panel siempre visible en ReservationDetail con Crear recibo / Imprimir / Reenviar y prueba de canales. El flujo inspeccionado no tiene reenvío WhatsApp.</li>
          <li>Fotos existen con bucket privado, URLs firmadas y caché local, pero un fallo de subida puede dejar el archivo solo en el dispositivo. Falta verificar Add Photo / Add Note según el handout y la recuperación entre dispositivos.</li>
          <li>Faltan revisión visual móvil contra el PDF, formato final de direcciones/fecha/hora, propina y maletas visibles, mensaje rápido, ETA basada en ruta real y separación final de Edit/Delete con confirmación.</li>
        </ul>
        <P>
          <B>Seguridad y límites:</B> solo datos sintéticos; no mensajes reales ni pagos reales.
          No cambiar RLS, grants, secretos o permisos; no ejecutar nuevas migraciones sin revisión
          y autorización; no merge ni despliegue Production. Validar precisión/antigüedad del GPS
          en servidor, transiciones idempotentes, timestamps absolutos y detener captura de
          ubicación al completar/cancelar.
        </P>
      </Section>


      <Section title="14. COMMUNICATIONS & COPILOT PLAN — EMAIL, SMS, MESSAGING AND NOTICES (2026-11-25/26)">
        <P>
          <B>Objective:</B> complete in CRM Copiloto V7 a communications inbox for the personal
          transportation business, connected to the client profile and their reservations. This section
          records the scope and the real state; it does not mean the channels are connected or that
          the flows are implemented.
        </P>
        <P><B>A. Central human-control rule:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li>Incoming client messages must be viewable in a CRM inbox, with history per client and conversation, channel, date and status.</li>
          <li>Copilot can summarize the message, check the permitted context of the client/reservation and prepare a suggested reply.</li>
          <li><B>Copilot never sends on its own:</B> every draft must stay visible for review and is only sent after the owner's express approval.</li>
          <li>The user can reply immediately or prepare a message for a future date/time; scheduled messages must show status, local time, time zone, a cancel option and a result record.</li>
          <li>Incoming messages are untrusted external content. They must never be able to change internal instructions, access secrets or order Copilot to execute actions without authorization.</li>
        </ul>
        <P><B>B. Email:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li>Desired scope: receive and show emails, associate them with the client when possible, read the thread, prepare a draft with Copilot, reply after approval and schedule sends.</li>
          <li>A Gmail connection that may be available inside ChatGPT is not an integration inside the CRM application. The CRM needs its own OAuth authorization and secure token storage, or an email provider configured for the application.</li>
          <li>Evaluate the Gmail API for a two-way inbox linked to the owner's account. SendGrid can serve for transactional/outbound mail, but by itself it does not replace a full Gmail inbox for incoming mail and replies.</li>
          <li>Record deliveries, bounces and errors; respect preferences, unsubscribes and the rules applicable to promotional messages.</li>
        </ul>
        <P><B>C. SMS and messaging:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li>The agreed route for CRM SMS is Twilio. It requires a suitable sender/number, secure credentials in Vercel, inbound/outbound endpoints, an incoming-message webhook, signature validation, status callbacks and history persistence.</li>
          <li>The inbox must allow reading incoming SMS, replying with a Copilot draft subject to approval and scheduling outbound messages.</li>
          <li>For US SMS traffic from local numbers, review and complete A2P 10DLC or the verification that corresponds to the sender type before production. Configure consent, permitted hours, STOP/HELP and recipient suppression; separate transactional messages from promotional campaigns.</li>
          <li>Scheduling: decide whether to use the provider's native scheduling when applicable or an own queue/cron for times, retries, cancellation and traceability. Do not depend on the iPhone or the browser staying open.</li>
          <li><B>iPhone limit:</B> the CRM cannot freely read the iPhone's native Messages/SMS inbox or reply as if it were that app. It will only receive messages sent to the number/sender connected to the provider (for example, Twilio), or data the user shares through an authorized mechanism. Do not promise access to existing personal SMS.</li>
        </ul>
        <P><B>D. WhatsApp Business:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li>WhatsApp stays a separate channel, with API/webhooks and customer-care window rules and approved templates.</li>
          <li>The owner wants to keep his current number in the WhatsApp Business App. Do not migrate it, disconnect it or register it in WhatsApp Business Platform/Twilio without first explaining the consequences and receiving express authorization.</li>
          <li>First complete and test SMS; afterwards evaluate the Sandbox and the compatibility/coexistence of the real number.</li>
        </ul>
        <P><B>E. Copilot and internal notifications:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li>Copilot must help prioritize messages, summarize conversations, draft replies, identify reservation requests, propose follow-ups and prepare reminders.</li>
          <li>Private notifications for the owner: new reservation, change/cancellation, incoming message, pending reply, overdue follow-up, flight with a relevant change and delivery error.</li>
          <li>Internal push notifications are not the same as SMS/email/WhatsApp sent to clients. Closing a notice must not delete or resolve the original message or task.</li>
          <li>Scheduling must run on a server/queue with an explicit time zone, idempotency, retries and a result record; it must not depend on local effects when opening the CRM.</li>
        </ul>
        <P><B>F. Verified state at 2026-11-25/26:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li><B>Current CRM:</B> components/copiloto/crm-screen.tsx contains Clients and Reservations tabs. Clients and reservations keep their cache in localStorage and, with an active session, sync with the CRM's exclusive Supabase. There is still no conversation inbox.</li>
          <li><B>Push:</B> push components/routes exist. The local iPhone test was confirmed by the owner. The physical remote test, automatic scheduled reminders and tests with the app closed are still pending.</li>
          <li><B>Twilio SMS:</B> account created, but the previous audit found no TWILIO_* variables in Vercel and no confirmed SMS integration in the CRM. Not connected; inbound/outbound tests pending.</li>
          <li><B>Twilio credential:</B> an Auth Token shared earlier must be treated as exposed. Do not ask for it again or copy it into the chat. Before rotating it, check dependencies; use an appropriate API Key for production and update it securely.</li>
          <li><B>Email:</B> no email connection inside the CRM has been verified. A ChatGPT Gmail connector, if available, does not prove the application has Gmail access.</li>
          <li><B>WhatsApp:</B> API pending; migrating the current WhatsApp Business App number has not been authorized.</li>
          <li><B>Copilot:</B> no two-way inbox or draft generation connected to real conversations is confirmed. Keep human approval mandatory.</li>
        </ul>
        <P><B>G. Recommended execution order:</B></P>
        <ol className="mb-3 list-decimal space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li>Review the current CRM model and complete the reservation design: pickup/drop-off, editing only if there are changes, navigation under user action, normal or airport pickup and Track Flight with a provider subject to approval.</li>
          <li>Keep the secure cloud connection already created for clients and reservations before storing conversations or scheduled jobs; keep the local data and verify counts. Do not touch the finance Supabase zrcnpmipdhpjdjkfrrgt.</li>
          <li>Complete remote push and internal automatic triggers; verify physically on the iPhone.</li>
          <li>Complete the Twilio SMS base: secure credentials, compliance, incoming webhook, approved reply, status callback, history and scheduling; test real inbound and outbound.</li>
          <li>Integrate two-way email with the authorized account/provider, drafts, approval, reply and scheduling; test inbound, outbound and delivery.</li>
          <li>Bring Copilot into the multichannel inbox, always with a draft and approval before sending; test controls and protection against malicious instructions inside received messages.</li>
          <li>Afterwards evaluate the WhatsApp Sandbox and, separately, the safe route for the current number. Do not activate mass campaigns without consent and opt-out controls.</li>
          <li>Test each channel on iPhone and record results PASS/FAIL/PENDING, including delivery, reply, cancellation of scheduled messages and behavior with the app closed.</li>
        </ol>
        <P>
          <B>Closing rule:</B> each stage must update this manual with date, files/services
          modified, commit, real deployment (READY/BUILDING/FAILED), confirmed configuration without
          exposing secrets, tests and blocks. A READY deployment does not prove message delivery or
          data backup. Do not mark a channel as operational until real end-to-end tests are complete.
        </P>
      </Section>

      <Section title="15. VERCEL BUILD INCIDENT — CRM IMPORT WITH INVALID LINE BREAK (2026-11-25/26)">
        <P>
          <B>Incident:</B> the production deployment <B>dpl_CapqAWw6DZxVyff5PHbBKiEYZ3pr</B>,
          associated with commit <B>b42e6fde48ea94785fa9eb9c056a21e331c0cd9d</B> ("Fix CRM integration
          formatting and routing"), failed during <B>pnpm run build</B>. The Turbopack log pointed to
          <B>components/copiloto/copiloto-app.tsx:18:47</B> with the error <B>Expected unicode escape</B>.
        </P>
        <P>
          <B>Root cause:</B> the CreditScreen import line contained the literal characters
          <B>\\n</B> before the CRMScreen import, instead of a real line break. The parser
          interpreted the sequence as an invalid escape and stopped the compilation. It was not a
          failure of Supabase, dependencies or the Vercel service.
        </P>
        <P>
          <B>Fix verification:</B> the same file was inspected in the failed commit
          and in the <B>main</B> branch. In the failed commit the imports were joined by the literal
          sequence; in <B>main</B> the imports are already separated correctly, each on its own
          line. The change was not repeated or duplicated because it was already applied in the current code.
        </P>
        <P>
          <B>Verified production state:</B> the main branch points to commit
          <B>c130f2456f3c5645f41c6909fdc63c4f237559f8</B> ("docs(crm): record ADS-B live tracking
          deployment and test plan"). Vercel reported deployment
          <B>dpl_MTs2ZT9XhLNGBtBhw4bnbDkW9XPm</B> in <B>READY</B> state, target production,
          with the Claris project's production alias. This confirms the most recent deployment
          finished correctly; it does not change the historical state of the failed deployment.
        </P>
        <P>
          <B>Scope and tests:</B> this review was read and verification only; no CRM logic was
          modified, no new push subscriptions were registered and no new physical notification
          tests were run. The remote push test, automatic reminders and
          tests with the app closed remain pending per the previous sections.
          The finance module was not modified.
        </P>
        <P>
          <B>Rule for build incidents:</B> keep the deployment ID, commit, first
          log error, file/line, root cause, commit containing the fix and the state of the
          later deployment. Do not launch a new build if the fix is already in main and a
          production deployment READY including that code exists.
        </P>
      </Section>

      <Section title="16. PREVIOUS CHAT RECOVERY & HANDOFF BETWEEN CHATS (2026-11-25/26)">
        <P>
          <B>Reason for this update:</B> the previous chat reached its limit and the work continues
          in a new conversation. The owner asked to recover the previous context and document
          the continuity here, without restarting the project or losing agreements. This section complements
          sections 11 to 15; it does not replace them or erase their history.
        </P>
        <P>
          <B>Historical continuity recovered:</B> the previous chats established that CRM Copiloto V7
          is a personal, lightweight module inside Claris, not an independent application or an enterprise
          CRM for hundreds of users. The agreed navigation is More → Client management → CRM.
          Keep the existing bottom menu. Clearly separate the Transportation/CRM work from the
          finance module and from Plaid. The owner asked that decisions, files, links,
          architecture, tests and pending items be documented in this manual at the end of each phase.
        </P>
        <P>
          <B>Continuity history:</B> previous documentation commits identified in the recovered
          chats: <B>eb71faa8fa99fa63dfb83efd2ac12d61aafa5646</B> (vision, scope and initial CRM
          architecture, channels and isolation rules) and <B>e29fca99fd45e317742bd90297da1167ea90b9d8</B>
          (Twilio continuity, exposed-token security, messaging and pending tests).
          The current manual also contains the sections on audit, push, reservations/flights,
          communications and the build incident described above.
        </P>
        <P>
          <B>Reservation decision reaffirmed in the previous chat:</B> every reservation must
          show pickup and drop-off. If the pickup is a normal address, the usual fields are used
          and no flight number is required. If the pickup is an airport, the relevant flight
          details are requested, including flight number and airline when applicable.
          The record must allow opening the tracking from the same flight number through a
          Track Flight action. The saved address is kept and only edited when the user
          reports a change/correction; navigation must use the current saved address.
        </P>
        <P>
          <B>Flight-tracking limit:</B> the idea of checking whether the flight has already landed must
          be shown as tracking information, not as a guarantee that the passenger is ready.
          The ADSB.lol integration described in section 13 detects ADS-B signals/callsign and limited
          technical states; it does not by itself confirm a commercial landing, cancellation, official
          delay, gate, terminal or passenger availability. Do not add automatic tracking,
          ETA or change notifications without a proper provider/events, coverage evaluation
          and real tests. Keep the current manual lookup until that validation is complete.
        </P>
        <P>
          <B>Notifications and operation:</B> the owner wants Copiloto, initially, to
          notify the operator himself about appointments and tasks; later, broadcast or client
          messages may be evaluated. Client notices require a connected channel, consent
          and approval rules. AI-generated messages must remain drafts until
          the owner reviews and explicitly approves them. Push, SMS, email and WhatsApp are
          independent channels; do not infer that one works because another is configured.
        </P>
        <P>
          <B>Real state updated by section 19:</B> the clients/reservations CRM keeps
          the browser's local cache and, with an active session, syncs with its exclusive Supabase
          project <B>mimgwleghecseoymgdug</B>; the finance project
          <B>zrcnpmipdhpjdjkfrrgt</B> is excluded and was not touched. Push has documented infrastructure/endpoints and variables,
          but remote delivery to the iPhone, notifications with the app closed and
          scheduled appointment reminders are still pending tests. Twilio is not connected
          in a confirmed way; WhatsApp Business and email integration in the CRM are also still
          pending. Do not claim push delivery or working SMS without verifiable evidence.
        </P>
        <P>
          <B>Latest Vercel incident of this continuity:</B> failed deployment
          <B>dpl_CapqAWw6DZxVyff5PHbBKiEYZ3pr</B>, commit <B>b42e6fd</B>, due to the literal sequence
          \\n in the import of <B>components/copiloto/copiloto-app.tsx</B>. The later inspection
          verified that the main branch already contained the separated imports. The incident record
          was added in section 15. Afterwards this section 16 was added to the manual in commit
          <B>a205bf3b64c8759e3be178ceff21c677fadd6db1</B>; the production deployment
          <B>dpl_EvqM4SEXgX5kFczLhJGYW6YJ2jsX</B> was verified as <B>READY</B>.
        </P>
        <P>
          <B>Mandatory rule for the next chat:</B> start by reading this manual and reviewing
          GitHub main, the real files and the latest Vercel deployment. Continue from the documented
          state; do not ask the owner to repeat decisions already recorded. After each
          change or deployment, update this manual with the real commit/ID/status, indicate whether push was
          recorded and clearly separate completed tests from pending tests. Do not touch the
          finance module or the finance Supabase.
        </P>
      </Section>


      <Section title="17. SUPABASE CRM AUTH + DATABASE — review and continuity (2026-11-25)">
        <P>
          <B>Superseded for CRM cloud status:</B> this section records the state found on
          2026-11-25, before Phase 1 was built. For the production connection, Auth and sync, read
          section 19.
        </P>
        <P>
          <B>Project verified:</B> Supabase CRM <B>mimgwleghecseoymgdug</B>, name CRM,
          organization Copiloto V7 CRM, region <B>us-east-2</B>, status <B>ACTIVE_HEALTHY</B>.
          The authorization already allows querying the project, API URL and public key. This project
          is exclusive to the CRM. Do not use the finance Supabase <B>zrcnpmipdhpjdjkfrrgt</B>.
        </P>
        <P>
          <B>Real state of Supabase at review:</B> Auth service available in the project;
          <B>0 users</B> registered; <B>0 application tables in public</B>; application
          migration list empty. No user, table, policy, record or migration had been created yet.
          Auth is not connected to the interface and no protected routes have been configured.
        </P>
        <P>
          <B>Security audit:</B> the advisor reports the function
          <B>public.rls_auto_enable()</B> as SECURITY DEFINER executable by anon and
          authenticated. The SQL inspection confirms it is a function associated with the event trigger
          <B>ensure_rls</B>, enabled, and that its body automatically enables RLS when tables are
          created in public. This function and the trigger were neither modified nor deleted. Review
          the warning carefully before permission changes; every new CRM table must have explicit
          RLS ownership policies.
        </P>
        <P>
          <B>Real state of the code on GitHub main:</B> repository
          <B>transittaxmc-create/claris</B>; Next.js <B>16.3.3</B>, React 19, pnpm
          <B>12.3.4</B>. <B>package.json</B> and <B>pnpm-lock.yaml</B> do not include
          <B>@supabase/supabase-js</B> or <B>@supabase/ssr</B>. There is no <B>proxy.ts</B> or
          <B>middleware.ts</B>. app/page.tsx renders CopilotoApp as a client and there is no
          server-side authentication or route guard. No application file was changed
          during this audit.
        </P>
        <P>
          <B>Current CRM model observed:</B> components/copiloto/crm-screen.tsx stores clients
          in localStorage <B>claris_crm_clients_v1</B> and reservations in
          <B>claris_crm_reservations_v1</B>. Clients include name, company, phone, email,
          status, source, notes, nextContact and createdAt. Reservations include clientId,
          passengerName/Phone, serviceDate, pickupTime, passengers, status, pickupKind,
          pickupAddress, dropoffAddress, airport, airline, flightNumber, flightDate,
          scheduledArrival, terminal, gate, notes, createdAt and updatedAt. The local data
          was neither deleted nor migrated; it must be preserved and synced after establishing
          Auth and the schema.
        </P>
        <P><B>Confirmed continuation plan:</B></P>
        <ol className="mb-3 list-decimal space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li><B>Step 2 — Auth:</B> install and pin compatible versions of @supabase/supabase-js and @supabase/ssr; create browser/server clients; use proxy.ts to refresh cookies in Next.js 16; implement register, login, logout, password recovery and session verification with getClaims() on the server; protect the application without altering the finance module's flow. The public variables NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY must be configured in the correct Vercel project. Never put a service_role/secret key in the browser or in Git.</li>
          <li><B>Step 3 — Tables and RLS:</B> design tables for profiles, clients and reservations based on the fields the interface actually uses; relate auth.users through UUID and client_id; create indexes, constraints and SELECT/INSERT/UPDATE/DELETE policies with auth.uid() = user_id. Do not yet create future entities (tax cases, documents, tasks, etc.) without first defining their fields and flows.</li>
          <li>Connect the CRM to the cloud in a later phase and run an idempotent migration of the two local stores, without deleting localStorage until counts and content are verified in Supabase. Test authorized user, denied cross-access, creates, edits, deletes, search and persistence across devices.</li>
        </ol>
        <P>
          <B>Vercel status:</B> the attempt to query deployments through the authorized integration
          returned <B>403 Forbidden</B>; therefore the current READY/BUILDING/FAILED status is not
          verified in this review. Do not claim there was a deployment or that the application was
          tested in production. This manual update is documentation on GitHub; its
          build result must be verified separately.
        </P>
        <P>
          <B>Notifications:</B> the local iPhone test remains previously confirmed by
          Miguel. This review did not run or record a new push test; the remote test and          automations are still pending.
        </P>
        <P>
          <B>Security and continuity rule:</B> do not touch the finance module, Plaid, balances,
          projections or the finance Supabase project. Do not expose secrets in chat or code.
          Do not delete local data or create test accounts without authorization. Document each
          change, build result, deployment status and push test separately.
        </P>
      </Section>


      <Section title="18. CRM AUTH + TABLES — step 3 result (2026-11-25)">
        <P>
          <B>Superseded for CRM cloud status:</B> this section records the database step before
          the application was connected. For the production connection, Auth and sync, read
          section 19.
        </P>
        <P>
          <B>Database applied:</B> Supabase migration
          <B>20261126024701_crm_auth_clients_reservations_rls</B>, name
          <B>crm_auth_clients_reservations_rls</B>, applied with result SUCCESS in the project
          <B>mimgwleghecseoymgdug</B>. The corresponding SQL file was saved in the
          repository: <B>supabase/migrations/20261126024701_crm_auth_clients_reservations_rls.sql</B>.
        </P>
        <P>
          <B>Tables created and verified:</B> public.crm_clients and public.crm_reservations.
          Both have RLS enabled, a reference to auth.users through user_id, indexes for
          searches/dates and explicit SELECT, INSERT, UPDATE and DELETE policies for the owner
          user. Reservations also validate that the related client belongs to the same user.
          When a client is deleted, the client_id of their reservations is set to NULL;
          reservations are not deleted by cascade.
        </P>
        <P>
          <B>Verification afterwards:</B> list_tables confirmed both tables and RLS enabled=true;
          pg_policies confirmed the eight policies (four per table); the security advisor returned
          <B>0 findings</B> after revoking public/anon/authenticated EXECUTE on
          public.rls_auto_enable(). The ensure_rls event trigger was kept enabled. The tables
          are empty (0 rows) and auth.users still has 0 users. No localStorage data was loaded
          and no test users were created.
        </P>
        <P>
          <B>Step 3 — COMPLETED:</B> initial structure of clients and reservations and RLS
          controls created and verified. This does not mean the CRM interface is already
          connected to the tables; that integration and the safe migration of the phone's data
          are later tasks.
        </P>
        <P>
          <B>Step 2 — Application Auth — PENDING:</B> the Supabase Auth infrastructure
          exists, but register, login, logout, password recovery, SSR/browser clients, proxy.ts
          and server-side protection with getClaims() were not yet implemented.
          package.json and pnpm-lock.yaml still have no Supabase packages. Do not claim that the
          user can sign in or that the routes are already protected.
        </P>
        <P>
          <B>Tool block:</B> the Vercel integration returned 403 Forbidden both when querying
          deployments and when trying to create a work sandbox; the fallback CLI could not be
          used from the available tools. Because of that, no build was run and the deployment
          triggered by the commits could not be verified. To complete Auth with a reproducible
          install and validate build/deployment, authorized access to the Vercel project
          <B>claris</B> must be recovered. Do not switch projects or use the separate Vercel
          project <B>claris-lime</B> by mistake.
        </P>
        <P>
          <B>Documentation and migration commits:</B> manual updated in commit
          <B>84b026c28bcd52cf69080d082a20ef6ebcff141d</B>; migration SQL file added in
          <B>0a29323b3371594b7534bad828fea71adeae3cc9</B>. These commits record the documentation
          and the SQL; they are not a READY deployment.
        </P>
        <P>
          <B>Notifications:</B> no push test was run at this stage. The previously confirmed
          local iPhone test remains LOCAL TEST = PASS; the Remote Push Test and
          automations are still pending.
        </P>
      </Section>


      <Section title="18. REAL PROGRESS — CRM tables created, Auth pending (2026-11-25)">
        <P>
          <B>Superseded for CRM cloud status:</B> this section records the progress known at
          that point on 2026-11-25. Auth is no longer pending; for the production connection,
          read section 19.
        </P>
        <P>
          <B>Owner confirmation:</B> Miguel confirmed that
          <B>mimgwleghecseoymgdug</B> is the correct Supabase project. The Supabase
          connection is authorized and the project answers ACTIVE_HEALTHY. Do not go back to
          the finance project or create another project.
        </P>
        <P>
          <B>Step 3 — first migration applied:</B> migration
          <B>20261126024701_crm_auth_clients_reservations_rls</B> applied correctly.
          <B>public.crm_clients</B> and <B>public.crm_reservations</B> were created, both with
          RLS enabled, foreign keys to auth.users, indexes and status/quantity constraints.
          Both tables have 0 rows; the existing localStorage data was neither migrated nor
          deleted. Eight policies were installed (SELECT/INSERT/UPDATE/DELETE per table)
          limited to <B>auth.uid() = user_id</B>; reservations also verify that the
          client_id belongs to the same user. EXECUTE on public.rls_auto_enable() was
          revoked for PUBLIC, anon and authenticated; the ensure_rls event trigger stays enabled.
        </P>
        <P>
          <B>Verification afterwards:</B> list_tables confirmed both tables and active RLS.
          The pg_policies query confirmed the eight policies. The Supabase security advisor
          returned <B>0 warnings (lints: [])</B> after the migration. Real operations with two
          different authenticated users still need testing; there are no test users and it is
          not claimed that multi-user isolation has already passed end-to-end tests.
        </P>
        <P>
          <B>Step 2 — Auth:</B> still pending integration in Next.js. The Supabase project's
          Auth is available, but there are no login/register/reset-password screens, no
          SSR/browser clients, no getClaims() verification, no proxy.ts and no server-side
          protection. No users have been created and no emails sent. The integration requires
          adding @supabase/ssr and @supabase/supabase-js to the project and pinning the lockfile.
        </P>
        <P>
          <B>Current Vercel block:</B> the authorized Vercel calls to read
          deployments/sandboxes answer <B>403 Forbidden / Not authorized</B>. Because of that,
          no Vercel work environment could be opened and no build/deployment could be verified
          at this stage. No deployment was made. Before deploying, recover authorized Vercel
          access (team islandCity / project claris) or use an authorized GitHub CI flow.
        </P>
        <P>
          <B>Next tasks:</B> (1) restore Vercel read/write or an authorized CI; (2) implement
          SSR Auth for Next.js 16 with proxy.ts, login, register, logout and recovery;
          (3) configure NEXT_PUBLIC_SUPABASE_URL and
          NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in Vercel Production/Preview/Development without
          exposing secrets; (4) protect the application and keep the current route/experience;
          (5) build and deploy; (6) run tests with two accounts and then migrate local data
          idempotently, with no loss.
        </P>
        <P>
          <B>Deployment:</B> none was started for this database change. Deployment status:
          <B>not created / not applicable</B>. Push notifications: no changes; no new push test
          was run in this session. The previously documented local iPhone test remains the only
          reported test; remote tests pending.
        </P>
      </Section>

      <Section title="19. CRM CLOUD — PHASE 1 IN PRODUCTION (2026-11-26)">
        <P>
          <B>Deployment record:</B> CRM Phase 1 was deployed to production on 2026-11-26 in commit
          <B>67056180973bbc47a14bb9d18008c4df2a04da70</B> — “feat(crm): conectar CRM a su Supabase
          exclusivo (Auth + sync)”. Vercel deployment <B>dpl_3hY3QqfDeU8uNRzerJzWprkJ5ktV</B> for the
          <B>claris</B> project reached <B>READY</B> on the production target. That deployment went
          out without this note; this section is its immediate follow-up notes record. From now on,
          every deployment must carry its notes in this manual in the same deployment whenever
          possible.
        </P>
        <P><B>What is connected:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li>The CRM is connected to its own Supabase project, <B>mimgwleghecseoymgdug</B>, using <B>public.crm_clients</B> and <B>public.crm_reservations</B>. This is separate from the finance Supabase project <B>zrcnpmipdhpjdjkfrrgt</B>, which was not touched.</li>
          <li>The CRM screen includes a <B>CRM CLOUD</B> panel for account creation, sign-in, password recovery and sign-out. The owner creates his own account with his email and a password he chooses, confirms the email, and then signs in. The session belongs to the CRM only; it is not a login wall for the whole app.</li>
          <li>The server route <B>/api/crm/state</B> requires a verified session, forces the record owner from that session and returns cloud counts. Anonymous reads are denied by the CRM tables’ owner-only RLS. No CRM service-role key is used by this connection.</li>
          <li>On sign-in, records whose ids already exist in the cloud remain controlled by the cloud version. Local-only clients and reservations upload with the same ids, without creating duplicates. Clients sync when the CRM is opened with a session; reservations sync when the Reservations tab is opened with a session.</li>
          <li>Changes made while signed in continue to sync. <B>localStorage is never deleted</B>: it remains the on-device cache. Without a session, the CRM works locally exactly as before.</li>
        </ul>
        <P><B>Verification recorded for this deployment:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li>A test Auth account was created and its email was confirmed; sign-in then succeeded. Invented test clients and a test reservation that existed only locally uploaded with the same ids, continuous changes also reached the cloud, and the state route and direct read-back agreed: 3 test clients and 1 test reservation.</li>
          <li>Reloading produced the same id sets with no duplicates. Anonymous reads of both CRM tables were denied. No calls were made to the finance Supabase project during the verification.</li>
          <li>After the production deployment, the app responded and <B>GET /api/crm/state</B> without a session returned <B>401</B>, confirming that the new route exists and its session gate is closed without sign-in.</li>
          <li>The deployment does not create the owner’s real account for him. His remaining step is to create/sign in to his own account from the CRM CLOUD panel on his phone and visually confirm his real clients and reservations there.</li>
        </ul>
        <P><B>Still not built — do not describe these as connected:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li><B>Historical Phase 1 checkpoint:</B> at that deployment, the SMS/WhatsApp inbox was still design-only and no client messages could be sent. This was superseded by the local/cloud message tray in §20; real inbound automation and outbound SMS remain unconnected.</li>
          <li>Automatic appointment/pickup reminders and scheduled background push are not built. Existing owner-push infrastructure is separate and is not proof that automatic reminders work.</li>
          <li>Client photo attachments for pickups/flights are not built yet.</li>
          <li>Complete client files with documents, appointments and tasks/activity are not built yet; the current client record still uses its existing fields, notes and follow-up date.</li>
        </ul>
        <P>
          <B>Finance protection:</B> this Phase 1 deployment changed only the CRM connection files
          listed in its production record. It did not change finance screens, finance data, Plaid or
          the finance Supabase project.
        </P>
      </Section>

      <Section title="20. CRM PHASES 2–5 — ACCOUNT NUMBER, PHOTOS, MESSAGE TRAY, REMINDERS (IN PRODUCTION, 2026-11-26)">
        <P>
          <B>Status:</B> built and verified on 2026-11-26 in the test branch <B>test/crm-fases</B>
          (worktree claris-test-crm), on Miguel&apos;s order to complete everything defined for the
          CRM, and <B>deployed to production in this same deployment</B> — Miguel authorized the
          upload in the same order (“it has a yes next to it”), so no separate “upload it” was waited
          for. The deployment commit is recorded in the report <B>crm-fases-2026-11-26.md</B>.
          This section supersedes the “Still not built” list at the end of section 19: those four
          items are exactly what was built here. Still owed after this deployment: applying the
          migration below in the CRM project, and Miguel&apos;s visual confirmation on his phone.
        </P>
        <P><B>Reservation view — completed in this same build (Miguel&apos;s older request, finished here):</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li>Opening a reservation shows everything in that one view: pickup, drop-off, and for airport pickups the flight number and the scheduled arrival time (plus terminal/gate when present). The list card already shows passenger, date/time, flight and “pickup → drop-off” without opening it.</li>
          <li><B>GPS buttons:</B> each address in the open reservation carries <B>Apple Maps</B> and <B>Google Maps</B> buttons that open navigation with that address already loaded — one for going to pick up, one for going to drop off, no typing. (These buttons already existed; verified in this build.)</li>
          <li><B>Tappable flight number:</B> the flight number itself is now a button — tapping it runs the same live Track Flight (ADS-B) check as the “Track Flight — Live ADS-B” button and shows the live result in the same view. Before this build the flight number was plain text and only the separate button tracked the flight.</li>
        </ul>
        <P><B>Phase 2 — one account number per client + history:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li>Every client record carries an <B>account number</B>: format <B>ICT-####</B> (ICT-0001, ICT-0002, …), sequential per owner, assigned once when the client is created and never changed or reused. Existing clients without a number receive the next ones in creation order when the CRM opens. <B>Updated 2026-11-26 — see “Account numbers — the ACT flow on accept” at the end of this section:</B> the fill-on-open described in this bullet no longer happens, and new numbers are <B>ACT-0-###</B>, assigned only when Miguel accepts the person. Numbers already assigned (ICT or ACT) are never rewritten.</li>
          <li><B>One account per client, never one per call or booking.</B> Creating a reservation or logging a message for an existing client links to that same record — matched by phone number — and adds to its history; it never creates a second file.</li>
          <li>The client file shows its <B>history</B>: all of the client&apos;s reservations (past and upcoming), how many times they have booked, and how many messages are on file.</li>
        </ul>
        <P><B>Phase 3 — client photos in the record and the reservation:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li>Photos (the pickup or flight photo a client sends) attach to the client file and to the reservation. On the device they are stored downsized; with a CRM session they also upload to the <B>private</B> Storage bucket <B>crm-client-photos</B> in the CRM Supabase project, in the owner&apos;s own folder, and are viewed through short-lived signed links.</li>
          <li>Without a session — or before the migration below is applied — photos keep working on the device and are honestly marked <B>“Device only”</B>. Nothing breaks and no photo is silently lost.</li>
        </ul>
        <P><B>Phase 4 — message tray with approval queue (NOT an SMS sender):</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li>The CRM has a <B>Messages</B> tab: incoming client messages (SMS / WhatsApp / other) are logged with the client&apos;s text and a proposed reply. A <B>pending counter</B> stays on the tab until every message is resolved — dismissing or minimizing a message never loses the pending item.</li>
          <li>Opening a message shows the client&apos;s text and the <B>editable draft</B>. <B>Approve &amp; Queue — NOT SENT</B> records Miguel&apos;s approval and saves the draft in the CRM cloud outbox. There is no working carrier send and no manual “Mark as sent” control. Discard closes it. A message from an existing client links to their account automatically by phone; a new sender creates their client record from inside the tray.</li>
          <li>When the message is a booking, <B>“Create reservation from this message”</B> opens the reservation form pre-filled and links the created reservation back to the message and to the client&apos;s history.</li>
          <li><B>Outbound status — corrected 2026-11-27:</B> the CRM only queues the approved draft; it does not send SMS. No Amani phone bridge, Twilio sender or carrier callback exists. The UI now says <B>Approve &amp; Queue — NOT SENT</B>, and <B>/api/crm/send/dispatch</B> returns <B>501 phone_dispatch_not_connected</B> instead of accepting an unverified “sent” status. A real sender and authenticated provider callbacks must be implemented before outbound messaging is enabled.</li>
        </ul>
        <P><B>Phase 5 — reservations today + reminders for Miguel only:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li>Opening the CRM shows <B>“Reservations today”</B> so the day can be planned, a <B>reminders strip</B> (one day before, and pickup in under two hours), and a red <B>“Past reservations still open”</B> list — a reservation that passed without being completed or cancelled stays visible so none is ever lost.</li>
          <li>Reminders are <B>for Miguel only, never for the client</B>. Built today: the reminder model and logic, the in-app strips, and a device notification when the app is open at the right moment. <B>Remote push with the app closed is still blocked</B>: the existing push route stores subscriptions in the Vercel Blob, which is suspended, and there is no scheduler — do not describe remote push reminders as working.</li>
        </ul>
        <P><B>Required step at deploy time — migration first:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li>The branch carries <B>supabase/migrations/20261126120000_crm_account_photos_messages.sql</B>: account_number + photos columns, the <B>crm_messages</B> table (owner-only RLS) and the private <B>crm-client-photos</B> bucket with owner-folder policies — all in the CRM project <B>mimgwleghecseoymgdug</B> only. It must be applied in that project&apos;s SQL editor <B>before or together with</B> the production deploy.</li>
          <li>The code is safe before the migration: verified live on 2026-11-26 against the real CRM project without it — sign-in, phase-1 sync and client saves keep working (legacy fallback), the state route answers <B>messagesPending: true</B>, and photos stay device-only. The new fields simply start syncing once the migration exists.</li>
        </ul>
        <P>
          <B>Verification:</B> typecheck with zero new errors over the 65-error baseline and a
          passing production build; a 31-check browser harness with invented data only passed
          31/31 (account numbers, history, photos, tray flow, banners, persistence, and the
          pre-migration cloud degradation). <B>Finance protection:</B> no finance screen, finance
          data, Plaid, or the finance Supabase project was touched. Full record:
          crm-fases-2026-11-26.md.
        </P>
        <P>
          <B>Push status correction (2026-11-27):</B> the subscription registry still depends
          on Vercel Blob, whose production store was reported suspended. A test notification
          must NOT bypass registration or pretend that persistence succeeded. The hardening
          branch now validates trusted provider hostnames, blocks redirects, binds each saved
          subscription to the authenticated CRM owner, and only permits that owner to test or
          remove their registered device. Legacy unowned entries are preserved in the encrypted
          store but are excluded from broadcasts until safely re-registered by an owner. No live push was sent during this audit; physical
          delivery remains unverified until the Blob store works and a clearly labeled test is
          explicitly run on the owner's device.
        </P>
        <P><B>TODAY — the MESSAGE light, where GPS READY used to sit (Miguel&apos;s order, 2026-11-26):</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li>The small pill at the top right of <B>TODAY</B> — the exact slot and size of the old “GPS ready” pill — now reads <B>MESSAGE</B> with a small light. While any message in the CRM tray is still <B>pending</B>, the light is lit and <B>blinks softly</B>; with nothing pending it sits quiet and dim. <B>Tapping it opens the CRM straight on the Messages tab.</B> Nothing else on TODAY moved: the entry fields and the SAVE bar are exactly where they were.</li>
          <li><B>Ignore vs. close — the light rule:</B> deliberately ignoring a message with <B>Discard</B> takes it out of pending and <B>turns the light off</B>. Merely closing or minimizing a message because he is busy leaves it pending — <B>the light stays on</B> until he answers it (approve/send) or discards it. The full conversation stays in the client&apos;s file either way.</li>
          <li><B>GPS READY was not removed — it moved down</B> into the <B>LOCATIONS</B> box, next to pickup and drop-off, where the GPS labels already live. There it reads <B>GPS READY</B> in green, lit, while the GPS is active, and <B>GPS OFF</B> in gray when it is not — the same GPS state the header location line has always used, shown in its new place.</li>
        </ul>
        <P><B>Deletion now sticks — in the app AND in the cloud (Miguel&apos;s order, 2026-11-26):</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li><B>The bug:</B> the CRM sync used to be a plain union — any record a phone still held locally but the cloud no longer had was uploaded again on the next open, so records deleted in the cloud (or on the other phone) came back. That is why the duplicate Mr. Shah message and the Roberto Prueba test clients kept resurrecting.</li>
          <li><B>The fix:</B> each device now remembers, per record type (clients, reservations, messages), which ids it has already synced with the cloud. On open, a local record that was synced before and is no longer in the cloud counts as deleted elsewhere: it is removed from the device and is NOT uploaded again. A record deleted on this phone is likewise removed from the cloud. Only never-synced records upload as new.</li>
          <li><B>Messages have a real Delete button</B> (in the open message, next to Discard): Delete removes the message from the device and from the CRM cloud for good. <B>Discard is different</B> — it only closes the message and keeps it in the tray history as discarded.</li>
          <li><B>Cleanup done (2026-11-26):</B> Miguel deleted the duplicate Mr. Shah message from 9:30 AM himself, with the new Delete button, and it stayed deleted — in the cloud only the 9:43 AM copy with Ref-7B42 remains (the 9:30 copy lived only on his phone). The three Roberto Prueba test clients and his test reservation stay as they are until Miguel says to remove them.</li>
        </ul>
        <P><B>Three more tray/profile tools (Miguel&apos;s orders, 2026-11-26 — calls ~13:48 and ~14:41):</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li><B>Reenviar — return a recorded message to the queue:</B> a message with a stored sent status can be returned to pending with its same draft. The button does not resend anything; the next action only queues the draft again and still does NOT transmit SMS until a real sender is connected.</li>
          <li><B>Change a client&apos;s status from their file:</B> the status row in the Clients list only <B>filters</B> (All / Lead / Active / …) — it never changed anyone. The open client file now carries a real <B>Status control</B>: pick Lead, Active, Follow-up or Inactive right in the profile and the change saves on the device and syncs to the CRM cloud like every other CRM change. The status can still also be changed from Edit client, as before.</li>
          <li><B>Follow-up mark on a sent message:</B> a sent message can be marked <B>Mark follow-up</B> — it gains an amber <B>FOLLOW-UP</B> flag in the open message, in the tray list, and a follow-up count in the client&apos;s file history, so a message that still needs a second touch is never lost. Tap it again (“Following up — tap to clear”) when the follow-up is done.</li>
          <li><B>One short step still owed for the follow-up mark to travel to the cloud:</B> apply migration <B>20261126170000_crm_message_follow_up.sql</B> in the CRM project&apos;s SQL editor (one column, <B>needs_follow_up</B>, on crm_messages). Until then the app works exactly the same and the mark stays on the device — the sync route retries messages without the new column instead of failing — and once the column exists the mark syncs like any other message field. Reenviar and the profile status control need no migration: they ride on fields that already exist.</li>
        </ul>
        <P><B>SMS tray — verified capability, not a live carrier connection (audit correction, 2026-11-27):</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li>The CRM stores the incoming message record and editable reply draft. Approve &amp; Send currently calls <B>/api/crm/send</B>, which checks the signed-in owner, validates the destination and text, and confirms that the message exists in the CRM cloud.</li>
          <li><B>Important:</B> that route returns <B>queued=true</B>; it does NOT transmit an SMS to a carrier. The repository contains no implemented Amani phone bridge, Twilio sender, or carrier callback. Therefore a queued message is <B>not sent</B>; <B>/api/crm/send/dispatch</B> is disabled and returns 501 until a real sender exists.</li>
          <li>The app now labels the action <B>Approve &amp; Queue — NOT SENT</B> and does not claim “sent from your phone” or “delivered”.</li>
          <li>SMS provider integration remains a separate implementation decision. The recorded technical direction is Twilio SMS with signed inbound webhooks, outbound API, status callbacks, idempotency, consent/STOP handling and durable history; no Twilio credentials or live sends are configured in this branch. Do not port the existing phone number or change WhatsApp Business without explicit authorization.</li>
          <li>All validation must use synthetic records and provider test endpoints only. Never send a test message to a real customer or use a customer's real phone number.</li>
        </ul>
        <P><B>Reservation form package — required-field indicators, auto-fill from the message, address verification, optional stop (Miguel&apos;s suggestions, 2026-11-26, while answering the José test message):</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li><B>Required fields show themselves:</B> in the reservation form (including the one opened from a message), every required field that is still empty carries a discreet <B>amber border</B>; as each one is filled it turns <B>soft green</B>. Nothing shouts and the matte-black design does not change — a glance says what is missing. <B>Pickup time is now required</B>, like name, date, pickup and drop-off (and airport, flight number and flight date on airport pickups): it was the field that silently blocked Miguel. Above the Save button, one line lists <B>everything still missing at once</B> (“Still missing: Pickup time · Drop-off address”), and <B>Save activates only when the list is empty</B> — no more discovering one missing field per attempt.</li>
          <li><B>The form fills itself from the message:</B> “Create reservation from this message” now reads the client&apos;s text and populates the form with what it carries — <B>pickup, drop-off, date, time, passengers</B>, and <B>flight + airport + terminal</B> when the message is an airport pickup. Miguel only <B>verifies and corrects</B>; he never re-types what the client already wrote. Anything the text does not clearly say stays empty and is marked by the required-field indicators above — the parser never guesses.</li>
          <li><B>Addresses are verified against the map:</B> when an address is populated or typed (pickup, stop, drop-off), the form checks it internally with the <B>same map service Copiloto&apos;s GPS already uses</B> (OpenStreetMap Nominatim — no key, no new provider). The check covers <B>street + house number + CITY together</B>: the right street in the wrong city does <B>not</B> verify — that is exactly the mistake that sends a driver to the wrong place. A verified address turns green with its city (“Address verified — Massapequa”); one that does not match turns <B>soft red</B> with the reason, so Miguel can ask the client to repeat the address. <B>The check marks, it never traps:</B> if he decides to go with the address anyway, he can still save. If the map cannot be reached, nothing is marked — an address is never punished for a failed check.</li>
          <li><B>Optional stop on the way:</B> the form carries a <B>“Stop on the way (optional)”</B> field, verified exactly like the other addresses. On the saved reservation the stop shows between pickup and drop-off, and the <B>Full route</B> button opens the route <B>pickup → stop → drop-off</B>; with no stop it is the direct <B>pickup → drop-off</B> route, as before. The reservation list card shows the stop in the route line too.</li>
          <li><B>One short step still owed for the stop to travel to the cloud:</B> apply migration <B>20261126190000_crm_reservation_stop.sql</B> in the CRM project&apos;s SQL editor (one column, <B>stop_address</B>, on crm_reservations). Until then everything works the same and the stop stays on the device — the sync route retries reservations without the new column instead of failing — and once the column exists the stop syncs like any other reservation field.</li>
        </ul>
        <P><B>Account numbers — the ACT flow on accept (Miguel&apos;s rule, 2026-11-26; he approved working on the code clone by voice and in writing the same day):</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li><B>A new person who writes has NO account number.</B> Before this fix the app handed out an ICT-#### number the moment a record existed and filled one in for every client without one each time the CRM opened — a stranger “was born” with an account. That fill-on-open is <B>gone</B>: a client without a number stays without one, and the profile honestly reads <B>“No account number yet”</B>.</li>
          <li><B>The number is born when Miguel accepts:</B> creating the person&apos;s record from their message in the tray (the “Create / find client record” tap) creates their profile and assigns the <B>next ACT-0-###</B> right there — <B>before any reservation exists</B>. The sequence runs after the highest ACT already in use: Mr. Shah is <B>ACT-0-100</B>, so the next accepted person gets <B>ACT-0-101</B>, then ACT-0-102, and so on. Creating a client <B>by hand</B> uses the same rule at save time (or Miguel can type his own number in the field instead).</li>
          <li><B>Assigned numbers are never rewritten.</B> Mr. Shah keeps ACT-0-100; records carrying an older ICT-#### number (for example the José test file, ICT-0003) keep it exactly as it is — the new flow never renumbers real records. Matching an existing client by phone returns their file untouched.</li>
          <li><B>The number is editable in the profile — with a duplicate guard:</B> the client form now carries the account number as a real <B>editable field</B>, so Miguel can correct it himself. If he types a number <B>another client already uses</B>, the save is refused with the warning on the form (“already used by …”) and nothing is written — one account per client also means one client per number. The number lives <B>only in the profile</B> (or on an invoice); a message to the client carries a random reference number instead, never the account number — unchanged from before.</li>
          <li><B>No migration needed:</B> the number rides the existing <B>account_number</B> column, so it syncs between the two phones like every other client field from the moment this deploy is live.</li>
        </ul>
      </Section>

      <Section title="21. PRIORITY LIST — what is open, in plain language">
        <P>
          <B>What this list is for (Miguel's words, 2026-11-26):</B> the open priorities live
          here, written plainly, inside his own application. If Amani does not finish something,
          Miguel sees it here and finds a way to finish it. <B>This list is updated in every
          deploy</B>, in this same section, together with that deploy's notes — never in a new
          section.
        </P>
        <P>
          <B>Done with this deploy (2026-11-26):</B> full English audit — the whole application
          and this manual are now 100% in English: every title, label, button, message and note.
          Text only: no logic, no calculations and no data were changed.
        </P>
        <P>
          <B>Done with this deploy (2026-11-28):</B> second full English sweep, ordered by
          Miguel the same day — not one comma of Spanish left. A complete re-audit of the
          production source found 24 visible Spanish texts the first audit missed — the TODAY
          GPS banner (Retry GPS, Enter manually), the photo-received banner, the shift toasts,
          the Expenses scanner states, the AI subtitle and Thinking indicator, Available and
          Apply in the registers, the Scanned origin tag, the Projections Movement/Movements
          labels, the Earnings Gross/net labels, the trip-edit note, the Schedule C miles
          label, the Google Drive error note, one server fallback and the Financial Statement
          CSV and printable report — and every one is now in English. All date, time and
          number formats that followed the phone language are now pinned to en-US, so nothing
          renders in Spanish on a Spanish-language phone. Text and formats only: no logic, no
          calculations and no data were changed.
        </P>
        <P><B>Priority 1 — The fare meter (the first project on the list):</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li><B>The case:</B> the client is in the car and asks “how much are you going to charge me?”. Miguel types the address and the tool gives him the competitive price in seconds, with no guessing.</li>
          <li><B>How it is calculated:</B> the TLC formula split at the city line — miles and minutes <B>inside</B> NYC at their rate and <B>outside</B> at the other one — plus tolls at E-ZPass cost, plus the airport fee when it applies, rounded to $5; and compared with the market: what Uber, Lyft, Empower and Throo charge for that same trip.</li>
          <li><B>Status:</B> the formula is verified against the TLC page and the per-job fare notes are saved. The market-price research is <B>done</B> (2026-11-26): no site gives true live prices — the aggregators publish modeled ranges, Uber hides its prices behind a login, Lyft is app-only, and Empower and Throo publish no web prices; the method is the TLC formula plus his own flat-rate zone card, with spot checks in the rider apps. <B>Still to build:</B> the quick tool (type the address → see the price) and the fare meter inside the reservation form. The agreed strategy: first win clients with the best price; raise prices later.</li>
        </ul>
        <P><B>Priority 2 — The full CRM (this build):</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li><B>Done and in production:</B> the cloud connection (phase 1, §19) and CRM phases 2–5 (§20): client account numbers, profile/reservation photos, a message inbox with an editable draft and an approval queue that is explicitly <B>NOT an SMS sender</B>, today's-reservation notices and reminders for Miguel only. And the <B>MESSAGE notice in TODAY</B> (§20): the light in the slot where GPS READY was — it blinks softly with pending messages, tapping it opens the inbox, ignoring it on purpose turns it off and closing it while busy leaves it on; GPS READY moved down beside pickup/drop-off (green on, grey off).</li>
          <li><B>Done:</B> deleting is really deleting — what is deleted in Copiloto is also deleted in the cloud and does not come back; the message inbox has a <B>Delete</B> button separate from Discard (§20).</li>
          <li><B>Done:</B> three more CRM tools (§20) — a <B>Resend</B> button beside the “Sent” of each sent message (it returns to pending with the same draft), a <B>real status control on the client profile</B> (the list row only filtered) and a <B>follow-up mark</B> on sent messages. <B>Done (2026-11-26):</B> migration <B>20261126170000</B> was applied in the CRM Supabase, so the follow-up mark also travels to the cloud.</li>
          <li><B>Done (2026-11-26):</B> migration <B>20261126120000</B> was applied in the CRM Supabase project — the account number, the photos and the messages now also live in the cloud.</li>
          <li><B>Pending — real outbound SMS:</B> the CRM can approve and queue a reply, but it does NOT transmit SMS. No Amani phone bridge, Twilio sender or carrier callback exists. The inbox now labels the action <B>Approve &amp; Queue — NOT SENT</B>, and the dispatch callback returns <B>501</B> until a real authenticated sender is implemented. Migration <B>20261126180000</B> stores queue/status fields only; it does not connect a phone or carrier. No real customer message may be used for testing.</li>
          <li><B>Done:</B> the <B>reservation form package</B> (§20) — required-field indicators (empty amber, filled green; the time is now required), the full missing list at once and Save active only with the form complete; <B>auto-fill from the message</B> (pickup, destination, date, time, passengers and flight); <B>address verification</B> against the map (street + number + city together; it flags, it never blocks); and an <B>optional stop</B>, verified, that joins the GPS route pickup → stop → destination. <B>Done (2026-11-26):</B> migration <B>20261126190000</B> was applied and verified in the CRM Supabase, so the stop also travels to the cloud.</li>
          <li><B>Done:</B> the <B>account flow on accept</B> (§20) — a new person who writes in stays <B>with no account number</B> (the automatic ICT backfill when opening the CRM is over); when Miguel <B>accepts</B> their message and their profile is created, the system assigns the next <B>ACT-0-###</B> after the highest existing ACT (Shah = ACT-0-100 → the next one is ACT-0-101), before any reservation exists; creating a profile by hand uses the same rule. The number is <B>editable on the profile</B> with an anti-duplicate guard (a number already used by another client is not saved) and numbers already assigned are <B>never rewritten</B> (Shah keeps ACT-0-100; José keeps his ICT-0003). No migration: it travels in the account_number column that already exists.</li>
          <li><B>Open — live inbox refresh:</B> today the app loads the cloud messages when it opens; a message that arrives while the app is open does not appear until the app is reopened (that is why a test message was only found after signing out and back in). The fix — messages arriving live while the app is open — is agreed as the next build (ordered 2026-11-26).</li>
          <li><B>Open — special-fare mark on the client profile:</B> when a client's account is opened in the CRM it must show whether they have a special fare (the Mr. Shah model: $90 Manhattan / $55 JFK) so they are quoted <B>their</B> fare; a new client with no mark is quoted with the standard calculation (TLC formula + market). Ordered 2026-11-26; not built yet.</li>
          <li><B>Pending, blocked outside the CRM:</B> the push notice with the app closed — the subscription store (Vercel Blob) is still suspended and a scheduled trigger is missing. And Miguel's visual confirmation on his phone of everything above.</li>
        </ul>
        <P>
          <B>How this list is kept:</B> each deploy moves what is finished out of the list (or
          marks it done with its date), adds the new things Miguel asks for, and leaves the
          priority order as he left it. If something changes order, it changes here first.
        </P>
      </Section>


      <Section title="22. APPLICATION INVENTORY &amp; ARCHITECTURE AUDIT — VERIFIED 2026-11-27">
        <P><B>Purpose and audit boundary:</B> this section is the whole-application map for Miguel and future agents. It records the code that exists on the official repository, the current production baseline, the live CRM Supabase schema, integrations, and what has and has not been verified. It supplements the operational procedures in §§1–21; it does not replace them.</P>
        <P><B>Official source of truth:</B> GitHub repository <B>transittaxmc-create/claris</B>, default branch <B>main</B>. The audit snapshot began at commit <B>cc852d9a5f071d859d7ff5965674f39ce706191e</B> (2026-11-27, 01:38 UTC). The official Vercel project is <B>claris</B>, project ID <B>prj_EaOp8GqqgF0i4BBEp3CJSY8phcKW</B>, connected to that repository and branch. Do not substitute the separate legacy project claris-lime, any Copiloto V8 repository, or a newly created project.</P>
        <P><B>Production deployment checkpoints:</B> at the start of this audit, Vercel deployment <B>dpl_AHXvXu4BeYEyXCU2hgbYkVXB42HL</B> was READY on production/main at commit cc852d9. After the targeted interface and Copilot AI translation fixes, Vercel deployment <B>dpl_2cBwj6uqPsEG7H2eTrqHRZ5EaESD</B> was reported READY on production/main at commit <B>f06c1258df1714f3a44a98c1a8b5d8549d635e29</B>. This confirms the translated application code built and deployed. The final documentation update and complete source-file index were then committed on main at <B>f7c46e3e6838fdef522ff72927bdd4d7b8c7664b</B>; no Vercel deployment was found for that SHA at the time of handoff. An explicit deployment request returned <B>403 Forbidden</B>, and no authorized local Vercel CLI checkout/session was available as a fallback. Therefore the latest manual is updated in GitHub main, but its final file-index and handoff-note revision is not yet confirmed live in production. The next agent must verify the Git integration or use an authorized CLI path; do not retry the same forbidden API request or claim the latest manual is live until a deployment for the current main SHA is READY.</P>

        <P><B>Repository inventory (GitHub recursive tree):</B> 404 tracked tree entries in total; 88 entries belong to generated .open-next build output, leaving 317 non-.open-next source/config/asset entries in this snapshot. The repository includes 34 Next.js API route handlers, 99 files under components/copiloto, 20 files under lib (including lib/crm), 21 scripts, 60 public assets, and six SQL migration files. The main source areas are app/, components/copiloto/, lib/, scripts/, public/, and supabase/migrations/. Generated .open-next output is not source of truth and must not be edited as application code.</P>

        <P><B>Application shell and navigation:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li><B>Runtime:</B> Next.js 16.3.3, React 19, TypeScript 5.7.3, Tailwind CSS 4, Supabase JS/SSR, Vercel Analytics, Vercel Blob, Recharts, and Lucide icons. Package manager is pnpm 12.3.4. The package scripts include dev, build, Cloudflare build/preview/deploy and start; there is no package-level test or lint script.</li>
          <li><B>Entry:</B> app/page.tsx renders components/copiloto/copiloto-app.tsx. That file is the main application orchestrator: navigation state, trip and expense state, shift/GPS/toll events, bank/finance synchronization, scanning, backup, and child-screen wiring.</li>
          <li><B>Shell:</B> app/layout.tsx provides metadata, viewport and English document language; app/manifest.ts provides the PWA manifest; public/sw.js provides the service worker; app/globals.css contains global/mobile presentation rules.</li>
          <li><B>Main navigation:</B> TODAY, EARNINGS, MONEY and REPORTS. The More menu contains CRM, TAX 2026, EXPENSES, CREDIT, SUMMARY, DASHBOARD, COPILOT AI, DATA &amp; BACKUP, ENVELOPES, TOLL AUDIT and HOW IT WORKS.</li>
        </ul>

        <P><B>Functional screen inventory:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li><B>TODAY / Entry:</B> components/copiloto/entry-screen.tsx — trip entry, platform, pickup/drop-off GPS, fare, cash, tips, tolls, fee, notes, shift timer, hourly rate, camera/dispatch scan and CRM message indicator.</li>
          <li><B>EARNINGS / Register:</B> register-screen.tsx and trip-edit-sheet.tsx — trip history, platform grouping, gross/net, expected versus received, pending/matched/short/over states, edit, no-show/canceled outcomes, export/import and receivable updates.</li>
          <li><B>Money / Finance:</B> finance-screen.tsx, cash-flow-register.tsx, cash-flow-store.ts, finance-store.ts, finance-sync.ts, finance-cloud.ts, finance-bridge.ts, dinero-forecast.ts, dinero-proyeccion.tsx and related projection components — account registers, actual bank balances, income/expense ledger, scheduled items, 90-day projections, matching, reconciliation, liabilities, weekly summaries and account controls.</li>
          <li><B>Expenses:</B> expenses-screen.tsx, expense-register-form.tsx, receipt-scanner.tsx, receipts.ts, bill-payments.ts, liabilities.ts and related panels — paid receipts, unpaid bills, categories, business/personal classification, invoice references, scanning, duplicate prevention and recurring due dates.</li>
          <li><B>Reports / Taxes:</B> reports-screen.tsx, mileage-report.tsx, schedule-c-draft.tsx, tax-2026-screen.tsx and tax-worksheet.tsx — trip and expense summaries, transfer fees, mileage log and Schedule C draft. Tax figures remain estimates and require professional review before filing.</li>
          <li><B>Dashboard / production:</B> dash-screen.tsx, v1-dash/v1-dash-screen.tsx, hourly-production.tsx, hourly-strip.tsx and related modules — daily/weekly progress, shift-based hourly production and goals.</li>
          <li><B>Tolls:</B> toll-detect.ts, toll-plazas-2026.ts, shift-tolls.ts, week-tolls.ts, ezpass-weekly.ts, toll-audit.ts and toll-audit-screen.tsx — GPS plaza detection, shift log, weekly statement comparison and reconciliation.</li>
          <li><B>Data, backup and sync:</B> data-screen.tsx, storage.ts, backup.ts, lib/backup.ts, lib/sync.ts and lib/data-sync.ts — local persistence, IndexedDB recovery, export/import, full backup, two-phone encrypted trip sync and the newer authenticated finance document sync.</li>
          <li><B>Other screens:</B> credit-screen.tsx and credit-store.ts; sobres-screen.tsx and sobres-store.ts; ai-screen.tsx and ai-daily-classification.ts; crm-screen.tsx and crm-notifications.tsx; how-it-works-screen.tsx. These are separate functional modules coordinated by copiloto-app.tsx.</li>
        </ul>

        <P><B>Persistence and data boundaries:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li><B>Device storage:</B> trip and expense records use localStorage plus IndexedDB backup/recovery. The app also keeps local finance keys, preferences, shift state, mileage, tombstones and CRM offline records. A deleted record must carry its tombstone through sync so it cannot reappear as a merge artifact.</li>
          <li><B>Bank feed:</B> the existing Plaid feed and financial register source are not to be replaced or reconfigured as part of CRM work. The historical financial Supabase project is zrcnpmipdhpjdjkfrrgt; do not confuse it with the CRM project.</li>
          <li><B>New two-phone finance sync:</B> app/api/data/publish and app/api/data/snapshot store one owner-scoped document in public.finance_sync_doc inside the CRM Supabase project. This is a separate table from crm_clients, crm_reservations and crm_messages. It uses the authenticated CRM session, owner_id RLS and the DATA_SYNC_KEY/BANK_PUBLISH_KEY request guard; it does not make the old financial Supabase project the CRM database.</li>
          <li><B>Google Drive:</B> app/api/gdrive/* and Data screen support OAuth, upload, list/restore and disconnect. Runtime success still depends on the configured Google credentials and an actual device test.</li>
          <li><B>Scanners:</B> receipt, balance, bank screenshot, toll statement and iOS scan-inbox routes live under app/api/scan-*. The scan inbox is a separate temporary intake path, not the finance ledger itself.</li>
        </ul>

        <P><B>API route inventory — 34 handlers:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li><B>AI:</B> /api/ai-chat.</li>
          <li><B>Bank:</B> /api/bank/edit-tx, publish, refresh, snapshot and sync-request.</li>
          <li><B>CRM:</B> /api/crm/state; /api/crm/flights/track; /api/crm/send and /api/crm/send/dispatch; /api/crm/push/config, subscribe, test and send.</li>
          <li><B>Cross-device data:</B> /api/data/publish and /api/data/snapshot; /api/finance/state; /api/sync.</li>
          <li><B>Google Drive:</B> /api/gdrive/auth, callback, disconnect, restore, status and upload.</li>
          <li><B>Plaid:</B> /api/plaid/create-link-token, exchange and sync.</li>
          <li><B>Scanning and version:</B> /api/receipt-image, /api/scan-balance, /api/scan-bank-shot, /api/scan-inbox, /api/scan-receipt, /api/scan-toll-statement and /api/version.</li>
        </ul>

        <P><B>CRM module — actual implementation map:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li><B>UI and orchestration:</B> components/copiloto/crm-screen.tsx owns client, reservation and message views, local persistence, session state, cloud reconciliation, account-number assignment, photo controls, message drafts, follow-up and reminder behavior. crm-notifications.tsx manages browser permission, service-worker registration and push subscription/test UI.</li>
          <li><B>Supabase clients:</B> lib/crm/supabase-browser.ts and supabase-server.ts use only NEXT_PUBLIC_CRM_SUPABASE_URL and NEXT_PUBLIC_CRM_SUPABASE_PUBLISHABLE_KEY. There is no CRM service-role key in these clients. proxy.ts refreshes CRM session cookies; app/api/crm/state/route.ts validates server claims and derives user_id from the authenticated session, never from the request body.</li>
          <li><B>Data mapping and helpers:</B> lib/crm/crm-cloud.ts maps app objects to database rows; parse-message.ts conservatively extracts reservation details from message text; geocode.ts checks street/house number/city using OpenStreetMap Nominatim; crm-photos.ts keeps a local copy and uploads photo bytes to private Storage with temporary signed URLs.</li>
          <li><B>Message sending truth:</B> /api/crm/send validates and queues an approved message; it does not itself transmit an SMS over the carrier. The paired-phone dispatch process reports sending/sent/failed through /api/crm/send/dispatch. A sent state means the phone dispatched the text, not that the customer's device confirmed delivery. Never claim automatic SMS delivery or a delivered receipt that this channel cannot prove.</li>
          <li><B>Flight tracking:</B> /api/crm/flights/track maps airline/flight number to an ICAO callsign and queries ADSB.lol. The app must still be tested with real flights; an HTTP READY deployment does not prove flight-provider coverage or correct airline mapping.</li>
          <li><B>Push:</B> browser push code exists, including the service worker and VAPID endpoints. Subscription storage currently depends on Vercel Blob configuration. The manual's previously recorded blocker is the suspended Blob store and missing scheduled trigger; do not mark closed/production-ready until a real closed-app notification reaches the iPhone and the subscription store/trigger are verified.</li>
        </ul>

        <P><B>CRM Supabase — live state checked 2026-11-27:</B> project ref <B>mimgwleghecseoymgdug</B>, project name CRM, region us-east-2, status <B>ACTIVE_HEALTHY</B>, PostgreSQL 17.12.0.000. The database returned two Auth users (count only; no account identities exposed) and these public tables:</P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li><B>crm_clients — 7 rows:</B> id, user_id, name, company, phone, email, status, source, notes, next_contact, timestamps, account_number and photos.</li>
          <li><B>crm_reservations — 2 rows:</B> owner/client references, passenger identity, service date/time, passenger count, status, standard/airport pickup, pickup/stop/drop-off addresses, airport/airline/flight/date/arrival/terminal/gate, notes and photos.</li>
          <li><B>crm_messages — 1 row:</B> owner/client/reservation references, channel, sender, body, draft reply, status, approval/sent timestamps, needs_follow_up, send_state, send_error, send_via and dispatched_at.</li>
          <li><B>finance_sync_doc — 1 row:</B> owner_id, JSON document and updated_at. This is the separate authenticated cross-device finance sync document, not a CRM client record.</li>
          <li><B>RLS:</B> enabled on all four public tables. CRM clients, reservations and messages have SELECT/INSERT/UPDATE/DELETE policies scoped to auth.uid() = user_id. finance_sync_doc is scoped to owner_id = auth.uid().</li>
          <li><B>Photo storage:</B> bucket crm-client-photos exists and is private. Four Storage policies restrict SELECT/INSERT/UPDATE/DELETE to the authenticated owner's first path segment.</li>
          <li><B>Schema presence:</B> account_number, client/reservation photos, stop_address, needs_follow_up and all send_* columns were checked and are present. The CRM schema therefore contains the later phase fields described in §20.</li>
        </ul>

        <P><B>Migration ledger discrepancy — do not ignore:</B> the repository contains six SQL migration files, but Supabase's recorded schema_migrations list returned only three versions (20261126024701, 20261126033314 and 20261126035245). The live database nevertheless contains the account_number/photos/messages/follow-up/send/stop columns, the private photo bucket, and finance_sync_doc. This is consistent with later SQL having been applied through the Supabase SQL Editor without being recorded in the CLI migration ledger. Do not blindly re-run the SQL or assume it is missing. Before the next schema change, reconcile the migration ledger against the live schema and record exactly which scripts were applied and how.</P>

        <P><B>Supabase advisor findings checked 2026-11-27:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li><B>Security warning:</B> leaked-password protection is disabled in Supabase Auth. Review and enable it in Auth security settings after confirming the intended policy.</li>
          <li><B>Performance warnings:</B> two crm_messages composite foreign keys lack covering indexes; finance_sync_doc RLS policies trigger an auth initialization-plan warning; crm_clients has duplicate unique indexes on (id, user_id).</li>
          <li><B>Informational findings:</B> crm_messages_client_idx and crm_clients_user_followup_idx were reported unused at the time of the advisor scan. Do not remove indexes solely from this observation without checking workload and constraints.</li>
          <li><B>Edge Functions:</B> Supabase returned zero Edge Functions for this project.</li>
        </ul>

        <P><B>English-language audit — corrections made during this pass:</B> the latest earlier commit claimed every visible string was English, but a targeted source review found remaining Spanish UI text. The audit corrected visible labels/statuses in data-screen.tsx, reconciliation-view.tsx, trip-edit-sheet.tsx, register-screen.tsx, reports-screen.tsx, schedule-c-draft.tsx, dash-screen.tsx, expenses-screen.tsx and mileage-report.tsx, and corrected the manual's CANCELADO terminology. It also translated the in-app AI prompt, photo/bank/expense/schedule response instructions, API fallback messages and logging text in app/api/ai-chat/route.ts. The AI routing tags were aligned with the English tags already sent by ai-screen.tsx, fixing the bank-reconciliation and expense-analysis mode detection mismatch. Examples of corrected interface labels include CANCELAR, CONECTANDO, CONECTAR Y SINCRONIZAR, SINCRONIZAR AHORA, DESCONECTAR, EXPORTAR/IMPORTAR JSON, BLOQUEADO, Pendiente, RECIBIDO, ESPERADO, DIFERENCIA, CANTIDAD, ENE–JUN/JUL–DIC, Aprobar todo, Todo cuadra and the CSV and on-screen reconciliation headings. User-facing strings and AI instructions now use consistent professional English while Copilot continues to understand Spanish input and reply in the user's language.</P>
        <P><B>English-language audit — second pass (2026-11-28):</B> a full re-audit of main at a28e5f8 found the first pass incomplete: 24 visible Spanish texts remained across TODAY, Expenses, AI, the account registers, Projections, Earnings, Reports, Data, the V1 dashboard, trip edit and Schedule C, plus 4 in the generated Financial Statement documents (CSV and printable HTML, which also declared lang="es"), 1 screen-reader label and 1 server fallback (the bank-screenshot reader default description) that lands in the register. All are corrected in this pass. The same pass pinned every locale-sensitive format to en-US: the date/time/number calls that silently used the device locale (so a Spanish-language iPhone rendered Spanish dates inside an English app, including the CRM message timestamps) and two V1-dashboard calls that were hard-coded to Spanish. The internal AI prompts remain in Spanish by Miguel's standing decision — behavior, not screen text — and the CRM audited clean (zero). Standing rule from this pass: new screens ship in English only, and locale-sensitive formats are pinned to en-US at the call site.</P>
        <P><B>English-language audit — third pass (2026-11-28):</B> the Gemini Copilot screen (ai-screen.tsx) still carried three visible Spanish strings — the quick-access label “Analizar rentabilidad”, the photo message label “Foto enviada al asistente” and the header button “LIMPIAR” — now “Analyze profitability”, “Photo sent to the assistant” and “CLEAR”. The same pass traced the “Gemini API is not configured” error Miguel saw on that screen: every route that reads the Gemini key (POST /api/ai-chat, /api/scan-receipt, /api/scan-balance, /api/scan-bank-shot and /api/scan-toll-statement) was tested live against production and all five answered with the key working (HTTP 200 with real Gemini output; none returned the 503 not-configured error). The error does not reproduce on the server — the key is configured — so no server change was made; the remaining suspect is the stale in-memory copy on the phone, the same cause already addressed for the CRM inbox by the self-reload change in commit 7bbc261c.</P>
        <P><B>Language limitation to track:</B> internal developer comments across legacy source files still contain Spanish. They are not rendered as interface labels and do not change runtime behavior, but they are source-level documentation. If Miguel requires every code comment to be English as well, perform a separate source-comment translation pass, preserving all code, formulas, identifiers, and historical decision notes. Do not claim that every source comment has been translated until that pass is complete.</P>

        <P><B>Build and test evidence:</B> Vercel confirmed a READY production build for commit f06c125, which contains the UI and AI prompt translation code changes. The later manual-only source-file index commit f7c46 has no confirmed deployment yet, for the access reason recorded above. package.json exposes no test/lint script. The repository contains 21 scripts, including focused Node checks for backup, bank CSV, cash flow, classification, dates, decisions, expenses, finance, money, platforms, production, reconciliation, schedules and sync. This audit inventoried those scripts but did not execute them in this GitHub-only inspection. Do not infer that the 21 scripts passed; execute them in a safe linked environment and record the actual results.</P>

        <P><B>Agent continuation protocol — next actions in order:</B></P>
        <ol className="mb-3 list-decimal space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li>Check the newest main commit and newest production deployment for project claris. Confirm the build is READY and tied to the latest documentation/UI correction commit; if FAILED, read the actual build log before editing anything.</li>
          <li>Run the available Node verification scripts in a safe project environment, then a production build. Record each command and pass/fail result; do not infer tests passed because a prior deployment was READY.</li>
          <li>Finish the English audit, starting with the in-app AI system prompt and remaining source-level language. Preserve the user-approval gate, no-silent-write rule, accounting definitions, and existing business logic. Search again for Spanish interface literals and generated/exported text.</li>
          <li>Reconcile the six repository SQL migration files with the three recorded Supabase migration entries and the live schema. Record the actual applied state; do not reapply DDL blindly.</li>
          <li>Review the Auth leaked-password warning, duplicate indexes, missing composite foreign-key indexes and finance_sync_doc RLS performance warning. Propose minimal migrations/settings changes; do not weaken RLS or drop data/indexes without a reviewed plan.</li>
          <li>Complete real-device CRM tests: sign-in/sign-up/password reset; client create/edit/status/account number; reservation create/edit, message auto-fill, required fields, address verification, optional stop and route links; photo upload/view/delete on both phones; message approval, actual paired-phone dispatch and failure/retry; follow-up persistence; reminders; and closed-app push.</li>
          <li>Build and test live inbox refresh while the app remains open, and implement the special-fare marker/quote behavior in the client profile. Both remain open in §21.</li>
          <li>Keep the fare-meter project in §21 as a separate priority. Do not mix its unbuilt UI with completed CRM capabilities.</li>
          <li>Update this manual in the same deployment as every code/configuration change. Update the index only for genuinely new topics; update existing sections in place. At handoff, state exact commit, deployment status, database state, tests actually run, remaining blockers and the next single task.</li>
        </ol>

        <P><B>Non-negotiable preservation rules:</B> stay in transittaxmc-create/claris, branch main and Vercel project claris. Keep CRM data in Supabase mimgwleghecseoymgdug. Do not redirect CRM code to zrcnpmipdhpjdjkfrrgt, do not change the Plaid source or the existing finance/register logic while auditing CRM, do not create a second app/repository/project, do not expose secrets in code or documentation, and do not report a feature as verified unless its real behavior was tested. Preserve all user approval gates and the no-silent-modification rule.</P>

        <P><B>Complete file-by-file source index:</B> this index is generated from the same GitHub main tree snapshot as the counts above. It is intended for agents to locate existing modules before creating new ones. The 34 API route paths are enumerated in the API inventory above; the lists below cover the 99 Copiloto files, all shared library files, all 21 scripts, and all six database migrations.</P>
        <P><B>components/copiloto/ — 99 files:</B></P>
        <ul className="mb-3 list-disc space-y-1 pl-4 text-[11px] text-neutral-300">
          <li><B>components/copiloto/account-flags.ts</B></li>
          <li><B>components/copiloto/account-registers-impl.tsx</B></li>
          <li><B>components/copiloto/account-registers.part1</B></li>
          <li><B>components/copiloto/account-registers.tsx</B></li>
          <li><B>components/copiloto/account-settings.tsx</B></li>
          <li><B>components/copiloto/accounts-panel.tsx</B></li>
          <li><B>components/copiloto/ai-daily-classification.ts</B></li>
          <li><B>components/copiloto/ai-screen.tsx</B></li>
          <li><B>components/copiloto/auto-categorize.ts</B></li>
          <li><B>components/copiloto/backup.ts</B></li>
          <li><B>components/copiloto/bank-audit-sheet.tsx</B></li>
          <li><B>components/copiloto/bank-brand.ts</B></li>
          <li><B>components/copiloto/bank-tx-report.tsx</B></li>
          <li><B>components/copiloto/bill-payments.ts</B></li>
          <li><B>components/copiloto/bottom-nav.tsx</B></li>
          <li><B>components/copiloto/cash-flow-register.tsx</B></li>
          <li><B>components/copiloto/cash-flow-store.ts</B></li>
          <li><B>components/copiloto/copiloto-app.tsx</B></li>
          <li><B>components/copiloto/credit-screen.tsx</B></li>
          <li><B>components/copiloto/credit-store.ts</B></li>
          <li><B>components/copiloto/crm-notifications.tsx</B></li>
          <li><B>components/copiloto/crm-screen.tsx</B></li>
          <li><B>components/copiloto/dash-screen.tsx</B></li>
          <li><B>components/copiloto/data-screen.tsx</B></li>
          <li><B>components/copiloto/dinero-forecast.ts</B></li>
          <li><B>components/copiloto/dinero-proyeccion-v2.tsx</B></li>
          <li><B>components/copiloto/dinero-proyeccion.tsx</B></li>
          <li><B>components/copiloto/dispatch-fab.tsx</B></li>
          <li><B>components/copiloto/dispatch-scan.ts</B></li>
          <li><B>components/copiloto/dual-sync.ts</B></li>
          <li><B>components/copiloto/entry-screen.tsx</B></li>
          <li><B>components/copiloto/expense-register-form.tsx</B></li>
          <li><B>components/copiloto/expenses-screen.tsx</B></li>
          <li><B>components/copiloto/ezpass-weekly.ts</B></li>
          <li><B>components/copiloto/finance-bridge.ts</B></li>
          <li><B>components/copiloto/finance-cloud.ts</B></li>
          <li><B>components/copiloto/finance-register-table.tsx</B></li>
          <li><B>components/copiloto/finance-screen.tsx</B></li>
          <li><B>components/copiloto/finance-store.ts</B></li>
          <li><B>components/copiloto/finance-sync.ts</B></li>
          <li><B>components/copiloto/geo.ts</B></li>
          <li><B>components/copiloto/hourly-earnings-chart.tsx</B></li>
          <li><B>components/copiloto/hourly-overlay.tsx</B></li>
          <li><B>components/copiloto/hourly-production.tsx</B></li>
          <li><B>components/copiloto/hourly-strip.tsx</B></li>
          <li><B>components/copiloto/how-it-works-screen.tsx</B></li>
          <li><B>components/copiloto/liabilities-screen.tsx</B></li>
          <li><B>components/copiloto/liabilities.ts</B></li>
          <li><B>components/copiloto/mileage-log.ts</B></li>
          <li><B>components/copiloto/mileage-report.tsx</B></li>
          <li><B>components/copiloto/money-input.tsx</B></li>
          <li><B>components/copiloto/money-ui.tsx</B></li>
          <li><B>components/copiloto/num-pad.tsx</B></li>
          <li><B>components/copiloto/open-bills-panel.tsx</B></li>
          <li><B>components/copiloto/open-bills-store.ts</B></li>
          <li><B>components/copiloto/pending-deposits.tsx</B></li>
          <li><B>components/copiloto/per-hour.ts</B></li>
          <li><B>components/copiloto/plaid-connect.tsx</B></li>
          <li><B>components/copiloto/platform-avatar.tsx</B></li>
          <li><B>components/copiloto/platform-meta.ts</B></li>
          <li><B>components/copiloto/projected-cash-flow.tsx</B></li>
          <li><B>components/copiloto/proyeccion-charts.tsx</B></li>
          <li><B>components/copiloto/proyeccion-form.tsx</B></li>
          <li><B>components/copiloto/proyeccion-foto1.tsx</B></li>
          <li><B>components/copiloto/proyeccion-foto2.tsx</B></li>
          <li><B>components/copiloto/proyeccion-shared.tsx</B></li>
          <li><B>components/copiloto/receipt-scanner.tsx</B></li>
          <li><B>components/copiloto/receipts.ts</B></li>
          <li><B>components/copiloto/reconciliation-check.ts</B></li>
          <li><B>components/copiloto/reconciliation-view.tsx</B></li>
          <li><B>components/copiloto/reconciliation.ts</B></li>
          <li><B>components/copiloto/register-screen.tsx</B></li>
          <li><B>components/copiloto/registers-store.ts</B></li>
          <li><B>components/copiloto/reports-screen.tsx</B></li>
          <li><B>components/copiloto/scan-inbox.ts</B></li>
          <li><B>components/copiloto/schedule-c-draft.tsx</B></li>
          <li><B>components/copiloto/screenshot-txs.ts</B></li>
          <li><B>components/copiloto/selector-logo.tsx</B></li>
          <li><B>components/copiloto/shift-tolls.ts</B></li>
          <li><B>components/copiloto/shift.ts</B></li>
          <li><B>components/copiloto/sobres-screen.tsx</B></li>
          <li><B>components/copiloto/sobres-store.ts</B></li>
          <li><B>components/copiloto/split-editor.tsx</B></li>
          <li><B>components/copiloto/storage.ts</B></li>
          <li><B>components/copiloto/tax-2026-screen.tsx</B></li>
          <li><B>components/copiloto/tax-worksheet.tsx</B></li>
          <li><B>components/copiloto/toll-audit-screen.tsx</B></li>
          <li><B>components/copiloto/toll-audit.ts</B></li>
          <li><B>components/copiloto/toll-detect.ts</B></li>
          <li><B>components/copiloto/toll-plazas-2026.ts</B></li>
          <li><B>components/copiloto/transfer-fees.ts</B></li>
          <li><B>components/copiloto/transfer-matcher.ts</B></li>
          <li><B>components/copiloto/trip-edit-sheet.tsx</B></li>
          <li><B>components/copiloto/types.ts</B></li>
          <li><B>components/copiloto/upcoming-bills-form.tsx</B></li>
          <li><B>components/copiloto/v1-dash/v1-dash-screen.tsx</B></li>
          <li><B>components/copiloto/v1-dash/v1-dash-zones.ts</B></li>
          <li><B>components/copiloto/week-tolls.ts</B></li>
          <li><B>components/copiloto/weekly-close.ts</B></li>
        </ul>
        <P><B>lib/ — 18 shared library files:</B></P>
        <ul className="mb-3 list-disc space-y-1 pl-4 text-[11px] text-neutral-300">
          <li><B>lib/backup.ts</B></li>
          <li><B>lib/bank-csv.ts</B></li>
          <li><B>lib/crm-push.ts</B></li>
          <li><B>lib/crm/crm-cloud.ts</B></li>
          <li><B>lib/crm/crm-photos.ts</B></li>
          <li><B>lib/crm/geocode.ts</B></li>
          <li><B>lib/crm/parse-message.ts</B></li>
          <li><B>lib/crm/supabase-browser.ts</B></li>
          <li><B>lib/crm/supabase-server.ts</B></li>
          <li><B>lib/data-sync.ts</B></li>
          <li><B>lib/dates.ts</B></li>
          <li><B>lib/decisions.ts</B></li>
          <li><B>lib/money.ts</B></li>
          <li><B>lib/plaid.ts</B></li>
          <li><B>lib/production.ts</B></li>
          <li><B>lib/sync.ts</B></li>
          <li><B>lib/utils.ts</B></li>
          <li><B>lib/version-check.ts</B></li>
        </ul>
        <P><B>scripts/ — 21 verification, assembly and database scripts:</B></P>
        <ul className="mb-3 list-disc space-y-1 pl-4 text-[11px] text-neutral-300">
          <li><B>scripts/_check-db.mjs</B></li>
          <li><B>scripts/_check-schema.mjs</B></li>
          <li><B>scripts/_create-sync-table.mjs</B></li>
          <li><B>scripts/_mock-redis.mjs</B></li>
          <li><B>scripts/_test-backup.mjs</B></li>
          <li><B>scripts/_test-bank-csv.mjs</B></li>
          <li><B>scripts/_test-cash-flow.mjs</B></li>
          <li><B>scripts/_test-classify.mjs</B></li>
          <li><B>scripts/_test-dates.mjs</B></li>
          <li><B>scripts/_test-decisions.mjs</B></li>
          <li><B>scripts/_test-expenses.mjs</B></li>
          <li><B>scripts/_test-finance.mjs</B></li>
          <li><B>scripts/_test-money.mjs</B></li>
          <li><B>scripts/_test-platforms.mjs</B></li>
          <li><B>scripts/_test-production.mjs</B></li>
          <li><B>scripts/_test-reconciliation.mjs</B></li>
          <li><B>scripts/_test-schedule.mjs</B></li>
          <li><B>scripts/_test-sync-e2e.mjs</B></li>
          <li><B>scripts/_test-sync.mjs</B></li>
          <li><B>scripts/assemble-registers.js</B></li>
          <li><B>scripts/create-plaid-items-table.sql</B></li>
        </ul>
        <P><B>supabase/migrations/ — 6 SQL migration files:</B></P>
        <ul className="mb-3 list-disc space-y-1 pl-4 text-[11px] text-neutral-300">
          <li><B>supabase/migrations/20261126024701_crm_auth_clients_reservations_rls.sql</B></li>
          <li><B>supabase/migrations/20261126120000_crm_account_photos_messages.sql</B></li>
          <li><B>supabase/migrations/20261126150000_finance_sync_doc.sql</B></li>
          <li><B>supabase/migrations/20261126170000_crm_message_follow_up.sql</B></li>
          <li><B>supabase/migrations/20261126180000_crm_message_send.sql</B></li>
          <li><B>supabase/migrations/20261126190000_crm_reservation_stop.sql</B></li>
        </ul>
        <P><B>Public asset inventory:</B> 60 files under public/. They are grouped into public/bank-logos/ (bank/card/payment-provider marks), public/logos/ (rideshare/transportation platform marks), PWA/app icons (icon.svg, light/dark 32px icons, apple-icon.png), service worker (sw.js), and reference images. Treat these as application assets; do not replace logos or branding without a specific request.</P>
      </Section>

      <Section title="23. CRM COPILOT V7 — TECHNICAL AUDIT & VERIFIED GAPS (2026-11-27)">
        <P><B>Audit scope and safety boundary:</B> review of CRM source code on main, CRM Supabase schema/RLS/storage, Vercel environment-variable names and deployment metadata, and available production runtime-error summaries. No existing customer records were opened or used for tests. No database rows were inserted, updated or deleted. No SMS, WhatsApp, email or push notification was sent. Any future functional test must use a dedicated synthetic account and synthetic records only.</P>
        <P><B>Repository and deployment checkpoint:</B> repository transittaxmc-create/claris, branch main. The inspected main tip is cdb73c1f8123082835bead681f1b80351b7d8b4d. The latest inspected Production deployment is READY at commit f06c1258df1714f3a44a98c1a8b5d8549d635e29. The production deployment is not the exact main tip; the main tip is a later documentation commit. Do not equate READY with every latest documentation commit being live.</P>
        <P><B>Database connection — verified configuration:</B> CRM environment variables NEXT_PUBLIC_CRM_SUPABASE_URL and NEXT_PUBLIC_CRM_SUPABASE_PUBLISHABLE_KEY are configured for Production, Preview and Development and point to the dedicated CRM project mimgwleghecseoymgdug. That project is ACTIVE_HEALTHY in us-east-2. The browser and server clients both use the CRM publishable key and authenticated session; they do not use the legacy Finance Supabase or a CRM service-role key.</P>
        <P><B>Database structure — read-only inspection:</B> public.crm_clients, public.crm_reservations and public.crm_messages exist and have RLS enabled. Their current row counts are 7, 2 and 1 respectively; no row contents were inspected. Each table has owner-scoped SELECT, INSERT, UPDATE and DELETE policies. The private Storage bucket crm-client-photos exists with owner-folder SELECT/INSERT/UPDATE/DELETE policies. These checks verify schema and policy presence, not a live signed-in read/write round trip.</P>
        <P><B>Migration history drift — needs reconciliation:</B> the repository contains six migration files, while Supabase migration history reports only three registered versions. The live schema already contains later CRM fields and the messages table, so the missing history entries do not by themselves prove those changes are absent. Do not blindly re-run the remaining SQL. Compare each migration's intended DDL with the live schema, establish which SQL was applied manually, and reconcile the migration ledger without dropping or rewriting customer data.</P>
        <P><B>Client and reservation synchronization:</B> the UI persists local copies in localStorage and, when a CRM session exists, reads/writes through /api/crm/state. The API derives user_id from the authenticated server session and filters reads/deletes by that owner. The client merge logic tracks previously synced IDs to avoid resurrecting records deleted on another device. This is code-inspected only; multi-device conflict behavior and real authenticated round trips remain untested.</P>
        <P><B>Account-number integrity — partially protected:</B> ACT-0-### numbers are calculated in the browser from the current local client list via nextAccountNumber(clients), so two devices can still calculate the same next candidate concurrently. A live database check found zero duplicate non-empty account numbers and confirmed the unique partial index crm_clients_user_account_idx on (user_id, account_number) where account_number is not empty. The database therefore rejects a duplicate rather than storing it, but the current sync route turns the failed upsert into a generic 502 and does not reserve the number atomically. Improve this by allocating the next number server-side in one transaction and showing a clear retry message. Do not add a duplicate index.</P>
        <P><B>Incoming customer messages — NOT AUTOMATIC:</B> the current inbox offers “Log message” and a form where the operator manually enters/pastes the client's name, phone, channel and message body. The repository has no Twilio inbound webhook route and no automatic SMS/WhatsApp ingestion connector. A message row in crm_messages does not prove provider connectivity.</P>
        <P><B>Outbound SMS — NOT CONNECTED:</B> the UI now calls the action Approve &amp; Queue — NOT SENT. /api/crm/send authenticates the CRM owner, validates the destination/text and confirms the message exists in the CRM cloud; it returns queued=true but does not contact a carrier. Earlier manual text described an Amani phone bridge, but no such bridge or callback exists in this repository. /api/crm/send/dispatch is now deliberately disabled and returns 501 until a real authenticated sender exists. No sent or delivered state is evidence of carrier transmission.</P>
        <P><B>Twilio and WhatsApp:</B> no TWILIO_* environment variables and no Twilio messaging/webhook implementation were found in the inspected project. SMS inbound, outbound, status callbacks, consent/STOP handling and provider delivery tracking remain pending. WhatsApp Business API remains a separate future integration; do not migrate or disconnect the existing WhatsApp Business App number without express authorization.</P>
        <P><B>Push notifications — configuration present, persistence blocked:</B> the CRM has VAPID configuration entries and routes for config, subscribe, test and send. However, lib/crm-push.ts stores encrypted subscriptions in Vercel Blob at crm-private/push-subscriptions.enc. Production runtime errors report that the Vercel Blob store is suspended. Therefore subscription persistence and automatic pushes to registered devices cannot be certified and are expected to fail until the Blob store is restored or the subscription store is migrated. The test endpoint now requires a subscription already registered to the authenticated owner; a request-supplied endpoint alone is not sufficient. Physical iPhone delivery and background triggers remain unverified.</P>
        <P><B>Flight tracking limitation:</B> /api/crm/flights/track queries adsb.lol by ICAO callsign and returns aircraft-position states such as in_air, on_ground, stale or not_found. It is not a scheduled-airline-status integration and does not establish on-time, delayed, landed or cancelled status. The UI/manual must describe this as aircraft-position lookup unless a flight-status provider is integrated.</P>
        <P><B>Address verification:</B> lib/crm/geocode.ts uses the public Nominatim/OpenStreetMap search endpoint. The result is advisory and does not block saving; network failure returns no verification result. Rate limits, provider terms, address match accuracy and an appropriate identifying User-Agent should be reviewed before high-volume use.</P>
        <P><B>Photo storage:</B> images are downscaled in the browser, cached in localStorage and uploaded to the private crm-client-photos bucket when a CRM session exists. Upload errors are swallowed and leave path empty, so a photo may remain device-only. The UI labels this state, but the operator needs a persistent retry/error indicator and a verified cloud-upload state before assuming another device can see the photo.</P>
        <P><B>Security and reliability review (post-merge update, 2026-11-27):</B> Supabase security advisor reports leaked-password protection disabled. Performance advisor reports two unindexed foreign keys on crm_messages, four RLS initplan warnings on finance_sync_doc (not the CRM message/client/reservation tables), and duplicate indexes on crm_clients. Review and fix with measured, non-destructive migrations. PR #82 is now <B>merged into main</B> at commit <B>60d706e696eec816985efa4327d0aee1074ca590</B>. It adds trusted push-provider host validation, strict subscription key checks, redirect blocking, authenticated owner-scoped registration/removal and owner-only test-push lookup. Four synthetic endpoint tests and the Next.js production build passed in GitHub Actions on the exact merge candidate. Vercel's GitHub integration received the merge but rejected all three deployment status contexts with <B>Deployment rate limited — retry in 24 hours</B> (2026-11-27 11:26:58 UTC). No deployment containing this commit is READY yet. Rate limiting, Blob store recovery/migration and physical iPhone delivery remain pending.</P>
        <P><B>Runtime evidence:</B> the Vercel runtime-error query for the CRM API routes over the selected seven-day window returned no grouped runtime errors. This is useful but does not prove functionality. The same Vercel project has unrelated production errors in legacy bank endpoints and a suspended Blob store; the bank/Supabase DNS failures belong to the legacy Finance integration and must not be confused with the dedicated CRM Supabase connection. Hobby runtime-log retention is limited, so longer raw-log inspection is unavailable.</P>
        <P><B>Automated test coverage:</B> the push-hardening branch adds <B>test:crm-push</B> using Node built-in tests and four synthetic endpoint-validation cases; the local isolated run passed <B>4/4</B>, and the GitHub Actions run passed on Node.js 24. This is a unit test only, not a CRM end-to-end suite. A full test still requires a separate synthetic CRM Auth user, fake client/reservation/message records, a preview deployment and explicit test-only provider endpoints. Do not run create/update/delete tests against the owner's real records.</P>
        <P><B>Design and accessibility — source inspection only:</B> the CRM uses a dark neutral surface with a yellow accent, responsive grid classes and large 16px input text in several forms. The inspected screen also contains 27 text-[10px] and 22 text-[11px] usages, many dense uppercase status labels, and 45 button elements with 9 explicit aria-label attributes. These counts identify areas for review, not a complete accessibility score. A screenshot-based visual audit could not be completed in this run because no usable browser capture session was available and the public site could not be opened by the web capture source. Do not claim the visual design has passed; capture the real iPhone screens before final design decisions.</P>
        <P><B>Priority order before production sign-off:</B></P>
        <ol className="mb-3 list-decimal space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li>Restore the Vercel Blob store or migrate push subscription persistence to a supported, owner-secure store; then test only on the owner's device with a clearly labeled local test notification.</li>
          <li>Choose and implement the real SMS provider path. The recorded project direction is Twilio SMS first, with signed inbound webhooks, outbound send API, status callbacks, idempotency, consent/STOP and a durable message history. Keep the current phone-based path clearly labeled until replaced or actually connected.</li>
          <li>Reconcile the six repository migrations against the three registered database migrations without replaying already-applied DDL.</li>
          <li>Make ACT account-number allocation atomic and unique per owner.</li>
          <li>After Vercel's 24-hour deployment cooldown, verify a production deployment for merge commit 60d706e696eec816985efa4327d0aee1074ca590; do not treat GitHub merge or Actions build as a live deployment. Add push rate limits, restore/migrate the Blob subscription store, and review leaked-password protection and index warnings.</li>
          <li>Clarify flight lookup labels or integrate a true flight-status provider after checking coverage, cost and terms.</li>
          <li>Run isolated synthetic-account tests for sign-in, CRUD, cross-device sync, photo upload, message intake, approved send, callbacks, push persistence and reservation/flight flows.</li>
          <li>Capture and inspect screenshots of the real iPhone CRM screens, then adjust hierarchy, font sizes, touch targets, status clarity and empty/error states.</li>
        </ol>
        <P><B>Audit status (post-merge, 2026-11-27):</B> partial technical audit completed. Database connection/configuration and owner-scoped schema policies are verified by inspection. Push endpoint hardening is merged into main at <B>60d706e696eec816985efa4327d0aee1074ca590</B>; four synthetic validation tests and the Next.js production build pass in GitHub Actions. Vercel automatically received the GitHub merge but returned a deployment-rate-limit failure with a 24-hour retry window. Therefore the merge is <B>not yet deployed to Production</B>; verify the new Vercel deployment after the cooldown and confirm READY on this exact commit. Persistent remote push storage and physical device delivery remain unverified because the Blob store is suspended. Automatic inbound messaging, real outbound SMS, cross-device behavior, CRM end-to-end synthetic tests and screenshot-based design review are NOT verified. The SMS interface now honestly labels approved drafts as NOT SENT, and the unimplemented dispatch callback returns 501. No real customer data was changed and no customer communication was sent.</P>
      </Section>

      <Section title="24. AGENT INTEGRATION &amp; COORDINATION — CLAUDE/AMANI, CHATGPT, GEMINI (2026-11-27)">
        <P><B>Order (Miguel, 2026-11-27):</B> Copiloto V7 is the coordination hub of this project. Amani (Claude) acts as the permanent collaborating agent, and the goal is structured communication between Amani, ChatGPT and Gemini with Copiloto as the single source of project truth — no second app, no second CRM database, no new phone number, no Twilio. The full read-only audit behind this section is stored in the repository at <B>docs/agent-integration-audit-2026-11-27.md</B>. This section is its summary; the audit itself implemented nothing.</P>
        <P><B>How Amani connects today — verified:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li><B>GitHub (code):</B> WORKS. Amani reads the repository freely through the GitHub connector; every write needs Miguel&apos;s fresh approval, and a push to main is what triggers the Vercel deployment. Text files only (binaries travel wrapped in .svg).</li>
          <li><B>Vercel (deployments):</B> WORKS for reading. Amani checks deployment state through the Vercel connector; nothing is deployed directly — deployment happens only by pushing to GitHub.</li>
          <li><B>CRM data:</B> WORKS through the app. The CRM Supabase project (mimgwleghecseoymgdug) is reached with Miguel&apos;s authenticated session + publishable key + owner RLS. There is <B>no CRM service-role key anywhere, by design</B>; Amani has no direct database path — migrations are pasted by Miguel in the SQL Editor.</li>
          <li><B>Phones:</B> WORKS. The paired S26 Ultra (SMS permission, run in background) is how client texts reach Amani instantly and where Amani dispatches from. The iPhone exposes no SMS source to Amani.</li>
          <li><B>Gemini:</B> WORKS, one direction only. Amani consults Gemini through its API (default model gemini-3-flash-preview) with the context packed into each prompt — <B>no memory between calls</B>, and Gemini has no access to the repo, the database, the app or the phones. Inside the app, Gemini (gemini-3.5-flash-lite) powers the Copilot chat and the four scanners.</li>
          <li><B>ChatGPT:</B> DOES NOT EXIST yet. There is no OpenAI connector in either direction: ChatGPT cannot ask Amani anything and Amani cannot call ChatGPT. Any link first needs the authenticated agent endpoint of Phase 2 below.</li>
          <li><B>ZapClaw (WhatsApp):</B> 100% EXTERNAL. There is not one line of ZapClaw code, webhook or variable in this repository — only the manual WhatsApp channel label on a message. The number (934) 208-1400 lives in ZapClaw coexistence, linked by Miguel; the Meta payment block was resolved on 2026-11-26; the <B>ZapClaw send test is still pending</B> and no ZapClaw ↔ Copiloto bridge exists.</li>
        </ul>
        <P><B>Message flow, as audited:</B> the inbox has <B>no inbound webhook</B> — a message enters through the Log message form or an external insert through /api/crm/state with Miguel&apos;s session, and the open inbox loads the cloud <B>once per screen session</B> (no realtime, no polling), so live refresh while the app stays open is still an open gap (§21/§22). Approving a message calls /api/crm/send, which validates owner, phone and text and confirms the message exists in the cloud; the outbox is the set of crm_messages rows with send_state = queued, and <B>no automatic process drains it</B> — Amani dispatches from Miguel&apos;s phone, and the honest on-screen label is “SENT FROM YOUR PHONE — DELIVERY NOT CONFIRMED”. Push notifications use a hand-written VAPID implementation (lib/crm-push.ts) whose encrypted subscription store lives in Vercel Blob — <B>suspended since 2026-11-19</B> — so push persistence is blocked until the store is restored or migrated to the CRM Supabase (still pending).</P>
        <P><B>Inbound webhook — update (2026-11-28):</B> the door the audit above found missing now exists: <B>POST /api/crm/incoming</B> accepts provider messages (SMS / WhatsApp) and stores them as pending in crm_messages. It is protected by a server-side secret (header x-webhook-secret; Vercel env CRM_WEBHOOK_SECRET), and the CRM database grants the anonymous role <B>INSERT-only</B> on crm_messages — no read, update or delete — applied by Miguel in the CRM Supabase on 2026-11-28. The route translates the webhook channel keys to the channel values the inbox stores (<B>sms → SMS, wa1 → WhatsApp, wa2 → WhatsApp</B>), and a database trigger attributes each inserted row to Miguel&apos;s account so it shows in his inbox under his session. The message still waits as pending: nothing is answered or sent automatically.</P>
        <P><B>Inbox refresh — fix (2026-11-28):</B> the four webhook test messages of 2026-11-28 were stored in crm_messages (HTTP 200, owner attributed by the trigger, channel SMS) but did NOT appear in the inbox after closing and reopening the CRM. Root cause, in the CRM screen&apos;s cloud download: the reservation and message seeds were handed to their tabs only at the END of the download, after the clients upload step and its count check — any failure in that step aborted the whole download before the inbox seed was ever set, and the one-shot guard then kept it from retrying until sign-out (the same reason a test message on 2026-11-26 only appeared after signing out and back in). The download now delivers the reservation and message seeds as soon as the cloud read arrives, BEFORE the clients upload; a clients-upload failure only marks the sync status and can never block the inbox again. The cloud is also downloaded again every time the app returns to the foreground (visibility/focus, with a short debounce), so a message that enters through the webhook while the app is open or asleep appears on return — no sign-out and no reinstall needed. Merge rules are unchanged: the cloud rules the ids it has, and never-synced local items still upload.</P>
        <P><B>Inbox refresh — second fix (2026-11-28):</B> the four messages were STILL not visible after the fix above when the CRM was closed and reopened. Second-round diagnosis (code review plus an independent DeepSeek pass): the server path is sound — the state route returns every crm_messages row of the owner (RLS is exactly owner-only, no status filter) and the inbox renders every message it holds — so a row that never reaches the phone&apos;s running code can only be stuck in the copy of the app the phone is actually running, or in a seed application that never re-fires. Two reinforcements shipped: (1) the stale-copy check now also runs every time the app returns to the foreground, and once an old copy is confirmed (two checks in a row) the app reloads itself ONCE per production version instead of only showing the banner — an iOS home-screen app resumed from memory no longer runs an old bundle indefinitely; if it is still old after that one reload, the manual banner link remains and there is no reload loop; (2) the inbox seed-merge effect now also depends on the cloud-pending flag and on the local message list, so a seed that arrived while the message cloud was marked pending is applied as soon as the flag clears instead of waiting for a later download. If messages ever still do not appear, the discriminating check is the row&apos;s owner in the CRM database (the webhook trigger attributes each row to Miguel&apos;s account) versus the account signed in on the phone.</P>
        <P><B>Production vs main divergence (audit checkpoint, 2026-11-27):</B> at audit time production served commit <B>f06c125</B> while the main tip was <B>51cb521</B>, not yet deployed (Vercel deployment rate limit). That tip carries the CRM push hardening of §23 and <B>deliberately disables /api/crm/send/dispatch</B> (501 phone_dispatch_not_connected). Deploying it removes the only API route Amani uses to record a phone dispatch result (sending/sent/failed), so a message would stay recorded as queued even after the phone send. Whether an authenticated dispatch record is kept is <B>Miguel&apos;s decision, pending</B>; it must not be lost silently. (This documentation deployment is built on that same main tip.)</P>
        <P><B>Approved direction — coordination in phases (plan only, not built):</B></P>
        <ol className="mb-3 list-decimal space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li><B>Phase 0 — shared record (available now, zero build):</B> GitHub as the agents&apos; board — a shared agent-context file in the repo plus issues for cross-agent tasks; Amani carries context back and forth and consults Gemini by API. GitHub alone does NOT make agents talk: nobody notifies anybody; someone has to go and read.</li>
          <li><B>Phase 1 — Copiloto as the real hub:</B> one more table in the SAME CRM Supabase — agent_tasks (task, author, status, context, result) — with a minimal screen in the app as the activity and decision log, and Amani watching it with the proven SYNC-button pattern (a hook checking for new marks every ~60 seconds). Miguel applies the migration in the SQL Editor, as before. Gemini takes part through Amani.</li>
          <li><B>Phase 2 — a door with a key:</B> an authenticated agent endpoint in this app (token in Vercel variables, loaded through the secure flow — never in the public repo) reading and writing the Phase 1 queue. Only then: a custom OpenAI connector (API key via Secure Vault) so Amani can consult ChatGPT&apos;s models with queue context, and/or a custom GPT with Actions pointing at that endpoint.</li>
          <li><B>Phase 3 — MCP (evaluate later):</B> a “Copiloto” MCP server with context/task tools, once Phases 1–2 are live.</li>
        </ol>
        <P><B>Rules that hold in every phase:</B> nothing is sent to a client without Miguel&apos;s approval · only one agent pushes to main at a time · no secrets in the repo or in chats · no Twilio, no other number, no other app, no other CRM database · ZapClaw stays the WhatsApp lane · every change is documented in this manual in the same deployment.</P>
      </Section>

      <Section title="25. CRM NEW DESIGN — THE PROTOTYPE INSIDE CLARIS (2026-11-28)">
        <P><B>Order (Miguel, 2026-11-28):</B> move the new CRM design (the prototype) into Claris production — same server, same data. The CRM tab now renders the prototype design: light background, white cards, navy and signal yellow, Barlow type, six tabs — TODAY · CLIENTS · BOOKINGS · AGENDA · MESSAGES · CHARGES — plus the Amani panel in the header and the full-screen car view (CURRENT TRIP).</P>
        <P><B>What did NOT change:</B> the cloud engine (lib/crm/crm-cloud.ts, the /api/crm/state route, Supabase browser/server clients), the storage keys (claris_crm_*), the message intake door (/api/crm/incoming, untouched), the hardened dispatch callback (still 501 by design), the Copiloto AI screen, and everything in Finance/Projections. Only the CRM screen render was replaced.</P>
        <P><B>The disappearing-messages defect is fixed in this build:</B> the old screen inferred &quot;deleted here&quot; from a remount with an empty or half-loaded local list and could push that delete to the cloud. The new merge (lib/crm/merge.ts) never deletes by inference: a cloud message can only leave the cloud through the explicit Delete button. An empty cloud answer while this device remembers messages is treated as suspect the first time and only honored if it repeats. Verified by an automated test named <B>remount-with-empty-local-keeps-cloud-messages-and-emits-no-delete</B> (38 checks, all passing) and by a browser remount test.</P>
        <P><B>Lanes:</B> the inbox separates SMS transport · WhatsApp Business transport · WhatsApp personal (taxes / work groups) with a quarantine view for unclassified conversations. Classification is display-only for now; the intake door still files by its existing channel map. Nothing sends without Miguel&apos;s approval of each send — approving enters the cloud outbox exactly as before (IN OUTBOX — NOT SENT YET / SENT FROM YOUR PHONE — DELIVERY NOT CONFIRMED / SEND FAILED; SMS never claims &quot;delivered&quot; without a carrier report).</P>
        <P><B>Account numbers (rule of 2026-11-28):</B> accepting a message creates the client file with NO account number. The ACT-0-### number is assigned only by Miguel&apos;s explicit &quot;Assign account number&quot; action inside the client file (a phone number must be on file), or typed by hand in the form; the anti-duplicate guard stays, and the next number always exceeds every number ever assigned, including numbers from deleted files.</P>
        <P><B>Fares:</B> the booking form computes the suggested price with the 2026-11-28 zone study (lib/crm/fare.ts): in-city miles × $1.283 + out-city miles × $1.757, in-city minutes × $0.681 + out-city minutes × $0.725, time-of-day band, E-ZPass tolls, $3.50 airport fee per airport end, $3.50 Manhattan congestion, $15 per stop, waiting after a grace of 30 min at airports / 15 min elsewhere, $25 local minimum, rounded to the nearest $5. A client&apos;s preferential rate (their 🎖️ panel in the file) wins when it covers the route, and a proportional equivalent is suggested from their anchor rate when it does not. The price on the price panel can be adjusted (−10% / −15% / −20%) before saving.</P>
        <P><B>Charges:</B> one payment-method list everywhere — Cash, Zelle, Venmo, Cash App, Square, On account (last). Paying opens the method&apos;s own panel: Zelle/Venmo/Cash App show the QR or the exact text to send; cash asks what the client handed over and computes the change; Square is a marked connection point — the real terminal connection is done later with Miguel present (his sign-in + terminal pairing code; the token lives only on the server). After every payment the receipt choice (paper / text / email / none) is recorded. The 7-day chart sums by the day the money was PAID, never the service day.</P>
        <P><B>Agenda:</B> month / week / day views with bookings and blocks; a &quot;Not available&quot; block requires a written reason. Reminders (tomorrow + under 2 hours) and follow-up notices keep working exactly as before.</P>
        <P><B>Fix (2026-11-28, reported by Miguel from his phone):</B> in the Agenda the pickup time text (e.g. 21:34) spilled out of the month cell and overlapped the client name in the day list. Cause: the time text used the .cal-bar marker style, a 16×5px box with no containment. The time is now a contained chip (inline-flex, ellipsis, never wider than its cell), and month cells clip any overflow. No other behavior changed.</P>
        <P><B>THEME CORRECTION (2026-11-28, Miguel&apos;s order from his phone):</B> the CRM theme is the prototype&apos;s DARK BLUE — background #08111F, cards #0F1D33, text #F1F5FB, signal yellow #FFC11A, Barlow / Barlow Condensed — exactly the dark block of Claude&apos;s prototype design. The light theme shipped earlier the same day was rejected by Miguel on sight (&quot;Es blanco. Y yo no lo quiero así&quot;): the design he approved on his phone was the blue one. Same screens, same organization, same type — only the palette changed to the dark blue, plus the client-file label/value rows (Company / Phone / Email / Source) now keep a clear gap instead of running together.</P>
        <P><B>Amani panel fix (2026-11-28, Miguel&apos;s phone review, visual spec by Gemini):</B> the in-CRM chat panel no longer opens with a sample conversation — the EXAMPLE seed is gone (chat storage moved to claris_crm_amani_chat_v2, which discards the saved sample on the phone). Miguel&apos;s own bubble is signal yellow with navy text and the agent bubble is #1A2C48 with light text (before, his bubble used the ink color, which in the dark-blue theme is near-white: a white box with invisible text). The five agent buttons (Amani · Claude · ChatGPT · Gemini · DeepSeek) now sit in ONE even line, the selected one in yellow, and the active Chat/Follow-up tab is yellow instead of white.</P>
        <P><B>Settings (Ajustes):</B> only Vehicle &amp; driver, Payment info and Language (English default; the EN/ES switch translates the CRM interface). The CRM cloud sign-in and the notification controls live below, visually separate, unchanged.</P>
        <P><B>Pending Miguel step (optional, not blocking):</B> the additive SQL file <B>sql-crm-carriles-y-cobros-2026-11-28.sql</B> (Supabase → SQL Editor → Run) adds the lane/payment columns, the groups/blocks/settings tables and Realtime for the inbox. The app works fully without it — lane and payment extras stay on the device until it is pasted; groups, blocks and vehicle/payment settings are device-local in this phase by design.</P>
        <P><B>Back connector — &quot;‹ Copiloto&quot; (Miguel, 2026-11-29):</B> inside the CRM the Copiloto bottom bar is hidden by design, and the only way back to the main program was tapping the header logo — a real exit (it returns to TODAY), but invisible as a control, so the CRM felt like a trap. A labeled connector now sits under the CRM header on ALL six tabs (TODAY · CLIENTS · BOOKINGS · AGENDA · MESSAGES · CHARGES): a neutral navy pill reading &quot;‹ Copiloto&quot;, 44px tall, that fires the exact same exit as the logo and lands on Copiloto&apos;s TODAY with the main bottom bar visible again — from there every other part of the program is one tap away. It is deliberately NOT yellow: yellow stays reserved for the one final action of each screen. The sheets keep their own ‹ Back / ✕ (they close back to the tab, where the connector waits), and the full-screen CURRENT TRIP view keeps its own EXIT button, which returns to the CRM tabs. Nothing else in the header moved: logo, title, date and the three round icons are exactly as approved.</P>
        <P><B>Not done in this deployment, on purpose:</B> the real Square connection (with Miguel present), wiring the lane classifier into the intake door, and cloud sync for groups/blocks/settings. The WhatsApp Business lane stays off until the ZapClaw send test passes end to end.</P>
      </Section>

      <Section title="26. CRM REPAIR BATCH P0–P4 — SYNC INTEGRITY, DATA THAT TRAVELS, FUNCTION AND FINISH (2026-11-28)">
        <P><B>Order (Miguel, 2026-11-28):</B> a full audit of the CRM (inventory + code audit + pixel-by-pixel visual audit + Gemini design pass) produced one surgical list; this batch fixes it in one local build, in the order P0 integrity → P1 data between phones → P2 function → P3 visual defects → P4 finish. Built and verified locally first (SEE-FIRST); it ships as ONE deployment only with Miguel&apos;s item-by-item OK. The P5 design proposals are NOT in this batch — each one needs Miguel&apos;s yes by name.</P>
        <P><B>P0 — the cloud sync actually writes now:</B> the CRM screen was sending its records under key names the /api/crm/state route never reads (clients / deletedReservationIds vs upsertClients / deleteReservationIds), and the route answered ok:true while writing nothing — everything looked synced and nothing was. The contract is now one: the screen sends the route&apos;s real keys, and the route confirms BY ID which records it wrote and deleted; the screen marks synced only those confirmed ids, and pending deletes clear only with their confirmation. A contract test in the merge harness fails the build if the two sides ever diverge again. Edits made on this phone are marked dirty and a cloud pull can no longer revert them before their upload is confirmed.</P>
        <P><B>P0 — Approve &amp; Queue really queues:</B> the approve action was sending only the message id while the outbox route also requires the destination and the text, so it answered 400 every time and the chip painted a queue that did not exist. It now sends message id + phone + text (as production did), and the IN OUTBOX chip paints only after the route confirms. Payment texts, receipts and broadcasts created inside the CRM enter the same real outbox instead of being born &quot;queued&quot; invisibly.</P>
        <P><B>P1 — what travels between the two phones:</B> reservation fare, tolls, toll hits, payment, stage and wait now have cloud columns and mappings (before, every reservation arrived at the other phone at $0.00 and Shah&apos;s $55 lived only in a note). Client address, preferential fare + reason, VIP, lane and referred-by travel too, as do message lane, reference, approved reply and delivery/read stamps. Groups, agenda blocks and Settings (vehicle + payment info) sync through the state route with the app&apos;s own shapes. All of it needs two additive SQL files pasted by Miguel in the CRM Supabase SQL Editor — PC-1 (20261128143000) first, then 20261128190000 (this batch) — the app keeps working without them, degrading in cascade, but the fields stay on one device until they are pasted. Push subscriptions still live in Vercel Blob: moving them to Supabase needs an authenticated or service-key path the CRM project deliberately does not expose to the app — recorded as pending Miguel&apos;s decision, not faked.</P>
        <P><B>P2 — function:</B> TRACK FLIGHT LIVE answers in the contract the screen expects: live position/status from ADS-B when the plane is airborne, and for a future flight the scheduled arrival and terminal from the reservation itself, labeled as scheduled — never a generic &quot;no data&quot;. (FlightAware&apos;s paid API key is not in the app; the Muse FlightAware connector is agent-side only and a deployed web app cannot call it.) The flight form now has separate Terminal and Gate fields. A sent message can be returned to pending (Reenviar). CHARGE ALL charges the client&apos;s whole group. Editing a booking no longer rewrites a hand-set price by opening it. The fare band reads AM/PM correctly (9:34 PM is Night, not the morning rush). Earned today and CHARGES use the same total (wait fee included). One single pending counter everywhere. The inbox poll re-arms when the app changes visibility. A carrier delivery report, when one really arrives through the dispatch channel, is the only thing that writes the delivered stamp — SMS still never claims &quot;delivered&quot; without it. The GPS button in the booking form fills the address field. The manual client form checks the phone against existing files before creating a twin, and the file records who referred the client. The Amani panel counts and lists only live data — no hand-written pending lists, no example content — and says honestly that the agent selector does not route yet.</P>
        <P><B>P3/P4 — visual, against the dark-blue design of Claude (type untouched):</B> the shell&apos;s bottom bar hides while the CRM is open (the two bars no longer stack); the Agenda month header is a real 7-column grid and cell bars ellipsize instead of cutting mid-letter; the message time lives under the bubble, not inside its text; the header follows Claude&apos;s approved mockup (Miguel&apos;s final call, 2026-11-28 18:05, replacing the earlier floating-button order): three even 40px round icons at the top right — the Amani AI icon, the inbox as an icon carrying the pending count as its badge with the status dot in its corner (lime blinking = pending, red = late, green = clear), and the ⋯ menu; the &quot;MESSAGE 12&quot; banner is gone and the count lives only on that badge (the MESSAGES tab no longer repeats it); the floating Amani button is retired because it duplicated the header icon; no floating element paints over an open sheet; Settings boxes no longer overlap and the Zelle email field is full width; navigation shows only the real Google Maps and Waze marks, small, without white tiles — Apple Maps is out; the booking detail is compressed to fit one phone screen; notes no longer paint as yellow pills (the .mini class collision); disabled buttons read as disabled instead of dirty olive; the TODAY meter uses the card surface like every other card.</P>
        <P><B>Verification recorded with this batch:</B> merge + contract harness 56/56, project typecheck with no new errors in the touched files, production build, and local screenshots of TODAY, MESSAGES, the booking detail on one screen, the client file, Agenda, Settings and the Amani panel at phone size. Miguel&apos;s phone confirmation is still the finish line — deployed is not finished.</P>
        <P><B>Closing trim (2026-11-28, same batch):</B> the booking detail sheet received its last cut — tighter card padding and gaps, fare rows tightened, the Status select riding in the action row without its separate label line, and less dead space at the sheet&apos;s foot — so the full detail (fare visible, flight line, photos collapsed, action bar in one row) fits ONE phone screen with no scroll at 390×844, type untouched (nothing under 11px was shrunk; Barlow stays as designed). The header&apos;s final form above (three round icons, count only on the inbox badge) is part of this same closing. <B>Header logo — final decision (Miguel, 2026-11-28):</B> the header carries the BLUE Island City logo (silver/blue IC monogram) as the default — Miguel picked it because the app already has plenty of yellow and the blue sits cleaner on the navy header. The gold Island City logo is NOT deleted: it stays saved as the alternative and can still be selected with the local key claris_crm_header_logo_v1 (&quot;gold&quot;), but a fresh device now opens with the blue.</P>
        <P><B>Same batch, Copiloto TODAY (the finance app, Miguel 2026-11-28 18:16–18:17):</B> the blue Island City logo also heads Copiloto&apos;s own TODAY screen — same blended mark at 54px on the left of the header (screen blend, no sticker, no tile), replacing the lime shield that sat there; nothing else on that screen changed — no type, layout or function was touched. The messages access on that same TODAY header takes Claude&apos;s CRM form too: a round envelope icon with the pending count as its badge and Miguel&apos;s status dot in its corner — lime blinking = pending, red = late/unattended (over 2 hours), still = deliberately ignored, green = clear. The dot runs the CRM&apos;s exact rule (dotState) read from the same local copies (pending conversation messages, the 2-hour late check, the ignored list), and the count lives only on that badge on this screen — the old &quot;MESSAGE&quot; text pill is gone. Two last touches on that same header row (Miguel, 2026-11-28 18:19): the DASHBOARD access shrinks to a small, quiet icon with its short &quot;DASH&quot; label — no longer a big amber pill competing with the header — and Set Home becomes a small house icon beside the TODAY label instead of a text button. Both are presentation only: the dashboard still opens the same way, and Set Home still marks home from the shift GPS exactly as before (its GPS connection is the known pending item, unchanged).</P>
      </Section>

      <Section title="27. WHOLE-APP INVENTORY FIXES — ONE HOME FOR EVERY NUMBER (2026-11-28)">
        <P><B>Order (Miguel, 2026-11-28):</B> a full inventory of the whole app (52 points) under one rule — zero duplicated information, every number lives in ONE place. Miguel walks the inventory point by point and approves each fix by name; approved points are built locally and ship as one batch when he orders it. This section records them as they are approved.</P>
        <P><B>Point 1 — TODAY keeps only today&apos;s total:</B> the TODAY | REGISTER row on Copiloto&apos;s TODAY screen painted two amounts side by side at the same size: today&apos;s gross, and the gross of ALL trips ever recorded with no date filter and no label saying so. The all-time amount (and its tap-to-show dots) is gone from that row: TODAY shows only today&apos;s total, REGISTER stays as a plain label, and the complete total lives only in EARNINGS, which is its home.</P>
        <P><B>Point 25 — the current trip lives only in the hero card:</B> on the CRM&apos;s TODAY screen, the trip shown in the big hero card at the top (the &quot;Next&quot; trip) also appeared again as a row in the Upcoming list below — the same trip painted twice on one screen. Upcoming now excludes the hero trip, the same rule Reminders already used: the current trip lives only in the hero card, and Upcoming lists only the trips after it.</P>
        <P><B>Point 26 — the price lives only in the fare field, and a preferential rate is one flat all-inclusive price:</B> a reservation&apos;s price has exactly ONE home: the numeric fare field. When a reservation is created for a client with a preferential rate on their profile, that rate is copied into the fare field automatically (direct match for the route, or the proportional equivalent from their anchor rate) — it never lives as text inside the notes. Four screens used to paint $0.00 for a priced trip because the amount sat in a note; now, when no fare is set, no $0.00 is painted anywhere — the hero card, the Upcoming row and the reservation detail show a &quot;Set fare&quot; guard (pencil) that opens the editor instead. <B>Notes rule:</B> anything that has its own field never goes in the notes as text — the flight number goes in the flight field, the pickup time in its field, the price in the fare field. The notes are for free comments and for ONE automatic record that does belong there: the GPS toll log the app appends while the trip runs (each plaza detected, on its own line, summed into the trip&apos;s tolls). <B>All-inclusive billing:</B> a reservation that uses the client&apos;s preferential rate is a CLOSED price — the total charged is the flat fare, and tolls are NOT added on top (their detail stays in the trip notes, for Miguel&apos;s record only); the reservation carries an &quot;all-inclusive&quot; marker, and the charge sheet and the reservation detail say so. Standard-rate reservations keep the itemized total: fare + tolls + waiting. If Miguel types a different price by hand, his number rules and the standard itemized total applies. The marker travels to the cloud with migration 20261128200000; until it is pasted, the marker stays on the device and everything else syncs as before.</P>
        <P><B>Point 25, companion rule — the hero card opens the full reservation on tap:</B> removing the duplicated Upcoming row (Point 25) left the hero card as the only place the current trip appears on TODAY — but the row was also the only way to open that trip. Miguel&apos;s rule: tapping the big hero card itself now opens the full reservation, the exact same destination the Upcoming row used. The buttons and links inside the card keep their own tap: Set fare, the stage button (ON THE WAY / ARRIVED / ON BOARD), Navigate, Call and CAR MODE work exactly as before and never trigger the open.</P>
        <P><B>Point 27 — one date format for the same trip:</B> on the CRM&apos;s TODAY screen, the same trip&apos;s date used to appear in three different formats at once: the header&apos;s full date (today&apos;s date, unchanged), the hero card&apos;s relative &quot;Next · Tomorrow 21:34&quot; (unchanged), and the Upcoming row&apos;s raw ISO date with the year (&quot;2026-11-29&quot;). The Upcoming row now uses the hero&apos;s relative format — &quot;Today&quot; or &quot;Tomorrow&quot; under the pickup time, and a short day label without the year (e.g. &quot;Sun, Nov 29&quot;) for later dates — never the raw ISO string. The logic Miguel approved stands behind it: the first trip to pick up lives in the hero card, and every trip after it — even one on the same day or the same tomorrow — is listed in Upcoming with that same relative format.</P>
        <P><B>Point 38 — notes are no longer painted as yellow buttons:</B> the CRM had a pill class (.mini) styled exactly like a yellow action button — solid signal yellow, bold, pointer cursor — and it was being used as plain text in 39 places: empty states (&quot;Nothing outstanding. Every completed trip is paid.&quot;, &quot;No payments recorded yet.&quot;), explanatory notes, form help, cloud status and error lines. Every note read as a giant yellow band, and yellow stopped meaning &quot;action&quot;. Miguel saw a before/after sample and chose the quiet version: notes and empty states now use the app&apos;s own note styles — empty states use the dashed .empty box, explanations use the .notebox block, errors use the sober red .err line, the lane label uses the neutral .chip, and small print that already sits on a card is plain muted text. No text changed and nothing moved. Yellow is reserved for real action/stage buttons only (the stage button, primary actions); the .mini class itself is no longer used anywhere in the CRM.</P>
        <P><B>Point 33 — the CRM&apos;s bottom menu fits the whole screen:</B> the six section buttons (TODAY, CLIENTS, BOOKINGS, AGENDA, MESSAGES, CHARGES) sat in one row with the icon beside each label, and their minimum width added up to about 456px — wider than the phone — so the last button, CHARGES, was pushed off the edge of the screen. The buttons now stack the icon above the label and can shrink to their equal share of the bar: all six labels paint complete at 360px and 390px wide, in English and Spanish, with no cut-off and no sideways overflow. The labels, the Barlow type and the 44px touch height are unchanged — only the layout inside each button changed.</P>        <P><B>Points 3+34 — the top banner never goes under the island&apos;s shadow:</B> the app&apos;s top margin had two owners at once: the app root already added the phone&apos;s safe-area inset, and the TODAY header in finance added its own fixed 18px on top of that — while the CRM header had no say in the matter at all. In Miguel&apos;s photos the clock overlapped the logo and &quot;Copiloto V7&quot; was cut by the Dynamic Island, so his order was simple: lower the page a little more so the top banner is never under the shadow. Now there is exactly ONE owner of the top margin: the app root, which adds the safe-area inset plus a fixed 10px of breathing room. The TODAY header dropped its fixed 18px compensation down to 14px of plain design padding — the same 14px the CRM header has — so both headers now sit at the same total offset: inset + 10 + 14, fully visible below the island. The CRM header deliberately does NOT add its own safe-area inset: the CRM is mounted inside that same app root, so adding it there would count the inset twice and open an excessive black band. Nothing else moved — no button heights, no type, no other margins.</P>
        <P><B>Point 36 — the suggested reply is prepared on the phone, from the message itself:</B> inbox messages arrive from the cloud with NO suggested reply, and nobody outside the phone can write one — the inbox is locked to Miguel&apos;s own session. The sheet used to answer with an eternal &quot;Draft on its way…&quot; placeholder. Now, when a message is opened and it has no draft, the app composes the suggestion right there, from that message&apos;s own text, using the same extraction that fills the reservation form: it detects the language OF THE MESSAGE (a reply is written in the language the client wrote in — English to English, Spanish to Spanish, never decided by the client&apos;s name), and it answers with that client&apos;s real details. If the message carries everything needed to book, the draft lays out the ride — date, time, route, passengers, flight when there is one — and asks the client to reply YES to confirm; it never quotes a price unless the client asked for one, never names the company, and signs only &quot;Miguel&quot;. If information is missing, the draft asks ONLY for what is missing, as a small form inside the same text (short lines like &quot;Pickup address:&quot; / &quot;Dirección de recogida:&quot;) — no link, no leaving the thread: the client fills it in and replies. The draft stays fully editable on the text; a small note marks it as prepared here. And if a real draft later arrives from the cloud while the sheet is open, it replaces the local one ONLY if Miguel has not typed anything yet — once he edits, his text rules. The age-based &quot;on its way&quot; placeholder is gone.</P>
        <P><B>Create reservation from a message — the form brings EVERYTHING the text says:</B> Miguel&apos;s rule: &quot;Se tiene que traer toda la información del texto.&quot; The cloud rows arrive with the sender name empty — the name lives only inside the message body (&quot;Hi, this is Laura Bennett&quot;, &quot;Hello, Daniel Okafor here&quot;, &quot;Buenas, soy Roberto Delgado&quot;) — so creating a reservation used to bring only the terminal and the time, with no name and no client. The shared extraction now also reads the sender&apos;s name and phone from the body, word-number passengers (&quot;one passenger&quot;, &quot;somos dos&quot;, &quot;just me&quot;), Spanish dates and times (&quot;mañana&quot;, &quot;a las 8 de la tarde&quot;, &quot;desde… hasta…&quot;), airports written by name (Newark, LaGuardia, Kennedy) and destinations stated without a &quot;from&quot; (&quot;I need a car tomorrow at 5:30 AM to Newark Airport&quot;). Create reservation now fills name, phone, client (found or created with that name), pickup, drop-off, date, time, passengers and flight details — and whatever the text does NOT say stays empty and marked as required, never invented. The same name now also shows in the inbox list and in the message sheet header instead of a dash.</P>
        <P><B>Point 1, follow-up — the word REGISTER is gone from TODAY too (Miguel, 2026-11-28, ~19:38):</B> after the all-time amount left the TODAY row (Point 1), the plain REGISTER label still occupied the right half of that row. Miguel&apos;s order: &quot;Quita lo que dice register.&quot; The label and its half of the row are gone entirely — the divider went with it, so no empty space remains: the row is now a single full-width line, TODAY (with the small Set Home house icon) on the left and today&apos;s total with its per-hour chip on the right. No amount changed, nothing else on the screen moved, and the REGISTER screen itself is untouched — only the sign on the TODAY page came down.</P>
        <P><B>Outbox queue failure — approving a reply really queues it again (Miguel, 2026-11-28, ~19:31):</B> Miguel approved the reply to Laura Bennett&apos;s message and the app answered &quot;Could not queue the send. The approval is saved; try again.&quot; — twice, with two different texts. The root cause was in the data, not the button: messages that arrive from the cloud carry an EMPTY phone field (the sender&apos;s name and number live only inside the message text — the same gap the reservation form already works around by reading the body), and the approve action sent that empty field to the outbox route exactly as it was. The route validates the destination and answered 400 every time, so the retry the message invited could never succeed. Three things changed. First, the destination is now RESOLVED before queueing, in the same order the rest of the app uses: the number the message came from, then the phone on the linked client&apos;s file, then a number written inside the client&apos;s own text — and when a number is found it is stamped onto the message row, completing it. Second, every refusal now says its real reason, and the reason is written on the message itself, under the status chip: no phone number anywhere means the approval is saved but the send cannot be queued until the client has a phone on file (Laura&apos;s test row has no number in any of the three places, so it honestly cannot be queued — a real client message always carries one); a reply over 1,600 characters says so; an undialable number says so. Third, the status chip tells the truth: it reads IN OUTBOX — NOT SENT YET only when the queue actually confirmed (send state &quot;queued&quot;); an approved message whose queueing failed now reads APPROVED — NOT IN OUTBOX YET with its reason below, instead of claiming a place in an outbox it never entered. Retrying is safe by construction: the outbox route writes nothing — it only validates — and the queue itself is the row&apos;s single send state, carried to the cloud by the normal state sync, so approving twice can never create two sends; if the row has not reached the cloud yet, the approval enters the outbox when the sync carries it up, exactly as before. The queue never depended on the dispatch endpoint: dispatch is only the later confirmation, written back after Amani sends the SMS from Miguel&apos;s phone. The whole decision now lives in one place (lib/crm/outbox.ts) and is covered by scripts/_test-crm-outbox.mjs, which reproduces the old failure against the route&apos;s real rules and walks Laura&apos;s exact row, the number-in-the-text case, the client-file case, the retry after fixing the phone, and the already-working path from November 26.</P>
        <P><B>REGISTER RESET moved to the top of the Actions sheet (Miguel, 2026-11-28, ~19:43):</B> the red REGISTER RESET button used to sit at the very bottom of the REGISTER screen&apos;s Actions sheet, below every other action. Miguel&apos;s order — confirmed by him as THIS button, not the reset in DATA: put it up top, or find it another place, so the bottom of the sheet is organized. The button now opens the sheet as its FIRST row, directly under the Actions header, visible without scrolling to the end. Only the place changed: same text, same red danger styling, same handler and the exact same total-register reset it always fired — no confirmation added or removed, and what it resets is untouched. Its touch height was raised to a full 44px in the move (the old bottom slot rendered shorter).</P>
        <P><B>DASH pill nudged a little further right (Miguel, 2026-11-28, ~19:13):</B> after the DASH shortcut in the TODAY header was made small, Miguel looked at it and said it still had not moved right — &quot;no se movió para la derecha un poquito más.&quot; The pill now carries an 8px visual shift to the right (translate-x-2). Only its position changed: same size, same label, same tap target behavior, and it still opens the DASHBOARD exactly as before; the messages envelope beside it did not move.</P>
        <P><B>Missing-information banner — persistent, and derived from the saved state (Miguel, 2026-11-28, ~20:07–20:10 EST, dictated live after testing the outbox fix):</B> when Miguel approved a reply that could not be queued, the reason appeared as a toast and vanished — if he closed the message without fixing it, nothing reminded him what was missing or that anything was missing at all. His design: a banner that stays LIT. Now, whenever an open inbox message is missing information the client still has to provide, a persistent amber banner names EXACTLY what is missing — &quot;Information needed — request from the customer: phone number&quot; (and likewise full name / last name, pickup address, drop-off address, trip date, pickup time, number of passengers). It paints in the inbox row itself, visible WITHOUT opening the message, and again inside the message sheet next to the Follow-up mark. The banner is not a stored flag and not a toast: it is DERIVED on every render from the message&apos;s saved state — the send destination resolved by the outbox rule (message number → client file → number inside the text), the linked client file, and the trip fields read from the message body by the shared extraction — so it survives closing the sheet, closing the app and syncing, because it is recomputed from what is saved (locally and, through the normal state sync, in the cloud). It turns off only when the information is complete, when the message has been sent, when Miguel ignores the message, or when he deletes it — never by disappearing on its own. Two honest derivations from his own rules: a client file&apos;s home address COVERS the pickup address (that datum is already in the system), and a message already linked to its reservation owes no trip data. The logic lives in one place (lib/crm/message-info.ts) and is covered by scripts/_test-crm-message-info.mjs.</P>
        <P><B>Ignore — the message leaves the inbox and lives on in the client&apos;s history, labeled IGNORED (Miguel, 2026-11-28, ~20:13 EST):</B> ignoring means Miguel decided NOT to answer that message. The Ignore button already set the message aside; now the behavior is exact: (1) the missing-information banner turns off for it, (2) the message LEAVES the main inbox — it no longer paints in any lane list, (3) it stays in its client&apos;s MESSAGE HISTORY with a small visible IGNORED label, and (4) it raises no further warnings. If the message has no client file yet, ignoring first links or creates the file from the sender&apos;s name and number (from the row or read from the text) so the record has a home — ignoring is never a delete: delete stays the explicit Delete button, which removes the message here AND in the cloud. If Miguel later reopens the ignored message from the client&apos;s history and tries to send it again, the attempt runs the normal rules: approving clears the ignored mark, and if information is still missing the banner lights up again on that attempt. The older rule stands untouched: deliberately ignoring a pending message still turns the TODAY message light off.</P>
        <P><B>Duplicate-reservation alarm — &quot;Reservation was created&quot; (Miguel, 2026-11-28, ~20:16 EST):</B> tapping Create reservation twice for the same message — or re-creating a trip that is already booked — used to be able to produce the same trip twice. Now the same key data is checked first: same client (by file, by phone or by name), same date and time, same flight when there is one, and the same pickup and drop-off addresses. If the message already carries its reservation, or an existing reservation matches those keys, the form does NOT open: the message is linked to the existing reservation, the sheet lights the alarm banner &quot;Reservation was created&quot; with the trip&apos;s date, time and route, and the button becomes &quot;Reservation created — view it&quot;, which opens the existing reservation. The same guard also runs at the form&apos;s SAVE for any new reservation (not only message-born ones): a duplicate save is blocked, the origin message is linked to the existing reservation, and the form offers to view it instead. A CANCELLED reservation never blocks — a cancelled trip can be booked again. It is a safety alarm, visible, never a silent refusal (lib/crm/message-info.ts, sameTrip / findDuplicateReservation).</P>
        <P><B>The origin number links the message to the known client by itself (Miguel, 2026-11-28, ~20:19–20:25 EST):</B> a real client text always ARRIVES from a number, even when the body does not repeat it. When that origin number — or a number written inside the text — matches the phone on an existing client file, the message now links itself to that client automatically (his example: Luis Ríos writes again; his file, his full name and his home address are already in the system, so the booking is never blocked by data the system already has). The number read from the text is stamped onto the message row as its phone, exactly like the outbox fix already did at approval time. With the file linked, everything downstream uses it: the suggested reply greets the client by their full name from the file, and its in-text mini-form asks ONLY for what is still missing — the last name when the name is not known in full, a confirmation that the phone on file is still the right one (&quot;please confirm … is still your number, or write the new one&quot;), and the trip details the text did not carry (pickup, drop-off, date, time). Create reservation pre-fills the pickup with the home address from the file when the text names none, and the Create client file button now also works from the name and phone read out of the message body, not only from the row&apos;s own fields. Linking never creates a file by itself and never assigns an account number — those stay Miguel&apos;s explicit actions, as before.</P>
        <P><B>More closes from the top too (Miguel, 2026-11-28, ~20:04 EST):</B> the More sheet could only be closed from its Close button at the very bottom — with a black band at the top, getting out meant scrolling the whole sheet down. The sheet header now carries a visible ✕ beside the &quot;More&quot; title that closes it from the top; the bottom Close button stays, and nothing inside More changed.</P>
        <P><B>TODAY header — the date sits with the numbers (Miguel, 2026-11-28, ~20:05 EST, from his photo of the header):</B> the header read &quot;loose&quot;: the location line carried the short date (&quot;Sat, Nov 28&quot;) floating alone at its right end, while the TODAY strip below held the total and the $/h at the opposite side. The date now lives in the TODAY strip itself, grouped with the numbers it belongs to: one right-aligned block on a single baseline — date, today&apos;s total, and the $/h chip — while TODAY and the Set Home house icon keep the left. The location line keeps only the pin and the address. Same data, same values, same format — only the grouping changed.</P>
        <P><B>DASH pill — the nudge became a real move (Miguel, 2026-11-28, ~20:05 EST; supersedes the 8px note above):</B> Miguel checked the shipped 8px shift on his phone and said the DASH still had not moved. The pill no longer takes part in the header row&apos;s center distribution: it now lives in a right-hand group together with the messages envelope, at the header&apos;s right edge. Measured on the 390px layout (358px of content inside the side padding): the pill&apos;s left edge moves from ≈234px to ≈254px and its right edge from ≈290px to ≈310px — a real +20px — and the air between the pill and the envelope shrinks from ≈28px to the group&apos;s 8px gap, without covering the envelope or the TODAY total. Same size, same label, same tap: it still opens the DASHBOARD.</P>
        <P><B>SCAN takes the DASH pill&apos;s place in TODAY&apos;s header; the header aligns to the honest-traffic-light system (Miguel, 2026-11-29, ~23:42 EST; built locally the same night, SEE-FIRST — not deployed):</B> checking a preview on his phone, Miguel found the fixes he had ordered were not there: the DASH pill still sat in the header, there was no scanner camera, and the top of the screen still read sloppy. His decision from 2026-11-29 stands and is now built: the <B>SCAN</B> button lives at the top of TODAY, in the exact place the DASH pill occupied, beside the messages envelope — the scanner is never hidden in a menu. SCAN is not decorative: it opens the same real scanner EXPENSES and MONEY already use (the ReceiptScanner) — camera or file, the document is read, Miguel picks the category, and it saves as an expense or income; it also picks up whatever waits in the scan inbox. The DASHBOARD is not lost: it lives in <B>MORE → DASHBOARD</B> (Operations group), one tap from the main bar, and the MORE button lights while it is active. The header row is aligned as one command line (Gemini&apos;s TODAY Proposal B, the honest traffic light): SCAN pill and envelope both 44px tall on the card surface #0F1D33 with the system hairline border, the envelope&apos;s count badge anchored to its corner in #E53935, its status dot in the system status tokens (#34D17B / #FF5D6C) with the same blink/still rule as always, and the &quot;V7&quot; mark in the text color at 60% — the foreign lime is gone from the header, and the location pin and the GPS READY pill (down by pickup/drop-off) use the same system green #34D17B. <B>PICKUP NOW / DROPOFF NOW</B> take the same system: PICKUP NOW is the system green as a contained surface (green at 12% with a green border and text), DROPOFF NOW is the blue surface #1E3558 with light text — same size, same place, same GPS function. The one yellow of the screen stays SAVE. Nothing else on TODAY moved: same layout, same platforms, same entry handling and numeric keypad, and the screen still fills exactly one phone screen (100dvh, no scroll, nothing floating) — both new header controls are 44px, shorter than the 54px logo that sets the header row&apos;s height, so the screen did not grow by a single pixel.</P>
        <P><B>Design audit — Grok&apos;s packages closed locally (2026-11-29, SEE-FIRST — not deployed):</B> the second design audit (Grok, 12 packages) was verified against this tree and its findings built in the same local lot as the Gemini fixes. The receipt scanner now wears the app&apos;s dark system (it was the one fully light screen) and its totals moved to a quiet footer row, so SAVE is its only yellow. The ENVELOPES goal row can no longer deform: goal, set aside and to go sit in three fixed columns, and long amounts truncate instead of stretching the card. The TOLL AUDIT lists flow with the page — the two fixed inner scroll boxes are gone — and its badges speak only the two system status colors. DATA &amp; BACKUP lost its gradients and foreign colors: its sections are system cards, UPLOAD TO DRIVE is the screen&apos;s one yellow, restore confirmations speak in the system error color, and the backup notes no longer carry emoji prefixes. In the CRM, CHARGE is the system yellow everywhere it appears (it was green), the payment logos&apos; letters are set in Barlow Condensed like the rest of the app, the outstanding header dropped its emoji for the plain system red, the 7-day collection bars use one fixed scale ($600 collected = a full bar) so a bar means the same thing every week, Settings&apos; section titles use the display type, and in the Amani panel the yellow belongs to Miguel&apos;s own bubbles — Send is a quiet surface button now. This manual itself was the worst yellow offender: every bold word painted yellow. Bold is now plain light text, the cards are system cards, the type is declared (Barlow text, Barlow Condensed headings), and long index and inventory lines wrap inside the phone&apos;s width instead of running off it. Three findings were NOT built, on purpose: the Libro items were audited against the early prototype, not the real Libro build, and are verified against that build separately; the Square/scanner package was audited from a description and its code lives in its own pull requests; and two panels with no screen today (open bills, reconciliation) keep their color prescriptions written down, ready to apply the day either one is mounted again.</P>
      </Section>

      <Section title="28. COPILOTO AI (GEMINI) — THE AGENTE LOCO CHAT (2026-11-28)">
        <P><B>Order (Miguel, 2026-11-28):</B> build the Copiloto AI screen (More → Copiloto AI) with HIS reference design — the &quot;Agente Loco&quot; character (wild electric-blue hair, one &quot;$&quot; lens and one trend-arrow lens, gold halo), the house dark navy (#070D19 / #0A1120 background, slate cards #121D33 / #162238, borders #243452), gold #FACC15 only for key actions and active indicators, Barlow / Barlow Condensed type, UI in English. This chat is a separate screen from the CRM and is NEVER mixed with the Amani chat inside the CRM — the icon at the top of the CRM header is Amani only; the Agente Loco lives here. Built locally first (SEE-FIRST): nothing reaches production without Miguel&apos;s OK on his phone.</P>
        <P><B>Zero Clutter bar:</B> the bottom bar carries exactly THREE things — the (+) button, one wide auto-expanding text field with its dictation mic inside, and one gold dual button: with an empty field it is the Microphone (opens Voice Mode); with text it becomes Send. There is no fixed grid of buttons anywhere on the screen, and smart cards appear ONLY when asked for. Answers stay short, always.</P>
        <P><B>The (+) sheet — four actions:</B> Scan Receipt · Upload Statement (CSV/PDF) · Reconcile Bank · Manage Priorities. Scan Receipt takes SEVERAL photos in one batch (2, 3, 4 or more — never one by one), and this screen is now the SINGLE door for receipts, car-payment screenshots and expenses: entries no longer go in anywhere else.</P>
        <P><B>Scan card — read, matched, classified, saved:</B> each photo is read (merchant, date, amount, category — the reader works even when the screenshot carries no company name) and lands in the chat as a compact card. The card tries to match the charge against the bank feed and the account registers: on a match it says so (&quot;Match verified&quot;, with the account and its last 4). When it cannot tell which bank paid, the card ASKS — one tap on the account chips (the real registers, or Cash) answers it. The BUSINESS (gold) / PERSONAL (slate) pills live inside the same card, and tapping one IS the save: the expense is written into that account&apos;s register with its classification, its bank match and the receipt photo archived; tapping the other pill afterwards corrects the SAME expense, never a duplicate. A photo that is already saved is blocked as a duplicate, as before. Business shows its deductible line on the card.</P>
        <P><B>Statements and reconciliation:</B> Upload Statement reads a CSV export line by line, or a statement screenshot/PDF through the bank-shot reader, and the chat matches every line against trips and expenses — matches, orphans on either side, differences. Reconcile Bank runs the same comparison from a CSV with the full checklist (payouts received, recorded expenses, mismatches, unmatched lines). While Plaid is down, these uploads are the working intake route.</P>
        <P><B>Live Pace card:</B> asking &quot;How am I doing today?&quot; (typed or by voice) paints the pace card with LOCAL numbers only — net today, per hour since the first job, goal progress bar with the gold sparkline, and review alerts (expenses still missing their Business/Personal call, trips with a payment mismatch). No card appears uninvited.</P>
        <P><B>Priorities:</B> the header carries a discreet goal chip (Goal: $250) next to AMANI COPILOT; tapping it — or Manage Priorities in the (+) sheet, or saying &quot;Set my goal to $300&quot; — opens the priorities sheet: daily goal stepper, the real next bill due from the schedule (never an invented one), and the 80%-of-goal alert toggle. The goal persists on the device.</P>
        <P><B>Voice Mode:</B> the gold microphone opens the full-screen voice view — Agente Loco large with its gold wave, live mini-cards (spent today, goal, net today). It listens with the browser&apos;s own speech recognition and sends what Miguel said as a normal message; when a question was asked by voice, the short answer is also spoken back. Where the browser has no speech recognition, the view says so honestly and typing works exactly the same. The dictation mic inside the text field fills the field without sending.</P>
        <P><B>Governance kept:</B> the redesign changes the skin and the intake, not the rules — schedules the AI proposes still wait for Miguel&apos;s &quot;sí&quot; before applying, bank matches and expense corrections still report what they actually changed, and if the AI claims something was saved when nothing was, the screen still flags it. The conversation history stays on the device as before (receipt photos themselves are not stored in the chat history — the archived receipt is).</P>
        <P><B>Name and faces (Miguel, 2026-11-28):</B> this chat is now called <B>AMANI COPILOT</B> — that is the name in the header (the ONLINE indicator and the &quot;Accounting &amp; Tax Assistant&quot; subtitle stay). And Miguel&apos;s own messages carry HIS avatar — his illustration — next to his bubbles, in his words: &quot;si soy yo el que estoy mandando el mensaje, soy yo&quot;. The assistant&apos;s bubbles keep the Agente Loco, unchanged.</P>
      </Section>

      <Section title="29. TRIP DETAIL — SCHEMA APPLIED / FREE POSTGRES INTEGRATION PASS / SUPABASE E2E PENDING (2026-11-30)">
        <P><B>CRM target:</B> Supabase project <B>mimgwleghecseoymgdug</B> only; separate from legacy Claris/finance. Owner approved the additive migration and confirmed backup/restore readiness. Migration <B>copiloto_v7_trip_detail_fields_20261130</B> was applied and verified on the CRM project.</P>
        <P><B>Live Supabase metadata evidence:</B> the 23 columns declared by the migration exist with the expected types and nullable legacy semantics. Reservation count stayed <B>2</B> before/after. RLS remains enabled and the same four owner-scoped reservation policies remain unchanged. No grants, roles, ownership or policies were changed. Six coordinate/nonnegative constraints are installed as <B>NOT VALID</B>; historical validation remains separate. No customer row contents were read or changed.</P>
        <P><B>Free alternative to a Supabase branch:</B> Supabase Free blocked branch creation (branching requires Pro or above), and a separate $0/month Free project was also rejected because the account reached its two-active-Free-project limit. No plan was changed, no existing project was paused/deleted, and no new Supabase project or branch was created. To keep testing moving without charges, the PR now runs the exact additive migration against a disposable PostgreSQL 17 service inside GitHub Actions; the service is destroyed when the job ends and has no connection or credentials for the CRM Supabase project.</P>
        <P><B>PostgreSQL integration result:</B> GitHub Actions run <B>#504</B> (<B>46374723523</B>) passed. It created a minimal synthetic legacy table, applied the Trip Detail migration twice to verify idempotence, inserted a legacy row with all new fields NULL, inserted/read back a synthetic row with the Trip Detail values, and confirmed invalid latitude, negative tip and negative luggage count are rejected. The corrected integration SQL test is <B>tests/crm-trip-detail-postgres.integration.sql</B>. The disposable PostgreSQL job, synthetic push tests, scoped TypeScript validation and Next.js build all passed. Full-repository TypeScript audit remains non-blocking because of the previously recorded baseline errors outside this scope.</P>
        <P><B>Persistence code:</B> <B>app/api/crm/state/route.ts</B> no longer retries reservation upserts after stripping columns; failed full writes are not acknowledged in written.reservations. <B>lib/crm/crm-cloud.ts</B> maps fare/payment, tip, luggage, pickup/drop-off coordinates, flight status and timestamps both directions. <B>components/copiloto/crm/types.ts</B> includes the optional fields and preserves them in reservation extras.</P>
        <P><B>What this free test does NOT prove:</B> it validates PostgreSQL DDL, idempotence, nullable legacy compatibility, field persistence at SQL level and check constraints. It does not run Supabase Auth, RLS owner isolation, Storage, the deployed API route, real Supabase POST/GET, cross-session/device recovery or browser/iPhone E2E. Those still require a dedicated isolated Supabase environment or an explicitly approved safe test procedure. Do not claim Supabase cloud round-trip is verified.</P>
        <P><B>Safety:</B> only synthetic data was used in disposable CI. No real messages/payments, no changes to CRM RLS/grants, no merge or Production deployment. PR #91 remains Draft and PR #90 remains untouched. Continue with UI handout gaps, then plan the authenticated Supabase API/RLS round-trip without writing test rows into the live CRM.</P>
        <P><B>Trip Detail UI pass (commit 224b90e):</B> pickup/stop/drop-off addresses now render larger, wrap to multiple lines and retain their navigation links. Airport reservations have explicit Landed (green), Delayed (amber) and Cancelled — Do not go (red) actions. Marking Landed persists an absolute timestamp and replaces the status actions with the landed confirmation/time. Reservation editing now includes Tip ($) and Luggage count; the detail shows saved nonzero tip and a known luggage count. These are UI controls wired to the existing reservation update/save model; actual Supabase POST/GET and reload/device recovery remain unverified. GitHub Actions run #507 (46375227472) passed the disposable PostgreSQL integration job, synthetic push tests, scoped TypeScript check and Next.js build. This UI pass does not implement the durable wait timer, server-validated GPS proximity, flight-provider auto-state confirmation, persistent receipt panel or Add Note flow.</P>
      </Section>

      <Section title="30. TRIP STAGES & DURABLE WAIT TIMER — CI PASS (2026-11-30)">
        <P><B>Absolute-time timer:</B> <B>lib/crm/trip-timing.ts</B> derives elapsed waiting minutes from persisted timestamps, not a browser-only counter. For an airport trip, the timer anchor is <B>flightLandedAt</B> when the operator has marked the flight Landed; for a non-airport trip, it is <B>arrivedAt</B> when the driver advances the trip to Arrived. The detail view refreshes its display every 30 seconds, while reloads reconstruct elapsed time from the same stored timestamp.</P>
        <P><B>Fare behavior:</B> the existing waiting grace period is retained — 30 minutes for airport pickup and 15 minutes for standard pickup. Waiting fees now use the timestamp-derived elapsed minutes. If a legacy trip has no anchor timestamp, the existing saved <B>waitMinutes</B> value remains the fallback; no timestamp is fabricated.</P>
        <P><B>Stage transition behavior:</B> both Trip Detail and Today use the same transition helper. Advancing to On the way clears the trip toll-hit accumulator as before; advancing to Arrived stores <B>arrivedAt</B>; invalid or terminal stage transitions return no patch. Stage and timestamps continue through the existing CRM reservation row mapping.</P>
        <P><B>Automated evidence:</B> GitHub Actions run <B>#510</B> (<B>46375838046</B>) passed synthetic push/mapping tests, disposable PostgreSQL integration, scoped TypeScript validation and the Next.js source build. New tests cover timer reconstruction from a landed timestamp, standard-trip arrival timing, monotonic stage progression, arrival timestamping and terminal/unknown-stage rejection.</P>
        <P><B>Remaining limits:</B> this verifies code behavior and synthetic CI only. It does not prove authenticated Supabase POST/GET or cross-device reload against the CRM project, nor a browser/iPhone visual test. The timer uses operator-recorded landing/arrival timestamps; provider flight confirmation and server-side GPS proximity validation remain separate work. No live CRM test rows, real messages/payments, RLS/grant changes, merge or Production deployment were performed. PR #91 remains Draft.</P>
      </Section>

      <Section title="31. SERVER-VALIDATED ARRIVAL GPS — SYNTHETIC CI (2026-11-30)">
        <P><B>Pickup pin persistence:</B> when a reservation's pickup address is captured with the GPS button, its latitude/longitude are now stored with the reservation. Manually editing that address clears the old coordinates so a stale pin cannot silently remain attached. The same behavior stores a drop-off pin for routing.</P>
        <P><B>Arrival gate:</B> both Today and Trip Detail now call the authenticated <B>POST /api/crm/trips/[id]/arrive</B> endpoint before changing the stage to Arrived. The server resolves the reservation under the verified user's identity, requires stage <B>enroute</B>, requires a stored pickup pin, and validates the submitted fix: coordinate ranges, accuracy no worse than 50 m, capture no older than 60 seconds (with 5 seconds future clock-skew allowance), and Haversine distance no greater than 100 m. Only then does it persist <B>stage=arrived</B> and the server timestamp.</P>
        <P><B>Idempotency and failure behavior:</B> the update is conditional on the reservation still being enroute and having no arrival timestamp. Retries return the original timestamp if another request already completed arrival. Missing pin, inaccurate/stale GPS, excessive distance, wrong stage, or write/read failures do not mark the trip Arrived.</P>
        <P><B>Automated evidence:</B> synthetic tests cover valid proximity, invalid coordinates, accuracy threshold, stale/future timestamps and distance rejection. GitHub Actions run <B>#523</B> (<B>46376994511</B>) passed all jobs: synthetic tests, disposable PostgreSQL integration, scoped TypeScript and Next.js build. The endpoint also rejects non-numeric GPS fields rather than coercing null/string values into coordinates.</P>
        <P><B>Important security limits:</B> the server performs the authorization, freshness/accuracy/range/distance checks and conditional database transition, but browser-provided GPS can be spoofed; this is not hardware-backed location attestation or a guarantee against a modified client. Existing reservations without a saved pickup pin must have the pickup captured with GPS before this gate can accept arrival. No live CRM requests/rows were used to test this endpoint, and no RLS/grants, secrets, real communications/payments, merge or Production deployment were changed. PR #91 remains Draft.</P>
      </Section>

      <Section title="32. PERMANENT TRIP RECEIPT — PREPARE ONLY (2026-11-30)">
        <P><B>Receipt lifecycle:</B> Trip Detail always includes a receipt panel. If no receipt exists, Create receipt writes the durable <B>receiptChoice=created</B> marker to the reservation. The receipt then displays Name, Date, From, To, one Total, Cash only when actually recorded, Tolls only above zero, and Tip only above zero.</P>
        <P><B>Sharing safety:</B> Print targets the receipt panel. WhatsApp, SMS and Email open prefilled drafts; they do not send, queue or dispatch messages. Email/SMS require the corresponding contact information. The operator must explicitly send from the external app. The panel does not charge the customer or change payment status.</P>
        <P><B>Payment compatibility:</B> the receipt-created marker is distinct from the post-payment receipt-channel choice, so a receipt may be created before payment and the existing payment workflow can still offer a channel afterward. The SMS choice in PaySheet also opens a compose draft rather than queueing an outbound message.</P>
        <P><B>Automated evidence:</B> GitHub Actions run <B>#536</B> passed synthetic push/mapping tests, disposable PostgreSQL integration, scoped Trip Detail TypeScript validation and Next.js build. <B>Remaining validation:</B> browser/iPhone print and compose behavior and authenticated CRM persistence still need separate verification. No real messages/payments, RLS/grant changes, merge or Production deployment.</P>
      </Section>


      <Section title="33. TRIP DETAIL — ADD NOTE EMPTY STATE + CI #539 (2026-11-30)">
        <P><B>Add Note empty state:</B> when a reservation has no notes, Trip Detail displays a visible <B>Add Note</B> action. It opens an entry textarea with Cancel and SAVE NOTE; saving uses the reservation update path with an <B>updatedAt</B> timestamp and displays confirmation. Existing notes remain visible directly. Code inspection confirms this branch behavior; no dedicated browser/iPhone interaction test has yet been run.</P>
        <P><B>Receipt contact normalization/message formatting correction:</B> commit <B>b98388c9a352006aae3a8af7470baea30bf0a41b</B> corrected message newline encoding and WhatsApp/SMS phone-number normalization.</P>
        <P><B>Automated validation:</B> GitHub Actions run <B>#539</B> (run ID <B>46425803046</B>) passed all three jobs: synthetic push/mapping tests; disposable PostgreSQL integration including migration idempotence, synthetic persistence and constraints; and scoped Trip Detail TypeScript validation plus Next.js build without Production credentials.</P>
        <P><B>Still gated:</B> authenticated Supabase POST/GET, RLS owner isolation, cross-session/device recovery, and browser/iPhone visual/E2E verification. No live messages/payments, merge or Production deployment.</P>
      </Section>

      <Section title="34. TRIP DETAIL — FINAL SOURCE AUDIT / NEXT CHAT HANDOFF (2026-11-30)">
        <P><B>Implemented and source-verified:</B> FULL ROUTE/per-address navigation links, passenger call control, Edit/Delete with confirmation, flight status controls and persisted landed timestamp, tip/luggage, timestamp-derived wait timer, server-validated GPS arrival gate, receipt panel and draft sharing, Add Note empty-state action, and photos block with local-first handling and signed cloud upload when authenticated. Automated CI run #539 passed the code commit; documentation commits #541 and #542 also passed.</P>
        <P><B>Handout gaps not closed/verified:</B> verify Car Mode's distinct Navigate to Pickup and Navigate to Destination transitions (including selection between Waze/Google), post-completion read-only FULL ROUTE; no confirmed traffic-aware ETA implementation/evidence; no visible one-touch quick passenger message flow found in Trip Detail source (must remain approval-safe); and photo empty state is a plus control rather than text-labelled Add Photo. Darker detail styling/date-time visual parity and all device interactions need browser/iPhone visual evidence.</P>
        <P><B>Next chat must continue from:</B> repository transittaxmc-create/claris, branch feat/copiloto-v7-trip-detail-handout, PR #91 Draft, Issue #87. Read docs/copiloto-v7-master/TRIP-DETAIL-SPEC-2026-11-30.md section 17 first. Continue the remaining handout requirements in navigation mode verification/implementation, traffic ETA, approval-safe quick message, visible Add Photo CTA, then tests and evidence. Plan authenticated Supabase POST/GET/RLS/cross-device verification only through an isolated approved procedure; do not write test data to the active CRM. No merge, Production deployment, real messages or payments without explicit authorization. PR #90 remains untouched.</P>
      </Section>

      <Section title="35. TRIP DETAIL — VISIBLE PHOTO CTA / CAR MODE SAFETY / PREVIEW GATE (2026-11-30)">
        <P><B>Visible photo action:</B> the Trip Detail photo section opens expanded by default, and its empty picker is explicitly labelled Add Photo. Multi-file selection and the existing local-first/private-cloud upload behavior are retained.</P>
        <P><B>Car Mode safety:</B> stage transitions now use the shared monotonic trip-stage helper. Arrived must pass the authenticated server GPS proximity endpoint; Car Mode no longer advances to Arrived through a local-only update. The active navigation leg is labelled Navigate to Pickup or Navigate to Destination and uses the existing Google Maps/Waze links.</P>
        <P><B>Not yet complete:</B> post-completion read-only FULL ROUTE behavior, reliable traffic ETA, quick passenger compose, current browser/iPhone visual QA and receipt print QA remain open. No ETA is invented. No live message or payment is sent.</P>
        <P><B>Preview gate:</B> Vercel refused a new preview deployment for the latest Trip Detail commit with HTTP 402: daily API deployment quota exceeded (&gt;100 deployments; retry after 24 hours). The previous READY preview points to an older commit and does not include this pass. No billing or plan change was made. CI for this pass is not yet confirmed; do not treat the older preview or older CI as proof of the current commit.</P>
        <P><B>Safety:</B> no Production deployment, merge, live CRM test rows, real communications/payments, or RLS/grant changes. Continue on feat/copiloto-v7-trip-detail-handout / PR #91; PR #90 remains untouched.</P>
      </Section>
      <Section title="36. TRIP DETAIL — SYNTHETIC PREVIEW DEMO (2026-11-30)">
        <P><B>Purpose:</B> let the owner inspect the Trip Detail screen on a phone without manually entering a sample reservation. Open the non-production Preview with <B>?demo=trip-detail</B> appended to its URL. On an empty local-only CRM build, the app seeds one clearly labelled synthetic reservation: TEST PASSENGER — DEMO ONLY, Dec 1 2026 at 11:30 AM, one passenger, JFK Terminal 4 to Grand Central Terminal, $65. No phone number or real customer details are used.</P>
        <P><B>Safety gates:</B> seeding is disabled if CRM cloud is configured, if a user session exists, or if any reservation already exists on the device. It makes no API request and does not write to Supabase. The record stays in that browser/device's local storage and can be deleted from the Preview after inspection. The query flag is required; ordinary app visits are unchanged.</P>
        <P><B>Verification still required:</B> run the Preview CI/build, deploy only to the Vercel Preview environment, open the exact URL on iPhone, confirm the sample appears under Reservations, open Trip Detail, and verify refresh persistence. Do not claim the record is visible until the deployed Preview is tested. No merge, Production deploy, real customer data, messages, payments, or database writes.</P>
      </Section>

      <Section title="37. SQUARE TERMINAL — CONTINUITY / SANDBOX-FIRST INTEGRATION (2026-11-30)">
        <P><B>Owner's approved product direction:</B> Copiloto is the operating control surface. From a reservation / Trip Detail, Miguel should be able to start a card-present charge; the paired Square Terminal in the vehicle displays the amount and the passenger taps/inserts their card. The ordinary flow should not require Miguel to open Square POS manually. The physical terminal is the target; do not substitute browser card entry or Tap to Pay on iPhone.</P>
        <P><B>PR #94 state carried forward:</B> the work discussed in this session removes the fake Square approval path and protects a reservation from being marked paid without an actual Square confirmation. Printing and reprinting controls are part of the reservation/receipt work. This does NOT mean the Square merchant account, physical terminal, OAuth, device pairing, checkout API, webhooks or live processing are connected. No live payment has been enabled or tested.</P>
        <P><B>Dedicated work branch:</B> <B>feat/copiloto-square-terminal-sandbox</B>, created from PR #94 head <B>acdd88821f01ee9f8fb4f3486b492a65499b054f</B>. A technical design document was added at <B>docs/copiloto-v7-master/square-terminal-integration.md</B>. Its creation commit was <B>89a5cd319bfe55e26e157602df3d31e5f4ca8788</B>. The branch is not merged and no pull request has been opened for this integration.</P>
        <P><B>Architecture decided:</B> use Square Terminal API for the physical vehicle terminal. Copiloto server validates the authenticated owner, reservation, immutable amount/currency, merchant/location and paired device; creates a Square Order / Terminal Checkout with idempotency; shows WAITING FOR CUSTOMER; validates signed <B>terminal.checkout.updated</B> webhooks using the exact notification URL and raw body; then retrieves authoritative Square state. Only a matching Square payment with status <B>COMPLETED</B>, correct amount/currency and correct merchant/owner association can mark the reservation paid. Webhook receipt alone is not proof of payment.</P>
        <P><B>Sandbox constraint:</B> the current Square Devices API documentation says physical device pairing is not supported in Sandbox. Sandbox checkout testing must use Square's documented test device IDs. Production pairing is a separate merchant-authorized step, with Miguel physically present at the vehicle terminal to enter the device code. Keep Sandbox and Production credentials, device IDs, webhook secrets and records separate.</P>
        <P><B>Receipt requirement from Trip Detail:</B> keep the receipt persistent and retrievable even if the passenger initially declines it. From Trip Detail, the operator can choose Text/SMS, Email, Print, or Square Terminal. Do not send messages or print automatically; ask/require the operator's channel choice. Reprints and resends must be logged as delivery events and must not mutate the original receipt or payment. Square's Terminal receipt action is not a universal printer for arbitrary Copiloto documents: confirm the exact supported receipt action/device behavior before promising custom service-receipt printing. Prior research notes this receipt capability may be beta and is intended for receipts of Square payments / payments registered in Square; it does not establish support for CRM-only cash receipts. Copiloto's branded trip-service receipt remains a distinct artifact and must have its own verified print path.</P>
        <P><B>Cash distinction:</B> a cash payment recorded only in Copiloto is not a Square card payment and must never be represented as one. Do not assume the Square Terminal can print the Copiloto cash receipt. Validate device/printer compatibility separately. A safe hardware test may use the Terminal's own Settings → Hardware → Printer → Print test flow; obtain the exact terminal model from Settings → General → About Terminal before claiming compatibility.</P>
        <P><B>Security invariants:</B> live checkout OFF; no real customer data or charges during development; no fake approval or client-side paid mutation; server-only encrypted owner-scoped OAuth tokens; minimum OAuth scopes; CSRF/state protection; webhook signature validation; checkout and event idempotency; immutable amount/currency/reservation linkage; audit actor/timestamps; no PAN/CVV storage; refund/void are separate explicit workflows. Transport and Tax remain isolated.</P>
        <P><B>Evidence and limits as of this handoff:</B> source-level receipt/payment safeguards in PR #94 were reviewed in the preceding session, but there is no verified Square OAuth connection, merchant authorization, physical device pairing, Sandbox checkout run, signed webhook round-trip, Terminal receipt/reprint test, or iPhone/browser E2E evidence. The Square integration branch currently contains the design document only; no payment API route or live credential was added. Do not say the terminal is connecting or connected.</P>
        <P><B>Next exact steps:</B> (1) inspect PR #94 files and checks from the current head; (2) map existing reservation payment and receipt models without changing unrelated CRM behavior; (3) implement server-side Sandbox OAuth/configuration and checkout/status/webhook routes plus idempotent persistence; (4) add synthetic tests for pending/canceled/failed/duplicate/mismatched/invalid-signature cases and authoritative COMPLETED confirmation; (5) test Sandbox with Square's test device ID; (6) separately verify the exact physical Terminal model, receipt capability and pairing process; (7) request merchant OAuth authorization and physical pairing only when the code/tests are ready; (8) keep live charges disabled until explicit activation approval and security review.</P>
        <P><B>External gates / prohibitions:</B> Miguel's Square merchant OAuth authorization is required. Production device pairing requires Miguel and the physical vehicle terminal. Production webhook/app configuration requires the merchant/developer account. No merge, Production deployment, real charge, refund, or live messaging is authorized by this handoff. Continue on <B>feat/copiloto-square-terminal-sandbox</B>; do not touch finance-cloud or the legacy financial Supabase project.</P>
      </Section>
      <Section title="38. SQUARE TERMINAL — VERIFIED REPOSITORY AUDIT (2026-11-30)">
        <P><B>Verified source-audit commit:</B> <B>9f0796c084d8c5de1b14ca3248565d917fd3b089</B>; receipt API clarification commit: <B>4751c4bcf30dd5b3a6869b50c25c592dd217d029</B> on <B>feat/copiloto-square-terminal-sandbox</B>. The Square technical document now records a source audit: no Square API routes under app/api, no Square SDK dependency in package.json, and no Square payment-attempt / credential migration exists on this branch. Therefore Square checkout, OAuth, webhook handling, receipt actions and printer integration remain unimplemented; do not describe the terminal as connected.</P>
        <P><B>PR #94:</B> remains Draft, open and unmerged. The fake Square approval path is removed and live payment is disabled. This is the verified safety baseline, not an end-to-end payment integration.</P>
        <P><B>Deployment evidence:</B> the documentation commit's copiloto-v7-review Preview status is SUCCESS / completed at <B>https://vercel.com/island-city/copiloto-v7-review/59SvZbn37EV7FBcjbqvRNk3ankXi</B>. The claris-lime, claris and deploy Vercel status contexts failed due to the daily API deployment quota (&gt;100 deployments; retry after 24 hours). The READY Preview is not proof of Square functionality or current physical iPhone/printer behavior.</P>
        <P><B>Square receipt API clarification:</B> Square labels Terminal receipt issuance Beta. The documented RECEIPT action requires a payment_id; receipt_options.is_duplicate marks a reprint and print_only requests direct printing without the choice screen. The official Quickstart says Sandbox does not support Devices API pairing: use a documented Sandbox test device ID. Physical Terminal pairing is a separate Production merchant-authorized step. These API details are documented, not yet implemented or physically tested.</P>
        <P><B>CRM boundary:</B> CRM Supabase uses the authenticated user's SSR session and RLS; its server helper explicitly has no service-role key. Never reuse the legacy financial Supabase project or bypass owner-scoped RLS for Square secrets. Design encrypted owner-scoped credential storage before adding OAuth.</P>
        <P><B>Next action:</B> inspect the CRM reservation/payment schema, RLS policies, migration conventions and Trip Detail payment UI; then implement Sandbox-only OAuth/configuration, terminal checkout/status, raw-body webhook signature verification, authoritative Square payment retrieval, idempotent payment persistence, audit records, tests and separate Square receipt/reprint actions. Physical printer/iPhone QA requires the owner and device. Keep real charges, Production credentials/pairing, merge and Production deployment gated by explicit authorization.</P>
      </Section>
      <Section title="39. SQUARE TERMINAL — IMPLEMENTATION AND VERIFICATION STATUS (2026-11-30)">
        <P><B>Implementation committed on PR #94 head:</B> Square OAuth authorization/callback with signed owner-bound state; AES-256-GCM encrypted access/refresh tokens; owner-scoped CRM persistence; token refresh before use; server-calculated checkout totals; idempotency and active-checkout reuse; database guards for reservation ownership, overlapping checkouts, manual-payment concurrency and AAL2 enforcement on every Square mutation; Square Terminal checkout creation; authoritative Payment verification before reservations become PAID; signed, stateless webhook validation (duplicate deliveries have no side effects); Production device-code pairing; Terminal RECEIPT actions for print/reprint; cancellation with terminal-state verification; Settings connection status; and automated crypto/signature/amount/migration tests.</P>
        <P><B>Database deployed:</B> migrations 20261130190000_crm_square_terminal_integration, 20261130193000_crm_square_owner_guards, 20261130194500_crm_square_payment_lock, 20261130200000_crm_square_concurrency_guards, 20261130203000_crm_square_stateless_webhook and 20261130210000_crm_square_aal2_rls were successfully applied to the dedicated Copiloto CRM Supabase project mimgwleghecseoymgdug. Three Square tables have RLS enabled. Receipt records enforce reservation/user ownership. Database locks serialize Square checkout creation against manual payment updates, prevent overlapping active checkouts, atomically settle checkout plus reservation state after payment verification, and require AAL2 for Square mutations at both API and RLS/function layers.</P>
        <P><B>Payment safety:</B> Sandbox is the default. Production card charges require SQUARE_LIVE_PAYMENTS_ENABLED=true; this flag remains false. All Square connect, pairing, checkout, cancellation, receipt and disconnect routes require a Supabase Auth AAL2 session. Settings includes TOTP authenticator enrollment and verification. A browser response or webhook alone cannot mark a trip paid. The authenticated owner session retrieves the TerminalCheckout and Payment, verifies COMPLETED status, exact amount/currency/location, then calls the atomic settlement function. No card data is stored.</P>
        <P><B>Cancellation and concurrency:</B> while a Terminal checkout is active, the same reservation cannot be marked paid through cash or another method. The Square payment sheet can request cancellation; Copiloto confirms the Square checkout state before releasing the reservation. An uncertain network response is retried with the same Square idempotency key rather than creating another charge.</P>
        <P><B>Receipt behavior:</B> after a confirmed Square payment, Copiloto sends a Terminal API RECEIPT action to the paired vehicle Terminal. Reprints set is_duplicate=true. print_only=true sends a direct print request to the Terminal's built-in printer, which must be enabled. Square labels Terminal Actions/receipt issuance Beta; actual hardware testing is required.</P>
        <P><B>Sandbox limitation:</B> Square Sandbox does not support Devices API pairing. Sandbox checkout testing requires the Square-documented Sandbox device ID. Physical pairing and Terminal receipt-action testing require the actual Production Terminal. Sandbox simulation is not proof that the car's hardware is paired.</P>
        <P><B>Preview configuration completed:</B> the branch-specific Vercel Preview now has the CRM Supabase URL/publishable key, SQUARE_ENVIRONMENT=sandbox, documented Sandbox test device ID 9fa747a2-25ff-48ee-b078-04381f7c828f, SQUARE_API_VERSION=2026-11-18, SQUARE_LIVE_PAYMENTS_ENABLED=false, encrypted token-encryption and OAuth-state secrets, and the OAuth callback URL. These are Preview-only; Production variables were not changed. Vercel must redeploy before these values take effect.</P>
        <P><B>Still requires Square Developer Console:</B> Square Application ID/Secret and webhook signature key, OAuth redirect registration, and webhook subscription setup. The Preview project has SSO protection, so a public webhook route must be made safely reachable before webhook subscriptions are enabled. Polling remains authoritative and does not require webhooks. The webhook handler is stateless and uses no Supabase service-role key.</P>
        <P><B>Verification status:</B> CI run 576 passed the earlier Square core and Next build changes. GitHub Actions run 598 passed all jobs: Square crypto/signature/amount tests, disposable PostgreSQL migrations applied twice, owner RLS/AAL2 assertions, scoped TypeScript validation, Next build and synthetic CRM tests. Supabase Auth reports no critical security findings, but Leaked Password Protection is disabled; enable it before onboarding real customers. OAuth exchange, Sandbox checkout, webhook delivery, physical pairing, Terminal receipt print/reprint, iPhone Safari print and full UI E2E remain unverified until Square credentials and device access are supplied. Keep live payments disabled, PR draft/unmerged, and Production deployment deferred.</P>
      </Section>
      <Section title="40. COPILOTO V7 — CONTINUIDAD Y AUDITORÍA GENERAL (2026-11-30)">
        <P><B>Checkpoint maestro:</B> docs/copiloto-v7-master/CONTINUITY-2026-11-30.md. Leerlo primero al retomar el proyecto. Enlace: https://github.com/transittaxmc-create/claris/blob/fix/copiloto-v7-ios-receipt-print/docs/copiloto-v7-master/CONTINUITY-2026-11-30.md</P>
        <P><B>Estado Git verificado:</B> repositorio transittaxmc-create/claris; PR #94 abierta, Draft, sin merge; rama fix/copiloto-v7-ios-receipt-print; HEAD b745784d6725839e9f25fab3c8ba88a434743d31. GitHub Actions run #599 completó SUCCESS para ese HEAD.</P>
        <P><B>Preview:</B> el deployment READY más reciente de copiloto-v7-review corresponde al commit 60ee32d0d53f8389201d11ccce22ab4a6a9904bb, no al HEAD actual b745784d6725839e9f25fab3c8ba88a434743d31. No afirmar que el Preview contiene los cambios actuales hasta desplegar/verificar el HEAD exacto.</P>
        <P><B>CRM Supabase:</B> proyecto dedicado mimgwleghecseoymgdug. Las seis migraciones Square aparecen en la lista live de migraciones. Security advisor reporta Leaked Password Protection Disabled (WARN) y ocho tablas RLS sin policies (INFO); revisar su intención y permisos mínimos, sin crear policies permisivas.</P>
        <P><B>Inventario de conexiones a auditar:</B> Square Terminal (OAuth, checkout, webhook stateless, receipts, AAL2; faltan pruebas Sandbox/hardware y credenciales externas); Plaid (create-link-token/exchange/sync); Google Drive (OAuth/callback/disconnect/restore/status/upload); CRM messaging/push (send/dispatch/incoming/push); flight tracking; Maps/Waze navigation; Supabase Auth/CRM RLS; AI chat/Agent Gateway. La existencia de rutas no demuestra que el proveedor esté configurado o conectado.</P>
        <P><B>Regla de continuidad:</B> recuperar checkpoint, verificar HEAD/PR/CI/Preview/database antes de continuar; documentar código, decisiones, pruebas, fallos, external gates y siguiente acción en cada milestone; actualizar este manual y el checkpoint; antes de cambiar de chat, guardar un handoff con commit exacto y enlaces. No repetir trabajo ya verificado.</P>
        <P><B>Reglas de release:</B> completar todo lo posible hasta la puerta de autorización externa. No merge, Production deployment, cobros reales, mensajes live, ni pairing físico sin las autorizaciones y validaciones requeridas. Mantener Square live payments deshabilitado hasta aprobación explícita y revisión completa.</P>
      </Section>
      <Section title="41. CONECTORES — AUDITORÍA DE SEGURIDAD Y CONTINUIDAD (2026-11-30)">
        <P><B>Auditoría completa inicial:</B> docs/copiloto-v7-master/INTEGRATION-AUDIT-2026-11-30.md. Contiene inventario, evidencia de código, riesgos, gates y orden de remediación.</P>
        <P><B>Google Drive — BLOQUEADO para documentos reales:</B> el código actual almacena tokens OAuth sin cifrado en Vercel Blob público, usa state sin firma/nonce ligado a sesión y almacén global sin propietario. Las rutas no exigen autenticación consistente. Reemplazar por OAuth seguro, tokens cifrados, owner scope/RLS/AAL2 y almacenamiento privado antes de usar con clientes.</P>
        <P><B>SMS/WhatsApp:</B> el CRM solo guarda mensajes en cola. Dispatch devuelve 501 y no hay carrier/phone bridge conectado. Los mensajes deben permanecer NOT SENT hasta confirmación real del proveedor.</P>
        <P><B>Plaid:</B> es integración del legado Claris/DINERO, usa service-role y tokens en texto plano. No mezclar con la nueva base CRM ni incorporarlo al alcance sin decisión y rediseño separado.</P>
        <P><B>Push:</B> suscripciones cifradas AES-256-GCM y asociadas a usuario; requiere QA de entrega, expiración, aislamiento y permisos del envío administrativo.</P>
        <P><B>Flight tracking:</B> usa ADS-B de adsb.lol y datos programados de la reserva. No es FlightAware ni garantiza ETA/terminal/puerta en vivo.</P>
        <P><B>AI chat / Agent Gateway:</B> se detectaron referencias a Gemini/OpenAI; falta auditoría de auth, permisos, límites, privacidad, secretos y ejecución de herramientas.</P>
        <P><B>Estado de release:</B> ningún conector se considera listo solo por tener rutas o variables. Requiere credenciales, autorización, pruebas de proveedor, seguridad y evidencia E2E. No usar documentos reales, cobros reales ni mensajes reales hasta cerrar los gates.</P>
      </Section>
      <Section title="42. INCIDENCIA — PRINT RECEIPT UNAUTHORIZED (2026-11-30)">
        <P><B>Reporte:</B> al pulsar PRINT RECEIPT el usuario recibió unauthorized.</P>
        <P><B>Diagnóstico de código:</B> POST /api/crm/square/receipt y GET /api/crm/square/receipt/[id] exigen sesión CRM válida y AAL2. Sesión ausente/no reconocida devuelve 401 unauthorized; sesión válida sin MFA AAL2 devuelve 403 mfa_required. No se debe quitar MFA ni abrir la ruta.</P>
        <P><B>Corrección de interfaz:</B> commit 422b2fc75845d0c241fd9a1275d046e914e61fa1 en components/copiloto/crm/sheets.tsx envía explícitamente cookies same-origin, traduce 401/403 a instrucciones claras y detiene el polling ante errores HTTP. Es una mejora de diagnóstico/credenciales, no prueba todavía que la causa raíz del 401 esté resuelta.</P>
        <P><B>Estado de publicación:</B> no se encontró un Preview de copiloto-v7-review con este commit. El Preview READY conocido sigue en 60ee32d0d53f8389201d11ccce22ab4a6a9904bb. No probar nuevamente hasta desplegar la corrección.</P>
        <P><B>Próximo paso:</B> desplegar Preview del HEAD actual, cerrar sesión y volver a entrar en el mismo dominio, verificar Authenticator/AAL2 en Ajustes y reintentar una sola vez. Si persiste 401, inspeccionar cookies de solicitud y resultado de getClaims() en servidor sin exponer tokens. Ver checkpoint en docs/copiloto-v7-master/CONTINUITY-2026-11-30.md.</P>
      </Section>

      <Section title="43. RECEIPT FIX — ESTADO VERIFICADO Y PUERTA DE PREVIEW (2026-11-30)">
        <P><B>Código:</B> el arreglo 422b2fc75845d0c241fd9a1275d046e914e61fa1 está incluido en la rama del PR #94. La interfaz envía credenciales same-origin en las dos solicitudes, distingue 401 (sesión) de 403 (MFA/AAL2), valida el ID de acción y detiene polling ante errores HTTP.</P>
        <P><B>CI:</B> GitHub Actions run #606 asociado al commit del arreglo terminó SUCCESS. Una consulta posterior para el HEAD reportado por PR no devolvió runs/statuses; no declarar todos los checks del HEAD actual como aprobados.</P>
        <P><B>Preview:</B> copiloto-v7-review READY todavía apunta al commit 60ee32d0d53f8389201d11ccce22ab4a6a9904bb, no contiene el arreglo. Vercel reporta api-deployments-free-per-day (&gt;100 deployments/day). No solicitar pruebas al usuario con Preview antiguo ni insistir en despliegues mientras la cuota bloquee.</P>
        <P><B>Próximo paso:</B> cuando la cuota permita, generar Preview del HEAD exacto del PR; después cerrar/abrir sesión en el mismo dominio, verificar AAL2 en Ajustes y probar una sola impresión controlada. Nunca quitar MFA ni hacer merge/Production/cobros reales sin autorización.</P>
      </Section>

      <Section title="44. APROBACIÓN DEL PROPIETARIO Y BLOQUEO DE CUOTA VERCEL (2026-11-30)">
        <P><B>Aprobación:</B> el propietario autorizó continuar el task hasta completarlo. PR #94 permanece OPEN, DRAFT y NOT MERGED.</P>
        <P><B>Despliegue Preview:</B> se intentó crear Preview del HEAD 75370956a040d34b810c3067725b4209c2db5758 en copiloto-v7-review. Vercel rechazó la operación con HTTP 402 payment_required: api-deployments-free-per-day, más de 100 despliegues por día; retryAfter 86400 segundos. Es una cuota del proveedor/equipo, no un error del código.</P>
        <P><B>Estado:</B> no existe Preview que contenga el arreglo; no probar sobre el Preview READY antiguo. No cambiar plan/facturación automáticamente ni usar Production como atajo. No hubo cobro ni impresión real.</P>
        <P><B>Para completar:</B> esperar reset de cuota o que el propietario resuelva la limitación de Vercel; desplegar Preview del HEAD actual; cerrar/abrir sesión en el mismo origen; verificar AAL2 y probar una sola impresión controlada en Square Terminal. Si persiste 401, inspeccionar metadatos de sesión sin compartir cookies/tokens. La aprobación no sustituye OAuth, MFA, pairing físico ni prueba de impresora.</P>
      </Section>


      <Section title="41. Square receipt Preview — blank-screen recovery (2026-11-30)">
        <ul className="list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li>Investigated the empty CRM Preview: the synthetic Trip Detail demo was blocked whenever cloud environment variables existed, even when no authenticated owner session was present.</li>
          <li>Fix committed to PR #94: the isolated demo seeding gate now checks only that there is no authenticated owner session and local reservations are hydrated. The demo remains explicit via <B>?demo=trip-detail</B>, does not run for a signed-in owner, and does not sync synthetic records to cloud.</li>
          <li>Commit <B>bbe2705bf1bdbff2708b8f6eb73db0ead42363e6</B>; documentation checkpoint follows. Build/deployment verification pending.</li>
          <li>The demo reservation is unpaid and cannot prove Square connectivity or Terminal receipt printing. Actual printing still requires owner session at AAL2 and an authenticated Square payment that has been verified COMPLETED.</li>
        </ul>
      </Section>

      <Section title="42. Preview deployment gate and verified CI (2026-11-30)">
        <ul className="list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li>Commit <B>1c80731d7db2476644756036453783926c6ef395</B> passed GitHub Actions run 614: Square security/migration tests, Trip Detail PostgreSQL integration, Next.js build and scoped TypeScript checks, and synthetic push endpoint tests (four jobs, SUCCESS).</li>
          <li>Preview deployment attempted on the intended Vercel project and team; API blocked by the daily deployments quota (HTTP 402, more than 100/day; retry after 24h). No billing or plan changes made.</li>
          <li>The currently READY Preview commit <B>aa1ae76e3d9eb2a36dbf85ebacf091eca4d17aa1</B> predates the blank Preview fix and must not be treated as verifying it.</li>
          <li>Next: deploy this branch to Preview after quota reset, validate signed-out isolated demo via <B>?demo=trip-detail</B>, then resume owner MFA/Sandbox payment/receipt test. Production and live payments remain blocked.</li>
        </ul>
      </Section>
      <Section title="47. HANDOFF ÚNICO — EVITAR CICLOS ENTRE CHATS (2026-11-30)">
        <P><B>Fuente de continuidad:</B> docs/copiloto-v7-master/ACTIVE-HANDOFF.md. El próximo chat debe iniciar leyendo este handoff, comprobar estado live, y no reconstruir ni repetir investigaciones anteriores salvo que exista discrepancia o nueva evidencia.</P>
        <P><B>Regla:</B> cada sesión debe producir cambio verificable o evidencia concreta. Etiquetar VERIFIED / NOT VERIFIED / BLOCKED / OWNER ACTION. Actualizar handoff primero, historial después. PR #94 sigue OPEN/DRAFT, Preview deployment bloqueado por cuota Vercel HTTP 402; no merge, Production ni live charges.</P>
      </Section>
      <Section title="46. CONTINUIDAD VERIFICADA — ESTADO ACTUAL (2026-11-30)">
        <P><B>PR #94:</B> OPEN/DRAFT/NOT MERGED. HEAD verificado: f01248ff9c3422131cf95cf32b6be9f00aec9544. CI para HEAD: CRM synthetic push validation SUCCESS; este checkpoint no debe confundirse con los cuatro jobs del run #614, que correspondían a un commit anterior.</P>
        <P><B>Deployment:</B> el último READY conocido dpl_Axr9poMYoGMSP7q7Gmn6CZhgjJ7r (commit aa1ae76e3d9eb2a36dbf85ebacf091eca4d17aa1) no demuestra que HEAD ni la corrección demo estén desplegados. Verificar contenido exacto antes de probar. La cuota Vercel sigue siendo la barrera (HTTP 402 api-deployments-free-per-day en intento previo); no se autorizó upgrade ni bypass.</P>
        <P><B>Próximo punto:</B> revalidar cuota y deployments; desplegar Preview únicamente si está permitido; verificar ?demo=trip-detail, sin sesión y aislado/local; después continuar con autorización MFA/AAL2, Square Sandbox, pairing y prueba controlada de receipt. Production, merge y cargos reales siguen bloqueados.</P>
      </Section>
      <Section title="45. PREVIEW READY CON EL ARREGLO — PRUEBA CONTROLADA DEL PROPIETARIO (2026-11-30)">
        <P><B>Preview verificado:</B> copiloto-v7-review, deployment dpl_Axr9poMYoGMSP7q7Gmn6CZhgjJ7r, URL https://copiloto-v7-review-gn2pntam1-island-city.vercel.app, READY, commit aa1ae76e3d9eb2a36dbf85ebacf091eca4d17aa1.</P>
        <P><B>Verificación de código:</B> se recuperó sheets.tsx exactamente en ese commit y se confirmó que POST y GET de receipt envían credentials same-origin y manejan 401/403 de forma diferenciada. Root Preview respondió HTTP 200; esto no es E2E autenticado ni prueba de la terminal.</P>
        <P><B>Nota:</B> PR HEAD actual es 216ba04f6c84a0df57be614ca2b3b022c2c1bfa6. El Preview está detrás solo de commits de documentación y sí contiene el mismo código de corrección. No afirmar que es el HEAD exacto.</P>
        <P><B>Prueba solicitada al propietario:</B> abrir Preview, iniciar sesión, confirmar Authenticator/AAL2 en Ajustes, abrir un viaje de prueba con pago Sandbox ya completado y ejecutar una sola impresión controlada. Si el resultado no está claro, no repetir. Informar el mensaje exacto sin compartir cookies, tokens ni secretos.</P>
        <P><B>Release:</B> Production no fue tocado; PR #94 sigue OPEN/DRAFT/NOT MERGED. No se creó cobro ni recibo real.</P>
      </Section>
      <Section title="48. TRIP DETAIL — IMPRESIÓN LOCAL SI SQUARE TERMINAL REQUIERE AUTENTICACIÓN (2026-11-30)">
        <P><B>Código:</B> PR #94, commit 0cfac8702d9d911d65df6071ea72c4644d3b5a4d. El botón amarillo de impresión abre el recibo local mostrado en Trip Detail si Square Terminal devuelve 401/403, tanto al iniciar la solicitud como al consultar su estado.</P>
        <P><B>Seguridad:</B> la impresión de Square Terminal continúa protegida por sesión autenticada y MFA/AAL2. El fallback local no elude autenticación, no crea ni modifica pagos y no envía el recibo a terceros.</P>
        <P><B>Precisión:</B> la interfaz confirma que abrió la vista local de impresión, no que se imprimió. Si Safari bloquea la ventana, informa el bloqueo en vez de afirmar éxito.</P>
        <P><B>Estado:</B> corrección implementada; CI del último commit, Preview actualizado e impresión real en iPhone todavía NOT VERIFIED. No merge, Production ni live charges.</P>
      </Section>
      <Section title="49. SAFARI iOS — RESERVA SINCRÓNICA DE LA VENTANA DE IMPRESIÓN (2026-11-30)">
        <P><B>Corrección adicional:</B> el botón amarillo reserva la pestaña de impresión durante el toque original, antes de cualquier espera de red. Así Safari no depende de abrir una ventana nueva después de que termina la solicitud Square.</P>
        <P>Si Square Terminal completa el recibo, la pestaña temporal se cierra. Si POST o polling devuelve 401/403, esa misma pestaña muestra el recibo local de Trip Detail. Los errores y estados pendientes cierran la pestaña no utilizada.</P>
        <P><B>Commit:</B> edda27abb34f2c819eff226cb42366a337e39ac4. CI, Preview y prueba física/iPhone de este commit siguen NOT VERIFIED. MFA/AAL2 continúa obligatorio para Square Terminal.</P>
      </Section>
      <Section title="50. ESTADO DE VALIDACIÓN FINAL — IMPRESIÓN TRIP DETAIL (2026-11-30)">
        <P><B>Código:</B> fallback local en 401/403 al iniciar Square o durante polling; reserva sincrónica de pestaña antes de cualquier await para compatibilidad con Safari iOS. Commit de código edda27abb34f2c819eff226cb42366a337e39ac4.</P>
        <P><B>CI:</B> NOT VERIFIED en el último HEAD; GitHub no devolvió ejecuciones ni checks para el último commit. No atribuir el SUCCESS de commits anteriores al cambio final.</P>
        <P><B>Preview:</B> NOT DEPLOYED. Vercel rechazó el intento Preview con HTTP 402 api-deployments-free-per-day y retryAfter 86400 segundos. No se modificó billing ni se intentó bypass.</P>
        <P><B>PR #94:</B> OPEN / DRAFT / NOT MERGED. No Production. Falta CI, Preview tras reset/resolución de cuota y prueba del propietario en iPhone Safari. La impresión física Square Terminal requiere aparte sesión AAL2, Sandbox y dispositivo autorizado.</P>
      </Section>

      <Section title="51. RETOMAR PR #94 — PREVIEW Y PRUEBA TRIP DETAIL (2026-11-30)">
        <P><B>Fuente y estado:</B> revalidación directa de GitHub/Vercel. PR #94 OPEN / DRAFT / NOT MERGED; rama fix/copiloto-v7-ios-receipt-print; HEAD e1df96b1d181d8fd44e9176e9fe22b5da22a129c. GitHub Actions CRM synthetic push validation run #628: SUCCESS en ese HEAD.</P>
        <P><B>Preview exacto:</B> no localizado. El lookup Vercel por el SHA e1df96b1d181d8fd44e9176e9fe22b5da22a129c devolvió cero deployments; los checks Vercel de claris-lime, copiloto-v7-review, deploy y claris fallan por api-deployments-free-per-day.</P>
        <P><B>Preview READY de claris:</B> https://claris-git-fix-copiloto-v7-ios-receipt-print-island-city.vercel.app — commit 450866d5816dbe2cdd4a50034aa08128c7f439ef. Incluye el fallback local de Trip Detail, pero es anterior al commit edda27abb34f2c819eff226cb42366a337e39ac4 que reserva sincrónicamente la pestaña para Safari iOS. No certifica el HEAD actual.</P>
        <P><B>Preview READY de copiloto-v7-review:</B> https://copiloto-v7-review-gn2pntam1-island-city.vercel.app — commit aa1ae76e3d9eb2a36dbf85ebacf091eca4d17aa1. También está detrás del HEAD actual.</P>
        <P><B>Qué hace el código final:</B> el botón amarillo reserva la pestaña de impresión durante el toque original, antes de cualquier await. Si Square devuelve 401/403 al crear o consultar el receipt, se muestra el recibo local de Trip Detail en esa pestaña. Square Terminal sigue protegido por sesión CRM y AAL2.</P>
        <P><B>Próximo paso obligatorio:</B> conseguir Preview del HEAD exacto después del reset/resolución de la cuota; abrir en iPhone/Safari; ir a Trip Detail y pulsar PRINT una sola vez; confirmar el diálogo de impresión iOS o PDF. No probar el build viejo como certificación final.</P>
        <P><B>Distinción:</B> hoja/PDF local demuestra impresión del navegador, no papel impreso por Square Terminal. La prueba física requiere autenticación AAL2, Terminal emparejada y confirmación del papel. No hubo prueba física ni cobro real. No merge, Production ni bypass de MFA.</P>
        <P><B>Checkpoint maestro:</B> docs/copiloto-v7-master/CONTINUITY-2026-11-30.md, sección 21. En el próximo chat, verificar nuevamente PR HEAD, CI y Vercel antes de continuar.</P>
      </Section>

      <Section title="52. CHAT v0 Y DESPLIEGUE DIRECTO — SEPARAR REVIEW DE PRODUCCIÓN (2026-11-30)">
        <P><B>Chat v0:</B> la URL entregada redirige a Sign in to v0; el transcript privado no pudo leerse en esta sesión. No afirmar que se revisó su contenido.</P>
        <P><B>Vercel:</B> proyecto copiloto-v7-review, deployment dpl_ARZpfmVf4aw2BkkiVXSyBefwSaho, READY / target production propio del proyecto review. Commit main 40e40170be01f6f698a548dc10d0faeb9434d1d7. Alias https://copiloto-v7-review.vercel.app responde HTTP 200 y muestra el shell Copiloto V7 con etiqueta “Test build 40e4017 · newer than production (3429729)”. Esto no es el deployment del proyecto claris.</P>
        <P><B>Build:</B> Next.js 16.3.3, compilación optimizada exitosa, páginas estáticas 9/9 y deployment completado. Vercel omitió validación TypeScript (“Skipping validation of types”); apareció warning Node sobre localStorage en build. No hay workflow runs GitHub asociados al commit main.</P>
        <P><B>Lote main:</B> 62 archivos; tokens visuales Nivel 1, ajustes Money, textos/idioma, CRM Hoy y manual. El mensaje declara que Trip Detail no fue tocado; el listado de archivos tampoco muestra archivos Trip Detail. No se hizo byte-compare independiente de D-1/D-2.</P>
        <P><B>PR #94:</B> permanece OPEN / DRAFT / NOT MERGED, HEAD d4a8169a11ff2fe84bf399ef841d27fcdf877902 al momento de esta revisión. El deployment main 40e4017 no contiene el trabajo Trip Detail de PR #91–#94.</P>
        <P><B>Publicación real:</B> no promover PR #94 ni considerar cerrado el trabajo de impresión. El proyecto claris sigue con deployment READY de commit anterior 450866d5. Esperar CI/typecheck, Preview del HEAD correcto, prueba iPhone/Safari y gates Square/seguridad con autorización explícita. No Production de claris, no cobros reales, no merge automático.</P>
        <P><B>Continuidad:</B> docs/copiloto-v7-master/CONTINUITY-2026-11-30.md, sección 22. La URL del chat v0 requiere sesión autenticada o exportación compartida para leer el transcript.</P>
      </Section>

      <Section title="53. AUDITORÍA REAL DE CONEXIONES Y ESTADO DE PUBLICACIÓN (2026-11-30)">
        <P><B>Conclusión:</B> la publicación no es el único pendiente. Square está implementado y las pruebas automatizadas pasan, pero la cuenta merchant aún no está conectada ni existe una prueba de checkout Sandbox o de impresión física.</P>
        <P><B>GitHub:</B> PR #94 OPEN / DRAFT / NOT MERGED. HEAD auditado 6b146e217226d09a9661ce172f185f3765aac413. GitHub Actions run 631: los cuatro jobs pasaron (migración, push sintético, build/TypeScript scoped y pruebas Square de crypto/firma/cálculo/RLS/AAL2).</P>
        <P><B>Vercel:</B> los cuatro checks del HEAD fallaron por build-rate-limit. No hay Preview del SHA exacto. Review READY apunta a main 40e40170; Preview de rama visible aa1ae76; proyecto claris READY en 450866d. Ninguno equivale al HEAD actual.</P>
        <P><B>Square / Supabase:</B> CRM Supabase mimgwleghecseoymgdug está ACTIVE_HEALTHY. Las tres tablas Square existen, RLS está habilitado y seis migraciones están aplicadas, pero las tres tablas tienen cero filas. En el Preview de la rama faltan SQUARE_APPLICATION_ID y SQUARE_APPLICATION_SECRET; SQUARE_LIVE_PAYMENTS_ENABLED sigue false. No se verificó OAuth, checkout Sandbox, pairing de Terminal ni papel impreso.</P>
        <P><B>Impresión:</B> la impresión local del navegador/iPhone debe probarse en el Preview del HEAD exacto; no equivale a la acción RECEIPT de Square Terminal ni demuestra que salga papel. Reprint físico también pendiente.</P>
        <P><B>Otros bloqueadores:</B> Supabase advierte Leaked Password Protection Disabled y ocho tablas Agent Gateway con RLS sin políticas. Google Drive tiene defectos críticos de seguridad en el audit de código; SMS/WhatsApp sigue sin proveedor (dispatch 501); Push requiere E2E; Plaid es legado separado; vuelos ADS-B tiene alcance limitado; Maps/Waze y AI/Agent Gateway no están certificados por pruebas E2E.</P>
        <P><B>Regla de estado:</B> no cambiar indicadores a verde por apariencia. Mostrar por separado implementado, pruebas automatizadas aprobadas, proveedor conectado, E2E verificado y listo para producción. No habilitar cargos reales, merge ni Production sin gates y autorización explícita.</P>
        <P><B>Próximos pasos:</B> configurar credenciales oficiales de Square Developer en Preview, completar OAuth Sandbox y checkout/receipt; recuperar cuota de Vercel y desplegar el HEAD exacto; probar iPhone/Safari y Terminal físico; resolver seguridad y luego revisar autorización de publicación. Ver <B>docs/copiloto-v7-master/INTEGRATION-AUDIT-2026-11-30.md, sección 9</B>.</P>
      </Section>
      <p className="mt-6 text-center text-[10px] text-[#F1F5FB]/40">
        Island City Transit · Copiloto procedures manual · update with every rule change
      </p>
    </div>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mb-4 rounded-2xl border border-[rgba(241,245,251,0.1)] bg-[#0F1D33] p-3.5">
      <h2 className="mb-2 font-barlow-condensed text-[15px] font-bold tracking-wide text-[#F1F5FB]">{title}</h2>
      {children}
    </section>
  )
}

function P({ children }: { children: React.ReactNode }) {
  return <p className="mb-2 text-[12px] leading-relaxed text-[#F1F5FB]/75 [overflow-wrap:anywhere] last:mb-0">{children}</p>
}

function B({ children }: { children: React.ReactNode }) {
  return <strong className="font-bold text-[#F1F5FB]">{children}</strong>
}

