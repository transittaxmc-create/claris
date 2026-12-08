"use client"

/**
 * Procedures manual — Island City Transit / Copiloto.
 * Access: MORE → HOW IT WORKS
 * Organized by topic. Update it every time a rule or flow changes.
 */

import { getAppLang, txApp, L } from "@/lib/app-lang"

export function HowItWorksScreen() {
  // SWITCH ÚNICO DE IDIOMA: el manual entero sigue el mismo interruptor
  // que el resto de la app (lib/app-lang). La raíz re-monta la pantalla
  // al cambiar el idioma, así que leerlo al render es correcto.
  const lang = getAppLang()
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-[var(--bg-app)] px-3 pb-8 pt-3 font-barlow">
      <header className="mb-4">
        <p className="text-[10px] font-bold uppercase tracking-widest text-[var(--ink)]/55">
          Island City Transit
        </p>
        <h1 className="font-barlow-condensed text-2xl font-bold text-[var(--ink)]">{L("Copiloto — Procedures Manual", "Copiloto — Manual de procedimientos")}</h1>
        <p className="mt-1 text-[12px] leading-snug text-[var(--ink)]/55">
          {L("Every amount saves automatically. Everything is editable. Nothing counts as done until verified on the phone.", "Cada monto se guarda automáticamente. Todo es editable. Nada cuenta como terminado hasta verificarlo en el teléfono.")}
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
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
          <li>§1 TODAY — daily trip entries · §2 Tolls — automatic E-ZPass detection · §3 TOLL AUDIT — E-ZPass reconciliation · §4 EARNINGS — daily jobs and receivables · §5 MONEY — registers and projections · §6 REPORTS · §7 MORE</li>
          <li>§8 DATA &amp; BACKUP — where data lives and how to switch phones · §9 TAXES 2026 — Schedule C and self-employment · §10 Standing rules</li>
          <li>§61 LANGUAGE SWITCH — ONE SWITCH FOR THE WHOLE APP: ENGLISH / SPANISH (2026-12-01)</li>
          <li>§62 CLOSED-TRIP LOCK, TRIP DETAIL POLISH &amp; SINGLE ARRIVAL MESSAGE (2026-12-01)</li>
          <li>§63 RECEIPT BARCODE, DARK TRIP DETAIL BASE, PENDING DEPOSITS REMOVED &amp; CAR PHOTO OUT (2026-12-01)</li>
          <li>§64 CONVERSATION HOME &amp; MERGE, GPS PROOF PER STAGE &amp; INCOMING-MESSAGE POPUP (2026-12-01)</li>
          <li>§65 THE TIP — ONE SINGLE FIGURE ON SCREEN AND IN THE CHARGE (2026-12-01)</li>
          <li>§66 LIVE MAP ON TRIP DETAIL — TOMTOM WITH LIVE-TRAFFIC ETA (2026-12-01)</li>
          <li>§67 SETTINGS — TOMTOM KEY, PAYMENT QR CODES &amp; DOCUMENT INFORMATION (2026-12-01)</li>
          <li>§68 STATUS 2 DEC 2026 — DONE AND NOT DONE</li>
          <li>§69 MONEY LOT P0 — ALL-IN TOTAL NOW INCLUDES THE TIP, ONE SINGLE TIP SOURCE &amp; NO DEMO PAYMENT DATA (2026-12-02)</li>
          <li>§70 REFRESH ZERO — ALL EXAMPLE DATA REMOVED, SEEDS OFF, SAMPLE-INBOX ROUTE KILLED (2026-12-02)</li>
          <li>§71 NAVIGATION APP CHOICE — GOOGLE MAPS OR TOMTOM ON TODAY &amp; TRIP DETAIL (2026-12-03)</li>
          <li>§72 CAMERA RECORDING — REAL RECORDING ON TODAY &amp; TRIP DETAIL, STORED ONLY ON THE PHONE (2026-12-03)</li>
          <li>§73 SYNC BUTTON — THE MARK MOVES TO BANK_STATE (CRM), OWNER SESSION REQUIRED (2026-12-03)</li>
          <li>§81 PANEL CHAT — FRESH THREAD: THE PRE-FIX HISTORY NO LONGER TRAVELS (2026-12-04)</li>
          <li>§82 OPENROUTER — THE FREE PACKAGE JOINS THE AI TEAM ROOM (2026-12-04)</li>
          <li>§83 THREE MORE FREE PACKAGES — Z.AI, GROQ, CLOUDFLARE (2026-12-04)</li>
          <li>§84 ANTIGRAVITY JOINS THE ROOM — THROUGH THE GEMINI API (2026-12-04)</li>
          <li>§85 THREE MORE FREE AGENTS — SILICONFLOW, MISTRAL, COHERE (2026-12-04)</li>
          <li>§86 TWO MORE FREE AGENTS — POLLINATIONS AND SCALEWAY (2026-12-04)</li>
          <li>§87 ALIBABA (QWEN) JOINS THE ROOM (2026-12-04)</li>
          <li>§88 REQUESTY + VERCEL AI GATEWAY JOIN THE ROOM (2026-12-04)</li>
          <li>§89 NETMIND JOINS THE ROOM (2026-12-04)</li>
          <li>§90 THE ROOM'S SCREEN & THE APP ON A COMPUTER — AGENT DROPDOWN, QUOTA LIGHTS, AGENT COLORS, TEMPORARY LOCAL RECORD, CLOSING SUMMARY & THE DESKTOP LAYOUT (2026-12-04)</li>
          <li>§91 SETTINGS ALWAYS HAS A WAY BACK — FIXED HEADER, BACK + CLOSE ALWAYS VISIBLE (2026-12-04)</li>
          <li>§92 THE ROOM ANSWERS FAST — PINNED BRIEF, ROLLING SUMMARY, ONE PARALLEL ROUND, DIRECT ANSWERS (2026-12-04)</li>
          <li>§93 EVERY KEY SHOWS ITS LIGHT — GREEN WHEN THE KEY CHECKS OUT (2026-12-04)</li>
          <li>§94 CRM DELETE THAT STICKS — A DELETED MESSAGE STAYS DELETED, AND WHAT STILL BLOCKS INCOMING MESSAGES (2026-12-05)</li>
          <li>§95 THE PANEL CREATES THE RESERVATION — NO PROPOSALS: COMPLETE INFORMATION + MIGUEL'S ORDER = BOOKED IN THE CRM, SAME TURN (2026-12-05)</li>
          <li>§96 INSTANT SMS IN — A CLIENT TEXT FILES ITSELF IN THE CRM AND PUSHES THE ALERT, NO AGENT IN BETWEEN (2026-12-05)</li>
          <li>§97 TRIP DETAIL RESTORED TO THE ORIGINAL DESIGN — LINEAR STAGES, ORIGINAL ORDER, NO OVERLAPPING PROOF TEXT (2026-12-05)</li>
          <li>§98 WHAT WAS FIXED STAYS FIXED — A PULL NO LONGER REVERTS COMPLETED OR PAID RESERVATIONS (2026-12-05)</li>
          <li>§99 TRIP DETAIL, MORE COMPACT — SAME PAGE, LESS AIR, THE CURRENT ACTION ALWAYS AT HAND (2026-12-05)</li>
          <li>§101 THE GATEWAY LANE READS AGAIN — THE FEED NOW ASKS FOR THE COLUMN THAT EXISTS: sent_at (2026-12-05)</li>
          <li>§102 ONE LAYER AT A TIME — THE AMANI PANEL NO LONGER STACKS WITH SHEETS (2026-12-05)</li>
          <li>§103 TRIP DETAIL AS THE PHOTO — ONE ROUTE CARD WITH THE A-B-C LINE, THE STAGE BUTTON ONCE, AND TOMTOM THAT ACTUALLY NAVIGATES (2026-12-05)</li>
          <li>§104 CRM SCREEN LOT — CHARGES STOPS BREAKING, EVERY REFRESH ANSWERS, TIMES READ RIGHT, NO DEMO PAYMENT DATA (2026-12-05)</li>
          <li>§105 THE AGENT ROOM WEARS ITS APPROVED DESIGN — NAVY + GOLD, AGENT CARDS AND COLORED BUBBLES ON THE PHONE, THREE COLUMNS AND LIVE ACTIVITY ON DESKTOP (2026-12-05)</li>
          <li>§106 THE CHARGE SHEET AS MIGUEL’S PHOTO — ONE BLUE BOX, THE EIGHT OFFICIAL LOGOS, THE RECEIPT AS A PNG IMAGE (2026-12-05)</li>
          <li>§107 THE CHARGE SHEET FITS ONE SCREEN — AND LOADS FAST: MEASURES-ONLY COMPACTION, LOGO FILES CUT FROM 152 KB TO 51 KB (2026-12-05)</li>
          <li>§108 THE CHARGE SHEET CLEARS THE ISLAND — BACK AND “TRIP DETAIL” VISIBLE AGAIN, THE TOTAL WHOLE, STRIPE SELECTED ON OPEN (2026-12-05)</li>
          <li>§109 THE AGENTS DOOR OPENS THE ROOM — THE HEADER ROBOT BUTTON GOES TO THE SALA DE AGENTES (2026-12-05)</li>
          <li>§110 THE ROOM, COMPLETE — THE PROGRESS PANEL ALWAYS VISIBLE ON THE PHONE, THE PLAN CHECKED POINT BY POINT (2026-12-05)</li>
          <li>§111 EVERY VIEW WITH ITS WAY OUT — LIVE ACTIVITY AS ITS OWN FULL SCREEN WITH A BACK BUTTON, TAP AN AVATAR AND SEE THAT AGENT ALONE (2026-12-05)</li>
          <li>§112 LIVE ACTIVITY AT WORK — THE FILE MAP, THE WORK TAGS, THE TIMELINE AND THE VS CODE-STYLE VIEWER, FED ONLY BY THE FILES THE AGENTS THEMSELVES REPORT (2026-12-05)</li>
          <li>§113 THE CHAT, MORE ALIVE — TYPING INDICATOR, HISTORY THAT SURVIVES CLOSING, /resumen AND /ideas, TURN COUNTER, EMOJI REACTIONS, PINNED MESSAGES, THE AUTOMATIC SUMMARY AND REFERENCES TO PAST MESSAGES (2026-12-05)</li>
          <li>§114 ENTERING THE ROOM OPENS THE CHAT — THE DOOR AND THE PHONE PROGRESS STRIP LEAVE THE COLUMN ONCE YOU ARE INSIDE, SO THE CHAT AND THE WRITING BOX ARE ALWAYS ON SCREEN (2026-12-05)</li>
          <li>§115 THE SWITCHES ARE MIGUEL’S — NO AGENT TURNS ITSELF ON, AND ACCESS TO GITHUB / VERCEL / SUPABASE IS GRANTED PER AGENT AND PER SERVICE BY HIS SWITCH ALONE (2026-12-05)</li>
          <li>§116 THE WAY BACK TO THE CRM — A BIG GOLD «← CRM» BUTTON IN THE ROOM, AND THE TRUTH ABOUT THE CHATGPT KEY: IT WAS NEVER SAVED IN COPILOTO (2026-12-05)</li>
          <li>§117 ONE SOURCE OF TRUTH FOR THE KEYS — THE CHATGPT AND CLOUDFLARE KEYS WERE SAVED AS CUSTOM AGENTS, CLOUDFLARE’S ACCOUNT ID WAS BEING THROWN AWAY AT SAVE TIME, AND EVERY KEY FIELD NOW CARRIES ITS PROVIDER LINK (2026-12-05)</li>
          <li>§118 AMANI IS IN THE ROOM — MIGUEL’S OWN ASSISTANT (MUSE, GATEWAY IDENTITY «MUSE») IS A PARTICIPANT LIKE EVERY AGENT: OFF BY DEFAULT, ON ONLY BY HIS SWITCH (2026-12-05)</li>
          <li>§119 NO WAY OUT OF THE CHAT, FIXED AT THE ROOT — THE ROOM CHECKS ITS OWN VERSION AND RELOADS ITSELF ONCE WHEN THE PHONE RUNS AN OLD COPY, THE HEADER CLEARS THE ISLAND, AND THE AMANI PANEL GETS A BIG «← BACK» (2026-12-06)</li>
          <li>§120 THE GROK KEY THAT «COULD NOT BE SAVED» — xAI ANSWERS ITS PROBE BACKWARDS (A VALID KEY WITHOUT CREDITS GETS A 403, AN INVALID KEY GETS A 400): THE KEY NOW SAVES WITHOUT CREDITS AND SAYS SO, AND EVERY SAVE FAILURE NAMES ITS CAUSE (2026-12-06)</li>
          <li>§121 «THE CHAT DOESN’T WORK» — WITH NOBODY SWITCHED ON, THE ROOM SWALLOWED HIS QUESTION AND ANSWERED WITH AN INVISIBLE NOTE AT THE TOP OF THE THREAD: HIS MESSAGE NOW ALWAYS ENTERS THE THREAD AND THE REASON STANDS NEXT TO IT AS A VISIBLE EVENT (2026-12-06)</li>
          <li>§122 INFINIREACH JOINS THE SMS LANE — THE GATEWAY APP SIGNS ITS WEBHOOKS ITS OWN WAY, SO AN ADAPTER VERIFIES ITS SIGNATURE AND TRANSLATES ITS PAYLOAD INTO THE §96 FILING PATH (2026-12-06)</li>
        </ul>
        <P><B>CRM</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
          <li>§11 CRM COPILOTO V7 — official project continuity (2026-11-25) · §13 CRM RESERVATIONS — airport flight tracking &amp; address navigation (2026-11-25) · §17 SUPABASE CRM AUTH + DATABASE (2026-11-25) · §18 CRM AUTH + TABLES (2026-11-25) · §18 (second) REAL PROGRESS — CRM tables created, Auth pending (2026-11-25)</li>
          <li>§19 CRM CLOUD — Phase 1 in production (2026-11-26) · §20 CRM PHASES 2–5 — account number, photos, message tray, reminders (2026-11-26)</li>
          <li>§25 CRM NEW DESIGN — the prototype inside Claris (2026-11-28)</li>
          <li>§26 CRM REPAIR BATCH P0–P4 — sync integrity, data that travels, function and finish (2026-11-28)</li>
          <li>§27 WHOLE-APP INVENTORY FIXES — one home for every number (2026-11-28)</li>
          <li>§28 COPILOTO AI (GEMINI) — the Agente Loco chat: the single door for receipts &amp; statements (2026-11-28)</li>
          <li>§29 CRM TRIP DETAIL &amp; RECEIPT — identical to Miguel&apos;s photos (2026-12-01)</li>
          <li>§30 MORE SHEET — CENTERED (2026-12-01)</li>
          <li>§31 EL LIBRO — THE LEDGER INSIDE COPILOTO, LIVE FOR REVIEW (2026-12-01)</li>
          <li>§32 RESCUED WORK — TRIP REPORT PDF &amp; PUERTA ÚNICA FEE PROFILES (2026-12-01)</li>
          <li>§29–§32 CRM Reservation Scanner, security hardening, visual audit and payment readiness (2026-11-29; implementation and verification status tracked in Issue #87 / PR #89)</li>
          <li>§33 SMS/Amani and WhatsApp Business/ZapClaw channel audit · §34 Tax/Transport WhatsApp lane separation · §35 ingestion schema approval · §36 Transport dispatch offers vs customer requests (2026-11-29)</li>
          <li>§55–§57 Trip Detail handout replacement, independent trip receipt and local print-preview workflow (2026-11-30)</li>
          <li>§59 SMS OUTBOX — owner approval, cloud queue persistence, stale-sync protection and Samsung/Muse dispatch boundary (2026-12-01)</li>
          <li>§60 SAVED RECEIPT SMS RESEND — immutable snapshot and server-confirmed outbox state (2026-11-30)</li>
          <li>§29 CRM INCOMING SMS WEBHOOK — branch security work and Vercel Preview checkpoint (2026-11-30)</li>
          <li>§29 TRIP DETAIL — CRM schema, disposable PostgreSQL integration tests and remaining Supabase E2E gate (2026-11-30)</li>
          <li>§37 SQUARE TERMINAL — sandbox-first card-present payments, receipt actions and activation gates (2026-11-30)</li>
        </ul>
        <P><B>Communications, continuity and incidents</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
          <li>§10 (second) TWILIO SMS — continuity and security (2026-11-25) · §14 COMMUNICATIONS &amp; COPILOT PLAN — email, SMS, messaging and notices (2026-11-25/26) · §11 (second) CONTINUITY AUDIT (2026-11-25) · §12 PRODUCTION TECHNICAL TEST (2026-11-25/26) · §15 VERCEL BUILD INCIDENT — CRM import (2026-11-25/26) · §16 PREVIOUS CHAT RECOVERY &amp; HANDOFF BETWEEN CHATS (2026-11-25/26)</li>
          <li>§30 PAYMENT AND RECEIPT HARDENING — outbox, tip and thermal print (2026-12-01)</li>
        </ul>
        <P><B>Communications, continuity and incidents</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li>§10 (second) SMS CHANNEL DECISION — superseded provider history (2026-12-01) · §14 COMMUNICATIONS &amp; COPILOT PLAN — email, SMS, messaging and notices (2026-11-25/26) · §11 (second) CONTINUITY AUDIT (2026-11-25) · §12 PRODUCTION TECHNICAL TEST (2026-11-25/26) · §15 VERCEL BUILD INCIDENT — CRM import (2026-11-25/26) · §16 PREVIOUS CHAT RECOVERY &amp; HANDOFF BETWEEN CHATS (2026-11-25/26)</li>
          <li>§31 SMS PHONE DISPATCH — signed Samsung/Muse bridge and no-duplicate contract (2026-12-02)</li>
        </ul>
        <P><B>Priorities</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
          <li>§21 PRIORITY LIST — what is open, in plain language, updated with every deployment</li>
          <li>§22 APPLICATION INVENTORY &amp; ARCHITECTURE AUDIT — complete source map, integrations, database state, verified gaps and agent handoff (2026-11-27)</li>
          <li>§23 CRM COPILOT V7 — technical audit &amp; verified gaps (2026-11-27)</li>
          <li>§24 AGENT INTEGRATION &amp; COORDINATION — Claude/Amani, ChatGPT, Gemini and Copiloto V7 as the coordination hub (2026-11-27)</li>
        </ul>
      </Section>

      <Section title="1. TODAY — daily trip entries">
        <ul className="list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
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
        <ul className="list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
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
        <ul className="list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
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
        <ul className="list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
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
        <ul className="list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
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
        <ul className="list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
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
        <ul className="list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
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
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
          <li>
            <B>Trips:</B> on this phone — localStorage{" "}
            <code className="rounded bg-[var(--s2)] px-1 text-[11px] text-[var(--ink)]">ic_tip_tracker</code>{" "}
            + a copy in IndexedDB. If the browser clears the cache, IndexedDB returns the trips when
            the app opens.
          </li>
          <li>
            <B>Expenses:</B>{" "}
            <code className="rounded bg-[var(--s2)] px-1 text-[11px] text-[var(--ink)]">ic_expenses</code>{" "}
            (localStorage) + IndexedDB copy.
          </li>
          <li>
            <B>Ledger / projections / recurrings:</B>{" "}
            <code className="rounded bg-[var(--s2)] px-1 text-[11px] text-[var(--ink)]">claris_cash_flow_entries</code>{" "}
            ·{" "}
            <code className="rounded bg-[var(--s2)] px-1 text-[11px] text-[var(--ink)]">claris_scheduled_entries</code>{" "}
            (localStorage).
          </li>
          <li>
            <B>Receipt and statement photos:</B> Vercel Blob server (Vercel's file
            store). They are uploaded via{" "}
            <code className="rounded bg-[var(--s2)] px-1 text-[11px] text-[var(--ink)]">/api/receipt-image</code>{" "}
            when scanning. Each image's ID is stored inside{" "}
            <code className="rounded bg-[var(--s2)] px-1 text-[11px] text-[var(--ink)]">claris_receipts_v1</code>.
            For an IRS audit, the photos can also be uploaded to Google Drive (see step 3
            below).
          </li>
          <li>
            <B>Full backups (backup JSON):</B> the user's Google Drive — folder{" "}
            <code className="rounded bg-[var(--s2)] px-1 text-[11px] text-[var(--ink)]">
              Copiloto_Auditoria_Recibos
            </code>
            . The file includes ALL the app's data: trips, expenses, ledger, accounts,
            configuration.
          </li>
          <li>
            <B>Sync between phones (private code):</B> Vercel Blob — encrypted file{" "}
            <code className="rounded bg-[var(--s2)] px-1 text-[11px] text-[var(--ink)]">
              claris-sync-&lt;hash&gt;.enc
            </code>
            . The server only sees the hash and ciphertext; it never sees the data in clear.
          </li>
          <li>
            <B>AUTOMATIC sync between the two phones (2026-11-26):</B> no code — when Copiloto
            opens, each phone downloads the other's data and publishes its own, merged per item (the
            newest version wins; deleted items travel as a tombstone and do NOT resurrect). It covers trips,
            expenses and MONEY (ledger + recurrings). Transport: Supabase — its own table{" "}
            <code className="rounded bg-[var(--s2)] px-1 text-[11px] text-[var(--ink)]">
              finance_sync_doc
            </code>{" "}
            in the CRM project, with Miguel's session and RLS per owner (no service key);
            routes{" "}
            <code className="rounded bg-[var(--s2)] px-1 text-[11px] text-[var(--ink)]">
              /api/data/publish
            </code>{" "}
            and{" "}
            <code className="rounded bg-[var(--s2)] px-1 text-[11px] text-[var(--ink)]">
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
            <code className="rounded bg-[var(--s2)] px-1 text-[11px] text-[var(--ink)]">bank-snapshot.json</code>.
            It refreshes automatically every 5 minutes in the app.
          </li>
          <li>
            <B>Bank feed down — the accounts list never gets stuck (Miguel, 2026-11-28):</B> the
            snapshot route{" "}
            <code className="rounded bg-[var(--s2)] px-1 text-[11px] text-[var(--ink)]">/api/bank/snapshot</code>{" "}
            never answers an empty 500 again: if every source fails (Blob suspended, Supabase quota
            used up, Plaid down), it answers a valid empty snapshot flagged{" "}
            <code className="rounded bg-[var(--s2)] px-1 text-[11px] text-[var(--ink)]">feedDown</code>.
            The phone keeps the <B>last good snapshot</B> it received (
            <code className="rounded bg-[var(--s2)] px-1 text-[11px] text-[var(--ink)]">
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
            <B>Bank snapshot — only what&apos;s new downloads (Miguel, 2026-12-01):</B> refreshing
            the bank data no longer downloads the full register (~2 MB, 5,000+ transactions) when
            nothing changed. The phone sends the version of the snapshot it already has — the
            register + balances timestamps of its saved copy — and if the bank data is still that
            same version, the route answers a tiny “no change” reply (a few hundred bytes) and
            the app repaints its saved copy: same accounts, same movements, same balances. If
            anything changed, the full snapshot downloads exactly as before. If a source cannot
            verify the version (direct Plaid / legacy feed), the full snapshot is served —
            saving data never breaks the data. The automatic 5-minute refresh in the account
            registers is now this same cheap check.
          </li>
          <li>
            <B>Bank snapshot — the “no change” reply now also runs on the legacy feed
            (fix, 2026-12-01):</B> Vera&apos;s post-deploy inspection found the saving was
            not active end to end. The Blob store that serves the fresh snapshot
            (copiloto-scan-inbox) is suspended by Vercel for account usage limits —
            writes fail (the VM publish has received HTTP 502 since 2026-11-18) and
            reads fall through — and the old Supabase is egress-blocked until
            2026-12-06, so every request landed on the legacy feed, which ignored
            the version check completely. The legacy path now computes the snapshot
            version from the content itself (accounts + transactions + total
            balance): the full reply carries that version, and when the phone
            repeats the same version the route answers the same tiny “no change”
            reply instead of the full body. When the Blob store is restored, its
            timestamp versions take over again automatically.
          </li>
          <li>
            <B>Google Drive tokens:</B> Vercel Blob —{" "}
            <code className="rounded bg-[var(--s2)] px-1 text-[11px] text-[var(--ink)]">gdrive-tokens.json</code>
            . Only the server reads them; the phone only sees whether it is connected or not.
          </li>
        </ul>

        <P>
          <B>Procedure to switch phones (step by step):</B>
        </P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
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
            <code className="rounded bg-[var(--s2)] px-1 text-[11px] text-[var(--ink)]">
              Copiloto_Auditoria_Recibos
            </code>{" "}
            with name{" "}
            <code className="rounded bg-[var(--s2)] px-1 text-[11px] text-[var(--ink)]">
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
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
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
            <code className="rounded bg-[var(--s2)] px-1 text-[11px] text-[var(--ink)]">
              Copiloto_Auditoria_Recibos
            </code>{" "}
            — a name designed to immediately identify that it is audit documentation.
          </li>
        </ul>

        <P>
          <B>New API routes (implemented 2026-11-13):</B>
        </P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
          <li>
            <code className="rounded bg-[var(--s2)] px-1 text-[11px] text-[var(--ink)]">GET /api/gdrive/status</code>{" "}
            → whether Drive is connected.
          </li>
          <li>
            <code className="rounded bg-[var(--s2)] px-1 text-[11px] text-[var(--ink)]">GET /api/gdrive/auth</code>{" "}
            → starts the Google OAuth2 flow.
          </li>
          <li>
            <code className="rounded bg-[var(--s2)] px-1 text-[11px] text-[var(--ink)]">GET /api/gdrive/callback</code>{" "}
            → Google redirects here after authorizing; saves tokens in Vercel Blob.
          </li>
          <li>
            <code className="rounded bg-[var(--s2)] px-1 text-[11px] text-[var(--ink)]">POST /api/gdrive/upload</code>{" "}
            → uploads a file to the Drive folder.
          </li>
          <li>
            <code className="rounded bg-[var(--s2)] px-1 text-[11px] text-[var(--ink)]">GET /api/gdrive/restore</code>{" "}
            → lists or downloads Drive backups.
          </li>
          <li>
            <code className="rounded bg-[var(--s2)] px-1 text-[11px] text-[var(--ink)]">DELETE /api/gdrive/disconnect</code>{" "}
            → deletes the tokens (disconnects Drive).
          </li>
          <li>
            <code className="rounded bg-[var(--s2)] px-1 text-[11px] text-[var(--ink)]">
              GET/POST/DELETE /api/sync
            </code>{" "}
            → sync between phones. <B>Fixed 2026-11-13</B>: it previously used Supabase (quota
            exhausted); now it uses Vercel Blob.
          </li>
        </ul>

        <P>
          <B>Environment variables required in Vercel (for Google Drive):</B>
        </P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
          <li>
            <code className="rounded bg-[var(--s2)] px-1 text-[11px] text-[var(--ink)]">GOOGLE_CLIENT_ID</code>{" "}
            — from Google Cloud Console, OAuth2 project.
          </li>
          <li>
            <code className="rounded bg-[var(--s2)] px-1 text-[11px] text-[var(--ink)]">GOOGLE_CLIENT_SECRET</code>{" "}
            — same project.
          </li>
          <li>
            <code className="rounded bg-[var(--s2)] px-1 text-[11px] text-[var(--ink)]">GOOGLE_REDIRECT_URI</code>{" "}
            = https://claris-lime.vercel.app/api/gdrive/callback
          </li>
          <li>
            <code className="rounded bg-[var(--s2)] px-1 text-[11px] text-[var(--ink)]">BLOB_READ_WRITE_TOKEN</code>{" "}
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
        <ul className="list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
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
        <ul className="list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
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
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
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
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
          <li><B>Calls and email:</B> the current version already allows opening the phone dialer through tel: and email through mailto: from the client record. Do not confuse these actions with a phone switchboard or an integrated email system.</li>
          <li><B>SMS / text messages:</B> must be contemplated as a CRM communication channel for conversations and follow-up with clients. There is no provider, sending number, credentials, API or verified send/receive flow in the project as of 2026-11-25. Do not claim SMS is connected.</li>
          <li><B>WhatsApp Business:</B> must be contemplated as a business messaging integration, separate from personal WhatsApp. The Meta account/Business Portfolio, business number, verification, official provider/API, templates when applicable, client consent, reply reception and conversation recording in the history must be researched and defined. There is no confirmed provider, account, number, credentials or connection yet.</li>
          <li><B>Unified history:</B> design objective: that registered calls, emails, SMS and WhatsApp messages that get integrated stay associated with the contact/client and their activity, with date, channel, direction (inbound/outbound) and result. This is a product specification pending implementation, not a current capability.</li>
          <li><B>Automations:</B> plan reminders and follow-up tasks related to contact dates, appointments, pending documents and overdue tasks. Define rules, times, time zone, preferences and consent before activating automatic sends.</li>
          <li><B>Notifications:</B> a first local version documented below already exists: manual test on this device and notice of overdue/today follow-ups when the CRM is opened. This does NOT yet equal automatic appointment reminders or scheduled remote push with the app closed.</li>
          <li><B>SMS transport:</B> D-2 fixes the Samsung S26 Ultra → Muse/Amani phone bridge. No third-party SMS gateway or alternate provider is permitted.</li>
        </ul>

        <P><B>Map of locations, projects and reference links:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
          <li><B>Existing application:</B> <a className="text-[var(--cobalto)] underline" href="https://claris-lime.vercel.app/" target="_blank" rel="noreferrer">https://claris-lime.vercel.app/</a> — Claris URL previously shared by the owner. Do not assume this domain automatically receives every deployment of the Vercel project called claris.</li>
          <li><B>GitHub — repository:</B> <a className="text-[var(--cobalto)] underline" href="https://github.com/transittaxmc-create/claris" target="_blank" rel="noreferrer">https://github.com/transittaxmc-create/claris</a> — owner/organization <B>transittaxmc-create</B>, repository <B>claris</B>, observed production branch <B>main</B>.</li>
          <li><B>CRM UI:</B> <a className="text-[var(--cobalto)] underline" href="https://github.com/transittaxmc-create/claris/blob/main/components/copiloto/crm-screen.tsx" target="_blank" rel="noreferrer">components/copiloto/crm-screen.tsx</a>.</li>
          <li><B>This manual / continuity:</B> <a className="text-[var(--cobalto)] underline" href="https://github.com/transittaxmc-create/claris/blob/main/components/copiloto/how-it-works-screen.tsx" target="_blank" rel="noreferrer">components/copiloto/how-it-works-screen.tsx</a>.</li>
          <li><B>Container component:</B> <B>CopilotoApp</B> inside the Next.js 16 application. The CRM entry must follow the already agreed navigation <B>More → Client management → CRM</B>.</li>
          <li><B>Vercel — project deployed in this session:</B> <a className="text-[var(--cobalto)] underline" href="https://vercel.com/island-city/claris" target="_blank" rel="noreferrer">https://vercel.com/island-city/claris</a> — name <B>claris</B>, ID <B>prj_EaOp8GqqgF0i4BBEp3CJSY8phcKW</B>, connected to the GitHub repository above.</li>
          <li><B>Last registered production deployment:</B> <a className="text-[var(--cobalto)] underline" href="https://claris-lime.vercel.app/" target="_blank" rel="noreferrer">https://claris-lime.vercel.app/</a> — alias of the Vercel project <B>claris</B>; deployment <B>dpl_DyeTiM8ricAkko4eREZSVJPG51nT</B>, status READY; commit <B>21a0a86230ffca0b9675194c36ab2f86c80d28c6</B>. Preview: <a className="text-[var(--cobalto)] underline" href="https://claris-9g25myvvb-island-city.vercel.app" target="_blank" rel="noreferrer">claris-9g25myvvb-island-city.vercel.app</a>.</li>
          <li><B>Other Vercel project:</B> <B>claris-lime</B> is a separate project in Vercel connected to the same repository. It must not be said that the last deployment updated claris-lime; verify the project and its last deployment before publishing there or changing domains.</li>
          <li><B>CRM-exclusive Supabase:</B> Project ID <B>mimgwleghecseoymgdug</B>; project URL <a className="text-[var(--cobalto)] underline" href="https://mimgwleghecseoymgdug.supabase.co" target="_blank" rel="noreferrer">https://mimgwleghecseoymgdug.supabase.co</a>. Direct dashboard access: <a className="text-[var(--cobalto)] underline" href="https://supabase.com/dashboard/project/mimgwleghecseoymgdug" target="_blank" rel="noreferrer">open CRM project</a>. This is the CRM-only Supabase project used by the production CRM CLOUD connection described in section 19.</li>
          <li><B>Finance Supabase (do NOT use for CRM):</B> Project ID <B>zrcnpmipdhpjdjkfrrgt</B>. It belongs to Claris / Island City Transit and must remain isolated.</li>
        </ul>

        <P><B>Personal operating model — single owner and human approval:</B></P>
        <P>
          This CRM is designed mainly for Miguel as the individual operator of his client
          portfolio, not for a large company with hundreds of employees. The first version must
          prioritize simplicity, speed on the phone, low operating cost, privacy and direct
          control. Prepare roles and permissions to grow later, but do not introduce unnecessary
          enterprise complexity into the initial experience.
        </P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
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
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
          <li>Create a professional digital card for Miguel/the business with name, brand/logo, services, phone, email, website and contact buttons. It must look good on mobile and be shareable by SMS, WhatsApp or email.</li>
          <li>Generate a secure public link and a QR that opens that card. Offer actions to share the link/QR and for the client to save the contact as a vCard (.vcf).</li>
          <li>Allow scanning another person's QR or card to start creating a contact, show the detected data and ask for confirmation before saving it. Avoid duplicates and do not import data silently.</li>
          <li>Define which card data is public and allow updating it without changing the QR/link. Do not expose private notes or CRM data on the public card.</li>
        </ul>

        <P><B>Orders, services, payments and routes — connected flow to review:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
          <li>The owner indicated there is another work/project started, still incomplete, related to receiving requests/orders, payments and route calculation. Before creating a second function, locate and audit that existing work in the repository and in the history.</li>
          <li>Target flow: client sends request/order → CRM creates a pending record → receipt confirmation to the client (if the channel is authorized) → notice to Miguel → Miguel reviews and calls/prepares a quote → calculates route/price per the existing rules → sends proposal → records acceptance/payment → updates the job status → follow-up and closing.</li>
          <li>The initial confirmation must say the request was received, not that the service is confirmed or paid. Separate states: received, in review, quoted, awaiting approval, approved, payment pending, paid, scheduled, in progress, completed and cancelled, adjusted to the existing project.</li>
          <li>Integrate payments only after identifying the provider and the module already started. Do not store full card numbers or sensitive payment data in CRM tables; use the provider's checkout/tokenization. Do not touch Claris's personal finance functions.</li>
          <li>Route, distance, time and price calculation must reuse the existing project if applicable. Do not invent fares or duplicate a route engine without first auditing the existing files and rules.</li>
        </ul>

        <P><B>Notification architecture — product definition:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
          <li><B>Push to the owner:</B> web push from the server through device subscription, explicit permission, service worker and keys/credentials stored only on the server. Each notification must include event type, related record, date and internal link. Save several subscriptions if Miguel uses more than one device.</li>
          <li><B>iPhone:</B> to receive Web Push from this web application on iOS/iPadOS, the user must add the web app to the home screen and accept notifications; Apple documents Web Push for web apps added to the Home Screen since iOS 16.4. Test on the real iPhone. Do not promise delivery if the user does not install/authorize or the system blocks notices.</li>
          <li><B>Scheduling:</B> appointments and follow-ups require server-side scheduled jobs and the correct time zone; do not depend on the page being open or on browser timers. Avoid duplicate notices with idempotent keys and allow snoozing/completing.</li>
          <li><B>Independent channels:</B> push is for the owner/app; SMS, WhatsApp and email are external channels for the client. A failure of one channel must not delete the event or prevent it from appearing in the CRM inbox.</li>
          <li><B>Audit:</B> record event created, recipient, channel, verified consent, approved message, provider, send ID, status/delivery/failure and opt-out. Protect personal data and do not store tokens in the frontend.</li>
        </ul>

        <P><B>Practical US messaging rules — validate before activating campaigns:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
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
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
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
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
          <li>Application: Next.js 16, React and main component <B>CopilotoApp</B>, in the repository <B>transittaxmc-create/claris</B>.</li>
          <li><B>Supabase client stack:</B> <B>@supabase/supabase-js</B> and <B>@supabase/ssr</B> are installed and locked. The CRM uses browser/server Supabase clients and <B>proxy.ts</B> to refresh the CRM session; do not reinstall or duplicate them.</li>
          <li><B>CRM cloud variables:</B> Vercel uses <B>NEXT_PUBLIC_CRM_SUPABASE_URL</B> and <B>NEXT_PUBLIC_CRM_SUPABASE_PUBLISHABLE_KEY</B> for the CRM-only project <B>mimgwleghecseoymgdug</B>. No CRM service-role key is used in the browser or by the CRM state route. Never copy the finance project credentials or expose secret keys to the browser.</li>
          <li><B>CRM Supabase access:</B> verified for Phase 1. The production app connects only to the CRM project <B>mimgwleghecseoymgdug</B>; the finance project remains separate and untouched.</li>
        </ul>

        <P><B>Decision state — confirmed, proposed and pending:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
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
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
          <li><B>components/copiloto/crm-screen.tsx</B> implements client create, edit and delete; search by name, company, phone and email; filters and counters.</li>
          <li>Current fields: name, company, phone, email, status, source, notes/interaction history, next contact date and creation date.</li>
          <li>Current statuses: Lead, Active, Follow-up and Inactive. Sources: Referral, Website, Social media, Returning client, Walk-in and Other.</li>
          <li>Available actions: call by phone, send email, open detail, edit and delete client.</li>
          <li><B>Local cache:</B> clients still use <B>claris_crm_clients_v1</B> in localStorage as the on-device cache. The cloud connection never deletes localStorage.</li>
          <li><B>CRM CLOUD:</B> with an active session, clients sync with the CRM-only Supabase project. Local-only clients upload with the same ids; when the same id exists in both places, the cloud version controls. Without a session, the CRM remains fully local.</li>
        </ul>

        <P><B>Supabase — mandatory separation:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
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
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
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
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
          <li><B>Action performed by Miguel:</B> he activated the <B>Enable Testing</B> control and ran <B>Local Test</B> from the CRM notifications screen.</li>
          <li><B>Reported result:</B> the notification appeared and was received on the physical iPhone. Result: <B>LOCAL TEST = PASS (confirmed by the owner)</B>.</li>
          <li><B>Scope:</B> local device test; it is not evidence of remote delivery or automatic triggers by appointments. Do not record as an approved remote test.</li>
          <li><B>Next validation:</B> run and confirm <B>Remote Push Test</B> separately; then test a real appointment event with the app closed and verify time, recipient, link to the record and absence of duplicates.</li>
        </ul>

        <P><B>Message workflow — requirements confirmed by the owner:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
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
          <li><B>Current channel decision:</B> SMS uses Samsung/Muse under D-2; WhatsApp Business remains on ZapClaw coexistence. No provider substitution or number migration is authorized.</li>
          <li><B>Channel separation:</B> push is the private notice for Miguel; SMS/WhatsApp are external conversations with the client. Push does not send a reply to the client. The reply only goes out after explicit approval.</li>
        </ul>

        <P><B>Next steps, in this order:</B></P>
        <ol className="mb-3 list-decimal space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
          <li>Publish the push code and this manual together; check that Vercel finishes the production build in READY state.</li>
          <li><B>LOCAL TEST completed on 2026-11-25:</B> Enable Testing → Local Test; Miguel confirmed he received the notification on his iPhone. Do not repeat this test as pending.</li>
          <li><B>Pending:</B> confirm the Remote Push Test on the physical iPhone and record the result separately.</li>
          <li>If the remote test fails, review HTTP response, runtime logs, subscription, permission and VAPID keys without exposing secrets; do not mark push as finished until visual confirmation is received on the iPhone.</li>
          <li>Afterwards, create the events/appointments model, configurable reminders (for example 30 minutes before), server queue and scheduling with time zone, deduplication and idempotency; connect the push click to the related record.</li>
          <li>Choose and configure an SMS provider and official WhatsApp Business; implement inbound webhooks and outbound with consent, STOP/HELP, template rules and state records.</li>
          <li>Build the unified persistent inbox, editable drafts, approval before sending, detailed pickup confirmation, call option, “I am driving” mode, counter and pending reminders.</li>
        </ol>
        <P><B>Finance module protection — critical rule for all agents:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
          <li>The CRM must not modify screens, logic, tables, credentials, environment variables or data of the finance module.</li>
          <li>Do not touch Plaid, balances, bank transactions, projections, ledger, expenses, income, bank sync or reconciliation rules to develop the CRM.</li>
          <li>Do not change the schema or credentials of <B>zrcnpmipdhpjdjkfrrgt</B> as part of CRM work. Use exclusively the authorized CRM project.</li>
          <li>Do not run reset, truncate, mass deletes, general migrations or shared configuration changes without explicit authorization and a verified backup.</li>
          <li>Prefer small, isolated changes in CRM files. Review the diff to confirm that finance modules or unrelated navigation were not modified.</li>
        </ul>

        <P><B>Next steps, in this order:</B></P>
        <ol className="mb-3 list-decimal space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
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


      <Section title="10. SMS CHANNEL DECISION — SUPERSEDED PROVIDER HISTORY (2026-12-01)">
        <P>
          <B>Objective confirmed by Miguel:</B> first connect SMS with Twilio to CRM Copiloto V7;
          afterwards evaluate and integrate WhatsApp Business. The CRM is for a small, personal operation,
          so the first version must be simple, secure and easy to operate from the iPhone.
        </P>
        <P><B>Real state at the close of this session:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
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
        <ol className="mb-3 list-decimal space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
          <li>From Safari on the iPhone, enter the Twilio Console and locate <B>Messaging → Try out SMS</B> (the label may vary by console).</li>
          <li>Run a controlled test from Twilio's test tool to his own phone, following the verification restrictions Twilio shows. Do not consider this a CRM integration yet.</li>
          <li>Once the Twilio test works, implement in the Copiloto V7 backend sending and receiving through secure endpoints/webhooks; persist conversations, messages and provider states.</li>
          <li>Configure a business number and check US commercial messaging registration requirements, including A2P 10DLC if a local 10-digit number is used for traffic subject to that requirement.</li>
          <li>Test outbound SMS, inbound SMS, delivery/error states, association with the correct client, consent, STOP/HELP and duplicate prevention. Do not send real campaigns before verifying compliance and consent.</li>
          <li>Create a persistent message inbox in the CRM. Push notifications are private notices for Miguel; SMS/WhatsApp are external channels with clients. Closing a banner must not delete or resolve a message.</li>
          <li>Drafts generated by the CRM always require Miguel's review and explicit approval before sending. Do not confirm a reservation if essential data is missing.</li>
        </ol>
        <P><B>WhatsApp — decision and safety limit:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
          <li>Miguel currently uses WhatsApp Business App on his iPhone and wants to keep that number and its normal use. <B>Do not migrate, disconnect or register that number in the API</B> without first explaining the consequences and receiving express authorization.</li>
          <li>For a first future test, evaluate the Twilio WhatsApp Sandbox with a test number. Research coexistence between WhatsApp Business App and WhatsApp Business Platform before proposing a migration of the real number.</li>
          <li>WhatsApp is addressed after SMS is integrated and tested. Respect consent, approved templates and platform rules.</li>
        </ul>
        <P><B>Test state and exact next continuation point:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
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
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
          <li>Canonical repository: <B>transittaxmc-create/claris</B>; production branch: <B>main</B>; Vercel project: <B>claris</B> (Next.js), ID <B>prj_EaOp8GqqgF0i4BBEp3CJSY8phcKW</B>.</li>
          <li>Historical provider documentation is superseded by the binding D-2 phone-dispatch decision dated 2026-12-01.</li>
          <li>Corresponding production deployment: <B>dpl_E5knNR2e6rgLmkNSMPtktcb8PpfW</B>, commit <B>e29fca99</B>, status <B>READY</B>; production alias includes <B>https://claris-lime.vercel.app</B>.</li>
          <li>The audit confirmed that the CRM and push files exist in <B>main</B>: <B>components/copiloto/crm-screen.tsx</B>, <B>components/copiloto/crm-notifications.tsx</B>, <B>lib/crm-push.ts</B> and the routes <B>/api/crm/push/config</B>, <B>/subscribe</B>, <B>/test</B> and <B>/send</B>.</li>
          <li>This section's update is documentation only; it does not change CRM logic, finance, Supabase or credentials. The commit/deployment resulting from this update must be verified and added to this record.</li>
        </ul>
        <P><B>Push — configuration and test inventory:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
          <li>The Vercel variable-name inspection found <B>CRM_PUSH_VAPID_PUBLIC_KEY</B>, <B>CRM_PUSH_VAPID_PRIVATE_KEY</B>, <B>CRM_PUSH_STORE_SECRET</B>, <B>CRM_PUSH_SEND_SECRET</B> and <B>CRM_PUSH_SUBJECT</B>, targeted at Production, Preview and Development. The secret values were neither read nor copied.</li>
          <li><B>LOCAL TEST = PASS</B>, confirmed by Miguel on the physical iPhone on 2026-11-25.</li>
          <li><B>REMOTE PUSH TEST = PENDING</B>: Miguel still has to confirm that the server-sent notice physically appeared on the iPhone. The existence of the route and the variables does not prove delivery.</li>
          <li>Automatic appointment reminders, scheduled events, cron/queue and test with the app closed = <B>PENDING</B>.</li>
        </ul>
        <P><B>CRM, persistence and Supabase:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
          <li>The current CRM uses <B>claris_crm_clients_v1</B> in the device's localStorage. The audit found no evidence of enabled CRM cloud persistence; do not assume sync between phones.</li>
          <li>The expected CRM Supabase project is <B>mimgwleghecseoymgdug</B>; the finance Supabase is <B>zrcnpmipdhpjdjkfrrgt</B> and reusing it for the CRM is forbidden.</li>
          <li>The direct access query to the CRM project returned a lack of permissions during this audit. Status: <B>access and target project not yet verified</B>; do not run migrations or SQL until authorization is recovered and the project ref is checked.</li>
          <li>Environment variables with SUPABASE_* names were found in Vercel, but their values were not inspected. Therefore, <B>which project they point to is not verified</B>. Before using them, confirm the target without showing secrets and avoid any accidental connection to the finance project.</li>
        </ul>
        <P><B>Historical SMS provider notes — superseded:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li>No third-party SMS gateway is authorized or required. SMS belongs exclusively to the Samsung S26 Ultra → Muse/Amani lane.</li>
          <li>Do not use, request, rotate or configure credentials for any third-party SMS gateway as part of Copiloto.</li>
          <li>SMS phone ingress, continuous dispatch watcher and phone-side result callbacks remain pending implementation and owner-device tests. WhatsApp remains on ZapClaw coexistence; do not migrate or disconnect the existing number.</li>
        </ul>
        <P><B>Continuation order for the next chat:</B></P>
        <ol className="mb-3 list-decimal space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
          <li>First read sections 8, 10 and 11 of this manual and verify the last <B>main</B> commit and the last real Vercel deployment; do not assume the previous SHA is still the latest after this update.</li>
          <li>Complete the <B>Remote Push Test</B> from the iPhone and record PASS/FAIL based on physical evidence; if it fails, review endpoint, permission, subscription, VAPID and logs without revealing secrets.</li>
          <li>Do not direct Miguel to third-party SMS provider consoles or request provider credentials. Prepare synthetic tests for the Samsung/Muse bridge.</li>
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
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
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
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
          <li>The trip GPS flow that already exists in Copiloto is independent and must not be duplicated or modified by this requirement.</li>
          <li>Inside each CRM reservation, show the pickup and drop-off addresses that belong to that order.</li>
          <li>The original address saved in the order is shown unchanged by default. It is only edited manually if a change or correction appears; editing is never forced and it never changes automatically. If there are no changes, it stays intact. The navigation button always uses the current address saved in the order.</li>
          <li>Add a small navigation button in the corner or beside each address. The pickup button opens the browser/GPS with the pickup address already loaded; the drop-off button opens the browser/GPS with the destination address already loaded.</li>
          <li>The action must avoid copying, rewriting or manually typing the address in the maps app. It does not replace or alter the address saved in the order.</li>
          <li>Allow opening Apple Maps or Google Maps through device-compatible navigation links. If both options are offered, the choice must be clear and fast.</li>
          <li>Navigation starts only when the user taps the button; never start GPS or navigation automatically when opening a reservation.</li>
        </ul>
        <P><B>B. Normal pickup versus airport pickup:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
          <li>For a normal address pickup, keep the usual pickup and drop-off flow; do not ask for a flight number or airport fields.</li>
          <li>When the pickup type is airport, the reservation must request and save the necessary flight information, including airline, flight number, date and airport, plus the scheduled time when available.</li>
          <li>Include in the same order a <B>Track Flight</B> action to look up the flight and show its status, for example: on time, delayed, in flight, landed or cancelled.</li>
          <li>Automatic tracking or periodic updates require selecting and integrating a flight data provider. Until an integration with a valid, recent response exists, do not present statuses as confirmed or promise automatic updates.</li>
          <li>The flight record must stay associated with the corresponding reservation. Consider changes of time, local date, terminal and gate when the provider has that data.</li>
        </ul>
        <P><B>C. Implementation limits and rules:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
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
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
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


      {lang === "es" ? (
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
      ) : (
      <Section title="29. COPILOTO V7 — TRIP DETAIL HANDOUT IMPLEMENTATION (2026-11-30)">
        <P>
          <B>Source of authority:</B> the original three-page PDF
          <B>Instrucciones_x5f_Copiloto_x5f_V7.pdf</B> and its annotated screenshots. Keep the existing colors,
          typography, structure and flows; this work is an incremental correction,
          not a redesign.
        </P>
        <P><B>Verified status — branch feat/copiloto-v7-trip-detail-handout / PR #91 Draft:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li>Consolidated specification: docs/copiloto-v7-master/TRIP-DETAIL-SPEC-2026-11-30.md.</li>
          <li>First UI pass in components/copiloto/crm/reservas.tsx: Call action next to the passenger when a phone exists; FULL ROUTE as a wide button; Tolls and Change are hidden at zero; vehicle identification with make/model/year and plate.</li>
          <li>The migration copiloto_v7_trip_detail_fields_20261130 was applied to the CRM-only Supabase mimgwleghecseoymgdug with express authorization. 24 columns were added; the reservation count stayed at 2 before/after; RLS stayed enabled and the four own policies kept their expressions/roles. No grants, ownership or policies were changed. Six new constraints remain NOT VALID.</li>
          <li>app/api/crm/state/route.ts now does a single full upsert of reservations: if it fails, it returns an error and does not confirm IDs as written; it no longer degrades by removing columns.</li>
          <li>lib/crm/crm-cloud.ts and components/copiloto/crm/types.ts include the tip, luggage, coordinates, flight status and landing/arrival timestamp fields.</li>
          <li>GitHub Actions #499 finished successfully: 4/4 push tests and 3/3 new Trip Detail tests; scoped typecheck of the modified CRM files passed; Next.js build without Production credentials passed. Evidence: https://github.com/transittaxmc-create/claris/actions/runs/46372538072.</li>
          <li>The whole-repository TypeScript audit records 64 errors outside the Trip Detail scope. None appears in the four files of the scoped typecheck. The application carries a global type debt; do not present the full repository as type-clean.</li>
          <li>PR #91 remains open as Draft. No merge or Production deployment has been made. PR #90 and its audit branch remain untouched.</li>
        </ul>
        <P><B>Persistence: demonstrated scope and pending limit</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li>The synthetic tests verify model → columns mapping, columns → model reconstruction, and that old reservations receive no invented data.</li>
          <li>No real POST/GET of /api/crm/state with a synthetic user/reservation has been run yet, nor a reopening from another session/device. No test reservation was written to the live CRM.</li>
          <li>An attempt was made to create an isolated development branch in Supabase, but the provider required cost confirmation. Getting the price needs the Supabase organization ID; creating the branch requires explicit cost approval. The branch was not created and no test writes were made in Production.</li>
        </ul>
        <P><B>Functional audit — do not mark as completed:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[#F1F5FB]/75 [overflow-wrap:anywhere]">
          <li>Current flight tracking is a manual ADS-B position lookup; it does not reliably confirm Landed/Delayed/Cancelled. Do not invent the event or its time.</li>
          <li>The existing stages enroute → arrived → onboard and the charge exist, but neither a server-side barrier of valid GPS within 100 m nor the automatic destination change has been implemented/verified.</li>
          <li>waitMinutes is an editable duration; there is no verified durable timer anchored to flightLandedAt/arrivedAt.</li>
          <li>The receipt choice appears in PaySheet after the charge; an always-visible panel in ReservationDetail with Create receipt / Print / Resend and channel proof is missing. The inspected flow has no WhatsApp resend.</li>
          <li>Photos exist with a private bucket, signed URLs and local cache, but an upload failure can leave the file only on the device. Verifying Add Photo / Add Note per the handout and cross-device recovery is still missing.</li>
          <li>Still missing: mobile visual review against the PDF, final address/date/time format, visible tip and luggage, quick message, real-route-based ETA and final Edit/Delete separation with confirmation.</li>
        </ul>
        <P>
          <B>Security and limits:</B> synthetic data only; no real messages or real payments.
          Do not change RLS, grants, secrets or permissions; do not run new migrations without review
          and authorization; no merge or Production deployment. Validate GPS accuracy/age
          on the server, idempotent transitions, absolute timestamps and stop location capture
          on complete/cancel.
        </P>
      </Section>
      )}


      <Section title="14. COMMUNICATIONS & COPILOT PLAN — EMAIL, SMS, MESSAGING AND NOTICES (2026-11-25/26)">
        <P>
          <B>Objective:</B> complete in CRM Copiloto V7 a communications inbox for the personal
          transportation business, connected to the client profile and their reservations. This section
          records the scope and the real state; it does not mean the channels are connected or that
          the flows are implemented.
        </P>
        <P><B>A. Central human-control rule:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
          <li>Incoming client messages must be viewable in a CRM inbox, with history per client and conversation, channel, date and status.</li>
          <li>Copilot can summarize the message, check the permitted context of the client/reservation and prepare a suggested reply.</li>
          <li><B>Copilot never sends on its own:</B> every draft must stay visible for review and is only sent after the owner's express approval.</li>
          <li>The user can reply immediately or prepare a message for a future date/time; scheduled messages must show status, local time, time zone, a cancel option and a result record.</li>
          <li>Incoming messages are untrusted external content. They must never be able to change internal instructions, access secrets or order Copilot to execute actions without authorization.</li>
        </ul>
        <P><B>B. Email:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
          <li>Desired scope: receive and show emails, associate them with the client when possible, read the thread, prepare a draft with Copilot, reply after approval and schedule sends.</li>
          <li>A Gmail connection that may be available inside ChatGPT is not an integration inside the CRM application. The CRM needs its own OAuth authorization and secure token storage, or an email provider configured for the application.</li>
          <li>Evaluate the Gmail API for a two-way inbox linked to the owner's account. SendGrid can serve for transactional/outbound mail, but by itself it does not replace a full Gmail inbox for incoming mail and replies.</li>
          <li>Record deliveries, bounces and errors; respect preferences, unsubscribes and the rules applicable to promotional messages.</li>
        </ul>
        <P><B>C. SMS and messaging:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
          <li>The agreed route for CRM SMS is Twilio. It requires a suitable sender/number, secure credentials in Vercel, inbound/outbound endpoints, an incoming-message webhook, signature validation, status callbacks and history persistence.</li>
          <li>The inbox must allow reading incoming SMS, replying with a Copilot draft subject to approval and scheduling outbound messages.</li>
          <li>For US SMS traffic from local numbers, review and complete A2P 10DLC or the verification that corresponds to the sender type before production. Configure consent, permitted hours, STOP/HELP and recipient suppression; separate transactional messages from promotional campaigns.</li>
          <li>Scheduling: decide whether to use the provider's native scheduling when applicable or an own queue/cron for times, retries, cancellation and traceability. Do not depend on the iPhone or the browser staying open.</li>
          <li><B>Device limit:</B> the CRM cannot freely read a phone's native SMS inbox from a web app. Inbound SMS must be explicitly forwarded by the authorized Samsung/Muse integration; do not promise access to unrelated personal messages.</li>
        </ul>
        <P><B>D. WhatsApp Business:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
          <li>WhatsApp stays a separate channel, with API/webhooks and customer-care window rules and approved templates.</li>
          <li>The owner wants to keep the existing WhatsApp Business number. Maintain ZapClaw coexistence; do not migrate, disconnect or re-register the number.</li>
          <li>First complete and test SMS; afterwards evaluate the Sandbox and the compatibility/coexistence of the real number.</li>
        </ul>
        <P><B>E. Copilot and internal notifications:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
          <li>Copilot must help prioritize messages, summarize conversations, draft replies, identify reservation requests, propose follow-ups and prepare reminders.</li>
          <li>Private notifications for the owner: new reservation, change/cancellation, incoming message, pending reply, overdue follow-up, flight with a relevant change and delivery error.</li>
          <li>Internal push notifications are not the same as SMS/email/WhatsApp sent to clients. Closing a notice must not delete or resolve the original message or task.</li>
          <li>Scheduling must run on a server/queue with an explicit time zone, idempotency, retries and a result record; it must not depend on local effects when opening the CRM.</li>
        </ul>
        <P><B>F. Verified state at 2026-11-25/26:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
          <li><B>Current CRM:</B> components/copiloto/crm-screen.tsx contains Clients and Reservations tabs. Clients and reservations keep their cache in localStorage and, with an active session, sync with the CRM's exclusive Supabase. There is still no conversation inbox.</li>
          <li><B>Push:</B> push components/routes exist. The local iPhone test was confirmed by the owner. The physical remote test, automatic scheduled reminders and tests with the app closed are still pending.</li>
          <li><B>SMS:</B> the Samsung/Muse phone bridge is the only approved path; inbound/outbound end-to-end tests remain pending.</li>
          <li><B>Provider credentials:</B> no third-party SMS gateway credentials may be requested, stored or configured for Copiloto.</li>
          <li><B>Email:</B> no email connection inside the CRM has been verified. A ChatGPT Gmail connector, if available, does not prove the application has Gmail access.</li>
          <li><B>WhatsApp:</B> API pending; migrating the current WhatsApp Business App number has not been authorized.</li>
          <li><B>Copilot:</B> no two-way inbox or draft generation connected to real conversations is confirmed. Keep human approval mandatory.</li>
        </ul>
        <P><B>G. Recommended execution order:</B></P>
        <ol className="mb-3 list-decimal space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
          <li>Review the current CRM model and complete the reservation design: pickup/drop-off, editing only if there are changes, navigation under user action, normal or airport pickup and Track Flight with a provider subject to approval.</li>
          <li>Keep the secure cloud connection already created for clients and reservations before storing conversations or scheduled jobs; keep the local data and verify counts. Do not touch the finance Supabase zrcnpmipdhpjdjkfrrgt.</li>
          <li>Complete remote push and internal automatic triggers; verify physically on the iPhone.</li>
          <li>Complete the D-2 SMS phone lane: signed inbound phone ingress, continuous Muse watcher, durable local idempotency ledger, result callback retries and synthetic end-to-end tests.</li>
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
          (historical SMS provider notes superseded by D-2 phone dispatch).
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
          scheduled appointment reminders and the Samsung/Muse SMS bridge are still pending end-to-end tests.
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
        <ol className="mb-3 list-decimal space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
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
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
          <li>The CRM is connected to its own Supabase project, <B>mimgwleghecseoymgdug</B>, using <B>public.crm_clients</B> and <B>public.crm_reservations</B>. This is separate from the finance Supabase project <B>zrcnpmipdhpjdjkfrrgt</B>, which was not touched.</li>
          <li>The CRM screen includes a <B>CRM CLOUD</B> panel for account creation, sign-in, password recovery and sign-out. The owner creates his own account with his email and a password he chooses, confirms the email, and then signs in. The session belongs to the CRM only; it is not a login wall for the whole app.</li>
          <li>The server route <B>/api/crm/state</B> requires a verified session, forces the record owner from that session and returns cloud counts. Anonymous reads are denied by the CRM tables’ owner-only RLS. No CRM service-role key is used by this connection.</li>
          <li>On sign-in, records whose ids already exist in the cloud remain controlled by the cloud version. Local-only clients and reservations upload with the same ids, without creating duplicates. Clients sync when the CRM is opened with a session; reservations sync when the Reservations tab is opened with a session.</li>
          <li>Changes made while signed in continue to sync. <B>localStorage is never deleted</B>: it remains the on-device cache. Without a session, the CRM works locally exactly as before.</li>
        </ul>
        <P><B>Verification recorded for this deployment:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
          <li>A test Auth account was created and its email was confirmed; sign-in then succeeded. Invented test clients and a test reservation that existed only locally uploaded with the same ids, continuous changes also reached the cloud, and the state route and direct read-back agreed: 3 test clients and 1 test reservation.</li>
          <li>Reloading produced the same id sets with no duplicates. Anonymous reads of both CRM tables were denied. No calls were made to the finance Supabase project during the verification.</li>
          <li>After the production deployment, the app responded and <B>GET /api/crm/state</B> without a session returned <B>401</B>, confirming that the new route exists and its session gate is closed without sign-in.</li>
          <li>The deployment does not create the owner’s real account for him. His remaining step is to create/sign in to his own account from the CRM CLOUD panel on his phone and visually confirm his real clients and reservations there.</li>
        </ul>
        <P><B>Still not built — do not describe these as connected:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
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
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
          <li>Opening a reservation shows everything in that one view: pickup, drop-off, and for airport pickups the flight number and the scheduled arrival time (plus terminal/gate when present). The list card already shows passenger, date/time, flight and “pickup → drop-off” without opening it.</li>
          <li><B>GPS buttons:</B> each address in the open reservation carries <B>Apple Maps</B> and <B>Google Maps</B> buttons that open navigation with that address already loaded — one for going to pick up, one for going to drop off, no typing. (These buttons already existed; verified in this build.)</li>
          <li><B>Tappable flight number:</B> the flight number itself is now a button — tapping it runs the same live Track Flight (ADS-B) check as the “Track Flight — Live ADS-B” button and shows the live result in the same view. Before this build the flight number was plain text and only the separate button tracked the flight.</li>
        </ul>
        <P><B>Phase 2 — one account number per client + history:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
          <li>Every client record carries an <B>account number</B>: format <B>ICT-####</B> (ICT-0001, ICT-0002, …), sequential per owner, assigned once when the client is created and never changed or reused. Existing clients without a number receive the next ones in creation order when the CRM opens. <B>Updated 2026-11-26 — see “Account numbers — the ACT flow on accept” at the end of this section:</B> the fill-on-open described in this bullet no longer happens, and new numbers are <B>ACT-0-###</B>, assigned only when Miguel accepts the person. Numbers already assigned (ICT or ACT) are never rewritten.</li>
          <li><B>One account per client, never one per call or booking.</B> Creating a reservation or logging a message for an existing client links to that same record — matched by phone number — and adds to its history; it never creates a second file.</li>
          <li>The client file shows its <B>history</B>: all of the client&apos;s reservations (past and upcoming), how many times they have booked, and how many messages are on file.</li>
        </ul>
        <P><B>Phase 3 — client photos in the record and the reservation:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
          <li>Photos (the pickup or flight photo a client sends) attach to the client file and to the reservation. On the device they are stored downsized; with a CRM session they also upload to the <B>private</B> Storage bucket <B>crm-client-photos</B> in the CRM Supabase project, in the owner&apos;s own folder, and are viewed through short-lived signed links.</li>
          <li>Without a session — or before the migration below is applied — photos keep working on the device and are honestly marked <B>“Device only”</B>. Nothing breaks and no photo is silently lost.</li>
        </ul>
        <P><B>Phase 4 — message tray with approval queue (NOT an SMS sender):</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
          <li>The CRM has a <B>Messages</B> tab: incoming client messages (SMS / WhatsApp / other) are logged with the client&apos;s text and a proposed reply. A <B>pending counter</B> stays on the tab until every message is resolved — dismissing or minimizing a message never loses the pending item.</li>
          <li>Opening a message shows the client&apos;s text and the <B>editable draft</B>. <B>Approve &amp; Queue — NOT SENT</B> records Miguel&apos;s approval and saves the draft in the CRM cloud outbox. There is no working carrier send and no manual “Mark as sent” control. Discard closes it. A message from an existing client links to their account automatically by phone; a new sender creates their client record from inside the tray.</li>
          <li>When the message is a booking, <B>“Create reservation from this message”</B> opens the reservation form pre-filled and links the created reservation back to the message and to the client&apos;s history.</li>
          <li><B>Outbound status — corrected 2026-11-27:</B> the CRM only queues the approved draft; it does not send SMS. The continuous Amani/Muse phone watcher and authenticated phone result callback are not yet connected. The UI now says <B>Approve &amp; Queue — NOT SENT</B>, and <B>/api/crm/send/dispatch</B> returns <B>501 phone_dispatch_not_connected</B> instead of accepting an unverified “sent” status. A real sender and authenticated provider callbacks must be implemented before outbound messaging is enabled.</li>
        </ul>
        <P><B>Phase 5 — reservations today + reminders for Miguel only:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
          <li>Opening the CRM shows <B>“Reservations today”</B> so the day can be planned, a <B>reminders strip</B> (one day before, and pickup in under two hours), and a red <B>“Past reservations still open”</B> list — a reservation that passed without being completed or cancelled stays visible so none is ever lost.</li>
          <li>Reminders are <B>for Miguel only, never for the client</B>. Built today: the reminder model and logic, the in-app strips, and a device notification when the app is open at the right moment. <B>Remote push with the app closed is still blocked</B>: the existing push route stores subscriptions in the Vercel Blob, which is suspended, and there is no scheduler — do not describe remote push reminders as working.</li>
        </ul>
        <P><B>Required step at deploy time — migration first:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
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
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
          <li>The small pill at the top right of <B>TODAY</B> — the exact slot and size of the old “GPS ready” pill — now reads <B>MESSAGE</B> with a small light. While any message in the CRM tray is still <B>pending</B>, the light is lit and <B>blinks softly</B>; with nothing pending it sits quiet and dim. <B>Tapping it opens the CRM straight on the Messages tab.</B> Nothing else on TODAY moved: the entry fields and the SAVE bar are exactly where they were.</li>
          <li><B>Ignore vs. close — the light rule:</B> deliberately ignoring a message with <B>Discard</B> takes it out of pending and <B>turns the light off</B>. Merely closing or minimizing a message because he is busy leaves it pending — <B>the light stays on</B> until he answers it (approve/send) or discards it. The full conversation stays in the client&apos;s file either way.</li>
          <li><B>GPS READY was not removed — it moved down</B> into the <B>LOCATIONS</B> box, next to pickup and drop-off, where the GPS labels already live. There it reads <B>GPS READY</B> in green, lit, while the GPS is active, and <B>GPS OFF</B> in gray when it is not — the same GPS state the header location line has always used, shown in its new place.</li>
        </ul>
        <P><B>Deletion now sticks — in the app AND in the cloud (Miguel&apos;s order, 2026-11-26):</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
          <li><B>The bug:</B> the CRM sync used to be a plain union — any record a phone still held locally but the cloud no longer had was uploaded again on the next open, so records deleted in the cloud (or on the other phone) came back. That is why the duplicate Mr. Shah message and the Roberto Prueba test clients kept resurrecting.</li>
          <li><B>The fix:</B> each device now remembers, per record type (clients, reservations, messages), which ids it has already synced with the cloud. On open, a local record that was synced before and is no longer in the cloud counts as deleted elsewhere: it is removed from the device and is NOT uploaded again. A record deleted on this phone is likewise removed from the cloud. Only never-synced records upload as new.</li>
          <li><B>Messages have a real Delete button</B> (in the open message, next to Discard): Delete removes the message from the device and from the CRM cloud for good. <B>Discard is different</B> — it only closes the message and keeps it in the tray history as discarded.</li>
          <li><B>Cleanup done (2026-11-26):</B> Miguel deleted the duplicate Mr. Shah message from 9:30 AM himself, with the new Delete button, and it stayed deleted — in the cloud only the 9:43 AM copy with Ref-7B42 remains (the 9:30 copy lived only on his phone). The three Roberto Prueba test clients and his test reservation stay as they are until Miguel says to remove them.</li>
        </ul>
        <P><B>Three more tray/profile tools (Miguel&apos;s orders, 2026-11-26 — calls ~13:48 and ~14:41):</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
          <li><B>Reenviar — return a recorded message to the queue:</B> a message with a stored sent status can be returned to pending with its same draft. The button does not resend anything; the next action only queues the draft again and still does NOT transmit SMS until a real sender is connected.</li>
          <li><B>Change a client&apos;s status from their file:</B> the status row in the Clients list only <B>filters</B> (All / Lead / Active / …) — it never changed anyone. The open client file now carries a real <B>Status control</B>: pick Lead, Active, Follow-up or Inactive right in the profile and the change saves on the device and syncs to the CRM cloud like every other CRM change. The status can still also be changed from Edit client, as before.</li>
          <li><B>Follow-up mark on a sent message:</B> a sent message can be marked <B>Mark follow-up</B> — it gains an amber <B>FOLLOW-UP</B> flag in the open message, in the tray list, and a follow-up count in the client&apos;s file history, so a message that still needs a second touch is never lost. Tap it again (“Following up — tap to clear”) when the follow-up is done.</li>
          <li><B>One short step still owed for the follow-up mark to travel to the cloud:</B> apply migration <B>20261126170000_crm_message_follow_up.sql</B> in the CRM project&apos;s SQL editor (one column, <B>needs_follow_up</B>, on crm_messages). Until then the app works exactly the same and the mark stays on the device — the sync route retries messages without the new column instead of failing — and once the column exists the mark syncs like any other message field. Reenviar and the profile status control need no migration: they ride on fields that already exist.</li>
        </ul>
        <P><B>SMS tray — verified capability, not a live carrier connection (audit correction, 2026-11-27):</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
          <li>The CRM stores the incoming message record and editable reply draft. Approve &amp; Send currently calls <B>/api/crm/send</B>, which checks the signed-in owner, validates the destination and text, and confirms that the message exists in the CRM cloud.</li>
          <li><B>Important:</B> that route returns <B>queued=true</B>; it does NOT transmit an SMS to a carrier. The continuous Amani/Muse phone watcher and authenticated phone result callback are not yet connected. Therefore a queued message is <B>not sent</B>; <B>/api/crm/send/dispatch</B> is disabled and returns 501 until a real sender exists.</li>
          <li>The app now labels the action <B>Approve &amp; Queue — NOT SENT</B> and does not claim “sent from your phone” or “delivered”.</li>
          <li>SMS transport is fixed by D-2: Samsung S26 Ultra → Muse/Amani. Build signed phone ingress, outbound polling, durable idempotency, retry and truthful status handling; do not substitute a gateway or alter the WhatsApp Business number.</li>
          <li>All validation must use synthetic records and provider test endpoints only. Never send a test message to a real customer or use a customer's real phone number.</li>
        </ul>
        <P><B>Reservation form package — required-field indicators, auto-fill from the message, address verification, optional stop (Miguel&apos;s suggestions, 2026-11-26, while answering the José test message):</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
          <li><B>Required fields show themselves:</B> in the reservation form (including the one opened from a message), every required field that is still empty carries a discreet <B>amber border</B>; as each one is filled it turns <B>soft green</B>. Nothing shouts and the matte-black design does not change — a glance says what is missing. <B>Pickup time is now required</B>, like name, date, pickup and drop-off (and airport, flight number and flight date on airport pickups): it was the field that silently blocked Miguel. Above the Save button, one line lists <B>everything still missing at once</B> (“Still missing: Pickup time · Drop-off address”), and <B>Save activates only when the list is empty</B> — no more discovering one missing field per attempt.</li>
          <li><B>The form fills itself from the message:</B> “Create reservation from this message” now reads the client&apos;s text and populates the form with what it carries — <B>pickup, drop-off, date, time, passengers</B>, and <B>flight + airport + terminal</B> when the message is an airport pickup. Miguel only <B>verifies and corrects</B>; he never re-types what the client already wrote. Anything the text does not clearly say stays empty and is marked by the required-field indicators above — the parser never guesses.</li>
          <li><B>Addresses are verified against the map:</B> when an address is populated or typed (pickup, stop, drop-off), the form checks it internally with the <B>same map service Copiloto&apos;s GPS already uses</B> (OpenStreetMap Nominatim — no key, no new provider). The check covers <B>street + house number + CITY together</B>: the right street in the wrong city does <B>not</B> verify — that is exactly the mistake that sends a driver to the wrong place. A verified address turns green with its city (“Address verified — Massapequa”); one that does not match turns <B>soft red</B> with the reason, so Miguel can ask the client to repeat the address. <B>The check marks, it never traps:</B> if he decides to go with the address anyway, he can still save. If the map cannot be reached, nothing is marked — an address is never punished for a failed check.</li>
          <li><B>Optional stop on the way:</B> the form carries a <B>“Stop on the way (optional)”</B> field, verified exactly like the other addresses. On the saved reservation the stop shows between pickup and drop-off, and the <B>Full route</B> button opens the route <B>pickup → stop → drop-off</B>; with no stop it is the direct <B>pickup → drop-off</B> route, as before. The reservation list card shows the stop in the route line too.</li>
          <li><B>One short step still owed for the stop to travel to the cloud:</B> apply migration <B>20261126190000_crm_reservation_stop.sql</B> in the CRM project&apos;s SQL editor (one column, <B>stop_address</B>, on crm_reservations). Until then everything works the same and the stop stays on the device — the sync route retries reservations without the new column instead of failing — and once the column exists the stop syncs like any other reservation field.</li>
        </ul>
        <P><B>Account numbers — the ACT flow on accept (Miguel&apos;s rule, 2026-11-26; he approved working on the code clone by voice and in writing the same day):</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
          <li><B>A new person who writes has NO account number.</B> Before this fix the app handed out an ICT-#### number the moment a record existed and filled one in for every client without one each time the CRM opened — a stranger “was born” with an account. That fill-on-open is <B>gone</B>: a client without a number stays without one, and the profile honestly reads <B>“No account number yet”</B>.</li>
          <li><B>The number is born with the first reservation (rule corrected by Miguel, 2026-11-30 — this paragraph replaces the 2026-11-26 “at accept” wording, which no longer governs):</B> creating the person&apos;s record from their message creates the profile with <B>NO account number</B>. The <B>next ACT-0-###</B> is assigned <B>automatically when that client&apos;s first reservation is saved</B> — not before. The sequence runs after the highest ACT already in use: Mr. Shah is <B>ACT-0-100</B>, so the next client&apos;s first reservation gets <B>ACT-0-101</B>, then ACT-0-102, and so on. The profile&apos;s own assign button remains as the manual route (it needs a phone on file first).</li>
          <li><B>Assigned numbers are never rewritten.</B> Mr. Shah keeps ACT-0-100; records carrying an older ICT-#### number (for example the José test file, ICT-0003) keep it exactly as it is — the new flow never renumbers real records. Matching an existing client by phone returns their file untouched.</li>
          <li><B>The number is editable in the profile — with a duplicate guard:</B> the client form now carries the account number as a real <B>editable field</B>, so Miguel can correct it himself. If he types a number <B>another client already uses</B>, the save is refused with the warning on the form (“already used by …”) and nothing is written — one account per client also means one client per number. The number lives <B>only in the profile</B> (or on an invoice); a message to the client carries a random reference number instead, never the account number — unchanged from before.</li>
          <li><B>No migration needed:</B> the number rides the existing <B>account_number</B> column, so it syncs between the two phones like every other client field from the moment this deploy is live.</li>
        </ul>
        <P><B>Open message — fixed frame: nothing covered, nothing cut (Miguel&apos;s photo, 2026-11-30):</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
          <li><B>The defect:</B> in the open message, the sheet&apos;s header scrolled away with the text, so a bubble could reach the top edge of the sheet — right under the app&apos;s “Copiloto V7” header — with its first line clipped. At the bottom, <B>two</B> sticky bars (the Open client / Create reservation / Mark follow-up row and the Delete / Ignore / APPROVE row) stuck to the <B>same</B> bottom edge and mounted over each other and over the last message: the yellow <B>APPROVE &amp; QUEUE</B> button was squeezed into a third of its row and its text was cut, and the last bubble was truncated behind the bars.</li>
          <li><B>The fix (layout only — no colors, button texts or functions changed):</B> the message sheet is now a fixed frame. The header (client name and chips) <B>stays fixed at the top</B>; the message list is the <B>only</B> part that scrolls; and there is <B>one</B> action bar fixed at the bottom with two rows — row 1: the main action (<B>APPROVE &amp; QUEUE</B>, or <B>RETURN TO PENDING</B>) at full width, its text always whole; row 2: <B>Open client / Create reservation / Mark follow-up</B> in a single nowrap row that scrolls sideways only if the screen is too narrow for it. <B>Delete</B> and <B>Ignore</B> live at the end of the scrolling area, reachable without ever covering a message. On open, the list starts <B>anchored at the end</B>, so the last line of the last message is fully visible above the yellow button.</li>
        </ul>
        <P><B>A new person is never another client — identity guard, account number at the first reservation, full frequent places and the flight field (Miguel, live, 2026-11-30):</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
          <li><B>The defect:</B> creating a reservation from the message of Margaret Sullivan — a NEW person with no file — opened the form with Client = “Mr. Shah”, and FREQUENT PLACES showed an address from Shah&apos;s history: her reservation would have been filed under Shah. Cause: the message was matched to a client file <B>by phone number only</B>, and Shah&apos;s file carries Miguel&apos;s test number (934-200-8109), the same number every test message arrives from.</li>
          <li><B>Identity guard:</B> a phone match no longer imposes a file when the sender&apos;s name (the From name, or the name read from the message body) is <B>clearly a different person</B> than the file&apos;s owner — no shared name token, with enough signal (full name against full name). The message is then treated as a new person with her own file. An explicit link (clientId) still rules, and a shared surname is NOT “clearly different” — families sharing a phone keep working as before.</li>
          <li><B>The account number is born with the first reservation:</B> a new person&apos;s form opens with HER name and <B>no account number</B>. Saving her first reservation assigns the next ACT-0-### automatically at that moment; from then on everything of hers lives under that number and the form shows it on return. The number still rides the existing account_number column — no migration.</li>
          <li><B>FREQUENT PLACES:</B> the three fixed places stay as shortcut chips. The form client&apos;s own places — pickup AND drop-off from HER reservations — now show as full-width rows under them with the <B>complete address</B>, including the terminal when it was an airport pickup (e.g. “JFK Terminal 8”) — never cut off, and never another client&apos;s addresses.</li>
          <li><B>Flight number field:</B> it stays in the form and is never required. When the pickup OR the drop-off address is an airport, the field is highlighted (amber while empty, green once filled) and a flight number from the message fills it automatically; with no airport in the trip it stays visible, unhighlighted. No new “type” field was added — the address rules. Flight TRACKING itself is unchanged (its live-data limit is the known open item C-3).</li>
        </ul>
        <P><B>Apostrophes in last names — the banner only fires when something is really missing (2026-11-30):</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
          <li><B>The defect:</B> a sender named “Daniel O&apos;Connor” was read as just “Daniel” — the name reader stopped at the apostrophe — so the missing-information banner asked for a <B>last name</B> the customer had already given.</li>
          <li><B>The fix:</B> the name reader now accepts both apostrophes (<B>&apos;</B> and <B>&rsquo;</B>) inside names, in the English and Spanish patterns alike, including a capital right after the apostrophe (“D&apos;Angelo”). The banner now asks for a last name only when the message truly carries a first name alone.</li>
          <li><B>True words on “Create client file”:</B> its confirmation toast no longer says the account number is assigned by hand from the file. It now says what the app does: the file is created with <B>no account number yet</B>, and the number <B>is assigned automatically when the client&apos;s first reservation is saved</B> (the file&apos;s own assign button remains as the manual route).</li>
        </ul>
        <P><B>The message sheet&apos;s buttons, fixed whole (Miguel, live on his phone, 2026-11-30):</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
          <li><B>Suggested reply, first line whole:</B> the first line of the SUGGESTED REPLY text was clipped at the top of its box. Field text areas now carry their own line height (1.45) and top breathing room — the text reads complete from its first line.</li>
          <li><B>The missing-information banner tells the truth:</B> for a Spanish message written as “recogida en Penn Station, Manhattan hasta 1120 Old Country Road, Westbury, NY 11590”, the banner accused pickup AND drop-off as missing when both were in the text (Tomás Herrera). The reader now understands the “recogida en X … hasta Y” pattern, commas included, and the banner lists <B>only what is really missing</B> — for that message, just the phone number.</li>
          <li><B>The button row fits:</B> Open client / Create client file, Create reservation and Mark follow-up now share the row&apos;s width equally and their text may wrap inside the button — at 360–390 px every button is fully visible; nothing is cut at the right edge (“Mark follow-u…” is gone).</li>
          <li><B>A way out, always:</B> every sheet and detail view carries a visible close — the message sheet, the client profile and the reservation detail all show the standard ✕ next to their back button, with the same action. No view can trap you.</li>
          <li><B>A file can be born without a phone:</B> “Create client file” on a message with no phone number (María&apos;s case) now creates the file with the data the message carries — the name alone is enough; the phone is completed later inside the file, and the account number still waits for the first reservation. The name is gathered the same way the sheet&apos;s header reads it (From name, the name inside the text, or the chat name), and if a message truly carries no name at all, the tap answers with a visible notice instead of silence.</li>
          <li><B>The sheet knows the file that already exists — and Open client opens it:</B> for EVERY message whose sender already has a file, the sheet now opens with <B>“CLIENT FILE ON RECORD”</B> and the <B>Open client</B> button from the start — it resolves the client exactly the way the create action does (explicit link, then phone with the identity guard, then — when neither side carries a phone — the exact full name, so Tomás Herrera&apos;s phoneless file is found and never duplicated). And <B>Open client</B> now truly opens that client&apos;s editable profile (phone and every field correctable): before, the profile opened UNDERNEATH the message sheet, invisible, because opening it did not close the sheet.</li>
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
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
          <li><B>The case:</B> the client is in the car and asks “how much are you going to charge me?”. Miguel types the address and the tool gives him the competitive price in seconds, with no guessing.</li>
          <li><B>How it is calculated:</B> the TLC formula split at the city line — miles and minutes <B>inside</B> NYC at their rate and <B>outside</B> at the other one — plus tolls at E-ZPass cost, plus the airport fee when it applies, rounded to $5; and compared with the market: what Uber, Lyft, Empower and Throo charge for that same trip.</li>
          <li><B>Status:</B> the formula is verified against the TLC page and the per-job fare notes are saved. The market-price research is <B>done</B> (2026-11-26): no site gives true live prices — the aggregators publish modeled ranges, Uber hides its prices behind a login, Lyft is app-only, and Empower and Throo publish no web prices; the method is the TLC formula plus his own flat-rate zone card, with spot checks in the rider apps. <B>Still to build:</B> the quick tool (type the address → see the price) and the fare meter inside the reservation form. The agreed strategy: first win clients with the best price; raise prices later.</li>
        </ul>
        <P><B>Priority 2 — The full CRM (this build):</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
          <li><B>Done and in production:</B> the cloud connection (phase 1, §19) and CRM phases 2–5 (§20): client account numbers, profile/reservation photos, a message inbox with an editable draft and an approval queue that is explicitly <B>NOT an SMS sender</B>, today's-reservation notices and reminders for Miguel only. And the <B>MESSAGE notice in TODAY</B> (§20): the light in the slot where GPS READY was — it blinks softly with pending messages, tapping it opens the inbox, ignoring it on purpose turns it off and closing it while busy leaves it on; GPS READY moved down beside pickup/drop-off (green on, grey off).</li>
          <li><B>Done:</B> deleting is really deleting — what is deleted in Copiloto is also deleted in the cloud and does not come back; the message inbox has a <B>Delete</B> button separate from Discard (§20).</li>
          <li><B>Done:</B> three more CRM tools (§20) — a <B>Resend</B> button beside the “Sent” of each sent message (it returns to pending with the same draft), a <B>real status control on the client profile</B> (the list row only filtered) and a <B>follow-up mark</B> on sent messages. <B>Done (2026-11-26):</B> migration <B>20261126170000</B> was applied in the CRM Supabase, so the follow-up mark also travels to the cloud.</li>
          <li><B>Done (2026-11-26):</B> migration <B>20261126120000</B> was applied in the CRM Supabase project — the account number, the photos and the messages now also live in the cloud.</li>
          <li><B>Pending — real outbound SMS:</B> the CRM can approve and queue a reply, but it does NOT transmit SMS. The continuous Amani/Muse watcher and authenticated phone result callback are not yet connected. The inbox now labels the action <B>Approve &amp; Queue — NOT SENT</B>, and the dispatch callback returns <B>501</B> until a real authenticated sender is implemented. Migration <B>20261126180000</B> stores queue/status fields only; it does not connect a phone or carrier. No real customer message may be used for testing.</li>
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
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
          <li><B>Runtime:</B> Next.js 16.3.3, React 19, TypeScript 5.7.3, Tailwind CSS 4, Supabase JS/SSR, Vercel Analytics, Vercel Blob, Recharts, and Lucide icons. Package manager is pnpm 12.3.4. The package scripts include dev, build, Cloudflare build/preview/deploy and start; there is no package-level test or lint script.</li>
          <li><B>Entry:</B> app/page.tsx renders components/copiloto/copiloto-app.tsx. That file is the main application orchestrator: navigation state, trip and expense state, shift/GPS/toll events, bank/finance synchronization, scanning, backup, and child-screen wiring.</li>
          <li><B>Shell:</B> app/layout.tsx provides metadata, viewport and English document language; app/manifest.ts provides the PWA manifest; public/sw.js provides the service worker; app/globals.css contains global/mobile presentation rules.</li>
          <li><B>Main navigation:</B> TODAY, EARNINGS, MONEY and REPORTS. The More menu contains CRM, TAX 2026, EXPENSES, CREDIT, SUMMARY, DASHBOARD, COPILOT AI, DATA &amp; BACKUP, ENVELOPES, TOLL AUDIT and HOW IT WORKS.</li>
        </ul>

        <P><B>Functional screen inventory:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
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
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
          <li><B>Device storage:</B> trip and expense records use localStorage plus IndexedDB backup/recovery. The app also keeps local finance keys, preferences, shift state, mileage, tombstones and CRM offline records. A deleted record must carry its tombstone through sync so it cannot reappear as a merge artifact.</li>
          <li><B>Bank feed:</B> the existing Plaid feed and financial register source are not to be replaced or reconfigured as part of CRM work. The historical financial Supabase project is zrcnpmipdhpjdjkfrrgt; do not confuse it with the CRM project.</li>
          <li><B>New two-phone finance sync:</B> app/api/data/publish and app/api/data/snapshot store one owner-scoped document in public.finance_sync_doc inside the CRM Supabase project. This is a separate table from crm_clients, crm_reservations and crm_messages. It uses the authenticated CRM session, owner_id RLS and the DATA_SYNC_KEY/BANK_PUBLISH_KEY request guard; it does not make the old financial Supabase project the CRM database.</li>
          <li><B>Google Drive:</B> app/api/gdrive/* and Data screen support OAuth, upload, list/restore and disconnect. Runtime success still depends on the configured Google credentials and an actual device test.</li>
          <li><B>Scanners:</B> receipt, balance, bank screenshot, toll statement and iOS scan-inbox routes live under app/api/scan-*. The scan inbox is a separate temporary intake path, not the finance ledger itself.</li>
        </ul>

        <P><B>API route inventory — 34 handlers:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
          <li><B>AI:</B> /api/ai-chat.</li>
          <li><B>Bank:</B> /api/bank/edit-tx, publish, refresh, snapshot and sync-request.</li>
          <li><B>CRM:</B> /api/crm/state; /api/crm/flights/track; /api/crm/send and /api/crm/send/dispatch; /api/crm/push/config, subscribe, test and send.</li>
          <li><B>Cross-device data:</B> /api/data/publish and /api/data/snapshot; /api/finance/state; /api/sync.</li>
          <li><B>Google Drive:</B> /api/gdrive/auth, callback, disconnect, restore, status and upload.</li>
          <li><B>Plaid:</B> /api/plaid/create-link-token, exchange and sync.</li>
          <li><B>Scanning and version:</B> /api/receipt-image, /api/scan-balance, /api/scan-bank-shot, /api/scan-inbox, /api/scan-receipt, /api/scan-toll-statement and /api/version.</li>
        </ul>

        <P><B>CRM module — actual implementation map:</B></P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
          <li><B>UI and orchestration:</B> components/copiloto/crm-screen.tsx owns client, reservation and message views, local persistence, session state, cloud reconciliation, account-number assignment, photo controls, message drafts, follow-up and reminder behavior. crm-notifications.tsx manages browser permission, service-worker registration and push subscription/test UI.</li>
          <li><B>Supabase clients:</B> lib/crm/supabase-browser.ts and supabase-server.ts use only NEXT_PUBLIC_CRM_SUPABASE_URL and NEXT_PUBLIC_CRM_SUPABASE_PUBLISHABLE_KEY. There is no CRM service-role key in these clients. proxy.ts refreshes CRM session cookies; app/api/crm/state/route.ts validates server claims and derives user_id from the authenticated session, never from the request body.</li>
          <li><B>Data mapping and helpers:</B> lib/crm/crm-cloud.ts maps app objects to database rows; parse-message.ts conservatively extracts reservation details from message text; geocode.ts checks street/house number/city using OpenStreetMap Nominatim; crm-photos.ts keeps a local copy and uploads photo bytes to private Storage with temporary signed URLs.</li>
          <li><B>Message sending truth:</B> /api/crm/send validates and queues an approved message; it does not itself transmit an SMS over the carrier. The paired-phone dispatch process reports sending/sent/failed through /api/crm/send/dispatch. A sent state means the phone dispatched the text, not that the customer's device confirmed delivery. Never claim automatic SMS delivery or a delivered receipt that this channel cannot prove.</li>
          <li><B>Flight tracking:</B> /api/crm/flights/track maps airline/flight number to an ICAO callsign and queries ADSB.lol. The app must still be tested with real flights; an HTTP READY deployment does not prove flight-provider coverage or correct airline mapping.</li>
          <li><B>Push:</B> browser push code exists, including the service worker and VAPID endpoints. Subscription storage currently depends on Vercel Blob configuration. The manual's previously recorded blocker is the suspended Blob store and missing scheduled trigger; do not mark closed/production-ready until a real closed-app notification reaches the iPhone and the subscription store/trigger are verified.</li>
        </ul>

        <P><B>CRM Supabase — live state checked 2026-11-27:</B> project ref <B>mimgwleghecseoymgdug</B>, project name CRM, region us-east-2, status <B>ACTIVE_HEALTHY</B>, PostgreSQL 17.12.0.000. The database returned two Auth users (count only; no account identities exposed) and these public tables:</P>
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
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
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
          <li><B>Security warning:</B> leaked-password protection is disabled in Supabase Auth. Review and enable it in Auth security settings after confirming the intended policy.</li>
          <li><B>Performance warnings:</B> two crm_messages composite foreign keys lack covering indexes; finance_sync_doc RLS policies trigger an auth initialization-plan warning; crm_clients has duplicate unique indexes on (id, user_id).</li>
          <li><B>Informational findings:</B> crm_messages_client_idx and crm_clients_user_followup_idx were reported unused at the time of the advisor scan. Do not remove indexes solely from this observation without checking workload and constraints.</li>
          <li><B>Edge Functions:</B> Supabase returned zero Edge Functions for this project.</li>
        </ul>

        <P><B>English-language audit — corrections made during this pass:</B> The latest earlier commit claimed every visible string was English, but a targeted source review found remaining Spanish UI text. This pass corrected visible labels and statuses in data-screen.tsx, reconciliation-view.tsx, trip-edit-sheet.tsx, register-screen.tsx, reports-screen.tsx, schedule-c-draft.tsx, dash-screen.tsx, expenses-screen.tsx and mileage-report.tsx, and corrected the manual's legacy cancellation terminology. It also translated the in-app AI prompt, photo/bank/expense/schedule response instructions, API fallback messages and logging text in app/api/ai-chat/route.ts. The AI routing tags were aligned with the English tags already sent by ai-screen.tsx, fixing the bank-reconciliation and expense-analysis mode detection mismatch. Examples of corrected interface labels include Cancel, Connecting, Connect & Sync, Sync Now, Disconnect, Export/Import JSON, Blocked, Pending, Received, Expected, Difference, Amount, Jan–Jun/Jul–Dec, Approve All, Balanced, and the CSV and on-screen reconciliation headings. User-facing strings and AI instructions now use consistent professional English while Copilot continues to understand Spanish input and reply in the user's language.</P>
        <P><B>English-language audit — second pass (2026-11-28):</B> a full re-audit of main at a28e5f8 found the first pass incomplete: 24 visible Spanish texts remained across TODAY, Expenses, AI, the account registers, Projections, Earnings, Reports, Data, the V1 dashboard, trip edit and Schedule C, plus 4 in the generated Financial Statement documents (CSV and printable HTML, which also declared lang="es"), 1 screen-reader label and 1 server fallback (the bank-screenshot reader default description) that lands in the register. All are corrected in this pass. The same pass pinned every locale-sensitive format to en-US: the date/time/number calls that silently used the device locale (so a Spanish-language iPhone rendered Spanish dates inside an English app, including the CRM message timestamps) and two V1-dashboard calls that were hard-coded to Spanish. The internal AI prompts remain in Spanish by Miguel's standing decision — behavior, not screen text — and the CRM audited clean (zero). Standing rule from this pass: new screens ship in English only, and locale-sensitive formats are pinned to en-US at the call site.</P>
        <P><B>English-language audit — third pass (2026-11-28):</B> The Gemini Copilot screen (ai-screen.tsx) still carried three visible Spanish strings: the quick-access label “Analyze profitability,” the photo message label “Photo sent to the assistant,” and the header button “Clear.” This pass corrected those labels. The same pass traced the “Gemini API is not configured” error Miguel saw on that screen: every route that reads the Gemini key (POST /api/ai-chat, /api/scan-receipt, /api/scan-balance, /api/scan-bank-shot and /api/scan-toll-statement) was tested live against production and all five answered with the key working (HTTP 200 with real Gemini output; none returned the 503 not-configured error). The error does not reproduce on the server — the key is configured — so no server change was made; the remaining suspect is the stale in-memory copy on the phone, the same cause already addressed for the CRM inbox by the self-reload change in commit 7bbc261c.</P>
        <P><B>English-language audit — fourth pass, and the Level 1 palette applied as a system (2026-11-30):</B> A correction to this manual's own record first: the first-pass entry above lists Export/Import JSON among the labels it corrected, but the deployed code still showed the Import/Export JSON actions in the EARNINGS Actions sheet until this release — the claim did not hold in production, and the 2026-11-30 visual audit flagged the contradiction (finding D3). This pass corrects the code and the record together: TODAY's GPS badge and location button “SEARCHING...”; EARNINGS Import/Export JSON actions and backup instructions; Projections “Projected balance” and the “Movement” fallback; V1 DASHBOARD GPS status, location prompt, field placeholder and “TODAY · SHIFT”; the bank register heading “Bank register”. The CRM Agenda BLOCK_KINDS values are deliberately NOT translated in this pass: they may be persisted data and wait for Miguel's decision on the legacy-to-canonical migration map. In the same release, the approved Level 1 palette (background #0F1E36; surfaces S0 #0B172B / S1 #172A47 / S2 #1E3558; border #2D4A75; cyan #3DDCF2; cobalt #4C8DFF; ink #F1F5FB) is applied as a system instead of in pieces: one token block in app/globals.css (the border token is named --n1-border because --border belongs to the component library), mirrored in the CRM style block, and every old literal (#08111F, #0F1D33, #262633, neutral-800 / white-10 borders) converted to its token by semantic role — rest surface vs hover/active vs border vs text-on-accent. MONEY account cards are now flat S1 with a 1px system border and a solid 4px brand-color side bar (both linear-gradients removed); the remaining UI gradients and the Copilot AI voice glow were removed or flattened (Expenses buttons, CRM place chips and GPS button, V1 dashboard gold, AI halo → cyan ring). #262633 has no approved equivalent in the blue ramp, so it maps to a neutral token that keeps its current value — a recorded debt for Miguel's decision, with zero visual change in those elements. Untouched by design: the data colors #4DABF7 and the PLAID label #0A7CFF, the amber late-notice lines in Projections, platform logos, the white print template in REPORTS, TODAY's layout, platforms and keypad (color only), and the protected files behind decisions D-1 and D-2. Status: built and verified locally (type check with no new errors over the pre-existing baseline; old-literal greps at zero outside code comments and this manual's historical entries); it deploys only after Miguel's SEE-FIRST review.</P>
        <P><B>CRM Hoy (TODAY tab) — Meta Report #1 applied (2026-11-30):</B> the Hoy page now follows the approved Meta Report #1 consensus, built by a single owner (Amani) including Claude&apos;s adjustments. Past reservations still open: the card carries a persistent red top border while old open trips exist; each row shows a clean date (&quot;Nov 29, 9:34 PM • Yesterday&quot;) and a status pill; tapping the row opens the trip detail, <B>Completed</B> acts directly with a REAL 4-second Undo (the status is written at once and Undo writes the previous status back — not a decorative toast), and <B>Canceled</B> never fires on one tap: it asks for a minimal in-line confirmation first, because cancelling is destructive and 4 seconds of Undo is too short for a driver. Upcoming: the section title stands on its own line and <B>+ NEW RESERVATION</B> is a full-width button in the system yellow #FFC11A (never #FACC15) with black bold uppercase text; the empty state reads &quot;No upcoming trips&quot;; tapping a trip expands its preloaded Pickup / Stop / Drop-off accesses with the real Google Maps and Waze marks, and &quot;Open trip details&quot; inside the expansion keeps the previous tap-to-detail path. Day metrics: a &quot;RESERVATIONS&quot; micro-header separates them from the platform TODAY&apos;S EARNINGS boxes (each figure lives in one place); Earned today counts only today&apos;s completed trips, with a Cash vs Card breakdown underneath shown only when the day total is above $0.00 (Cash = Efectivo or unset method, Card = Square; any other digital method is shown as Other so the parts always sum to the total); To collect reads &quot;No pending&quot; at zero. Header: the date uses the single format &quot;Monday, Nov 30&quot;, and the message count lives ONLY in the header mail icon&apos;s badge — the duplicate counter at the foot of Hoy is removed. The badge is the live pending count and clears as messages are handled, not by opening the inbox, so no pending client message is ever hidden. Verified before building and already compliant, so left untouched: the header carries no Back button (the &quot;‹ Copiloto&quot; pill below the header is Miguel&apos;s 2026-11-29 return connector, not a header Back), the bottom GPS line stays plain informational text with no buttons, and the main bottom-nav active tab is cyan #3DDCF2 per Miguel&apos;s P1 decision (yellow means action; cyan means &quot;you are here&quot;). No Trip Detail files were touched (ChatGPT&apos;s lane), and the protected D-1/D-2 files remain byte-identical to production. Status: built and verified locally (type check with no new errors over the pre-existing baseline) and deployed together with the Nivel 1 palette lot in one commit at Miguel&apos;s order (&quot;ármala y súbela&quot;); Miguel&apos;s phone is the final proof.</P>
        <P><B>CRM Hoy — one state for the trip and the reservation, and twin buttons (Miguel, live, 2026-11-30):</B> Mr. Shah&apos;s trip of Nov 29 (JFK Terminal 8 → Massapequa) was finished, yet the next day his reservation still stood “Requested” in <B>Past reservations still open</B> and its buttons seemed dead. Cause: the only place that wrote “Completed” was inside the payment actions of the pay sheet — finishing the trip and closing that sheet without running a payment left the reservation open forever. Now the state is ONE: pressing <B>FINISH TRIP</B> — from the TODAY hero, from CAR MODE or from the trip detail — writes <B>Completed</B> on the reservation in the same act; the pay sheet then records the payment as its own fact (the paid mark). A trip completed but not yet paid lives in CHARGES as owed, never again in “still open”. The card&apos;s own buttons write the same real state: <B>Completed</B> closes the reservation at once (4-second Undo as approved), <B>Canceled</B> after its minimal in-line confirmation, and the written state persists — it survives closing, reopening and syncing. And the two buttons are now exact twins by construction: each takes exactly half the row, with the same fixed height (48 px), the same padding and the same type, text centered; the Cancel confirmation pair (Confirm cancel / Keep) lives inside Canceled&apos;s own half, so Completed keeps its half in every state.</P>
        <P><B>CRM — second-round corrections after the independent double-check (2026-11-30):</B> four findings from the review round are corrected in this release. (1) <B>FINISH TRIP now closes the trip from the “Arrived” stage too:</B> the stage button logic is a single shared function (lib/crm/stage.ts) used identically by the TODAY hero, CAR MODE and the trip detail; from “Arrived” or “On board” the button is FINISH TRIP and writes <B>Completed</B> on the reservation in the same act (finishing from “Arrived” also seals the stage as “On board” — the passenger did board). Before, a press from “Arrived” only advanced the stage without completing, so a trip finished at that point could stay open forever — the same Mr. Shah failure, one stage earlier. An unknown stage value never resets the flow or dead-ends: the button finishes the trip. (2) <B>The message reader no longer invents a route from small talk:</B> the generic “from … to …” pattern is guarded — a phrase like “a gift from my wife to celebrate, pick me up at JFK” is not a route (possessive + person, a social verb after “to”, or a “pick me up” instruction inside the phrase), so pickup/drop-off are no longer filled with “my wife” / “celebrate”, and the real “pick me up at JFK” extraction gets its turn. (3) <B>Names with apostrophes match their stored spelling:</B> name comparison removes the internal apostrophe, so “Daniel O&apos;Connor” in a message matches a client file saved as “Daniel Oconnor” and vice versa; the identity guard still requires a full-name match, so nobody inherits another person&apos;s file. (4) <B>Cloud sync can no longer move a record backwards:</B> when a confirmed write is followed by a cloud read that still serves the older copy (replication lag), the merge compares updatedAt and keeps the newer local state — a “Completed” reservation can never revert to “Requested” because the cloud answered late.</P>
        <P><B>Language limitation to track:</B> internal developer comments across legacy source files still contain Spanish. They are not rendered as interface labels and do not change runtime behavior, but they are source-level documentation. If Miguel requires every code comment to be English as well, perform a separate source-comment translation pass, preserving all code, formulas, identifiers, and historical decision notes. Do not claim that every source comment has been translated until that pass is complete.</P>

        <P><B>Build and test evidence:</B> Vercel confirmed a READY production build for commit f06c125, which contains the UI and AI prompt translation code changes. The later manual-only source-file index commit f7c46 has no confirmed deployment yet, for the access reason recorded above. package.json exposes no test/lint script. The repository contains 21 scripts, including focused Node checks for backup, bank CSV, cash flow, classification, dates, decisions, expenses, finance, money, platforms, production, reconciliation, schedules and sync. This audit inventoried those scripts but did not execute them in this GitHub-only inspection. Do not infer that the 21 scripts passed; execute them in a safe linked environment and record the actual results.</P>

        <P><B>Agent continuation protocol — next actions in order:</B></P>
        <ol className="mb-3 list-decimal space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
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
        <P><B>Incoming customer messages — backend ready, device gate pending:</B> SMS uses the signed <B>action=inbound</B> on <B>POST /api/crm/send/dispatch</B>, with HMAC, device/owner/pinned-number checks, event deduplication, STOP/START handling and unique normalized client matching. WhatsApp uses the signed ZapClaw webhook and stores inbound events. The manual “Log message” form remains a fallback. The Samsung/Muse phone-side receiver and ZapClaw live webhook connectivity still require end-to-end tests; a database row alone does not prove the device/provider is connected.</P>
        <P><B>Outbound SMS — NOT CONNECTED:</B> the UI now calls the action Approve &amp; Queue — NOT SENT. /api/crm/send authenticates the CRM owner, validates the destination/text and confirms the message exists in the CRM cloud; it returns queued=true but does not contact a carrier. Earlier manual text described an Amani phone bridge, but no such bridge or callback exists in this repository. /api/crm/send/dispatch is now deliberately disabled and returns 501 until a real authenticated sender exists. No sent or delivered state is evidence of carrier transmission.</P>
        <P><B>SMS and WhatsApp:</B> signed SMS inbound, outbox claim/result, carrier-delivery receipt and explicit retry endpoints are implemented. The Samsung/Muse background watcher, local idempotency ledger, Android delivery PendingIntent and physical tests remain pending. WhatsApp Business inbound/outbound uses ZapClaw coexistence with signed webhook, idempotency and provider status reconciliation; live connectivity still requires authorized testing. No number migration or disconnect is authorized.</P>
        <P><B>Push notifications — configuration present, persistence blocked:</B> the CRM has VAPID configuration entries and routes for config, subscribe, test and send. However, lib/crm-push.ts stores encrypted subscriptions in Vercel Blob at crm-private/push-subscriptions.enc. Production runtime errors report that the Vercel Blob store is suspended. Therefore subscription persistence and automatic pushes to registered devices cannot be certified and are expected to fail until the Blob store is restored or the subscription store is migrated. The test endpoint now requires a subscription already registered to the authenticated owner; a request-supplied endpoint alone is not sufficient. Physical iPhone delivery and background triggers remain unverified.</P>
        <P><B>Flight tracking limitation:</B> /api/crm/flights/track queries adsb.lol by ICAO callsign and returns aircraft-position states such as in_air, on_ground, stale or not_found. It is not a scheduled-airline-status integration and does not establish on-time, delayed, landed or cancelled status. The UI/manual must describe this as aircraft-position lookup unless a flight-status provider is integrated.</P>
        <P><B>Address verification:</B> lib/crm/geocode.ts uses the public Nominatim/OpenStreetMap search endpoint. The result is advisory and does not block saving; network failure returns no verification result. Rate limits, provider terms, address match accuracy and an appropriate identifying User-Agent should be reviewed before high-volume use.</P>
        <P><B>Photo storage:</B> images are downscaled in the browser, cached in localStorage and uploaded to the private crm-client-photos bucket when a CRM session exists. Upload errors are swallowed and leave path empty, so a photo may remain device-only. The UI labels this state, but the operator needs a persistent retry/error indicator and a verified cloud-upload state before assuming another device can see the photo.</P>
        <P><B>Security and reliability review (post-merge update, 2026-11-27):</B> Supabase security advisor reports leaked-password protection disabled. Performance advisor reports two unindexed foreign keys on crm_messages, four RLS initplan warnings on finance_sync_doc (not the CRM message/client/reservation tables), and duplicate indexes on crm_clients. Review and fix with measured, non-destructive migrations. PR #82 is now <B>merged into main</B> at commit <B>60d706e696eec816985efa4327d0aee1074ca590</B>. It adds trusted push-provider host validation, strict subscription key checks, redirect blocking, authenticated owner-scoped registration/removal and owner-only test-push lookup. Four synthetic endpoint tests and the Next.js production build passed in GitHub Actions on the exact merge candidate. Vercel's GitHub integration received the merge but rejected all three deployment status contexts with <B>Deployment rate limited — retry in 24 hours</B> (2026-11-27 11:26:58 UTC). No deployment containing this commit is READY yet. Rate limiting, Blob store recovery/migration and physical iPhone delivery remain pending.</P>
        <P><B>Runtime evidence:</B> the Vercel runtime-error query for the CRM API routes over the selected seven-day window returned no grouped runtime errors. This is useful but does not prove functionality. The same Vercel project has unrelated production errors in legacy bank endpoints and a suspended Blob store; the bank/Supabase DNS failures belong to the legacy Finance integration and must not be confused with the dedicated CRM Supabase connection. Hobby runtime-log retention is limited, so longer raw-log inspection is unavailable.</P>
        <P><B>Automated test coverage:</B> the push-hardening branch adds <B>test:crm-push</B> using Node built-in tests and four synthetic endpoint-validation cases; the local isolated run passed <B>4/4</B>, and the GitHub Actions run passed on Node.js 24. This is a unit test only, not a CRM end-to-end suite. A full test still requires a separate synthetic CRM Auth user, fake client/reservation/message records, a preview deployment and explicit test-only provider endpoints. Do not run create/update/delete tests against the owner's real records.</P>
        <P><B>Design and accessibility — source inspection only:</B> the CRM uses a dark neutral surface with a yellow accent, responsive grid classes and large 16px input text in several forms. The inspected screen also contains 27 text-[10px] and 22 text-[11px] usages, many dense uppercase status labels, and 45 button elements with 9 explicit aria-label attributes. These counts identify areas for review, not a complete accessibility score. A screenshot-based visual audit could not be completed in this run because no usable browser capture session was available and the public site could not be opened by the web capture source. Do not claim the visual design has passed; capture the real iPhone screens before final design decisions.</P>
        <P><B>Priority order before production sign-off:</B></P>
        <ol className="mb-3 list-decimal space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
          <li>Restore the Vercel Blob store or migrate push subscription persistence to a supported, owner-secure store; then test only on the owner's device with a clearly labeled local test notification.</li>
          <li>Complete the approved Samsung/Muse phone path with signed inbound ingestion, outbound dispatch, durable idempotency, consent/STOP controls, callback retry and a durable message history.</li>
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
        <ul className="mb-3 list-disc space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
          <li><B>GitHub (code):</B> WORKS. Amani reads the repository freely through the GitHub connector; every write needs Miguel&apos;s fresh approval, and a push to main is what triggers the Vercel deployment. Text files only (binaries travel wrapped in .svg).</li>
          <li><B>Vercel (deployments):</B> WORKS for reading. Amani checks deployment state through the Vercel connector; nothing is deployed directly — deployment happens only by pushing to GitHub.</li>
          <li><B>CRM data:</B> WORKS through the app. The CRM Supabase project (mimgwleghecseoymgdug) is reached with Miguel&apos;s authenticated session + publishable key + owner RLS. There is <B>no CRM service-role key anywhere, by design</B>; Amani has no direct database path — migrations are pasted by Miguel in the SQL Editor.</li>
          <li><B>Phones:</B> WORKS. The paired S26 Ultra (SMS permission, run in background) is how client texts reach Amani instantly and where Amani dispatches from. The iPhone exposes no SMS source to Amani.</li>
          <li><B>Gemini:</B> WORKS, one direction only. Amani consults Gemini through its API (default model gemini-3-flash-preview) with the context packed into each prompt — <B>no memory between calls</B>, and Gemini has no access to the repo, the database, the app or the phones. Inside the app, Gemini (gemini-3.5-flash-lite) powers the Copilot chat and the four scanners.</li>
          <li><B>ChatGPT:</B> DOES NOT EXIST yet. There is no OpenAI connector in either direction: ChatGPT cannot ask Amani anything and Amani cannot call ChatGPT. Any link first needs the authenticated agent endpoint of Phase 2 below.</li>
          <li><B>ZapClaw (WhatsApp):</B> the Copiloto ↔ ZapClaw coexistence bridge is implemented in Draft code: signed inbound webhook, message/event deduplication, client matching, media handling, outbound send with provider idempotency, and delivery/read status reconciliation. The actual ZapClaw account/webhook credentials and end-to-end live tests remain an external gate; no customer message has been sent in this review.</li>
        </ul>
        <P><B>Message flow, as audited:</B> the inbox has <B>no inbound webhook</B> — a message enters through the Log message form or an external insert through /api/crm/state with Miguel&apos;s session, and the open inbox loads the cloud <B>once per screen session</B> (no realtime, no polling), so live refresh while the app stays open is still an open gap (§21/§22). Approving a message calls /api/crm/send, which validates owner, phone and text and confirms the message exists in the cloud; the outbox is the set of crm_messages rows with send_state = queued, and <B>no automatic process drains it</B> — Amani dispatches from Miguel&apos;s phone, and the honest on-screen label is “SENT FROM YOUR PHONE — DELIVERY NOT CONFIRMED”. Push notifications use a hand-written VAPID implementation (lib/crm-push.ts) whose encrypted subscription store lives in Vercel Blob — <B>suspended since 2026-11-19</B> — so push persistence is blocked until the store is restored or migrated to the CRM Supabase (still pending).</P>
        <P><B>Inbound SMS webhook — security status (updated 2026-11-30):</B> <B>POST /api/crm/incoming</B> is the intake lane for SMS arriving on Miguel&apos;s own phone. Twilio is excluded. ZapClaw remains a separate WhatsApp-only lane. A branch-only implementation replaces the cookie/session client with a server-only insert helper using <B>CRM_SUPABASE_SERVICE_ROLE_KEY</B>, constrained to the exact CRM Supabase project origin and a single pending-message insert; it never exports the Supabase client and never accepts or sends user_id. The route enforces constant-time <B>CRM_WEBHOOK_SECRET</B> comparison, JSON content type, a 16 KiB body cap, strict SMS-only payload validation, sender/message bounds, and generic failures. Latest GitHub Actions run <B>#46346953147</B> passed the incoming SMS synthetic tests, existing push synthetic tests, scoped TypeScript validation using <B>tsconfig.incoming-webhook.json</B>, and the full Next.js source build with no production credentials. The broader repository-wide TypeScript check still reports numerous errors in unrelated existing Claris modules; those were not changed in this webhook PR. This code is NOT deployed or runtime-verified. Vercel Preview checks remain blocked by a build-rate-limit (retry window stated as 24 hours), and no Preview deployment exists. Vercel metadata shows the CRM service credential only in Preview, not Production; its value was not decrypted or tested. Production has no verified CRM server credential, so the route must fail closed there. The helper uses service_role and therefore bypasses RLS; a database-enforced restricted role/RPC remains preferable and must be assessed. No idempotency/replay defense, rate limiter, schema change, Supabase synthetic insert, or real phone/provider test is included. The <B>CRM_WEBHOOK_SECRET</B> Production variable also has a Vercel readable-secret warning that requires controlled remediation. Security certification remains pending. Nothing is answered or sent automatically.</P>
        <P><B>Historical webhook tests and inbox refresh (2026-11-28):</B> four test messages previously returned HTTP 200 and were attributed by the trigger under the then-existing anonymous INSERT setup. These are historical results only; they do NOT prove the current route works after anonymous INSERT was revoked. The earlier inbox-refresh fixes remain relevant to cloud seed delivery and foreground refresh, but they cannot repair a server-side authorization failure at the webhook. The cloud now delivers reservation and message seeds as soon as the cloud read arrives, before the clients upload step; it also downloads again when the app returns to the foreground. Keep these UI sync fixes separate from the pending webhook authentication/authorization remediation.</P>
        <P><B>Inbox refresh — second fix (2026-11-28):</B> the four messages were STILL not visible after the fix above when the CRM was closed and reopened. Second-round diagnosis (code review plus an independent DeepSeek pass): the server path is sound — the state route returns every crm_messages row of the owner (RLS is exactly owner-only, no status filter) and the inbox renders every message it holds — so a row that never reaches the phone&apos;s running code can only be stuck in the copy of the app the phone is actually running, or in a seed application that never re-fires. Two reinforcements shipped: (1) the stale-copy check now also runs every time the app returns to the foreground, and once an old copy is confirmed (two checks in a row) the app reloads itself ONCE per production version instead of only showing the banner — an iOS home-screen app resumed from memory no longer runs an old bundle indefinitely; if it is still old after that one reload, the manual banner link remains and there is no reload loop; (2) the inbox seed-merge effect now also depends on the cloud-pending flag and on the local message list, so a seed that arrived while the message cloud was marked pending is applied as soon as the flag clears instead of waiting for a later download. If messages ever still do not appear, the discriminating check is the row&apos;s owner in the CRM database (the webhook trigger attributes each row to Miguel&apos;s account) versus the account signed in on the phone.</P>
        <P><B>Production vs main divergence (audit checkpoint, 2026-11-27):</B> at audit time production served commit <B>f06c125</B> while the main tip was <B>51cb521</B>, not yet deployed (Vercel deployment rate limit). That tip carries the CRM push hardening of §23 and <B>deliberately disables /api/crm/send/dispatch</B> (501 phone_dispatch_not_connected). Deploying it removes the only API route Amani uses to record a phone dispatch result (sending/sent/failed), so a message would stay recorded as queued even after the phone send. Whether an authenticated dispatch record is kept is <B>Miguel&apos;s decision, pending</B>; it must not be lost silently. (This documentation deployment is built on that same main tip.)</P>
        <P><B>Approved direction — coordination in phases (plan only, not built):</B></P>
        <ol className="mb-3 list-decimal space-y-1.5 pl-4 text-[12px] text-[var(--ink)]/75 [overflow-wrap:anywhere]">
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
        <P><B>Account numbers (rule of 2026-11-28, refined by Miguel 2026-11-30):</B> accepting a message creates the client file with NO account number. The ACT-0-### number is now <B>born automatically when the client&apos;s first reservation is saved</B> — that save assigns the next number in the sequence; Miguel&apos;s explicit &quot;Assign account number&quot; action inside the client file (a phone number must be on file) and typing it by hand in the form both remain available. The anti-duplicate guard stays, and the next number always exceeds every number ever assigned, including numbers from deleted files. A phone-number match can never file a new person under someone else&apos;s number (identity guard, §20).</P>
        <P><B>Fares:</B> the booking form computes the suggested price with the 2026-11-28 zone study (lib/crm/fare.ts): in-city miles × $1.283 + out-city miles × $1.757, in-city minutes × $0.681 + out-city minutes × $0.725, time-of-day band, E-ZPass tolls, $3.50 airport fee per airport end, $3.50 Manhattan congestion, $15 per stop, waiting after a grace of 30 min at airports / 15 min elsewhere, $25 local minimum, rounded to the nearest $5. A client&apos;s preferential rate (their 🎖️ panel in the file) wins when it covers the route, and a proportional equivalent is suggested from their anchor rate when it does not. The price on the price panel can be adjusted (−10% / −15% / −20%) before saving.</P>
        <P><B>Suggested price by day &amp; time of the service (calibration of 2026-11-30):</B> the band keys on the reservation&apos;s <B>service date and pickup time</B> — never on the moment of quoting. Each band carries two factors: the <B>modeled center</B> (the suggested price: overnight and early morning ×0.90, AM rush ×1.00 on weekdays, off-peak ×1.00, PM peak ×1.15 on weekdays and ×1.05 on weekend afternoons, evening ×0.95, late night ×0.80) and the <B>high band</B> with Miguel&apos;s own factors (AM up to ×1.35, PM up to ×1.55), which only appear with real surge; the breakdown shows the factor on the Base row and the <B>range (center – high)</B> whenever the high end exceeds the suggested price. The panel labels the figure honestly: <B>“Statistical estimate by day &amp; time of the service (base figure) — not a live market price”</B> — no platform publishes a live web price, so the form never claims one; the live, per-trip check is done case by case when each reservation comes in. If the reservation has no date/time yet, the band is computed at the <B>current time</B> and the panel says so (“Estimated at the current time — it adjusts when you set the service date &amp; time”). Early-morning and overnight bands carry a scarcity note (few cars on the road — the real price can run higher). The TLC base formula, tolls, airport fee and $5 rounding are untouched, and a client&apos;s preferential rate still wins over any calculation.</P>
        <P><B>Charges:</B> one payment-method list everywhere — Cash, Zelle, Venmo, Cash App, Square, On account (last). Paying opens the method&apos;s own panel: Zelle/Venmo/Cash App show the QR or the exact text to send; cash asks what the client handed over and computes the change; Square is a marked connection point — the real terminal connection is done later with Miguel present (his sign-in + terminal pairing code; the token lives only on the server). After every payment the receipt choice (paper / text / email / none) is recorded. The 7-day chart sums by the day the money was PAID, never the service day.</P>
        <P><B>Charges:</B> one payment-method list everywhere — Cash, Zelle, Venmo, Cash App, Square, On account (last). Cash is recorded manually. Zelle, Venmo and Cash App panels provide external transfer instructions only; they are not provider-connected or automatically verified. Confirm funds in the receiving bank/provider account before choosing MARK AS PAID. This branch's legacy Square Web Payments/invoice code is NOT ready to deploy against the current CRM database: it defines a different `crm_square_connections` schema from the Square Terminal schema already live. Do not treat Square as connected or apply the legacy migration until both paths are consolidated to one canonical encrypted OAuth vault. The separate Terminal API path in PR #95 supports card/NFC (including Apple Pay and Google Pay), not cash or Cash App Pay, and remains unconnected pending OAuth credentials and device pairing. On account is an internal receivable and stays unpaid. Text/email receipt actions are drafts or queues, not proof of delivery. The 7-day chart sums by the day the money was PAID, never the service day.</P>
        <P><B>Charges:</B> one payment-method list everywhere — Cash, Zelle, Venmo, Cash App, Square, On account (last). Cash received by Miguel is recorded through Square Payments API as <B>CASH</B> (Square Terminal itself does not accept cash); the exact cash received and any change are stored and printed on the Copiloto receipt. Square Terminal API handles card/NFC checkout. Square Invoice handles card links and Cash App Pay. For manual transfers already received outside Square, the owner confirms funds with AAL2 and enters the exact amount received; Copiloto records Zelle as Square <B>EXTERNAL / BANK_TRANSFER</B>, and Venmo or Cash App P2P as Square <B>EXTERNAL / SOCIAL</B>. These are bookkeeping records only and do not deposit funds into Square. The real tender name remains in Copiloto and its payment audit; no external transfer is mislabeled CASH. A payment is PAID only after Square returns a matching COMPLETED Payment and the owner-scoped settlement/audit write succeeds. The Terminal receipt reprint path supports verified Square Terminal card, Square Invoice card, Square Invoice Cash App Pay, Square CASH and Square EXTERNAL payment IDs; the Square-native slip is not guaranteed to print the external source name, so the Copiloto passenger receipt always retains the actual method. Physical Terminal pairing and printer behavior still require a real-device acceptance test. The separate PayPal Pay with Venmo Checkout path remains Sandbox-only and is not the same as manual Venmo P2P. On account is an internal receivable and stays unpaid. Text/email receipt actions are approved drafts/queues, not proof of delivery. The 7-day chart sums by the day the money was PAID, never the service day.</P>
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
        <P><B>More opens as a full page, its header fixed (Miguel, 2026-11-30, ~17:55 EST — raised live, with a photo):</B> the black band of the November 28 note was never actually removed: the sheet was still a bottom sheet, anchored to the bottom of the screen and capped at 78% of its height, so the top of the screen stayed a dead blurred band — measured on the app&apos;s real CSS at 390×844, the sheet began 186px below the top — and the content, taller than the sheet, was cut at the bottom. And the ✕ of November 28 lived INSIDE the scrolling area: once the content scrolled, the header scrolled away with it (measured: after scrolling to the bottom, the ✕ sat 227px above the visible area), so closing still meant flipping the page back up or down to the Close button at the end. The sheet now opens as a complete page flush with the top of the screen — the only space above its header is the phone&apos;s own safe-area inset, as everywhere else in the app — the header (handle, More title and the ✕) is fixed outside the scroll and stays visible and reachable in every scroll state, and only the content scrolls. Nothing inside More changed: same order, same texts, same colors, same items, and the bottom Close button stays. Measured on the fixed build at 390×844 and at 360×740: top gap 0px, the ✕ visible on open and still visible — unmoved — after the content is scrolled to the very bottom.</P>
        <P><B>TAX 2026 has its own way back (Miguel, 2026-11-30, ~18:00 EST):</B> TAX 2026 opens from the More menu and, once inside, had NO exit of its own — the only way back was tapping More in the bottom bar again. Miguel&apos;s order: &quot;Tiene que tener un go back inside.&quot; The screen now carries a Back button in its own header — the same circular button the sheets use, with a chevron — and that header sits outside the screen&apos;s scrolling area, so the Back is always visible, with no scrolling, in every scroll state. It returns to the More menu, which is where the screen was opened from. Nothing else on the TAX 2026 screen changed. (Checked as the representative of the screens that open from More: EXPENSES, CREDIT, DATA &amp; BACKUP and HOW IT WORKS have no back control of their own either — COPILOT AI has one, to TODAY. Same treatment for those is Miguel&apos;s call.)</P>
        <P><B>CAR MODE shows the assigned car, plate big (Miguel, 2026-11-30, ~17:44–18:10 EST):</B> the CURRENT TRIP screen (CAR MODE → Trip) showed the client, the route and the fare but never the car. It now carries an ASSIGNED CAR card under the fare: on one side the car&apos;s photo — no background, the car alone over the app&apos;s own background — and beside it the LICENSE PLATE in large type as the main element, with year · make · model and color · driver in normal size below. The car is the one saved in CRM Settings → Vehicle &amp; driver: today there is a single car and it is the assigned car for every trip; when more drivers are added, the per-trip assignment will pick from that list. The vehicle record now comes prefilled with Miguel&apos;s own car — 2025 Toyota Grand Highlander Hybrid, Black, plate T147936C — with the black three-quarter web photo he chose (verified transparent background) replacing the silver press photo in that same Settings field — no new location was created, and an identity field he never selected (his Color was empty) no longer wipes the prefill — and everything stays editable in the same form: Make and Model were already dropdowns, the Year is now a dropdown too, the plate is written, and his own photo can still be uploaded over the inserted one.</P>
        <P><B>The header&apos;s three-dots button is now labeled Settings (Miguel, 2026-11-30, ~18:12 EST):</B> the third button of the CRM header was three bare dots — nothing said what lives inside it (the Vehicle &amp; driver record AND the Payment info: Zelle, Venmo, Cash App and the rest), so opening it meant guessing. The button now carries a gear icon over the word &quot;Settings&quot;, stacked — the same icon-over-label pattern as the app&apos;s own bottom tab bar — in the same place in the row (third, after the Amani icon and the inbox with its count), with the same border and surface, and it opens the exact same Settings sheet. (A single-row &quot;gear + Settings&quot; pill was measured first and rejected on evidence: at 390–412px wide it crushed the Copiloto V7 title and clipped the date; the stacked label keeps the header intact at every phone width.) The other two header buttons did not move, nothing was reordered, and the contents of Settings did not change — only the sign on the door. (Record correction: the black Grand Highlander photo asset the CAR MODE note above points to — public/vehicle-grand-highlander-2025-black.svg — did reach the repository with the CAR MODE batch, commit 36cea174, byte-identical to the local copy; this batch changes only the header button, its style and this note.)</P>
        <P><B>The CAR MODE button is now CURRENT TRIP (Miguel, 2026-11-30, ~18:14 EST; logic audited first, at his order):</B> the button said CAR MODE but opened the current trip&apos;s screen, which confused the name with the car&apos;s record in Settings. Before changing anything, the button&apos;s logic was audited end to end: it opens one single screen — the trip in progress, with its stages, route, fare, charge and the ASSIGNED CAR card — and nothing there duplicates the Settings vehicle record (that record is the data; this screen only shows it). The logic was correct, so by Miguel&apos;s rule only the name changed: both entry points — the TODAY hero button and the reservation-detail button — now read &quot;🚗 CURRENT TRIP&quot;, the exact title the destination screen already carried. Navigation, the screen and its contents did not change; the Spanish label now also resolves through the dictionary pair the screen title already used (VIAJE ACTUAL).</P>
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

      <Section title="29. CRM TRIP DETAIL &amp; RECEIPT — IDENTICAL TO MIGUEL'S PHOTOS (2026-12-01)">
        <P><B>What changed (Miguel&apos;s order, 2026-12-01, published at once so the app review in progress sees it):</B> the CRM reservation detail and its receipt are now the screens Bruno rebuilt pixel-faithful to Miguel&apos;s own photos and Vera approved after five verification rounds — <B>Trip Detail</B> (components/copiloto/crm/trip-detail.tsx) and <B>Receipt</B> (components/copiloto/crm/trip-receipt.tsx). Opening a reservation shows the photo layout exactly: FULL ROUTE at the top, passenger card with the assigned car and the plate <B>T147936C</B> in large type, Check Flight (the flight refreshes automatically while the trip is in progress and at once with the Check Flight button), Pickup and Destination cards with their own stage buttons that change state when pressed (the two Gemini-spec deviations — one single stage button and the vertical fare list — stay REVERSED, per Miguel&apos;s final decision), the 5-step progress bar, and the fare in the photo&apos;s 4-column row (Fare / Cash / Tolls / Tip) with the tip INSIDE the total ($75 + $8 + $15 = $98, never $83). The Receipt button opens the dark Receipt screen from the photo: green check, PAID pill with its raised border, route pins, fare lines and the same $98 total, with Print Receipt / Email Receipt and the white 80&nbsp;mm thermal sheet kept only as the print output. Two points remain exactly as Vera approved them, awaiting Miguel&apos;s word: the live flight data lines under Check Flight and the CHARGE $98.00 button under the fare row — neither is in the photo and neither was removed or altered in this deployment.</P>
      </Section>

      <Section title="30. MORE SHEET — CENTERED (2026-12-01)">
        <P><B>What changed (Miguel&apos;s order, 2026-12-01, from his photo):</B> the MORE sheet no longer sits low on the screen. The overlay is now a centered flex frame with an even margin on every side, and the sheet fills at most that frame with rounded corners — no large black gap at the top and no black band at the bottom. The header stays FIXED outside the scroll, so the ✕ is always visible and reachable, and only the content scrolls: the last item and the final Close are reachable inside the sheet, nothing is cut off.</P>
      </Section>

      <Section title="31. EL LIBRO — THE LEDGER INSIDE COPILOTO, LIVE FOR REVIEW (2026-12-01)">
        <P><B>What changed (Miguel&apos;s order, 2026-12-01 — publish everything, correct from the review):</B> the Libro is now inside the app: MORE → Operations → <B>LIBRO</B> opens the book (components/libro + lib/libro: home, register, accounts, entry, inbox/tray, reconciliation, statements and the fiscal/payroll/close/audit screens), Phase 5 as signed by Dixie (suite 119/119 in its local copy). The bottom bar and the floating camera hide while the Libro is open, exactly as in its verified copy, and its exit returns to TODAY. The navigation structure of the rest of the app is untouched (menu of 6 + Cajón as approved). <B>Open data step, Miguel&apos;s own:</B> the three ledger migrations (supabase/migrations 20261129210000–210200: schema, functions, seed) travel in the repository with this deployment but are NOT applied until he pastes them in the Supabase SQL Editor (integration block C); until then the Libro runs on its on-device store and seed, and its screens are live for the review exactly as ordered.</P>
      </Section>

      <Section title="32. RESCUED WORK — TRIP REPORT PDF &amp; PUERTA ÚNICA FEE PROFILES (2026-12-01)">
        <P><B>Trip Report PDF (approved by Miguel 2026-11-24, rescued from its local folder — it had never crossed to production):</B> REPORTS now carries the Trip Report section (components/copiloto/trip-report.tsx): pick one platform or all (with a subtotal per platform) and a day or a date range, and the letter-format PDF is generated on the spot with the Island City Transit letterhead, the per-trip table (passenger, route, voucher / confirmation / reference), the period summary and the signature block — through the same clean-HTML + Print / Save as PDF mechanism as the other reports. Nothing is stored or sent by itself.</P>
        <P><B>Puerta única, phase 1 (Miguel, 2026-11-25) — the scanner side:</B> the receipt scanner now accepts a platform ONLY when the document itself evidences it (brand or base name printed on the screen): the scan API returns platformIdentified + the quoted evidence, and a company without evidence is dropped instead of guessed — a wrong guess would apply the wrong fee profile and poison Earnings → Projections → Statement. The document&apos;s own per-job fee (e.g. Classic Ryde&apos;s &quot;Owed to Base&quot;) travels with the scan and is checked against the platform fee profile (components/copiloto/fee-profiles.ts: Classic Ryde = 5% EXACT of the base fare only, tolls never discounted, verified job by job 2026-11-25; CO-OP Drive has NO profile on purpose, by Miguel&apos;s pause order). When the document does not name the platform, TODAY waits for Miguel&apos;s tap on the correct logo — nothing is filled in silence.</P>
      </Section>

      <Section title="33. COLOR TOKENS — ONE TOKEN SET FOR THE WHOLE APP (2026-12-01)">
        <P><B>What changed (Miguel&apos;s order, 2026-12-01 — publish everything, nothing left in the drawer):</B> every color in the app now lives in ONE token set — the <B>:root</B> block and the named-tone <B>@theme</B> block in app/globals.css, mirrored for code contexts in lib/theme-tokens.ts. The 1,196 hard-coded color values that were scattered across 52 files (plus the Libro&apos;s own palette in libro-ui, which now maps onto the same global tokens) were replaced by token references with the SAME values: <B>zero visual change</B> — verified by pixel-identical captures of TODAY, MONEY, Projections, EARNINGS, REPORTS, CRM and the Libro against the previous production build (the only differing pixels were the live clock digits in the MONEY footer). Bank brand colors, platform logos, per-platform chart colors and the print template keep their own colors on purpose — they are not theme. Why: when a design proposal is approved, the whole app takes the new palette by editing those three places only, in minutes, with no screen left behind on the old colors.</P>
      </Section>

      <Section title="34. PUERTA ÚNICA — THE FEE CROSS-CHECK AND PLATFORM CONFIRMATION IN TODAY (2026-12-01)">
        <P><B>What changed (Miguel&apos;s order, 2026-12-01 — publish everything, nothing left in the drawer):</B> the second half of Puerta Única now lives in TODAY&apos;s entry screen (components/copiloto/entry-screen.tsx); its server half (fee profiles, scan evidence) shipped earlier the same day. The camera door is still ONE door, but the platform is never guessed in silence: when a dispatch photo does not name its platform, the draft carries NO platform — the platform area shows the big logos and SAVE stays blocked (&quot;TAP THE PLATFORM FIRST&quot;) until Miguel taps the right logo. The fee printed on the document is crossed against the platform&apos;s fee profile (fee-profiles.ts) the moment the platform is known: if it matches (Classic Ryde = 5% of the base fare, 1¢ tolerance), the FEE box fills itself; if it does NOT match, the fee is NOT filled, a red POR CONFIRMAR banner shows both numbers, and SAVE stays blocked until Miguel taps CONFIRM (he can fix the FEE box by hand first). A platform with no profile never gets a fee applied. Nothing about manual entry changed: type the fare, pick the platform, SAVE — exactly as before.</P>
      </Section>

      <Section title="35. CLARIS ↔ SQUARE — INTEGRATION BUILD & SAFETY (2026-11-28)">
        <P>
          <B>Owner rule:</B> Claris is the main operations console; Square is the connected
          customer/payment system. Keep customer profiles, invoices, supported payments, receipts
          and reconciliation organized in Claris. Continue on PR #88 and its existing branch.
        </P>
        <P>
          <B>Environment boundary:</B> use only the new CRM Supabase project
          <B> mimgwleghecseoymgdug</B>. Never touch the legacy finance database
          <B> zrcnpmipdhpjdjkfrrgt</B>. Migrations stay staged until separately approved. Sandbox
          only: no live charges, refunds, OAuth, or customer communications during development.
        </P>
        <P>
          <B>Payment security:</B> only trusted server code may create or update payment records,
          Square IDs, provider responses or payment status. Browser sessions may read only their
          own ledger. Enforce owner-matched client/reservation foreign keys. Never store PAN, CVV,
          raw card data, OAuth tokens or unfiltered provider payloads. Card-on-file requires
          explicit buyer consent and Square's secure flow. Webhooks require signature verification
          and idempotent processing.
        </P>
        <P>
          <B>Verified starting point:</B> PR #88 is open, draft and unmerged. The original SQL
          foundation was reviewed and its client-writable payment status and weak tenant
          relationships were identified. A follow-up hardening migration is staged at
          <B> supabase/migrations/20261129020000_claris_square_payment_security.sql</B>
          (commit <B>5900f24</B>). It revokes authenticated writes, grants server-role writes,
          adds owner-matched composite references, cash consistency checks and updated_at trigger.
          It has NOT been applied to Supabase. The test-verified implementation checkpoint is <B>3539b96</B> (later commits only update documentation). GitHub Actions
          <B> Square payment security tests</B> passed (run #2) and CRM synthetic push validation
          passed (run #22). Vercel preview/deploy contexts remain blocked by a build-rate-limit failure;
          they are not green and no successful Vercel build is claimed.
        </P>
        <P>
          <B>Square OAuth PKCE foundation added:</B> staged migration
          <B> 20261129030000_claris_square_oauth_connections.sql</B> creates a private encrypted
          connection vault with no browser-role access. Added server-only admin client pinned to
          CRM Supabase host <B>mimgwleghecseoymgdug.supabase.co</B>, Sandbox-only OAuth helper,
          authenticated <B>/api/square/connect</B> and <B>/api/square/callback</B> routes,
          PKCE S256, short-lived HttpOnly state/verifier cookies and AES-256-GCM token encryption.
          Seven OAuth security regression tests are wired into GitHub Actions.
        </P>
        <P>
          <B>Not yet configured or verified:</B> no Square secrets were added. The required
          server-only variables are <B>CRM_SUPABASE_SERVICE_ROLE_KEY</B> (CRM project only),
          <B> SQUARE_ENVIRONMENT=sandbox</B>, <B>SQUARE_SANDBOX_APPLICATION_ID</B>,
          <B>SQUARE_SANDBOX_REDIRECT_URI</B> and <B>SQUARE_TOKEN_ENCRYPTION_KEY</B>. No OAuth
          connection or end-to-end Sandbox test has occurred. The migration remains staged.
          PKCE refresh-token rotation has now been implemented in
          <B> lib/square/token-service.ts</B>, using encrypted token decryption, a database lease
          to prevent concurrent use of one-time refresh tokens, token rotation persistence and a
          bounded provider request. GitHub Actions <B>Square payment and OAuth security tests</B>
          run #28 passed for commit <B>106b027</B>. Vercel is still blocked by build-rate-limit.
          No OAuth secrets are configured and no end-to-end Sandbox connection has been tested.
          A server-side customer linking foundation is also staged: exact email/phone search,
          stable idempotent Square customer creation, tenant-scoped CRM lookup and refusal to
          auto-link ambiguous matches. A database trigger prevents browser sessions from forging
          Square customer IDs or sync status. GitHub Actions <B>Square payment and OAuth security
          tests</B> run #38 passed, including five new customer-sync security tests. The customer
          endpoint is <B>POST /api/square/customers/sync</B> and is now wired to a per-client
          action in the Client detail. Settings includes a bilingual Square Sandbox connection
          panel backed by authenticated <B>GET /api/square/status</B>; it never returns tokens.
          The Square security workflow run #52 passed including the UI checks. Existing
          Square customer profiles are now updated with optimistic concurrency using the
          Square customer <B>version</B> field, and all privileged OAuth/token/customer modules
          are explicitly marked server-only. Regression tests for these protections passed in
          Square workflow run #71. CRM source build run #53 passed for the preceding UI stage;
          the latest source build run #61 was still running at the last check. CRM synthetic
          endpoint tests passed; the Next.js source build in run #53 was still running at the last
          check and must be re-checked. Vercel remains blocked by build-rate-limit.
          GitHub Actions <B>Square payment and OAuth security tests</B> run #42 passed on the
          latest PR head. CRM synthetic endpoint tests also passed; the Next.js source build in
          run #45 was still running at the last check and must be verified before claiming a
          successful build. Vercel remains blocked by build-rate-limit.
        </P>
        <P>
          <B>Square Sandbox payments added (2026-11-29):</B> the server-only
          <B> lib/square/payment-service.ts</B> calculates the charge from the CRM reservation
          itself (fare, tolls, waiting and the all-inclusive fare rule); the browser amount is
          checked but never trusted. <B>POST /api/square/payments/cash</B> records cash with
          Square's CASH tender and buyer-supplied amount. <B>POST /api/square/payments/create</B>
          accepts a Square Web Payments SDK card token and optional buyer-verification token.
          The browser uses Square's Sandbox hosted card fields and never sends PAN/CVV to Claris.
          The authenticated status route exposes only the non-secret Sandbox application/location
          identifiers needed by that SDK. <B>SQUARE_SANDBOX_LOCATION_ID</B> is a required
          server-side setting.
        </P>
        <P>
          <B>Reservation payment protection:</B> the server marks a reservation paid only after
          Square reports <B>COMPLETED</B>. APPROVED, PENDING and uncertain responses do not mark
          it paid. Idempotency is preserved across retry attempts to prevent duplicate charges.
          Cash still has a separate “Claris only” manual option, which is not represented as a
          Square payment. Staged migration
          <B> supabase/migrations/20261129050000_claris_square_reservation_payment_guard.sql</B>
          prevents browser clients from forging Square-originated reservation payment state.
          It has NOT been applied.
        </P>
        <P>
          <B>Verified CI:</B> Square security workflow run #138 passed after the payment service,
          card UI and security regression suite changes. CRM synthetic validation run #95 passed,
          including the Next.js source build with synthetic/no production credentials. Vercel
          preview/deploy contexts still fail because of the platform <B>build-rate-limit</B>;
          no deployment success is claimed. No Square Sandbox secrets are configured, and no
          end-to-end payment has been executed. All six Square migrations remain staged.
        </P>
        <P>
          <B>Webhook checkpoint (2026-11-29):</B> <B>POST /api/square/webhooks</B> validates
          Square's HMAC-SHA256 signature over the exact configured notification URL plus raw
          request body using constant-time comparison. It deduplicates event IDs in the private
          inbox, uses processing leases, maps the merchant to exactly one currently connected Sandbox CRM owner,
          checks the configured Sandbox location, matches the Square reference ID to the Claris
          ledger, and validates amount, currency, source type, buyer-supplied cash tender and change.
          Stale events and payment-status regressions are rejected even when timestamps are newer
          or missing. Only a verified <B>COMPLETED</B> payment can mark its
          matching reservation paid. Migration
          <B> 20261129060000_claris_square_webhook_inbox.sql</B> remains staged; raw event bodies
          are not stored. Required server-only settings are
          <B> SQUARE_SANDBOX_WEBHOOK_SIGNATURE_KEY</B> and
          <B> SQUARE_SANDBOX_WEBHOOK_NOTIFICATION_URL</B>, plus the configured
          <B> SQUARE_SANDBOX_LOCATION_ID</B>.
        </P>
        <P>
          <B>Executable verification:</B> <B>tests/square-webhook-executable.test.ts</B> now
          generates real HMAC signatures and exercises valid/invalid signatures, exact URL/body
          binding, event duplicate and lease recovery decisions, one-owner merchant mapping,
          payment amount/currency/tender/location matching and stale/terminal state transitions.
          The additional `tests/square-webhook-unit.test.mjs` covers cash tender/change equality and
          status regression with newer or missing timestamps. Static route/migration tests remain
          as additional regression coverage.
        </P>
        <P>
          <B>CI checkpoint:</B> Square security run #235 passed on exact PR head <B>5f741bfd</B>. CRM synthetic validation run #151 also passed on that exact head, including the scoped Square TypeScript check and Next.js source build. Vercel contexts remain blocked
          by platform build-rate-limit, so no Vercel deployment is claimed. No end-to-end
          Sandbox webhook or payment was executed.
        </P>
        <P>
          <B>Transactional webhook reconciliation (2026-11-29):</B> migration
          <B> 20261129070000_claris_square_payment_reconcile_rpc.sql</B> adds a service-role-only
          PostgreSQL RPC. It locks the payment ledger row and its owner-matched reservation with
          <B> FOR UPDATE</B>, validates the expected status/snapshot, and updates both records
          inside one database transaction. The webhook route uses it for normal reconciliation
          and stale completed-event repair. Duplicate retries are idempotent; competing stale
          writes return a retryable race result.
        </P>
        <P>
          <B>Disposable database verification:</B> a GitHub Actions workflow applies the RPC
          migration to a disposable PostgreSQL 16 service and runs SQL integration assertions
          for successful reconciliation, idempotent retry, stale compare-and-swap rejection,
          cross-tenant isolation, service-only execution privileges, and rollback of the ledger
          write when the reservation update is forced to fail. Push and pull-request PostgreSQL
          runs #1 and #2 passed on commit <B>cbf399fc</B>. Square security run #300 and CRM
          synthetic validation run #192 also passed on code checkpoint <B>24b08dc2</B>,
          including scoped Square type-check and Next.js source build. No actual CRM Supabase
          migration has been applied.
        </P>
        <P>
          <B>Invoices and receipts:</B> the CRM Charges workspace now lists Square Sandbox
          invoices read-only and retrieves receipt URLs for completed Square payments. The
          hosted invoice/receipt links are URL-validated. Claris does not create or publish
          invoices and does not send receipts by email, SMS or print. Existing Square
          connections must reconnect to grant <B>INVOICES_READ</B>.
        </P>
        <P>
          <B>Next sequence:</B> implement controlled Sandbox draft invoice creation from an
          owner-scoped Claris reservation. Add only the required <B>ORDERS_WRITE</B> and
          <B>INVOICES_WRITE</B> scopes when the order/invoice flow is ready. Create the order
          and unpublished invoice, persist their IDs idempotently, and never call
          <B>PublishInvoice</B> or send a customer communication during this phase. All seven
          migrations remain staged and unapplied. Vercel remains blocked by platform
          <B> build-rate-limit</B>; no deployment is claimed.
        </P>

        <P>
          <B>Database-level payment-state hardening (latest PR checkpoint):</B> the transactional
          reconciliation RPC now independently rejects lower-ranked payment states and any
          transition away from terminal <B>completed</B>, <B>failed</B> or <B>cancelled</B>
          statuses. This duplicates the webhook route's monotonic-state guard at the database
          boundary, so a privileged caller cannot downgrade a payment by supplying a fresh CAS
          snapshot. A disposable PostgreSQL regression assertion was added for completed → approved.
          Commits: <B>7101ca37</B> and <B>50976d17</B>. The new commit's CI is pending verification.
        </P>
        <P>
          <B>Still open:</B> the SQL suite has not yet exercised two genuinely simultaneous
          PostgreSQL sessions; reservation-paid-by-a-different-payment conflict handling needs
          explicit review; Square Sandbox OAuth/payment/webhook E2E and invoice draft creation
          remain incomplete. The PR remains Draft. All seven migrations are staged and unapplied;
          no production payment, customer communication, receipt delivery, merge or production
          deployment is authorized by this work.
        </P>

        <P>
          <B>CI correction:</B> the first PostgreSQL run after adding the database-level state
          guard exposed an outdated assertion: the new guard correctly returned <B>stale</B>
          where the older test expected <B>race</B>. The test now accepts either rejection result,
          while the dedicated completed → approved test still requires <B>stale</B>. Correction
          commit <B>f3b1c63e</B>. The corrected PostgreSQL workflow must pass before this SQL
          hardening is considered verified.
        </P>
        <P>
          <B>SQL test syntax correction:</B> PostgreSQL run #12 identified a malformed dollar
          quote in the added regression block. The block now uses the explicit <B>$test$</B>
          delimiter, committed as <B>762b0b39</B>. Awaiting the corrected exact-head PostgreSQL run.
        </P>
        <P>
          <B>Two-session concurrency test added:</B> CI now starts two independent PostgreSQL
          sessions against the same synthetic payment. Session A holds the ledger row lock while
          reconciling to completed; session B submits a stale approved event and must wait, then
          receive <B>stale</B>. Final assertions verify the payment ledger and reservation remain
          consistent. Implemented in <B>tests/square-reconcile-concurrency.sh</B> and wired into
          the disposable PostgreSQL workflow. Added, not yet CI-verified.
        </P>
        <P>
        <P>
          <B>Concurrency CI correction:</B> the first two-session PostgreSQL run reached the new
          concurrency script but failed before exercising the lock race: shell quoting stripped
          JSON property quotes from the competing session payload. Replaced the raw JSON literal
          with <B>jsonb_build_object('status', 'APPROVED')</B> to avoid shell/SQL quoting. Fix
          commit <B>33de7e24</B>. The migration and sequential SQL assertions passed in that run;
          the actual concurrent outcome is still unverified until CI reruns on the corrected head.
          PR #88 remains Draft; all seven migrations remain unapplied.
        </P>

        <P>
          <B>Concurrency test verified:</B> the corrected disposable PostgreSQL workflow
          passed on <B>33de7e24</B>. Two independent sessions exercised the same payment row:
          session A applied <B>completed</B>; session B waited for the lock and returned
          <B>stale</B>; final assertions confirmed the ledger and reservation remained consistent.
          Square security suite #317 and CRM synthetic validation #208 also passed on that
          checkpoint.
        </P>
        <P>
          <B>Reservation reference conflict hardening — CI pending:</B> review found that a
          reservation already paid under a different reference could previously be silently
          skipped while the webhook was marked processed. The RPC now returns explicit
          <B>reservation_payment_conflict</B> or <B>reservation_not_found</B>; webhook handling
          marks these permanent exceptions ignored with an auditable reason, rather than retrying
          forever. A PostgreSQL regression test protects the existing pay_ref from overwrite.
          Commits <B>e940ba8a</B>, <B>2cd3e583</B> and <B>fcd338b5</B>. Awaiting CI on the latest
          code checkpoint; do not mark this change verified yet.
        </P>
        <P>
          <B>Square invoice drafts — implementation added, CI pending:</B> Charges now includes
          a draft-invoice action for completed, unpaid reservations. The server derives the amount
          from the reservation, requires an owner-linked Square customer and Sandbox write scopes,
          creates an Orders API order plus an Invoices API <B>DRAFT</B>, and verifies the provider
          returned matching location, customer, reservation reference, order amount and invoice
          order. Delivery is <B>SHARE_MANUALLY</B>; no publish, email, SMS, charge or delivery call
          exists. New migrations <B>20261129080000</B> (invoice draft ledger) and
          <B>20261129090000</B> (atomic reservation billing-mode claim) are staged only.
        </P>
        <P>
          <B>Double-billing protection:</B> a service-only RPC locks the owner-matched reservation
          and claims either the direct-payment path or invoice path. The two endpoints use stable
          idempotent mode keys; an active/unknown payment attempt prevents invoice creation and an
          existing invoice draft prevents direct CreatePayment. The Square OAuth scope set now
          includes <B>ORDERS_WRITE</B> and <B>INVOICES_WRITE</B>; existing connections must reconnect
          to grant them. The Charges UI prompts to sync a client with Square if no Square customer
          link exists.
        </P>
        <P>
        <P>
          <B>Cash route parity:</B> the separate Square cash-payment endpoint now uses the same
          atomic reservation billing-mode claim as the card/direct-payment endpoint. It checks for
          an existing invoice draft and active payment attempt, then claims payment mode only
          after validating the client and server-derived amount. Regression coverage includes both
          direct payment entry points.
        </P>
          <B>Verification checkpoint — passed:</B> on code commit <B>8435d71f</B>, Square
          security suite <B>#396</B> passed; disposable PostgreSQL workflow <B>#87</B> passed,
          including migrations 70000–90000, RLS/privilege/idempotency tests, billing-mode exclusivity
          and two-session reconciliation concurrency; CRM synthetic validation <B>#260</B> passed,
          including Square-scoped TypeScript and Next.js production build with synthetic/no
          production credentials. The cash route parity change is included in this checkpoint.
          Earlier bootstrap issues (CRM client fixture, auth.uid helper and dollar quoting) and
          nullable invoice-ledger narrowing were corrected. Actual Square Sandbox OAuth/Orders/
          CreateInvoice E2E remains untested because Sandbox credentials are not configured; existing
          Square connections must reconnect to grant <B>ORDERS_WRITE</B> and <B>INVOICES_WRITE</B>.
          No invoice was created, published or sent. All migrations remain unapplied; PR #88 remains
          open, Draft and unmerged. Vercel deploy checks remain blocked by platform deployment limits.
        </P>
          <B>Invoice claim SQL regression — VERIFIED:</B> the test-harness issue was fixed in commit <B>57e4852e</B> by setting/resetting the synthetic service-role claim around invoice assertions. On that exact code commit, Square security suite <B>#404</B>, CRM synthetic validation <B>#268</B> (synthetic tests, Square-scoped TypeScript and Next.js build), and disposable PostgreSQL workflow <B>#97</B> all passed, including transactional SQL tests and concurrency. Documentation-only commits followed; these CI results apply to code commit 57e4852e. No live Supabase migration, Square Sandbox API call, invoice publish/send, merge or deployment occurred.
        </P>
        <P>
          <B>Preflight sequencing correction — VERIFIED CI:</B> commit <B>68c3edda</B> moved the
          reservation invoice-mode claim after Sandbox connection/scopes/location/token preflight,
          while retaining the claim before Square Order/Invoice mutations and conservative locks
          for ambiguous provider results. Regression test commit <B>48cd5db3</B> verifies the
          sequence. On code HEAD <B>48cd5db394fd3f4e78d655775e4b3b36d27cac70</B>, CRM synthetic
          validation <B>#272</B>, disposable PostgreSQL <B>#101</B>, and Square security
          <B>#410</B> all passed. This checkpoint is CI-only: no OAuth, provider E2E, migrations,
          secret configuration, publish/send, payment, deployment or merge.
        </P>

        <P>
          <B>Square Sandbox OAuth checklist — PREPARED, NOT CONFIGURED:</B> Environment/app identity,
          callback registration review, least-privilege scopes, secret names (values unset/unverified),
          webhook verification, and a controlled draft-invoice E2E test plan are documented. Square's
          OAuth redirect and Sandbox environment separation were checked against official documentation.
          External settings, secrets, OAuth, provider E2E and webhook registration still require explicit
          approval; no settings or credentials have been changed and no provider call was made.
        </P>
        <P>
          <B>Handoff:</B> a new chat must first refresh PR #88, branch head, changed files and CI,
          then read the continuity document and continue without asking Miguel to repeat these
          instructions. Never merge, apply migrations, deploy, enable live Square, charge/refund
          or send real communications without fresh explicit approval.
        </P>
        <P>
          <B>Preview callback/webhook endpoint — verified branch alias (2026-11-29):</B>
          Vercel branch metadata identifies READY Preview for PR #88 branch
          <B> feat/claris-square-customer-payments</B>. Preview URL:
          <B> https://claris-git-feat-claris-square-customer-payments-island-city.vercel.app</B>.
          OAuth callback: <B>/api/square/callback</B>; webhook URL: <B>/api/square/webhooks</B>
          on that host. Vercel target label was null; alias and Git branch metadata support the
          Preview identification. URLs and ordered Preview-only configuration plan are recorded
          in square-integration-continuity.md and Issue #87. Eight variables are enumerated;
          no secrets have been configured, read or exposed. Key generation, OAuth, webhook
          registration and E2E are not done. Keep Production untouched.
        </P>

        <P>
          <B>Preview access verification — BLOCKED (2026-11-29):</B> a non-decrypting
          Vercel environment query filtered to the exact Square feature branch returned no
          variables; all eight required names are absent in that result. An authenticated
          request to the identified Preview status endpoint returned HTTP 401
          <B> deployment_authentication_required</B>; the generated share-link fetch also failed.
          Thus the branch URL is identified but runtime reachability is not yet verified.
          No variables, secrets or Square settings were changed. Obtain an approved working
          Preview access method, then configure only branch-scoped Preview secrets. Do not
          weaken deployment protection broadly or touch Production. Issue #87 checkpoint
          comment <B>7257001642</B>; continuity doc commit <B>62eebcb4</B>.
        </P>
        <P>
          <B>Square Sandbox Preview — redeploy READY; 7 of 8 secrets present (2026-11-29):</B>
          The feature-branch Preview was redeployed from PR #88 HEAD <B>e6a6d4ad</B> and Vercel reports
          <B> READY</B>. A non-decrypting Vercel audit found seven required integration variables,
          each exactly once and Preview-only; the eighth, <B>SQUARE_SANDBOX_WEBHOOK_SIGNATURE_KEY</B>,
          is still absent. No secret values were decrypted or displayed. The initial Vercel
          <B> readable-secret</B> warning on <B>SQUARE_TOKEN_ENCRYPTION_KEY</B> was corrected:
          its type is now <B>sensitive/secret</B>, Preview-only, with no metadata security warning.
          The CRM public URL and publishable-key prerequisites are present across environments;
          the privileged CRM service key is also sensitive/secret and Preview-only.
        </P>
        <P>
          <B>Square webhook subscription — exact event types:</B> <B>payment.created</B> and
          <B>payment.updated</B>. The handler ignores all other event types as
          <B> unsupported_event</B>. Register only these two events on the Sandbox webhook using
          the documented branch Preview URL. Miguel must place the generated signature key directly
          in Vercel Preview, never in chat. Amani reports the webhook responds after temporary SSO
          disablement; this connector still receives a Vercel-layer 401 share-link error, not an
          app-level response. Issue #87 records the exact contract and audit.
        </P>
        <P>
          <B>Square integration CI — PASS:</B> on code/docs checkpoint <B>5017ae4</B>, Square
          security workflow <B>#418</B>, CRM synthetic validation <B>#280</B> (including
          TypeScript scope and Next.js build), and disposable PostgreSQL reconciliation
          <B> #109</B> all passed. This evidence applies to commit 5017ae4; later documentation
          commits are not implied to have rerun those checks. The token-encryption key was
          reclassified in Vercel as <B>sensitive/secret</B> without reading or changing its value.
          A new Preview redeploy is required after the classification update.
        </P>
        <P>
          <B>Next:</B> finish Sandbox webhook registration and signature-key provisioning, validate
          runtime configuration, then run OAuth, synthetic customer sync, Sandbox payment, signed
          webhook/reconciliation, invoice DRAFT and receipt retrieval. A redeploy after the key's
          sensitive-classification correction was blocked by Vercel HTTP 402
          <B> api-deployments-free-per-day</B> (24-hour retry window); the current READY Preview is
          still deployment <B>dpl_5EfqKAhzS1mzpfZcvQtwY6aqQK2R</B>. Retry after the quota resets or
          have the owner redeploy from Vercel. Keep PR #88 Draft/unmerged, Production untouched,
          migrations unapplied, and never publish/send invoices. Replace the Sandbox Access Token
          accidentally pasted into chat; do not search for or use it.
        </P>

      </Section>

              Island City Transit · Copiloto procedures manual · update with every rule change
      <Section title="§29 CRM V7 — Reservation Scanner (implementation checkpoint 2026-11-29)">
        <P><B>Bookings scanner:</B> the isolated audit branch adds a batch screenshot scanner with authenticated server-side AI extraction. The scanner supports review/edit and transfers data into the existing reservation form; extraction does not save bookings automatically.</P>
        <P><B>Security boundary:</B> endpoint requires a verified CRM session and a server-held AI key. This is a development checkpoint, not deployment approval. Tests, rate limiting, byte-level file validation, retention review and mobile validation remain pending.</P>
        <P><B>Data mapping:</B> fields supported by the current reservation form are prefilled; source platform, Online by, distance, duration and reference are carried in notes. Review and confirm manually. No automatic client creation or real passenger data in testing.</P>
        <P><B>Payment audit:</B> Square is currently evidenced as a simulated approval path; Zelle, Venmo and Cash App settings are destination/message/QR features without verified payment confirmation; Cash is manual and On Account is receivable tracking. No live payment test was performed.</P>
        <P><B>Continuity:</B> details and remaining gates are in docs/copiloto-v7-master/reservation-scanner-implementation-checkpoint-2026-11-29.md and PR #89. This section must be updated when verification progresses.</P>
      </Section>

      <Section title="§30 Scanner hardening update — 2026-11-29">
        <P>Image selection now matches the API allow-list (JPEG, PNG, WebP), with batch count and size checks, base64 validation, a request-body cap, timeout and provider-response validation. Numeric reservation values are normalized before form prefill. Existing clients may be matched by normalized phone or exact name; otherwise the user must choose an existing client manually.</P>
        <P><B>Verification blocked:</B> the latest Vercel commit checks returned build-rate-limit failure links; this is not evidence of a successful build. No GitHub Actions run was reported for this commit. Compilation, tests, mobile review and integration configuration remain unverified. Details in docs/copiloto-v7-master/reservation-scanner-hardening-checkpoint-2026-11-29.md.</P>
      </Section>


      <Section title="§31 — Continuity and full task status report (2026-11-29)">
        <P><B>Latest code change:</B> commit 09b7d8c1 adds server-side decoded image signature validation for JPEG/PNG/WebP, size checks and bounded/sanitized extracted fields. The scanner implementation is still not certified by a successful build or test run.</P>
        <P><B>Current status:</B> tasks remain open. Vercel checks for the PR checkpoint were blocked by the deployment rate limit (retry in 24 hours); no successful CI/build evidence was obtained. This is a quota block, not proof of code failure or success.</P>
        <P><B>Pending verification:</B> build/typecheck; synthetic scanner fixtures and multi-image deduplication; BOOKINGS/TODAY/AGENDA end-to-end; client match confirmation; shared serverless rate limiting; full image decoder safety; EN/ES, iPhone/mobile and accessibility/visual audit; payment sandbox/API/webhook and reconciliation tests. Square is simulation-only; other payment methods are manual/QR flows; On Account is receivables.</P>
        <P><B>Safeguards:</B> no live client records, real payments, production migration, deploy, merge or activation. Do not mark complete without evidence and explicit authorization for production steps.</P>
        <P><B>Continuity report:</B> docs/copiloto-v7-master/continuity-report-2026-11-29.md. Tracking remains Issue #87 and Draft PR #89.</P>
      </Section>


      <Section title="§32 — Live CRM audit and payment safety correction (2026-11-29)">
        <P><B>Repository state:</B> Issue #87 remains open. PR #89 (scanner/UI/payments) and PR #88 (Square foundation) remain Draft, open and unmerged. This branch is non-production.</P>
        <P><B>Payment safety correction:</B> the CRM checkout no longer offers a simulated Square approval that could mark a reservation paid with an SQ-SIM reference. Square checkout is explicitly unavailable until its Sandbox integration is wired and verified. Zelle, Venmo and Cash App remain manual instructions; the checkout now warns that it cannot verify receipt and requires the operator to attest that payment was checked. Cash is manually confirmed. On Account is a receivable, not a collected payment.</P>
        <P><B>Receipt truthfulness:</B> the UI no longer labels a print-dialog request as printed, a queued text as delivered, or a mailto draft as sent. Status wording now says print requested, text queued/delivery unconfirmed, and email draft requested/not automatically sent.</P>
        <P><B>Scanner and visual audit:</B> scanner code is present but remains a review-to-form prefill, not yet the requested AI-generated inbox message with retained source evidence and confirmed reservation linkage. No rendered iPhone/desktop visual or accessibility certification has been performed; code inspection alone is not a visual pass.</P>
        <P><B>Verification:</B> commits 82bb8b3 and 33f825a contain the checkout and EN/ES wording corrections. Commit 6978189 adds shared scanner validation helpers; 700dfdc wires the API to them; 90f419c adds 7 scanner unit tests; 2f49c42 fixes the CI test command. GitHub Actions #308 passed both jobs: 11/11 synthetic tests and the Next.js build on code commit 2f49c42. Browser/device visual review remains pending. No production migration, merge, deployment, live charge or customer communication was performed.</P>
        <P><B>Square PR #88 cross-check:</B> its latest head passed Square security workflow #421, disposable PostgreSQL workflow #112 and CRM synthetic workflow #283. These are synthetic/code tests only; Sandbox OAuth/provider E2E remains unperformed and the PR is not wired into this checkout. No CRM migration, live payment, merge or production deployment.</P>
        <P><B>Next:</B> finish scanner source/provenance and deduplication contract, build synthetic tests, complete On Account and payment reconciliation/receipt lifecycle, review Square PR #88 for safe wiring, then run build/CI and rendered visual/mobile/accessibility tests. See docs/copiloto-v7-master/continuity-report-2026-11-29.md and Issue #87.</P>
      </Section>

      <Section title="§33 — SMS/Amani and WhatsApp Business/ZapClaw integration audit (2026-11-29)">
        <P><B>SMS/Amani:</B> preserve the existing paired Samsung → Amani/Muse SMS path and number; do not replace it with Twilio. It is an external phone/agent path, not a verified direct CRM carrier integration. In this feature branch, /api/crm/send queues but does not send, /api/crm/send/dispatch returns 501, and the CRM has no automatic inbound SMS webhook. Recover and verify the authenticated Amani callback contract before re-enabling dispatch.</P>
        <P><B>WhatsApp Business:</B> preserve the current ZapClaw / Meta Coexistence connection. No unlink, migration, re-registration, number replacement or account change. ZapClaw supports a native webhook for all connected Business numbers; account.phone_number_id identifies each sender.</P>
        <P><B>WhatsApp Personal:</B> regular personal WhatsApp is not the Business App Coexistence product. Keep a separate/manual CRM lane; do not convert or migrate a personal number. Coexistence does not carry group messages, and it does not echo messages sent from WhatsApp for Windows or WearOS. Business App Android/iOS and WhatsApp Web echoes are supported when enabled.</P>
        <P><B>Provider contract:</B> ZapClaw events are message.received, message.echo (opt-in), message.status and account.*. Verify X-ZapClaw-Signature as HMAC-SHA256 over the exact raw body using constant-time comparison. Use data.message_id for idempotency, data.user_id (BSUID) as durable contact identity and data.from/to as optional phone/display fields. A 201 send response is not delivery confirmation; wait for message.status. Use Idempotency-Key on outbound calls.</P>
        <P><B>Code added:</B> lib/crm/zapclaw-webhook.ts (commit 75e81a9) adds isolated signature verification and event parsing. tests/zapclaw-webhook.test.ts (commit b00bb5b) adds synthetic tests. package/CI updates are in bfaa105, db14aa6 and c66bfae. GitHub Actions #315 passed 19/19 synthetic tests and the Next.js source build on the PR merge ref containing code commit c66bfae.</P>
        <P><B>Live schema/config check:</B> CRM Supabase mimgwleghecseoymgdug has crm_messages with RLS, but the live table lacks lane, ext_source, ext_id, direction and provider identity. The prepared lane migration is not in migration history. Vercel has no ZAPCLAW_* or TWILIO_* variables; CRM_SUPABASE_SERVICE_ROLE_KEY is Preview-only. No secrets were decrypted or displayed. No message was sent, no external account was changed, no migration/deploy occurred.</P>
        <P><B>Approval required before DDL:</B> proposed consolidated model adds message direction/provider/external IDs, append-only provider events, sender connection mapping and per-channel consent records. Webhook ingestion must use a narrowly scoped server-only authorization path. SMS and WhatsApp remain separate adapters; timeline may be unified and every outbound send still requires Miguel&apos;s approval. Full model and details are in docs/copiloto-v7-master/continuity-report-2026-11-29.md.</P>
      </Section>

      {lang === "es" ? (
<Section title="§34 — Separación de WhatsApp para Tax Preparation y reservas de Transporte (2026-11-29)">
        <P><B>Requisito confirmado por Miguel:</B> uno de los canales/números de WhatsApp debe atender clientes de Tax Return / Brakha Group; otro debe recibir trabajos y solicitudes de reservas de Transporte. SMS continúa por su vía Samsung → Muse/Amani. No mezclar clientes, documentos, permisos ni historiales de Tax y Transport.</P>
        <P><B>Regla de enrutamiento:</B> asignar cada WhatsApp Business sender por su phone_number_id a un único carril: Taxes o Transport Reservations. ZapClaw puede entregar varios números a un mismo webhook. Si un mismo número se comparte intencionalmente, no adivinar el negocio por el texto; dejar en revisión de enrutamiento. No modificar ni migrar números/cuentas existentes.</P>
        <P><B>Detección de reservas:</B> solo mensajes del carril Transport pueden generar una sugerencia de reserva con campos extraídos, datos faltantes y posible cliente. No guardar/confirmar ni cambiar reservas automáticamente. Tax entra a su flujo de clientes/impuestos y nunca dispara extracción de reservas. Una persona puede tener ficha en ambos negocios sin fusionar sus documentos o historiales.</P>
        <P><B>Documentación:</B> docs/copiloto-v7-master/whatsapp-business-lane-routing-2026-11-29.md. Es una decisión de arquitectura; no autoriza DDL, cambios externos ni envíos. La persistencia WhatsApp, salida y callbacks siguen pendientes de aprobación del modelo consolidado.</P>
        <P><B>CI del checkpoint:</B> GitHub Actions run 46313874865 pasó en el head 5a9714634511293285c444f5e7b55240e6926873: 19/19 pruebas sintéticas y build Next.js exitoso. Esto verifica parser/validación y compilación, no una conexión real de WhatsApp. La ruta /api/crm/incoming existe, pero no hay todavía un receptor ZapClaw que persista eventos ni un emisor WhatsApp del CRM.</P>
        <P><B>Resolver de carriles:</B> se añadieron lib/crm/whatsapp-lane-routing.ts y tests/whatsapp-lane-routing.test.ts para asignar el phone_number_id de cada número Business a Taxes o Transport Reservations. Remitente desconocido, faltante o duplicado queda sin asignar para revisión; nunca se clasifica por el texto. GitHub Actions #46314273027 pasó ambos jobs: 25/25 pruebas sintéticas y build Next.js con credenciales sintéticas. Esto valida el código, no una conexión real de WhatsApp.</P>
      </Section>
      ) : (
      <Section title="§34 — WhatsApp separation for Tax Preparation and Transport reservations (2026-11-29)">
        <P><B>Requirement confirmed by Miguel:</B> one of the WhatsApp channels/numbers must serve Tax Return / Brakha Group clients; another must receive Transport jobs and reservation requests. SMS continues on its Samsung → Muse/Amani path. Do not mix Tax and Transport clients, documents, permissions or histories.</P>
        <P><B>Routing rule:</B> assign each WhatsApp Business sender by its phone_number_id to a single lane: Taxes or Transport Reservations. ZapClaw can deliver several numbers to one webhook. If one number is intentionally shared, do not guess the business from the text; leave it in routing review. Do not modify or migrate existing numbers/accounts.</P>
        <P><B>Reservation detection:</B> only messages on the Transport lane can generate a reservation suggestion with extracted fields, missing data and a possible client. Do not save/confirm or change reservations automatically. Tax enters its own client/tax flow and never triggers reservation extraction. A person can have a file in both businesses without merging their documents or histories.</P>
        <P><B>Documentation:</B> docs/copiloto-v7-master/whatsapp-business-lane-routing-2026-11-29.md. It is an architecture decision; it does not authorize DDL, external changes or sends. WhatsApp persistence, outbound and callbacks remain pending approval of the consolidated model.</P>
        <P><B>Checkpoint CI:</B> GitHub Actions run 46313874865 passed on head 5a9714634511293285c444f5e7b55240e6926873: 19/19 synthetic tests and a successful Next.js build. This verifies parser/validation and compilation, not a real WhatsApp connection. The /api/crm/incoming route exists, but there is still no ZapClaw receiver that persists events nor a CRM WhatsApp sender.</P>
        <P><B>Lane resolver:</B> lib/crm/whatsapp-lane-routing.ts and tests/whatsapp-lane-routing.test.ts were added to assign each Business number's phone_number_id to Taxes or Transport Reservations. An unknown, missing or duplicate sender stays unassigned for review; it is never classified by the text. GitHub Actions #46314273027 passed both jobs: 25/25 synthetic tests and a Next.js build with synthetic credentials. This validates the code, not a real WhatsApp connection.</P>
      </Section>
      )}

      <Section title="§35 — WhatsApp ingestion schema proposal and safety gate (2026-11-29)">
        <P><B>Repository audit:</B> crm_messages already exists. Prepared migration 20261128143000 adds lane/fn/ext_source/ext_id, but its CHECK currently allows sms_transport / wa_business_transport / wa_personal and does not match the new resolver's taxes / transport_reservations values. Another prepared migration adds direction/chat/status fields. The generic /api/crm/incoming endpoint does not verify ZapClaw HMAC or resolve sender phone_number_id; it cannot be reused as the ZapClaw Business endpoint without a security redesign.</P>
        <P><B>Proposed model:</B> reuse crm_messages; add provider/sender identity/provider timestamp/media/routing/delivery metadata; add owner-managed crm_channel_connections for exact phone_number_id → lane mapping; append-only crm_message_events for delivery/account callbacks; and crm_channel_consents for per-business/per-channel opt-in and revocation. Idempotency includes owner + provider + sender ID + external message ID.</P>
        <P><B>Business boundary:</B> canonical lanes are taxes, transport_reservations, sms_transport and wa_personal. Tax messages must not link to Transport crm_clients/reservations or run reservation extraction; Tax client/document storage requires its own separately authorized domain. Unknown/duplicate sender IDs go to quarantine, never guessed from text.</P>
        <P><B>Security:</B> exact raw-body HMAC verification, bounded parsing, server-only sender lookup and narrowly scoped webhook database permissions. Do not grant anonymous broad INSERT access or expose service-role credentials. Outbound remains explicit-owner-approval only; provider accepted/delivered/read remain separate statuses.</P>
        <P><B>Approval gate:</B> Miguel approved the design for technical implementation. Complete proposal: docs/copiloto-v7-master/whatsapp-ingestion-schema-proposal-2026-11-29.md. No DDL/migration, live DB change, ZapClaw configuration, secret/number change, message send, merge or deployment has been performed; database execution remains gated on confirming live migration history and the final least-privilege authorization path.</P>
      </Section>


      <Section title="§36 — Transport WhatsApp: dispatch job offers vs customer requests (2026-11-29)">
        <P><B>Owner clarification:</B> Transport WhatsApp has two separate work queues, distinct from Tax: (1) job-search / dispatcher broadcast sources where other companies or dispatchers announce work for the driver to accept; (2) direct Transport customer conversations where customers request, change or confirm a ride/service.</P>
        <P><B>Two-level routing:</B> first map the Business phone_number_id to Transport; then map the exact provider chat/conversation ID to job_broadcast or customer_inbox. Do not classify by message wording. Unknown, missing, disabled or duplicate chat IDs go to manual routing review.</P>
        <P><B>Job Offer Review:</B> capture original message/source and build a checklist: dispatcher/company, date/time, pickup, destination/stops, passengers, vehicle/service needs, fare/tolls/wait terms, availability/conflicts, and owner accept/decline/clarify decision. AI may prepare a draft only. Explicit owner acceptance is required before creating a work/reservation record.</P>
        <P><B>Customer Request Review:</B> direct customer messages create a separate request/reservation draft with missing details and possible client match. Owner confirms before saving/updating a reservation. Tax messages never enter either Transport queue.</P>
        <P><B>Provider limitation:</B> existing procedures note that WhatsApp Business Coexistence does not carry group messages. Automatic monitoring of dispatch groups/broadcast lists is therefore conditional on verifying ZapClaw/Meta support for each exact source and its stable chat ID/webhook events. If unsupported, use a provider-supported forwarding/manual-share path or separately approved integration; never scrape personal chats or bypass provider controls.</P>
        <P><B>Code:</B> parser now captures optional chat/conversation ID, name and type. whatsapp-chat-routing.ts resolves only configured source IDs; createTransportJobOfferDraft creates a source-linked review checklist and never accepts work. Synthetic tests added and CI updated; latest PR-head CI is pending. No live provider/group test, DB migration, message send, job acceptance, reservation save, merge or deployment has occurred.</P>
        <P><B>Schema:</B> updated proposal adds crm_whatsapp_chat_sources and provider chat provenance to crm_messages. Full details: docs/copiloto-v7-master/whatsapp-ingestion-schema-proposal-2026-11-29.md.</P>
      </Section>
      <Section title="§37 — Latest PR-head CI and reservation scanner native-inbox next steps (2026-11-29)">
        <P><B>Latest source verification:</B> PR #89 head 0710e0dc93763eabeae30e98e0ef0aa912e0637b was included in merge ref 25e5ac0eacbffe7e6b68dbb0206fe0946c180472. GitHub Actions run 46315744310 completed both jobs SUCCESS: 31/31 synthetic tests passed and the Next.js production source build passed with synthetic/no production credentials. The build log states TypeScript validation is skipped by the project's build configuration; this is not a typecheck. Run 46315657190 also completed both jobs SUCCESS on the code checkpoint including commit 28a2731ce8836c531b570c5a3969c26059271815.</P>
        <P><B>Deployment status:</B> Vercel preview/deployment checks remain blocked by deployment-rate quota. GitHub Actions success is not a preview or production deployment. PR #89 remains OPEN / DRAFT / UNMERGED; PR #88 remains separate. No merge, deployment, migration, secret configuration, live payment or customer contact occurred.</P>
        <P><B>Scanner current gap:</B> the existing AI Reservation Scanner still returns editable extraction results and opens the reservation form; it does not yet create a native pending CRM message, retain private screenshot evidence, or provide durable first-class source/provenance and deduplication. The next implementation must create a pending Transport reservation-review message, store evidence under the authenticated owner's private Storage folder, add source type/platform/reference plus structured extraction and conservative deduplication, and require the owner to save the existing reservation form before linking the message to a reservation. No automatic client/reservation creation.</P>
        <P><B>Schema approval gate:</B> prepare an additive migration proposal and test it synthetically only. Do not execute SQL or alter live Supabase until Miguel approves the exact migration. Preserve the current private owner-folder Storage policy; use signed URLs only.</P>
        <P><B>Remaining gates:</B> scanner semantic dedup/E2E and evidence-failure tests; rendered iPhone/desktop, EN/ES and accessibility audit; safe Square PR #88 wiring and Sandbox E2E after explicit setup authorization; Cash/Zelle/Venmo/Cash App/On Account lifecycle, reconciliation and receipt E2E. No completion claim until each has direct evidence.</P>
      </Section>
      <Section title="§38 — Reservation Scanner native message, private evidence and deduplication proposal (2026-11-29)">
        <P><B>Current gap:</B> the scanner still returns editable extraction results and opens the reservation form; it does not yet create a native pending CRM message or persist private screenshot evidence and first-class source provenance.</P>
        <P><B>Canonical design:</B> reuse crm_messages. A scan creates a pending inbound Transport reservation-review item with source_type=reservation_scan, lane=transport_reservations and channel=Other. Persist source platform/reference, immutable original extraction, owner-reviewed extraction, private evidence metadata and hashes. No second inbox or scanner-only table.</P>
        <P><B>Evidence:</B> reuse the existing private crm-client-photos bucket under the authenticated owner's first folder segment, with paths under reservation-scans/ and short-lived signed URLs. Original screenshot bytes remain private; no public bucket or URL. Verify the live bucket and owner-folder policies before enabling.</P>
        <P><B>Deduplication:</B> server-computed SHA-256 booking key prefers platform + stable reference; otherwise it requires passenger identity, service date/time and pickup/drop-off. Weak identity never auto-merges. Exact screenshot hash overlap is a manual-review warning. A partial unique index prevents concurrent duplicates for strong keys.</P>
        <P><B>Human confirmation:</B> scanner creates only a pending message. Miguel reviews/edits, selects or explicitly creates a client file, opens the existing reservation form and presses Save. The message links to the reservation only after that save succeeds. No automatic client or reservation creation.</P>
        <P><B>Lane compatibility:</B> the prepared 20261128143000 migration allows only sms_transport / wa_business_transport / wa_personal. The proposed canonical lanes also include taxes and transport_reservations; retain wa_business_transport as a legacy compatibility value and do not rewrite existing rows.</P>
        <P><B>Approval gate:</B> the design and exact SQL proposal are in docs/copiloto-v7-master/reservation-scanner-provenance-dedup-proposal-2026-11-29.md and docs/copiloto-v7-master/reservation-scanner-provenance-migration-proposal-2026-11-29.sql. The SQL is outside supabase/migrations and has NOT been executed. Read-only live schema/migration reconciliation and Miguel's explicit authorization are required before any DDL or Storage change.</P>
        <P><B>Latest code CI before proposal-only docs:</B> run 46316553799 completed 31/31 synthetic tests and Next.js source build SUCCESS on c7e2d6a. TypeScript validation is skipped by the configured build; this is not a typecheck. New proposal commits require a fresh CI result.</P>
        <P><B>Square cross-check:</B> PR #88 head 2cc13e4 has successful Square security, disposable PostgreSQL and CRM synthetic workflows. Sandbox OAuth/customer/payment/webhook/invoice/receipt E2E remains unrun; required secrets remain unconfigured.</P>
      </Section>
      <Section title="§39 — CLARIS ↔ SQUARE — integrated Sandbox foundation and checkout (2026-11-29)">
        <P><B>Branch integration:</B> PR #89 now includes the code foundation from PR #88 on the non-production reservation-scanner branch. PR #88 remains a separate OPEN / DRAFT / UNMERGED review; this is a feature-branch code integration only, not a PR merge or production merge.</P>
        <P><B>Checkout:</B> Square card checkout uses the Square Sandbox Web Payments SDK, browser tokenization and buyer verification, then a server-only payment endpoint. The server derives the charge from the owner-scoped reservation, checks idempotency and billing-mode conflicts, and marks the reservation paid only after a verified COMPLETED provider result. Unknown/pending results remain unconfirmed and must not be retried with a new key.</P>
        <P><B>Cash and manual methods:</B> Cash has a distinct Square Sandbox recording action and a separate Claris-only manual confirmation. Zelle, Venmo and Cash App remain manual-confirmation only; no app/bank receipt is inferred. Receipt labels state requested/queued, not delivered/sent. Email is only a draft/mailto action; SMS remains in the approved outbox.</P>
        <P><B>Customers, invoices and receipts:</B> Settings includes the Square Sandbox connection panel; client detail includes explicit customer sync with exact-match/ambiguity safeguards. Charges renders the read-only Sandbox invoice list, creates only an unpublished draft invoice, and retrieves a receipt URL for completed Square payments. No invoice publish/send or customer communication is exposed.</P>
        <P><B>Security foundation:</B> Sandbox-only OAuth PKCE, encrypted server token vault, serialized refresh rotation, owner-scoped customer/reservation checks, service-role payment ledger, server-derived amount, idempotency, signed webhook validation and transactional PostgreSQL reconciliation are included. Square provider calls remain hard-pinned to Sandbox.</P>
        <P><B>Migration status:</B> nine Square SQL migrations are staged in the branch and have NOT been applied to CRM Supabase. They require separate review and explicit approval. Do not confuse the CRM database mimgwleghecseoymgdug with the legacy finance database zrcnpmipdhpjdjkfrrgt.</P>
        <P><B>Verification:</B> PR #88 code head 2cc13e4af41eaffb6f19a23eb1aa0f680a7c2d08 passed Square security #421, disposable PostgreSQL reconciliation #112 and CRM synthetic validation #283. These are CI/synthetic results, not provider E2E. No Sandbox OAuth, customer sync, payment, webhook, invoice or receipt E2E has run because required server-side Sandbox secrets are not configured. Vercel preview/deployment remains rate-limited.</P>
        <P><B>Safety gate:</B> no secret configuration, OAuth handshake, real payment, refund, invoice publish/send, customer communication, live migration, PR merge or deployment has occurred. Obtain explicit authorization before any of those operations.</P>
      </Section>
      <Section title="§40 — WhatsApp Tax client workflow and channel verification (2026-11-29)">
        <P><B>Owner-approved Tax classification:</B> each Tax client is enrolled once inside Copiloto as CLIENTE TAX, because ZapClaw does not expose individual WhatsApp Business contact labels as a CRM routing field. The Brakha Group identity belongs only to Tax; Island City Transit remains the Transport identity. Never attach Tax messages to Transport client/reservation records.</P>
        <P><B>Identity resolution:</B> route by exact Business sender phone_number_id, then prefer the provider contact ID/BSUID and use a unique normalized phone only as fallback. Unknown, duplicate, disabled or ambiguous contacts stay in review. Never classify from message text or display name. The pure resolver lib/crm/whatsapp-tax-contact-routing.ts and synthetic tests were added. GitHub Actions run #46317778129 on checkpoint 12f083b015bfea088860e80823bc5f6c838a46dc passed 38/38 synthetic tests, including BSUID/phone fallback, cross-account isolation, duplicates and conflicting identifiers. The scoped CRM/Square TypeScript check and Next.js source build passed; disposable PostgreSQL reconciliation run #46317778128 and Square security run #46317778133 also passed. This helper is not yet wired to a webhook, cloud registry or UI.</P>
        <P><B>Calls:</B> ZapClaw Coexistence does not deliver voice/video call events through its API. Do not claim automatic call capture. Planned safe interim: manual Log missed call / Call back follow-up on the Tax contact. Automatic call ingestion needs a separately approved call-capable provider/integration.</P>
        <P><B>ZapClaw dashboard setup — pending receiver:</B> after a dedicated HMAC-SHA256 webhook route exists and passes synthetic tests, configure its public HTTPS native webhook; record exact phone_number_id for each existing Tax/Transport Business number; enable message.received and message.status; opt in to message.echo; keep account.* alerts. Keep existing numbers/Coexistence links. Echoes are supported from Android/iOS Business App and WhatsApp Web, not WhatsApp for Windows/WearOS. Groups, view-once and ephemeral messages are unsupported in Coexistence.</P>
        <P><B>SMS/Amani:</B> preserve the paired Samsung S26 Ultra → Muse/Amani channel and do not substitute Twilio. In the current PR branch /api/crm/send only queues; /api/crm/send/dispatch returns 501 phone_dispatch_not_connected. The actual phone worker/authenticated callback contract is not in this repository and remains open in Issue #85. No SMS sent/delivered claim without authenticated device dispatch and a real carrier receipt.</P>
        <P><B>Current status:</B> Tax contact resolver implemented; synthetic CI pending. Tax contact registry/RLS, Brakha logo asset, Tax inbox UI/reply workflow, manual callback UI, ZapClaw webhook receiver/configuration and WhatsApp E2E are not implemented. SMS/Amani recovery and E2E are blocked pending contract recovery. See docs/copiloto-v7-master/whatsapp-tax-client-and-channel-verification-2026-11-29.md for settings checklist and acceptance sequence. No DDL, secrets, live configuration, customer message, merge or deployment performed.</P>
      </Section>
      <Section title="§41 — Integrated PR #88 Square foundation and exact-head CI verification (2026-11-29)">
        <P><B>Feature-branch integration:</B> PR #89 includes the 54-file Square foundation snapshot from PR #88 in non-production commit 8e4a629bddf33a85a927ec046759a825043f75da. This is a normal feature-branch integration commit, not a PR merge; PR #88 and PR #89 both remain OPEN / DRAFT / UNMERGED.</P>
        <P><B>UI wiring:</B> reservation checkout uses SquareCardCheckout (Sandbox SDK tokenization + buyer verification + server-only payment route); cash has separate Square Sandbox record and Claris-only manual confirmation; Settings shows the Square Sandbox connection panel; Client detail has explicit customer sync; Charges renders Square Sandbox invoice list, unpublished DRAFT creation and receipt retrieval for completed Square payments. Zelle/Venmo/Cash App manual-confirmation warnings and honest receipt labels were preserved. The simulated Square approval copy was removed.</P>
        <P><B>Exact-head CI:</B> current PR #89 head 12f083b015bfea088860e80823bc5f6c838a46dc passed CRM synthetic run 46317778129 (**38/38**), Square security run 46317778133 (**SUCCESS**) and disposable PostgreSQL reconciliation run 46317778128 (**SUCCESS**). The Next.js source build passed and all Square API routes were included in the build. The scoped TypeScript gate found no errors in the changed CRM/Square integration scope; repository-wide tsc still reports unrelated legacy errors outside that scope.</P>
        <P><B>Environment and provider E2E:</B> nine Square migrations are staged and unapplied. Server-only Sandbox secrets remain unconfigured. No OAuth, customer sync, payment, webhook, invoice or receipt provider E2E has run. Vercel preview/deployment remains blocked by build-rate quota.</P>
        <P><B>Scanner still open:</B> the current AI Scanner is not yet a native CRM message and does not yet retain private evidence. Its source/provenance/dedup design and exact SQL proposal are prepared, but SQL is outside supabase/migrations and has NOT been executed. Miguel's explicit approval after read-only schema/migration and Storage-policy reconciliation is required before DDL.</P>
        <P><B>Safety:</B> no migration, secret configuration, OAuth, real payment/refund, invoice publish/send, customer contact, PR merge or deployment occurred.</P>
      </Section>
      <Section title="§42 — Cross-channel origin rules and unfinished visual/payment certification (2026-11-29)">
        <P><B>Separate WhatsApp businesses:</B> Tax Preparation and Transport use separate Business numbers and CRM lanes. Route by exact provider phone_number_id/sender-account identity, never message text or display name. Tax requires owner-enrolled CLIENTE TAX identity, BSUID first and unique normalized phone fallback; unknown, duplicate, disabled or conflicting matches stay in review. The pure resolver has 38/38 synthetic tests, but it is not yet wired to the webhook, cloud registry or Tax inbox UI.</P>
        <P><B>Transport message classes:</B> direct customer requests/changes/confirmations belong to the Transport conversation/reservation flow. Dispatch/job offers belong to a separate review queue and must not auto-create a client or reservation. ZapClaw Coexistence currently documents group messages as unsupported; if offers arrive only in groups, a group-capable approved provider/API path is required.</P>
        <P><B>Platform import versus direct customer:</B> an Uber/Lyft/other-platform screenshot is a platform-imported reservation, not a WhatsApp conversation. Do not require or fabricate passenger phone when it is absent from the platform source; an owner-created minimal CRM client file may have a blank phone. Direct customer reservations must retain the contact requirements needed for follow-up. Current Client save permits blank phone, but ReservationFormSheet validation is not yet origin-aware and does not enforce different requirements; this remains a code task.</P>
        <P><B>Scanner grouping and schedule:</B> one booking may span complementary screenshots; one screenshot may contain multiple bookings. Confirm image-to-booking grouping before saving. Preserve Online by, source platform/reference, booking time, pickup time and estimated arrival as distinct structured fields; order reservations and detect schedule conflicts. This is not yet implemented/certified end-to-end.</P>
        <P><B>Visual audit — NOT DONE:</B> no rendered end-to-end audit certifies TODAY, CLIENTS, BOOKINGS, AGENDA, MESSAGES, CHARGES, SETTINGS, forms/modals, typography, spacing, alignment, iPhone responsiveness, accessibility or complete EN/ES quality. A source build is not visual certification.</P>
        <P><B>Payment audit — NOT DONE:</B> six methods are in scope: Cash, Zelle, Venmo, Cash App, Square and On account. Square code is integrated but has no provider E2E. Cash lifecycle/reconciliation/receipts remain to verify; Zelle/Venmo/Cash App are manual confirmation only; On account lifecycle is not certified. Receipt generation, payment/reservation association, history and actual delivery are not fully certified. Never label queued/requested as sent/delivered.</P>
      </Section>
      <Section title="§43 — AI Reservation Scanner native CRM message implementation (2026-11-29)">
        <P><B>Owner approval:</B> Miguel approved the source/provenance/deduplication design and exact SQL proposal for non-production implementation. This is NOT authorization to execute SQL. The migration remains a proposal and the endpoint is schema-gated.</P>
        <P><B>Native inbox:</B> extraction results now require explicit per-booking screenshot grouping and can be saved as one native CRM message per booking in a dedicated AI Scanner lane, separate from SMS/WhatsApp. Scanner messages have no reply composer or Approve &amp; Queue action. Original AI extraction and owner-reviewed values are separate; source metadata preserves platform, external reference, booking creation time, Online by, pickup time, estimated arrival and image indices.</P>
        <P><B>Private evidence:</B> the authenticated persistence endpoint uploads original screenshots to the existing private crm-client-photos bucket under the signed-in owner's folder, with upsert=false and compensation cleanup on partial failure. It stores hashes and metadata, not image bytes in Postgres. The inbox obtains 5-minute signed URLs through the authenticated browser session. No service-role key is used.</P>
        <P><B>Deduplication:</B> server-computed owner-scoped platform/reference or conservative composite fingerprint; weak identity stays NULL. Same-batch retries use a unique owner-scoped scan_attempt_key index, different bookings can cite the same screenshot, and cross-batch exact-image overlap is flagged needs_review rather than auto-merged.</P>
        <P><B>Human confirmation:</B> scanner never creates a client or reservation. Review opens the existing reservation form; owner must select/create the client file and press Save. Only successful Save links the source and marks it linked. A linked source cannot create a second reservation; the SQL proposal adds reverse one-to-one protection.</P>
        <P><B>Verification:</B> synthetic CRM suite on workflow run 46321462856 passed 44/44 at checkpoint a32579b65ae60e41ce0c3f120e32e31c3affa055; source build/typecheck is still in progress. No live schema, Storage, screenshots, DB persistence or reservation E2E was exercised. The persistence route returns 409 until the approved migration exists.</P>
        <P><B>Safety:</B> no SQL/migration execution, real customer data, production deployment, merge, secret setup, payment or customer contact occurred.</P>
              <P><B>Live CRM schema/security audit:</B> five migrations are applied. crm_messages has no lane/fn/direction or scanner provenance columns yet, so the persistence endpoint correctly remains HTTP 409 until a separately authorized migration. Read-only audit found five applied migrations; live crm_messages lacks lane/fn/direction and scanner provenance columns, so the route correctly remains schema-gated. The crm-client-photos bucket is private and owner-folder Storage policies were verified. A separate high-priority finding exists: crm_messages has an anon INSERT grant and a WITH CHECK(true) policy plus a SECURITY DEFINER owner-fill trigger. This can bypass the route-level webhook secret if the table is reachable through the Data API. It is documented in crm-messages-anon-insert-security-finding-2026-11-29.md and must be resolved before production; no policy or trigger was changed.</P>
</Section>
      <Section title="§44 — CRM sync dependency ordering for scanner reservation links (2026-11-29)">
        <P><B>Foreign-key-safe order:</B> CRM sync now ensures the selected client exists in Supabase before a reservation is upserted, and ensures both client and reservation are confirmed in the cloud before a linked scanner source message is upserted. Order is Client → Reservation → linked source message.</P>
        <P><B>Fail-closed behavior:</B> if parent hydration or sync is incomplete, the linked scanner message remains dirty and is not marked as synced. Scanner source rows are processed separately from legacy conversation rows and never pass through the column-stripping fallback.</P>
        <P><B>Verification:</B> this ordering is code-complete on the feature branch; The latest code checkpoint 557e4b75fa42b7cd9f5aff1311ad4cd0b3a89682 passed CRM synthetic workflow 46323839138 (45/45), Square security 46323839243, disposable PostgreSQL 46323839150, Next.js source build and changed-scope TypeScript (no changed CRM/Scanner/Square/crm-screen errors). This includes the messagesPending retry guard. No live row, migration or customer record was created.</P>
      </Section>
      <Section title="§45 — Secure incoming CRM webhook remediation (2026-11-29)">
        <P><B>Security correction in development:</B> the former incoming route used a static x-webhook-secret and the publishable-key client. It is replaced on PR #89 with a server-only CRM admin writer gated by timestamp-bound HMAC-SHA256 over the exact raw body, five-minute clock-skew validation and exact provider-account-to-owner/lane mapping. Payload-supplied owner IDs are never trusted.</P>
        <P><B>Fail-closed schema gate:</B> the route requires canonical lane/fn/direction plus provider_account_id and external_message_id. Until the separate schema change is authorized and applied, it returns HTTP 409 before writing. Durable duplicate suppression requires the proposed owner-scoped unique index.</P>
        <P><B>SQL remains unexecuted:</B> the separate proposal is in crm-webhook-anon-insert-remediation-proposal-2026-11-29.sql outside supabase/migrations. It proposes dropping crm_messages_anon_insert, revoking anon INSERT and adding provider event identity fields/index. The live owner-fill trigger is not changed until its exact function body is re-inspected. No secrets or provider mappings were configured.</P>
        <P><B>Verification:</B> exact head 1ff5c3d1f661eaf61098d8fbc133a9ffd2c43fca passed CRM synthetic workflow 46327721920 (51/51), Next.js source build and changed-scope TypeScript. Square security 46327721916 and disposable PostgreSQL reconciliation 46327721951 also succeeded. Route-level mocked Supabase tests remain pending. Vercel remains rate-limited; no preview/deployment is claimed. No database, customer data, provider, payment, deployment or merge action occurred. Separate explicit approval remains required for SQL execution.</P>
      </Section>
      <Section title="§46 — Incoming CRM webhook mocked endpoint verification (2026-11-30)">
        <P><B>Testable route boundary:</B> the Next.js route delegates to lib/crm/incoming-webhook-handler.ts, a framework-independent handler with an injected admin-client factory. Tests use a mocked Supabase query builder only; no live database is contacted.</P>
        <P><B>Endpoint coverage:</B> 12 new cases verify HMAC rejection before DB access, unknown provider account, missing provider message ID, absent admin writer, missing schema/no INSERT (409), duplicate lookup, correct Transport write, isolated Tax owner/lane, unique-index race (23505), controlled database failure, non-string channel rejection and idempotency lookup failure. A conflicting payload user_id is explicitly ignored.</P>
        <P><B>Exact-code verification:</B> latest code checkpoint 19ce75d7742c6aea837905e1424bd6cfca33657f passed CRM synthetic workflow 46329097223 (**63/63**), changed-scope TypeScript and Next.js source build. Disposable PostgreSQL reconciliation 46329097172 (including concurrent-session test) and Square security 46329097206 also succeeded.</P>
        <P><B>Remaining database gate:</B> route stays HTTP 409 until the separately authorized schema change is applied. No SQL, migration, live Supabase request, policy/grant/trigger update, secrets, provider setup, customer data write, payment, deployment or merge occurred. PR #89 remains OPEN / DRAFT / UNMERGED.</P>
      </Section>
      <Section title="§47 — Live CRM webhook trigger and anonymous INSERT audit (2026-11-30)">
        <P><B>Fresh read-only audit:</B> confirmed the dedicated CRM project is active on PostgreSQL 17. The live crm_messages table still lacks lane/fn/direction/provider_account_id/external_message_id, so the webhook route correctly returns HTTP 409 before writing.</P>
        <P><B>Policy and grants:</B> RLS is enabled. The anon role has an explicit table INSERT grant and a permissive crm_messages_anon_insert policy with WITH CHECK (true). No PUBLIC table INSERT grant was found. Authenticated owner policies enforce auth.uid() = user_id.</P>
        <P><B>Exact owner trigger inspected:</B> crm_messages_fill_owner is a BEFORE INSERT SECURITY DEFINER trigger with fixed search_path. It preserves a supplied user_id and only fills the owner when user_id is NULL. Its function ACL includes EXECUTE for PUBLIC/anon/authenticated. The current remediation does not replace this trigger; the demonstrated anonymous write exposure is closed by dropping the anon INSERT policy and revoking anon table INSERT. Function ACL tightening remains a separate least-privilege review and must be tested for trigger compatibility before any change.</P>
        <P><B>Migration and safety:</B> five migrations are applied. The corrected remediation SQL remains outside supabase/migrations and is NOT EXECUTED. This audit used catalog/metadata reads only; no row data, SQL mutation, grants, policies, trigger, secrets, provider, payment, deployment or merge changed.</P>
      </Section>
      <Section title="§48 — Final review package for anonymous webhook INSERT remediation (2026-11-30)">
        <P><B>Two separately authorized changes:</B> the Scanner schema migration must supply lane, fn and direction. The webhook remediation SQL adds only provider_account_id and external_message_id, creates the owner-scoped unique event index, and removes the anon INSERT policy/grant. The SQL now aborts if its Scanner schema dependency is missing or RLS is disabled.</P>
        <P><B>Review gates:</B> fresh project-ref confirmation; column types; RLS; exact grants/policies; trigger/function body and ACL; duplicate provider event preflight; existing index definitions; and PostgREST schema cache. Postflight verifies anon has no INSERT, authenticated owner policies are unchanged, the unique index is correct, synthetic owner/lane isolation passes, and PostgREST recognizes the schema.</P>
        <P><B>Recovery:</B> pre-COMMIT errors roll back transactionally. After COMMIT, never restore anon INSERT or recreate the permissive policy. Stop provider delivery/keep the route disabled and repair forward. Keep additive columns/index rather than dropping possible event data.</P>
        <P><B>Authorization:</B> review package only. No SQL/migration or live database mutation was executed. Scanner schema and webhook remediation remain separate approval items; PR #89 remains OPEN / DRAFT / UNMERGED.</P>
      </Section>
      <Section title="§49 — Exact-head CI verification for webhook remediation review (2026-11-30)">
        <P><B>Verified head:</B> 17bd1bba87156c343bb4ec452a7329ef549df9d0. At verification, PR #89 was OPEN / DRAFT / UNMERGED.</P>
        <P><B>CRM synthetic:</B> workflow 46330482862 passed 63/63, including mocked incoming webhook route coverage; no live Supabase request.</P>
        <P><B>Next.js source build:</B> job 141558908718 SUCCESS; compiled the incoming webhook and reservation-scan persistence routes. The workflow skips its separate full TypeScript validation, so this is not a repository-wide TypeScript certification.</P>
        <P><B>Disposable PostgreSQL:</B> workflow 46330482831 SUCCESS. <B>Square payment/OAuth security:</B> workflow 46330482884 passed 16/16.</P>
        <P><B>Vercel:</B> the four project checks are blocked by the platform build-rate quota. No preview or deployment is claimed.</P>
        <P><B>Safety:</B> these results apply to the exact head above. A subsequent documentation commit creates a new head and has no fresh CI claim until its own runs finish. No SQL/migration, live DB mutation, policy/grant/trigger change, secret/provider setup, customer-data operation, payment, merge or deployment occurred.</P>
      </Section>
      <Section title="§50 — Reservation Scanner migration read-only technical review (2026-11-30)">
        <P><B>CI exact checkpoint:</B> head f96297efb8be01c901011f5c1ac22b6851e18948 passed CRM synthetic 63/63, Next.js source build, disposable PostgreSQL and Square security 16/16. Subsequent docs head has no fresh CI claim.</P>
        <P><B>Fresh catalog review:</B> Scanner schema fields are still absent from CRM. RLS is enabled; authenticated policies remain owner-scoped; the anonymous INSERT policy/grant remains a separate security blocker. Client/reservation UUIDs and owner composite foreign keys are confirmed. Existing channel CHECK is compatible with Scanner channel Other.</P>
        <P><B>Review conclusion:</B> additive provenance schema, dedupe/attempt keys, JSON checks and one-to-one link design are reviewable, but not execution-ready. Refinements required: conservative direction backfill using all send-state indicators; synthetic-volume lock-duration rehearsal; stable fingerprint/attempt-key and race validation; private evidence path/ownership validation; route/DB invariant and composite-FK isolation tests.</P>
        <P><B>Review note:</B> docs/copiloto-v7-master/reservation-scanner-migration-read-only-review-2026-11-30.md. No DDL/DML, row content, Storage upload, permission/trigger, provider, customer operation, deployment or merge was performed. Anon INSERT remediation remains separate.</P>
      </Section>

      <Section title="§51 — Awaiting CI and separate database-migration approvals (2026-11-29/30)">
        <P><B>Checkpoint reported by Miguel:</B> documentation continuity updated; PR #89 and Issue #87 updated; 63 synthetic webhook tests passed. Additional CI checks were still running at the close of that review. Treat the 63/63 result as reported evidence and do not infer completion of all CI gates.</P>
        <P><B>Current hold:</B> wait for the remaining CI checks to finish and review the results at the exact PR head. The two proposed database changes remain separate review/approval items. No SQL or migration was executed, no permissions were changed, no deployment occurred and PR #89 was not merged.</P>
        <P><B>Next decision:</B> review each database change independently, including exact SQL, dependency/schema preflight, RLS and grants, isolation tests, rollback/recovery plan and acceptance evidence. No approval is implied by this checkpoint.</P>
        <P><B>Continuity:</B> keep Issue #87 as the master task and PR #89 as the review artifact; record the CI final state, exact commit/head and decision before proceeding.</P>
      </Section>
      <Section title="§52 — Reservation Scanner refinement gates checkpoint (2026-11-30)">
        <P><B>Read-only review refinement:</B> documented additional pre-execution gates in docs/copiloto-v7-master/reservation-scanner-refinement-checkpoint-2026-11-30.md. Conservative legacy direction reconciliation must account for status, send_state, send_via, sent_at and dispatched_at, and report ambiguous records without reading message bodies. Ambiguous rows must not be silently labeled inbound.</P>
        <P><B>Further gates:</B> synthetic-scale lock/performance rehearsal in a disposable clone; server-side stable and versioned fingerprint/attempt-key semantics and race tests; evidence ownership/path/MIME/signature/size/signed-URL and upload compensation tests; and route/database invariant, composite-owner FK and cross-owner isolation tests.</P>
        <P><B>Separate security blocker:</B> anonymous crm_messages INSERT policy/grant remains independent; enumerate effective policies/grants and trigger/function behavior. Do not assume dropping a named policy removes all anonymous access.</P>
        <P><B>Status:</B> refinement report committed to the nonproduction review branch. No SQL, DDL/DML, live data inspection beyond documented read-only review, permission change, deployment, merge, provider traffic or real customer communication was performed in this checkpoint. Execution gate remains closed pending these refinements, fresh preflight and separate explicit authorization.</P>
      </Section>
      <Section title="§53 — Blocker diagnosis and fail-closed direction backfill fix (2026-11-30)">
        <P><B>Blocker identified:</B> legacy direction backfill used an unsafe fallback: it classified rows as inbound whenever the limited outbound indicators (status/sent_at) were absent. Existing send_state/send_via/dispatched_at indicators could disagree, and absence of outbound signals is not evidence of inbound.</P>
        <P><B>Proposal fix:</B> the migration now fails closed if any direction remains NULL/blank, rather than automatically assigning inbound. Reconciliation is a prerequisite and no customer/message-body content is required for the count-only read-only report.</P>
        <P><B>New read-only preflight:</B> docs/copiloto-v7-master/reservation-scanner-direction-read-only-preflight.sql provides catalog verification and aggregate-only counts/cross-tab; it is review material, not authorization to query production.</P>
        <P><B>Remaining holds:</B> synthetic performance rehearsal, concurrency/idempotency tests, evidence authorization/path tests, and route-level invariant tests remain unverified. No live SQL was run, no migration or permission change was made, no deployment or merge occurred.</P>
      </Section>
      <Section title="§54 — SQL delimiter defect fixed (2026-11-30)">
        <P><B>Concrete syntax blocker:</B> the fail-closed DO block in the migration proposal used mismatched dollar-quote delimiters (opening and closing tags did not match PostgreSQL's required delimiter token).</P>
        <P><B>Nonproduction correction:</B> fixed the block to use matching $$ delimiters. Commit cc8ba02f72adb8246bb61f6f49c2f5de0f185f38. This is a proposal-only edit; no SQL was executed.</P>
        <P><B>Next validation:</B> perform syntax validation/rehearsal in a disposable PostgreSQL instance and inspect the remaining migration proposal for further syntax or operational blockers. Do not run against CRM Supabase without separate approval.</P>
        <P><B>Status:</B> still gated; no DDL/DML, permission changes, deployment or merge.</P>
      </Section>
      <Section title="§54 — SQL delimiter defect fixed (2026-11-30)">
        <P><B>Concrete syntax blocker:</B> the fail-closed DO block in the migration proposal used mismatched dollar-quote delimiters (opening and closing tags did not match PostgreSQL's required delimiter token).</P>
        <P><B>Nonproduction correction:</B> fixed the block to use matching $$ delimiters. Commit 27a0a30f2927fb47d38dcae2e09749f7acb78e29. This is a proposal-only edit; no SQL was executed.</P>
        <P><B>Next validation:</B> perform syntax validation/rehearsal in a disposable PostgreSQL instance and inspect the remaining migration proposal for further syntax or operational blockers. Do not run against CRM Supabase without separate approval.</P>
        <P><B>Status:</B> still gated; no DDL/DML, permission changes, deployment or merge.</P>
      </Section>
      <Section title="§55 — Independent trip receipt and print workflow (2026-11-30)">
        <P><B>New isolated work branch:</B> feat/copiloto-v7-independent-trip-receipts, based on the PR #89 review branch. No merge or deployment.</P>
        <P><B>Verified current behavior:</B> Square receipt lookup only retrieves a receipt URL for a completed Square payment belonging to the authenticated user's payment ledger. It does not generate a Copiloto receipt for an unpaid/cash/non-Square trip and does not send a print job to Square Terminal.</P>
        <P><B>Test fixture:</B> existing synthetic reservation “Pasajero Reserva Prueba” remains Completed, $1.00 test fare, paid=false, payment method/receipt choice TEST_ONLY. No Square payment or receipt was created. Mr. Chad remains untouched.</P>
        <P><B>Design recorded:</B> docs/copiloto-v7-master/independent-trip-receipt-print-plan-2026-11-30.md defines an immutable trip receipt snapshot independent of payment rail, browser/system print handoff, append-only delivery events, reprint invariance, thermal/standard layout and a separately gated Square Terminal adapter.</P>
        <P><B>Current status:</B> branch and documentation only; no receipt code, migration, secret/OAuth setup, physical terminal command, SMS/email, payment, merge or deployment. The fixture is not yet a generated receipt.</P>
        <P><B>Next:</B> read-only schema/RLS preflight; prepare but do not execute a receipt/delivery schema proposal; implement authenticated receipt snapshot and local print preview with tests; verify official Square Terminal capabilities before requesting Sandbox/device permissions. Each external/irreversible gate remains separate.</P>
      </Section>
      <Section title="§56 — Independent trip receipt local print test preparation (2026-11-30)">
        <P><B>Preview-first UI:</B> completed Reservation Detail now opens the reviewable TripReceiptPrint modal before printing. PRINT RECEIPT appears inside the preview and invokes only the browser/device print dialog. The print stylesheet targets 80 mm thermal paper and isolates the receipt from CRM navigation. The superseded direct-print component was removed.</P>
        <P><B>Receipt content:</B> Island City Transit identity, receipt/Trip reference, passenger, trip date/time, passenger count, pickup/optional stop/destination, airport/flight details when applicable, configured vehicle/driver, fare, tolls, waiting where chargeable, total, payment status and verified payment details when present.</P>
        <P><B>Payment integrity:</B> TEST_ONLY is identified as a test record, is omitted as a payment method, and cannot be labeled PAID even if the raw paid flag is inconsistent. The fixture remains Completed / $1.00 / unpaid. The preview explicitly says it is not saved to receipt history and does not prove a printer produced paper.</P>
        <P><B>SQL review:</B> the review-only proposal now uses reservation/owner composite integrity, a unique receipt/owner key for the delivery foreign key, forced RLS, authenticated read-only access, service-role-only inserts and immutable-row triggers. Both proposal copies are aligned. NOT EXECUTED; no receipt tables exist.</P>
        <P><B>Regression coverage:</B> added tests/trip-receipt-security.test.mjs and package script test:trip-receipt; the CRM PR workflow includes the test. Exact-head CI and rendered browser/iPhone preview are still pending.</P>
        <P><B>Remaining:</B> open the existing synthetic fixture in a non-production preview, inspect the receipt, then explicitly initiate the local browser print dialog. No Square Terminal action, payment, communication, SQL, migration, merge or Production deployment is authorized by this checkpoint.</P>
        <P><B>Verification checkpoint:</B> draft PR #92 is OPEN / DRAFT / UNMERGED. On code head f06e5b11, CRM synthetic tests passed 66/66 (including all three receipt tests), Next.js source build succeeded, changed-scope CRM/Square TypeScript passed, and Square security passed 16/16. Repository-wide legacy TypeScript errors outside the changed scope remain. Vercel Preview checks are still blocked by build-rate quota; the READY deployment found for this branch is from an older commit and is not valid visual evidence. Rendered iPhone/browser QA and the system print-dialog test remain pending.</P>
      </Section>
      <Section title="§57 — Approved Trip Detail handout implemented as the single reservation detail page (2026-11-30)">
        <P><B>Design authority:</B> “Copiloto V7 - Trip Detail - Instrucciones para el constructor” is authoritative. Preserve the original dark palette, typography and visual hierarchy; do not invent a second page or a free-form redesign. The legacy Reservation Detail content is being replaced in-place in components/copiloto/crm/reservas.tsx.</P>
        <P><B>Implemented in this checkpoint:</B> passenger-first heading and call action; compact trip/status header; airport flight-check area before pickup and landed/scheduled text after completion; full pickup/stop/destination addresses; Google Maps and Waze launch choices for pickup and destination; FULL ROUTE as the completed-trip action; trip details and vehicle/plate area; fare summary with one total and zero-value toll/change rows hidden; always-visible receipt section; photos and add-photo/add-note actions; status selector, Edit and separately confirmed Delete at the bottom.</P>
        <P><B>Receipt action:</B> CREATE / VIEW TRIP RECEIPT now remains visible for all trip statuses and opens the existing reviewable preview. PRINT RECEIPT still invokes only the browser/system print dialog. The preview remains explicitly non-durable: it is not saved to receipt history and does not prove paper was printed. Do not describe this as persistent REPRINT until the separately gated receipt-history API/schema is implemented.</P>
        <P><B>Known data/behavior gaps:</B> the current CRMReservation model/cloud mapping has no persisted tip or luggage-count fields; the new page only displays those optional values if already present and does not claim they sync. Current GPS context provides device coordinates but no verified pickup/destination geocoding pair or arrival-radius engine, so automatic arrival within 100 m and live travel-time/traffic ETA are not yet implemented. Quick-message sending remains disabled/not wired; no SMS/WhatsApp is sent. These require separate source/schema/provider review and authorization.</P>
        <P><B>Safety:</B> no reservation data was edited by this code change. No payment, invoice, SMS/email, WhatsApp, Mr. Chad access, SQL/migration execution, Square OAuth/Terminal action, physical print, merge or Production deployment occurred. The receipt SQL remains review-only and NOT EXECUTED.</P>
        <P><B>Verification state:</B> code and regression-test source have been updated on feat/copiloto-v7-independent-trip-receipts. The latest commits still require exact-head automated CI, TypeScript/build validation, and a fresh non-production rendered browser/iPhone preview. Vercel build-rate quota was the previous preview blocker. No visual/E2E success is claimed yet.</P>
      </Section>
      <Section title="§58 — Urgent approved Trip Detail and business-specific thermal receipt corrections (2026-11-30)">
        <P><B>PR #92 implementation:</B> ReservationDetail now uses the approved PR #91 handout page body while retaining the PR #92 ReservationScanner and receipt workflow. The page restores the passenger avatar, In Progress state, top Full Route / vehicle / plate block, Google/Waze navigation controls, stage/timer and GPS arrival confirmation, and a quick arrival-message action that only queues a draft for human approval.</P>
        <P><B>Fare correctness:</B> tipAmount is part of the reservation type/cloud mapping and strict cloud writes. Standard total = fare + tolls + waiting + tip. All-inclusive total = flat fare + tip; tolls and waiting are not double charged. The receipt prints the tip separately and includes it once in Total.</P>
        <P><B>Receipt separation:</B> dark receipt-management screen with Print Receipt / Email Receipt / Done is separate from the 80 mm thermal print document. Print CSS hides all app UI and outputs black text on white only. Cash is localized to “Cash” in the English receipt. Email opens a prepared draft only; no automatic sending.</P>
        <P><B>Business identity:</B> configuration maps Transport to Island City Transit and Taxes to Brakha Group Tax Services. The Trip Detail page explicitly selects Transport. No Tax-area receipt issuance call site exists in this PR #92 scope yet, and no official Brakha logo asset was found in the branch; the current monochrome mark is typographic and must not be described as the official logo.</P>
        <P><B>Still unverified:</B> durable receipt history/reprint, live traffic ETA, Tax-area call-site integration, official Brakha logo/footer approval, exact-head CI/typecheck/build, rendered browser/iPhone review and physical thermal printing. Vercel build-rate quota blocks Preview only; code has been pushed to the PR branch. No merge or Production deployment.</P>
        <P><B>Read-only audit update (2026-11-30):</B> the live CRM migration ledger already contains 20261130070549 (copiloto_v7_trip_detail_fields_20261130), and crm_reservations includes tip_amount, luggage, stage, toll, payment and route/flight fields. This PR did not apply the migration. crm_reservations and crm_messages have RLS enabled with owner-scoped authenticated policies; the read-only grants/policy audit found no anon grants or policies, crm_messages_anon_insert is absent, and crm_messages_fill_owner() EXECUTE is revoked from anon/authenticated. The 14-column migration is therefore no longer an outstanding live-schema prerequisite.</P>
        <P><B>Exact-head correction:</B> PR #92 head 4b3279cef0bfb2f08868e29abc23799af08236db includes the completed-trip FULL ROUTE action and visible vehicle/plate details. The previous CRM synthetic run failed four receipt/Trip Detail assertions; the stale toll-label and business-area assertions have been aligned and the missing route/plate UI was added. A fresh CI run on this exact head has not yet been observed.</P>
        <P><B>Still blocked / not complete:</B> crm_trip_receipts does not exist in the live database; the receipt-history SQL remains NOT EXECUTED. Receipt numbers, immutable snapshots and reprint history are not durable. Tip code/columns are present but no authenticated write/read round-trip has been performed. Per-card navigation paired with stage actions, live traffic ETA, 100 m GPS arrival, rendered mobile/browser review, exact-head Preview screenshots and physical printer testing remain outstanding. Email only opens a prepared draft. Keep PR #92 OPEN / DRAFT / UNMERGED; no merge or Production deployment.</P>
        <P><B>Miguel's expanded mandatory closeout standard (2026-11-30; tracked in Issue #87):</B> (1) Square Terminal + receipt printer must complete a full Sandbox E2E: create checkout, send to terminal, receive approval/completion, reconcile provider/webhook, persist payment exactly once and verify business-specific B/W receipt output. Miguel's physical terminal/printer test is the sole named physical exception; Sandbox E2E is still required. (2) Each payment method must be separately connected and tested: Square payment link by text (human approval before any real send), hosted/manual card entry using tokenized SDK only, Tap to Pay on supported phone, Square Terminal, and Zelle/Venmo/Cash App QR plus external-payment reconciliation. Each needs success, cancel/decline, retry/idempotency, timeout/ambiguous result, reconciliation and receipt evidence. (3) GPS arrival must be server-verified from a fresh accurate fix strictly under 100 m from the verified pickup pin; test boundary, accuracy, stale/future/invalid, stage, duplicate and cross-owner cases. Google Maps and Waze must each be verified from pickup and destination cards against the correct address/coordinates. (4) Every Trip Detail and Receipt button must be tested one by one with interaction and resulting-state/API/navigation evidence: Call, both map apps per card, stage actions, quick message (approval-gated outbox), Print, Email, Done, Edit, Delete confirmation, Add Photo and Add Note.</P>
        <P><B>Preliminary scope gap from code inspection — not verified:</B> PR #88 currently has a CASH/card Web Payments SDK CreatePayment path with server-calculated amount and idempotency, but the inspected code does not establish Terminal API, Tap to Pay, text payment-link, or Zelle/Venmo/Cash App QR/reconciliation flows. PR #92 contains 100 m GPS logic (50 m accuracy maximum; 60 s freshness) but boundary and authenticated end-to-end evidence is still required. Current receipt Print uses browser window.print and Email opens mailto; neither proves terminal-linked printing or email delivery. All expanded requirements remain OPEN until test artifacts exist.</P>
        <P><B>Closeout report must include four explicit evidence lines:</B> Terminal/printer (Sandbox E2E evidence + Miguel physical test exception); Payments (one status/evidence entry per method); GPS/navigation (boundary tests + per-card Maps/Waze evidence); Buttons (one-by-one evidence). Mark anything without proof NOT VERIFIED or BLOCKED, never complete by assertion.</P>
        <P><B>Persistent receipt implementation (2026-11-30):</B> PR #92 now has a server-only snapshot builder, SHA-256 snapshot/content identity, authenticated GET history/detail and POST create/reuse/print-request logging. The server derives owner from verified session claims, reads the reservation through owner-scoped RLS, and never accepts a client-supplied receipt snapshot or owner ID. Reopening unchanged trip data reuses the saved version; changed content creates a new immutable version. Receipt UI lists history and reopens/reprints the selected saved snapshot.</P>
        <P><B>Receipt storage protections:</B> the review-only SQL proposal adds owner-scoped SELECT RLS, service-role INSERT only, composite owner/reservation foreign key, unique owner/reservation/version, and append-only receipt/delivery triggers. The proposal remains NOT EXECUTED in the live CRM; Miguel's verified backup/restore confirmation and separate migration approval are still required.</P>
        <P><B>Exact-head verification (2026-11-30):</B> PR #92 head 7d8005619565110ed09141a65571479289add2da. CRM synthetic validation #687 SUCCESS (all four jobs: synthetic endpoint tests, Trip Detail PostgreSQL 17 integration, receipt ownership/immutability PostgreSQL 17 integration, TypeScript changed-scope + Next.js source build). Square security #613 SUCCESS. The PostgreSQL receipt test proves owner A/B row isolation, rejects a service-role cross-owner reservation association, rejects duplicate versions, and rejects receipt/delivery UPDATE/DELETE. This is disposable PostgreSQL evidence, not a live Supabase API POST/GET test.</P>
        <P><B>Receipt hardening:</B> the request body now has explicit runtime validation; the receipt API test distinguishes the dedicated CRM service key from the legacy finance key. Unchanged trip content reuses the latest immutable snapshot using a stable content fingerprint that excludes generated receipt ID/version/issue time. SHA-256 serialization sorts object keys so JSONB property order does not change the fingerprint.</P>
        <P><B>Still NOT VERIFIED / BLOCKED:</B> authenticated API POST→GET against an isolated Supabase Auth/PostgREST harness with two synthetic owners; no synthetic users or rows were created in the live CRM. Vercel exact-head Preview checks for claris and copiloto-v7-review report build-rate-limit, so there is no current Preview URL, screenshot, rendered browser/mobile comparison, or individual button click evidence. The 80 mm black-on-white print CSS is source/test verified only; browser print-dialog capture and physical printer output are not verified. Email remains a mailto draft only.</P>
        <P><B>Final receipt verification (2026-11-30):</B> exact code head 322f9b7b7020e9a68aa5089f25cda5196c88b487 passed CRM synthetic validation #695 (all four jobs: synthetic/source-control tests, both disposable PostgreSQL integrations, changed-scope TypeScript and Next.js build) and Square security #621. The source-discovered control inventory and static wiring assertions are recorded in docs/copiloto-v7-master/trip-detail-receipt-control-inventory-2026-11-30.md. These tests do not equal real button clicks or authenticated Supabase API POST/GET. Documentation branch head is now d0e9a269d2844b15c39fe17d98039ff08658d22a; changes after tested code head are documentation-only.</P>
        <P><B>External blockers:</B> Vercel Preview creation is rate-limited (HTTP 402 api-deployments-free-per-day; retry after 24 hours), so no exact-head screenshots or click tests exist. No authenticated two-owner API test against isolated Supabase Auth/PostgREST and no print-dialog or physical B/W printer evidence exists. Production receipt migration remains NOT EXECUTED until Miguel confirms verified backup/restore and separately approves it.</P>
        <P><B>{txApp("Next step")} / {txApp("LAST STEP")}:</B> after Vercel quota reset, create exact-head Preview and capture desktop/mobile screenshots; run authenticated POST/GET and two-owner denial only in isolated Supabase Auth; exercise every discovered Trip Detail/Receipt control one by one with success and negative-path evidence; Miguel performs the physical B/W terminal/printer check. Keep PR #92 OPEN / DRAFT / UNMERGED. Do not execute the production receipt migration before verified backup/restore confirmation and separate approval; no merge or Production deployment.</P>
        <P><B>Miguel's expanded authorization — 2026-11-30, 17:23 EST:</B> Miguel approved continuing the entire Trip Detail/Receipt work, including permanent receipt storage/history/reprint, authenticated tests and individual button verification. This does NOT approve the production backup/migration and does NOT answer D-2 phone dispatch. Both remain separate open items. Standing instruction: finish every assigned workstream the same day and make evidence/Preview visible that day; publication can wait for its deployment window.</P>
        <P><B>Latest exact-head evidence:</B> PR #92 head edaea9ed51b332f384d6708fbc78def4df39ec28. CRM validation #694 SUCCESS (all four jobs passed: synthetic source/control assertions, receipt ownership/immutability PostgreSQL 17, Trip Detail PostgreSQL 17, TypeScript + Next.js build). Square security #620 SUCCESS. PR remains OPEN / DRAFT / UNMERGED.</P>
        <P><B>Authenticated harness cost gate:</B> the CRM Supabase project has no isolated Auth test branch. A dedicated branch is required for true authenticated API POST→GET and two-owner PostgREST tests. Supabase quoted compute cost for the existing organization is US$0.01344/hour. Branch creation is paused pending Miguel's explicit approval of that recurring charge; no branch was created. Once approved, use only two synthetic owners and delete the branch after testing.</P>
        <P><B>Vercel Preview:</B> exact-head Preview creation still returns HTTP 402 api-deployments-free-per-day with retryAfter 86400 seconds. No exact-head screenshots or browser click evidence exist. Do not change billing/plan/security automatically. Retry after quota reset.</P>
        <P><B>Saved receipt SMS resend — 2026-11-30 18:09 EST:</B> PR #92 adds one RESEND SAVED RECEIPT BY TEXT action to the existing receipt screen. The text is built only from the selected immutable receipt snapshot and enters the existing CRM Messages outbox via ctx.queueOutgoing (SMS / sms_transport); no new send endpoint, direct provider dispatch or second queue was added. CRM sign-in, non-test snapshot, valid saved passenger phone and the existing 1,600-character limit are enforced. The screen shows IN OUTBOX — NOT SENT YET or the message's actual failed/sending/sent/delivery state. Existing CREATE/VIEW, saved history, PRINT SAVED RECEIPT, reprint and OPEN EMAIL DRAFT are unchanged.</P>
        <P><B>SMS delivery boundary:</B> the existing /api/crm/send route authenticates and accepts the outbox queue request; it does not contact a carrier. This feature queues the saved receipt text only and does not claim a real SMS was sent or delivered. No real customer communication occurred.</P>
        <P><B>Exact-head CI for SMS resend:</B> code/test head d929295de545aba82a2e9533a6726f2cef85e8b9. CRM synthetic validation #705 SUCCESS (all four jobs passed, including source-contract test and Next.js build); Square payment/OAuth security #631 SUCCESS on the same SHA. Production receipt migration remains NOT EXECUTED pending Miguel's verified backup/restore confirmation and separate approval.</P>
        <P><B>Isolated print document implementation update:</B> print window now calls document.open() before writing the standalone saved-receipt HTML; page sizing was corrected to valid `@page &#123; size: 80mm; margin: 0; &#125;` rather than mixed `80mm auto`. Latest source commit efaa5f6f32d7e0be0d2cd76c0ee1cb3fcc7eae80; focused test commit f420d48b83b10afc1b07816558b0ef6d39c861f6. CRM workflow #714 is running against the source commit, not yet the newer test commit. Exact-head CI remains pending.</P>
        <P><B>Square printer incident — 2026-11-30 18:23 EST:</B> Miguel reports Square Terminal shows the receipt and print action but keeps searching without discovering the Wi-Fi printer. Exact printer model/variant is still required to verify Terminal-specific compatibility; no physical pairing or print is confirmed. No Square account/device setting was remotely changed. On Terminal, use More → Settings → Hardware → Printers → Printers, assign a receipt profile only after the compatible printer appears, and run Square Print test.</P>
        <P><B>Copiloto thermal print defect:</B> source review found the previous action printed the current page and relied on CSS to hide the CRM UI; Miguel observed Letter-size output with extra screen content. PR #92 now opens a dedicated print window and copies only the saved receipt document HTML, with black-on-white styling, 72 mm receipt width and an 80 mm page target. The print dialog still needs the actual 80 mm roll selected in the driver. Source-contract test updated; browser-rendered output and physical receipt remain NOT VERIFIED. No Square/merchant settings or Production code were changed.</P>
        <P><B>Miguel production reproduction — 2026-11-30 18:38 EST:</B> the live legacy payment sheet consumes its one-time receipt choice: text marks the trip paid and the sheet closes, leaving no later print action there. PR #92 source was checked against this exact case: TripReceiptPrint is mounted persistently in Trip Detail outside the payment sheet and is not gated by paid state or receiptChoice. Therefore a completed/paid trip still exposes CREATE / VIEW RECEIPT; after the legacy text choice, the driver can open the immutable saved receipt and PRINT SAVED RECEIPT. Saved-text resend and print remain separate repeatable actions. This is source-level verified against Miguel's reproduction; Preview/browser click E2E and physical printing remain NOT VERIFIED.</P>
        <P><B>Miguel return-path requirement — 2026-11-30 18:42 EST:</B> source audit found that PAST & COMPLETED already includes completed trips (including today's) and searches passenger/address; each row opens the exact Trip Detail. This is PARTIAL because there is no dedicated TODAY'S COMPLETED JOBS / processed-today view. Paid Trip Detail displays the recorded payment method but has no correction action or append-only audit trail. Payment-method correction is NOT IMPLEMENTED. Required: add a clear daily processed-jobs entry point and guarded correction that records old/new method, actor, timestamp and reason; do not imply a refund or mutate any Square/provider payment. Preserve issued receipt snapshots and create a corrected receipt version/record as needed. No payment data was changed.</P>
        <P><B>{txApp("LAST STEP")}:</B> Receipt post-text → reprint remains source-verified. Implement the dedicated TODAY'S COMPLETED JOBS list (current PAST & COMPLETED + search is only partial) and paid-trip payment-method correction with append-only old/new/actor/time/reason audit; do not change actual Square/provider transactions or mutate issued receipt snapshots. Then add synthetic regression tests, obtain cost approval for isolated Auth API tests, and after Vercel quota reset run Preview/click tests and physical printer test. Production receipt migration remains blocked on backup confirmation. No merge or Production deploy.</P>
      </Section>
      <Section title="§59 — SMS outbox: approval, cloud queue and phone dispatch (2026-12-01)">
        <P><B>Owner approval and durable queue:</B> a signed-in CRM owner approves the exact text. The server records that text, the outbound destination and approval time, then conditionally moves the owner-scoped row to <B>QUEUED</B>. The UI shows IN OUTBOX only after cloud acknowledgement. An already queued identical request is idempotent; a changed text or recipient cannot silently replace it.</P>
        <P><B>Immutable sender and stale-device protection:</B> ordinary sync omits message status and dispatch lifecycle columns, so an old device snapshot cannot revert approved/queued/sending/sent state. The inbound customer's <B>from_phone</B> is immutable. The approved outbound destination is stored separately in <B>to_phone</B>. The existing Ignore action now uses an authenticated owner-scoped pending → discarded endpoint rather than changing status through whole-row sync.</P>
        <P><B>Phone dispatcher:</B> <B>/api/crm/send/dispatch</B> now implements a signed HMAC-SHA256 contract for Muse/Amani: timestamp freshness, per-request UUID/idempotency, one-message conditional claim, two-minute lease, unique attempt ID, and attempt-bound result callback. The route requires <B>CRM_PHONE_DISPATCH_SECRET</B> and the dedicated CRM service role key; neither secret is configured by this code change. The watcher still must be implemented/connected on the Samsung S26 Ultra.</P>
        <P><B>Delivery truth:</B> QUEUED does not mean SENT. A phone callback reporting success records <B>SENT FROM YOUR PHONE — DELIVERY NOT CONFIRMED</B>; it is not carrier delivery or a read receipt. The code never invents a DELIVERED state.</P>
        <P><B>Schema gates:</B> proposed CRM-only migrations add <B>to_phone</B>, dispatch lease/attempt columns, and the signed-request replay ledger. They are not applied. Applying them requires Miguel's confirmation of a recent restorable backup and separate approval of the exact migration window. No finance database is involved.</P>
        <P><B>Evidence — 2026-12-01:</B> CRM synthetic workflow run <B>#46549572701</B> passed all five jobs, including source tests, disposable PostgreSQL receipt/payment-correction/Trip Detail integration, TypeScript and Next.js build. Square security run <B>#46549572825</B> passed. This run included the guarded Ignore endpoint and recipient-column changes. Latest exact-head CRM synthetic run 46550735573 passed all six jobs, including HMAC signature tests, Next.js production build, and disposable PostgreSQL dispatcher schema/replay-ledger integration. Square security run 46550735587 also passed. Both workflows completed on exact PR HEAD a5abff2c38cc6145236977ec0f1f48523d466af3. Vercel Preview remains blocked by HTTP 402 build-rate limit; no browser or phone E2E is claimed.</P>
        <P><B>NOT VERIFIED / STILL EXTERNAL:</B> automatic Muse/Amani queue watcher, secret provisioning, actual phone send/callback E2E, realtime UI status subscription and carrier delivery receipts. The manual contract is <B>docs/copiloto-v7-master/phone-dispatch-contract-2026-12-01.md</B>. No real SMS, production DDL/data, merge or Production deployment occurred.</P>
        <P><B>{txApp("LAST STEP")}:</B> durable queue, protected status, Ignore endpoint and signed claim/result route are implemented in PR code. Next: integrate the continuous Muse/Amani phone watcher against the tested signed contract; then run Preview/browser and phone E2E when Vercel quota and external device runtime are available. PR #92 stays OPEN / DRAFT / UNMERGED.</P>
      </Section>
      <Section title="§60 — Saved receipt SMS resend and confirmed outbox state (2026-11-30)">
        <P><B>Saved snapshot only:</B> RESEND SAVED RECEIPT BY TEXT builds the message from the selected immutable receipt snapshot: business identity, receipt number/version, passenger, service date, route, fare, tolls, waiting, tip, total and payment status. It does not recalculate from the current reservation. Test-only receipts are blocked, and the action requires a signed-in CRM owner and a valid saved passenger phone number.</P>
        <P><B>Queue acknowledgement:</B> a local outbound message must not display IN OUTBOX before the authenticated state sync and <B>POST /api/crm/send</B> both succeed. While those requests are pending, the receipt screen shows <B>SUBMITTING TO OUTBOX…</B>. Only after the server confirms the durable owner-scoped queue transition does the UI show <B>IN OUTBOX — NOT SENT YET</B>. Failure shows SEND FAILED and does not claim acceptance.</P>
        <P><B>Implementation and regression tests:</B> commits <B>65583549ab8ffc70163cf918862fd3f03eaa21e4</B>, <B>c79dfeb9bd7d9a2fcb1dbe74d68e7a72cfe29aa2</B>, <B>545339dbd27cd8d851f4e350bd7bf9c8f3056c6d</B>, and <B>a2b28f1925ed4ba14355587539a4da08de795a17</B>. CRM synthetic validation run <B>#818</B> passed all six jobs on exact HEAD <B>a2b28f1925ed4ba14355587539a4da08de795a17</B>; Square payment/OAuth security run <B>#714</B> also passed on the same HEAD.</P>
        <P><B>Still not delivery:</B> the queue acknowledgement confirms only that the CRM server accepted the message into its durable outbox. It does not mean the Samsung phone sent it, a carrier delivered it, or the passenger received/read it. The Muse/Amani watcher and phone callback remain external gates. No real customer SMS was sent.</P>
        <P><B>Storage and release gates:</B> the permanent receipt schema remains a review-only SQL proposal and has not been installed in the live CRM. No authenticated Supabase Auth/PostgREST receipt POST→GET or two-owner E2E is claimed. Vercel exact-head Preview, browser click evidence, printer output and Miguel's restorable-backup confirmation remain pending. PR #92 remains OPEN / DRAFT / UNMERGED; no production migration or deployment.</P>
        <P><B>{txApp("LAST STEP")}:</B> corrected the optimistic outbox status so queued is shown only after server acknowledgement; exact-head CI is green. Next: obtain an authorized exact-head Preview and test the saved-receipt resend with synthetic passenger data, then verify the queued record in Messages. Do not send a real SMS or apply receipt migrations.</P>
      </Section>
      <Section title="29. CRM INCOMING SMS WEBHOOK — VERCEL PREVIEW CHECKPOINT (2026-11-30)">
        <P><B>Vercel authorization resolved:</B> Miguel approved the one-time Vercel team authorization for islandCity. The prior 403 is cleared for this connection.</P>
        <P><B>Preview is READY:</B> project claris, branch audit/copiloto-v7-incoming-webhook-security, commit 4ed9dca93cf7bdc8f181a15e7cfc5a0d40ac2d76. Preview URL: https://claris-5qhy14d5k-island-city.vercel.app. Deployment ID dpl_8jYm4hR4La2P9GRccdPFBBvTLYFC.</P>
        <P><B>Safety boundary:</B> this is a Preview only. Production was not deployed or modified; PR #90 remains Draft and unmerged. No real customer data, phone/provider traffic, HTTP webhook request, or Supabase insert was used.</P>
        <P><B>Still not verified:</B> opening and reviewing the UI on Miguel&apos;s iPhone; Preview credential validity; incoming SMS HTTP authentication and validation; Supabase insertion and fixed Transport owner assignment. A READY build is not an operational webhook certification.</P>
        <P><B>Next:</B> Miguel opens the Preview on his iPhone; then perform synthetic-only integration checks and record evidence. Security certification remains pending.</P>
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
      {lang === "es" ? (
<Section title="40. COPILOTO V7 — CONTINUIDAD Y AUDITORÍA GENERAL (2026-11-30)">
        <P><B>Checkpoint maestro:</B> docs/copiloto-v7-master/CONTINUITY-2026-11-30.md. Leerlo primero al retomar el proyecto. Enlace: https://github.com/transittaxmc-create/claris/blob/fix/copiloto-v7-ios-receipt-print/docs/copiloto-v7-master/CONTINUITY-2026-11-30.md</P>
        <P><B>Estado Git verificado:</B> repositorio transittaxmc-create/claris; PR #94 abierta, Draft, sin merge; rama fix/copiloto-v7-ios-receipt-print; HEAD b745784d6725839e9f25fab3c8ba88a434743d31. GitHub Actions run #599 completó SUCCESS para ese HEAD.</P>
        <P><B>Preview:</B> el deployment READY más reciente de copiloto-v7-review corresponde al commit 60ee32d0d53f8389201d11ccce22ab4a6a9904bb, no al HEAD actual b745784d6725839e9f25fab3c8ba88a434743d31. No afirmar que el Preview contiene los cambios actuales hasta desplegar/verificar el HEAD exacto.</P>
        <P><B>CRM Supabase:</B> proyecto dedicado mimgwleghecseoymgdug. Las seis migraciones Square aparecen en la lista live de migraciones. Security advisor reporta Leaked Password Protection Disabled (WARN) y ocho tablas RLS sin policies (INFO); revisar su intención y permisos mínimos, sin crear policies permisivas.</P>
        <P><B>Inventario de conexiones a auditar:</B> Square Terminal (OAuth, checkout, webhook stateless, receipts, AAL2; faltan pruebas Sandbox/hardware y credenciales externas); Plaid (create-link-token/exchange/sync); Google Drive (OAuth/callback/disconnect/restore/status/upload); CRM messaging/push (send/dispatch/incoming/push); flight tracking; Maps/Waze navigation; Supabase Auth/CRM RLS; AI chat/Agent Gateway. La existencia de rutas no demuestra que el proveedor esté configurado o conectado.</P>
        <P><B>Regla de continuidad:</B> recuperar checkpoint, verificar HEAD/PR/CI/Preview/database antes de continuar; documentar código, decisiones, pruebas, fallos, external gates y siguiente acción en cada milestone; actualizar este manual y el checkpoint; antes de cambiar de chat, guardar un handoff con commit exacto y enlaces. No repetir trabajo ya verificado.</P>
        <P><B>Reglas de release:</B> completar todo lo posible hasta la puerta de autorización externa. No merge, Production deployment, cobros reales, mensajes live, ni pairing físico sin las autorizaciones y validaciones requeridas. Mantener Square live payments deshabilitado hasta aprobación explícita y revisión completa.</P>
      </Section>
      ) : (
      <Section title="40. COPILOTO V7 — CONTINUITY AND GENERAL AUDIT (2026-11-30)">
        <P><B>Master checkpoint:</B> docs/copiloto-v7-master/CONTINUITY-2026-11-30.md. Read it first when resuming the project. Link: https://github.com/transittaxmc-create/claris/blob/fix/copiloto-v7-ios-receipt-print/docs/copiloto-v7-master/CONTINUITY-2026-11-30.md</P>
        <P><B>Verified Git status:</B> repository transittaxmc-create/claris; PR #94 open, Draft, no merge; branch fix/copiloto-v7-ios-receipt-print; HEAD b745784d6725839e9f25fab3c8ba88a434743d31. GitHub Actions run #599 completed SUCCESS for that HEAD.</P>
        <P><B>Preview:</B> the most recent READY deployment of copiloto-v7-review corresponds to commit 60ee32d0d53f8389201d11ccce22ab4a6a9904bb, not the current HEAD b745784d6725839e9f25fab3c8ba88a434743d31. Do not claim the Preview contains the current changes until the exact HEAD is deployed/verified.</P>
        <P><B>CRM Supabase:</B> dedicated project mimgwleghecseoymgdug. The six Square migrations appear in the live migrations list. The security advisor reports Leaked Password Protection Disabled (WARN) and eight RLS tables without policies (INFO); review their intent and minimum permissions, without creating permissive policies.</P>
        <P><B>Connection inventory to audit:</B> Square Terminal (OAuth, checkout, stateless webhook, receipts, AAL2; Sandbox/hardware tests and external credentials missing); Plaid (create-link-token/exchange/sync); Google Drive (OAuth/callback/disconnect/restore/status/upload); CRM messaging/push (send/dispatch/incoming/push); flight tracking; Maps/Waze navigation; Supabase Auth/CRM RLS; AI chat/Agent Gateway. The existence of routes does not prove the provider is configured or connected.</P>
        <P><B>Continuity rule:</B> recover the checkpoint, verify HEAD/PR/CI/Preview/database before continuing; document code, decisions, tests, failures, external gates and next action at each milestone; update this manual and the checkpoint; before switching chats, save a handoff with the exact commit and links. Do not repeat already-verified work.</P>
        <P><B>Release rules:</B> complete everything possible up to the external authorization gate. No merge, Production deployment, real charges, live messages, or physical pairing without the required authorizations and validations. Keep Square live payments disabled until explicit approval and full review.</P>
      </Section>
      )}
      {lang === "es" ? (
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
      ) : (
      <Section title="41. CONNECTORS — SECURITY AND CONTINUITY AUDIT (2026-11-30)">
        <P><B>Initial full audit:</B> docs/copiloto-v7-master/INTEGRATION-AUDIT-2026-11-30.md. It contains inventory, code evidence, risks, gates and remediation order.</P>
        <P><B>Google Drive — BLOCKED for real documents:</B> the current code stores OAuth tokens unencrypted in public Vercel Blob, uses unsigned state/nonce not bound to a session and a global store with no owner. The routes do not require consistent authentication. Replace with secure OAuth, encrypted tokens, owner scope/RLS/AAL2 and private storage before using it with clients.</P>
        <P><B>SMS/WhatsApp:</B> the CRM only queues messages. Dispatch returns 501 and there is no connected carrier/phone bridge. Messages must remain NOT SENT until real provider confirmation.</P>
        <P><B>Plaid:</B> it is the legacy Claris/DINERO integration; it uses service-role and plain-text tokens. Do not mix it with the new CRM base or bring it into scope without a separate decision and redesign.</P>
        <P><B>Push:</B> AES-256-GCM encrypted subscriptions tied to a user; requires delivery, expiration, isolation and admin-send permission QA.</P>
        <P><B>Flight tracking:</B> it uses adsb.lol ADS-B and the reservation's scheduled data. It is not FlightAware and does not guarantee live ETA/terminal/gate.</P>
        <P><B>AI chat / Agent Gateway:</B> Gemini/OpenAI references were detected; an audit of auth, permissions, limits, privacy, secrets and tool execution is still missing.</P>
        <P><B>Release status:</B> no connector is considered ready just for having routes or variables. It requires credentials, authorization, provider tests, security and E2E evidence. Do not use real documents, real charges or real messages until the gates close.</P>
      </Section>
      )}
      {lang === "es" ? (
<Section title="42. INCIDENCIA — PRINT RECEIPT UNAUTHORIZED (2026-11-30)">
        <P><B>Reporte:</B> al pulsar PRINT RECEIPT el usuario recibió unauthorized.</P>
        <P><B>Diagnóstico de código:</B> POST /api/crm/square/receipt y GET /api/crm/square/receipt/[id] exigen sesión CRM válida y AAL2. Sesión ausente/no reconocida devuelve 401 unauthorized; sesión válida sin MFA AAL2 devuelve 403 mfa_required. No se debe quitar MFA ni abrir la ruta.</P>
        <P><B>Corrección de interfaz:</B> commit 422b2fc75845d0c241fd9a1275d046e914e61fa1 en components/copiloto/crm/sheets.tsx envía explícitamente cookies same-origin, traduce 401/403 a instrucciones claras y detiene el polling ante errores HTTP. Es una mejora de diagnóstico/credenciales, no prueba todavía que la causa raíz del 401 esté resuelta.</P>
        <P><B>Estado de publicación:</B> no se encontró un Preview de copiloto-v7-review con este commit. El Preview READY conocido sigue en 60ee32d0d53f8389201d11ccce22ab4a6a9904bb. No probar nuevamente hasta desplegar la corrección.</P>
        <P><B>Próximo paso:</B> desplegar Preview del HEAD actual, cerrar sesión y volver a entrar en el mismo dominio, verificar Authenticator/AAL2 en Ajustes y reintentar una sola vez. Si persiste 401, inspeccionar cookies de solicitud y resultado de getClaims() en servidor sin exponer tokens. Ver checkpoint en docs/copiloto-v7-master/CONTINUITY-2026-11-30.md.</P>
      </Section>
      ) : (
      <Section title="42. INCIDENT — PRINT RECEIPT UNAUTHORIZED (2026-11-30)">
        <P><B>Report:</B> pressing PRINT RECEIPT, the user received unauthorized.</P>
        <P><B>Code diagnosis:</B> POST /api/crm/square/receipt and GET /api/crm/square/receipt/[id] require a valid CRM session and AAL2. A missing/unrecognized session returns 401 unauthorized; a valid session without MFA AAL2 returns 403 mfa_required. MFA must not be removed nor the route opened.</P>
        <P><B>Interface fix:</B> commit 422b2fc75845d0c241fd9a1275d046e914e61fa1 in components/copiloto/crm/sheets.tsx explicitly sends same-origin cookies, translates 401/403 into clear instructions and stops polling on HTTP errors. It is a diagnostics/credentials improvement, not yet proof that the root cause of the 401 is resolved.</P>
        <P><B>Publication status:</B> no Preview of copiloto-v7-review with this commit was found. The known READY Preview is still at 60ee32d0d53f8389201d11ccce22ab4a6a9904bb. Do not test again until the fix is deployed.</P>
        <P><B>Next step:</B> deploy a Preview of the current HEAD, sign out and back in on the same domain, verify Authenticator/AAL2 in Settings and retry only once. If the 401 persists, inspect request cookies and the server getClaims() result without exposing tokens. See the checkpoint in docs/copiloto-v7-master/CONTINUITY-2026-11-30.md.</P>
      </Section>
      )}

      {lang === "es" ? (
<Section title="43. RECEIPT FIX — ESTADO VERIFICADO Y PUERTA DE PREVIEW (2026-11-30)">
        <P><B>Código:</B> el arreglo 422b2fc75845d0c241fd9a1275d046e914e61fa1 está incluido en la rama del PR #94. La interfaz envía credenciales same-origin en las dos solicitudes, distingue 401 (sesión) de 403 (MFA/AAL2), valida el ID de acción y detiene polling ante errores HTTP.</P>
        <P><B>CI:</B> GitHub Actions run #606 asociado al commit del arreglo terminó SUCCESS. Una consulta posterior para el HEAD reportado por PR no devolvió runs/statuses; no declarar todos los checks del HEAD actual como aprobados.</P>
        <P><B>Preview:</B> copiloto-v7-review READY todavía apunta al commit 60ee32d0d53f8389201d11ccce22ab4a6a9904bb, no contiene el arreglo. Vercel reporta api-deployments-free-per-day (&gt;100 deployments/day). No solicitar pruebas al usuario con Preview antiguo ni insistir en despliegues mientras la cuota bloquee.</P>
        <P><B>Próximo paso:</B> cuando la cuota permita, generar Preview del HEAD exacto del PR; después cerrar/abrir sesión en el mismo dominio, verificar AAL2 en Ajustes y probar una sola impresión controlada. Nunca quitar MFA ni hacer merge/Production/cobros reales sin autorización.</P>
      </Section>
      ) : (
      <Section title="43. RECEIPT FIX — VERIFIED STATUS AND PREVIEW GATE (2026-11-30)">
        <P><B>Code:</B> fix 422b2fc75845d0c241fd9a1275d046e914e61fa1 is included in the PR #94 branch. The interface sends same-origin credentials on both requests, distinguishes 401 (session) from 403 (MFA/AAL2), validates the action ID and stops polling on HTTP errors.</P>
        <P><B>CI:</B> GitHub Actions run #606 associated with the fix commit finished SUCCESS. A later query for the PR-reported HEAD returned no runs/statuses; do not declare all checks of the current HEAD as passed.</P>
        <P><B>Preview:</B> copiloto-v7-review READY still points to commit 60ee32d0d53f8389201d11ccce22ab4a6a9904bb; it does not contain the fix. Vercel reports api-deployments-free-per-day (&gt;100 deployments/day). Do not ask the user to test with an old Preview nor insist on deployments while the quota blocks.</P>
        <P><B>Next step:</B> when the quota allows, generate a Preview of the PR's exact HEAD; then sign out/in on the same domain, verify AAL2 in Settings and test a single controlled print. Never remove MFA nor merge/Production/real charges without authorization.</P>
      </Section>
      )}

      {lang === "es" ? (
<Section title="44. APROBACIÓN DEL PROPIETARIO Y BLOQUEO DE CUOTA VERCEL (2026-11-30)">
        <P><B>Aprobación:</B> el propietario autorizó continuar el task hasta completarlo. PR #94 permanece OPEN, DRAFT y NOT MERGED.</P>
        <P><B>Despliegue Preview:</B> se intentó crear Preview del HEAD 75370956a040d34b810c3067725b4209c2db5758 en copiloto-v7-review. Vercel rechazó la operación con HTTP 402 payment_required: api-deployments-free-per-day, más de 100 despliegues por día; retryAfter 86400 segundos. Es una cuota del proveedor/equipo, no un error del código.</P>
        <P><B>Estado:</B> no existe Preview que contenga el arreglo; no probar sobre el Preview READY antiguo. No cambiar plan/facturación automáticamente ni usar Production como atajo. No hubo cobro ni impresión real.</P>
        <P><B>Para completar:</B> esperar reset de cuota o que el propietario resuelva la limitación de Vercel; desplegar Preview del HEAD actual; cerrar/abrir sesión en el mismo origen; verificar AAL2 y probar una sola impresión controlada en Square Terminal. Si persiste 401, inspeccionar metadatos de sesión sin compartir cookies/tokens. La aprobación no sustituye OAuth, MFA, pairing físico ni prueba de impresora.</P>
      </Section>
      ) : (
      <Section title="44. OWNER APPROVAL AND VERCEL QUOTA BLOCK (2026-11-30)">
        <P><B>Approval:</B> the owner authorized continuing the task until completion. PR #94 remains OPEN, DRAFT and NOT MERGED.</P>
        <P><B>Preview deployment:</B> an attempt was made to create a Preview of HEAD 75370956a040d34b810c3067725b4209c2db5758 in copiloto-v7-review. Vercel rejected the operation with HTTP 402 payment_required: api-deployments-free-per-day, more than 100 deployments per day; retryAfter 86400 seconds. It is a provider/team quota, not a code error.</P>
        <P><B>Status:</B> there is no Preview containing the fix; do not test on the old READY Preview. Do not change plan/billing automatically nor use Production as a shortcut. There was no charge or real print.</P>
        <P><B>To complete:</B> wait for the quota reset or for the owner to resolve the Vercel limitation; deploy a Preview of the current HEAD; sign out/in on the same origin; verify AAL2 and test a single controlled print on Square Terminal. If the 401 persists, inspect session metadata without sharing cookies/tokens. The approval does not replace OAuth, MFA, physical pairing or printer testing.</P>
      </Section>
      )}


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
      {lang === "es" ? (
<Section title="47. HANDOFF ÚNICO — EVITAR CICLOS ENTRE CHATS (2026-11-30)">
        <P><B>Fuente de continuidad:</B> docs/copiloto-v7-master/ACTIVE-HANDOFF.md. El próximo chat debe iniciar leyendo este handoff, comprobar estado live, y no reconstruir ni repetir investigaciones anteriores salvo que exista discrepancia o nueva evidencia.</P>
        <P><B>Regla:</B> cada sesión debe producir cambio verificable o evidencia concreta. Etiquetar VERIFIED / NOT VERIFIED / BLOCKED / OWNER ACTION. Actualizar handoff primero, historial después. PR #94 sigue OPEN/DRAFT, Preview deployment bloqueado por cuota Vercel HTTP 402; no merge, Production ni live charges.</P>
      </Section>
      ) : (
      <Section title="47. SINGLE HANDOFF — AVOID LOOPS BETWEEN CHATS (2026-11-30)">
        <P><B>Continuity source:</B> docs/copiloto-v7-master/ACTIVE-HANDOFF.md. The next chat must start by reading this handoff, checking live status, and not rebuild or repeat earlier research unless there is a discrepancy or new evidence.</P>
        <P><B>Rule:</B> each session must produce a verifiable change or concrete evidence. Label VERIFIED / NOT VERIFIED / BLOCKED / OWNER ACTION. Update the handoff first, the history after. PR #94 remains OPEN/DRAFT, Preview deployment blocked by Vercel HTTP 402 quota; no merge, Production or live charges.</P>
      </Section>
      )}
      {lang === "es" ? (
<Section title="46. CONTINUIDAD VERIFICADA — ESTADO ACTUAL (2026-11-30)">
        <P><B>PR #94:</B> OPEN/DRAFT/NOT MERGED. HEAD verificado: f01248ff9c3422131cf95cf32b6be9f00aec9544. CI para HEAD: CRM synthetic push validation SUCCESS; este checkpoint no debe confundirse con los cuatro jobs del run #614, que correspondían a un commit anterior.</P>
        <P><B>Deployment:</B> el último READY conocido dpl_Axr9poMYoGMSP7q7Gmn6CZhgjJ7r (commit aa1ae76e3d9eb2a36dbf85ebacf091eca4d17aa1) no demuestra que HEAD ni la corrección demo estén desplegados. Verificar contenido exacto antes de probar. La cuota Vercel sigue siendo la barrera (HTTP 402 api-deployments-free-per-day en intento previo); no se autorizó upgrade ni bypass.</P>
        <P><B>Próximo punto:</B> revalidar cuota y deployments; desplegar Preview únicamente si está permitido; verificar ?demo=trip-detail, sin sesión y aislado/local; después continuar con autorización MFA/AAL2, Square Sandbox, pairing y prueba controlada de receipt. Production, merge y cargos reales siguen bloqueados.</P>
      </Section>
      ) : (
      <Section title="46. VERIFIED CONTINUITY — CURRENT STATUS (2026-11-30)">
        <P><B>PR #94:</B> OPEN/DRAFT/NOT MERGED. Verified HEAD: f01248ff9c3422131cf95cf32b6be9f00aec9544. CI for HEAD: CRM synthetic push validation SUCCESS; this checkpoint must not be confused with the four jobs of run #614, which corresponded to an earlier commit.</P>
        <P><B>Deployment:</B> the last known READY dpl_Axr9poMYoGMSP7q7Gmn6CZhgjJ7r (commit aa1ae76e3d9eb2a36dbf85ebacf091eca4d17aa1) does not prove that HEAD or the demo fix are deployed. Verify exact content before testing. The Vercel quota remains the barrier (HTTP 402 api-deployments-free-per-day in a previous attempt); no upgrade or bypass was authorized.</P>
        <P><B>Next point:</B> revalidate quota and deployments; deploy a Preview only if allowed; verify ?demo=trip-detail, signed out and isolated/local; then continue with MFA/AAL2 authorization, Square Sandbox, pairing and a controlled receipt test. Production, merge and real charges remain blocked.</P>
      </Section>
      )}
      {lang === "es" ? (
<Section title="45. PREVIEW READY CON EL ARREGLO — PRUEBA CONTROLADA DEL PROPIETARIO (2026-11-30)">
        <P><B>Preview verificado:</B> copiloto-v7-review, deployment dpl_Axr9poMYoGMSP7q7Gmn6CZhgjJ7r, URL https://copiloto-v7-review-gn2pntam1-island-city.vercel.app, READY, commit aa1ae76e3d9eb2a36dbf85ebacf091eca4d17aa1.</P>
        <P><B>Verificación de código:</B> se recuperó sheets.tsx exactamente en ese commit y se confirmó que POST y GET de receipt envían credentials same-origin y manejan 401/403 de forma diferenciada. Root Preview respondió HTTP 200; esto no es E2E autenticado ni prueba de la terminal.</P>
        <P><B>Nota:</B> PR HEAD actual es 216ba04f6c84a0df57be614ca2b3b022c2c1bfa6. El Preview está detrás solo de commits de documentación y sí contiene el mismo código de corrección. No afirmar que es el HEAD exacto.</P>
        <P><B>Prueba solicitada al propietario:</B> abrir Preview, iniciar sesión, confirmar Authenticator/AAL2 en Ajustes, abrir un viaje de prueba con pago Sandbox ya completado y ejecutar una sola impresión controlada. Si el resultado no está claro, no repetir. Informar el mensaje exacto sin compartir cookies, tokens ni secretos.</P>
        <P><B>Release:</B> Production no fue tocado; PR #94 sigue OPEN/DRAFT/NOT MERGED. No se creó cobro ni recibo real.</P>
      </Section>
      ) : (
      <Section title="45. READY PREVIEW WITH THE FIX — OWNER'S CONTROLLED TEST (2026-11-30)">
        <P><B>Verified Preview:</B> copiloto-v7-review, deployment dpl_Axr9poMYoGMSP7q7Gmn6CZhgjJ7r, URL https://copiloto-v7-review-gn2pntam1-island-city.vercel.app, READY, commit aa1ae76e3d9eb2a36dbf85ebacf091eca4d17aa1.</P>
        <P><B>Code verification:</B> sheets.tsx was recovered exactly at that commit and it was confirmed that receipt POST and GET send same-origin credentials and handle 401/403 differently. The Preview root answered HTTP 200; this is not authenticated E2E nor terminal proof.</P>
        <P><B>Note:</B> the current PR HEAD is 216ba04f6c84a0df57be614ca2b3b022c2c1bfa6. The Preview is behind only by documentation commits and does contain the same fix code. Do not claim it is the exact HEAD.</P>
        <P><B>Test requested from the owner:</B> open the Preview, sign in, confirm Authenticator/AAL2 in Settings, open a test trip with an already-completed Sandbox payment and run a single controlled print. If the result is unclear, do not repeat it. Report the exact message without sharing cookies, tokens or secrets.</P>
        <P><B>Release:</B> Production was not touched; PR #94 remains OPEN/DRAFT/NOT MERGED. No real charge or receipt was created.</P>
      </Section>
      )}
      {lang === "es" ? (
<Section title="48. TRIP DETAIL — IMPRESIÓN LOCAL SI SQUARE TERMINAL REQUIERE AUTENTICACIÓN (2026-11-30)">
        <P><B>Código:</B> PR #94, commit 0cfac8702d9d911d65df6071ea72c4644d3b5a4d. El botón amarillo de impresión abre el recibo local mostrado en Trip Detail si Square Terminal devuelve 401/403, tanto al iniciar la solicitud como al consultar su estado.</P>
        <P><B>Seguridad:</B> la impresión de Square Terminal continúa protegida por sesión autenticada y MFA/AAL2. El fallback local no elude autenticación, no crea ni modifica pagos y no envía el recibo a terceros.</P>
        <P><B>Precisión:</B> la interfaz confirma que abrió la vista local de impresión, no que se imprimió. Si Safari bloquea la ventana, informa el bloqueo en vez de afirmar éxito.</P>
        <P><B>Estado:</B> corrección implementada; CI del último commit, Preview actualizado e impresión real en iPhone todavía NOT VERIFIED. No merge, Production ni live charges.</P>
      </Section>
      ) : (
      <Section title="48. TRIP DETAIL — LOCAL PRINT IF SQUARE TERMINAL REQUIRES AUTHENTICATION (2026-11-30)">
        <P><B>Code:</B> PR #94, commit 0cfac8702d9d911d65df6071ea72c4644d3b5a4d. The yellow print button opens the local receipt shown in Trip Detail if Square Terminal returns 401/403, both when starting the request and when polling its status.</P>
        <P><B>Security:</B> Square Terminal printing remains protected by authenticated session and MFA/AAL2. The local fallback does not bypass authentication, does not create or modify payments and does not send the receipt to third parties.</P>
        <P><B>Precision:</B> the interface confirms that it opened the local print view, not that it printed. If Safari blocks the window, it reports the block instead of claiming success.</P>
        <P><B>Status:</B> fix implemented; CI of the last commit, updated Preview and real iPhone print still NOT VERIFIED. No merge, Production or live charges.</P>
      </Section>
      )}
      {lang === "es" ? (
<Section title="49. SAFARI iOS — RESERVA SINCRÓNICA DE LA VENTANA DE IMPRESIÓN (2026-11-30)">
        <P><B>Corrección adicional:</B> el botón amarillo reserva la pestaña de impresión durante el toque original, antes de cualquier espera de red. Así Safari no depende de abrir una ventana nueva después de que termina la solicitud Square.</P>
        <P>Si Square Terminal completa el recibo, la pestaña temporal se cierra. Si POST o polling devuelve 401/403, esa misma pestaña muestra el recibo local de Trip Detail. Los errores y estados pendientes cierran la pestaña no utilizada.</P>
        <P><B>Commit:</B> edda27abb34f2c819eff226cb42366a337e39ac4. CI, Preview y prueba física/iPhone de este commit siguen NOT VERIFIED. MFA/AAL2 continúa obligatorio para Square Terminal.</P>
      </Section>
      ) : (
      <Section title="49. SAFARI iOS — SYNCHRONOUS RESERVATION OF THE PRINT WINDOW (2026-11-30)">
        <P><B>Additional fix:</B> the yellow button reserves the print tab during the original tap, before any network wait. That way Safari does not depend on opening a new window after the Square request ends.</P>
        <P>If Square Terminal completes the receipt, the temporary tab closes. If POST or polling returns 401/403, that same tab shows the local Trip Detail receipt. Errors and pending states close the unused tab.</P>
        <P><B>Commit:</B> edda27abb34f2c819eff226cb42366a337e39ac4. CI, Preview and physical/iPhone test of this commit remain NOT VERIFIED. MFA/AAL2 remains mandatory for Square Terminal.</P>
      </Section>
      )}
      {lang === "es" ? (
<Section title="50. ESTADO DE VALIDACIÓN FINAL — IMPRESIÓN TRIP DETAIL (2026-11-30)">
        <P><B>Código:</B> fallback local en 401/403 al iniciar Square o durante polling; reserva sincrónica de pestaña antes de cualquier await para compatibilidad con Safari iOS. Commit de código edda27abb34f2c819eff226cb42366a337e39ac4.</P>
        <P><B>CI:</B> NOT VERIFIED en el último HEAD; GitHub no devolvió ejecuciones ni checks para el último commit. No atribuir el SUCCESS de commits anteriores al cambio final.</P>
        <P><B>Preview:</B> NOT DEPLOYED. Vercel rechazó el intento Preview con HTTP 402 api-deployments-free-per-day y retryAfter 86400 segundos. No se modificó billing ni se intentó bypass.</P>
        <P><B>PR #94:</B> OPEN / DRAFT / NOT MERGED. No Production. Falta CI, Preview tras reset/resolución de cuota y prueba del propietario en iPhone Safari. La impresión física Square Terminal requiere aparte sesión AAL2, Sandbox y dispositivo autorizado.</P>
      </Section>
      ) : (
      <Section title="50. FINAL VALIDATION STATUS — TRIP DETAIL PRINT (2026-11-30)">
        <P><B>Code:</B> local fallback on 401/403 when starting Square or during polling; synchronous tab reservation before any await for Safari iOS compatibility. Code commit edda27abb34f2c819eff226cb42366a337e39ac4.</P>
        <P><B>CI:</B> NOT VERIFIED on the last HEAD; GitHub returned no runs or checks for the last commit. Do not attribute the SUCCESS of earlier commits to the final change.</P>
        <P><B>Preview:</B> NOT DEPLOYED. Vercel rejected the Preview attempt with HTTP 402 api-deployments-free-per-day and retryAfter 86400 seconds. Billing was not modified and no bypass was attempted.</P>
        <P><B>PR #94:</B> OPEN / DRAFT / NOT MERGED. No Production. Still missing: CI, Preview after quota reset/resolution and the owner's test on iPhone Safari. Physical Square Terminal printing separately requires an AAL2 session, Sandbox and an authorized device.</P>
      </Section>
      )}

      {lang === "es" ? (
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
      ) : (
      <Section title="51. RESUME PR #94 — PREVIEW AND TRIP DETAIL TEST (2026-11-30)">
        <P><B>Source and status:</B> direct GitHub/Vercel revalidation. PR #94 OPEN / DRAFT / NOT MERGED; branch fix/copiloto-v7-ios-receipt-print; HEAD e1df96b1d181d8fd44e9176e9fe22b5da22a129c. GitHub Actions CRM synthetic push validation run #628: SUCCESS on that HEAD.</P>
        <P><B>Exact Preview:</B> not located. The Vercel lookup for SHA e1df96b1d181d8fd44e9176e9fe22b5da22a129c returned zero deployments; the Vercel checks of claris-lime, copiloto-v7-review, deploy and claris fail for api-deployments-free-per-day.</P>
        <P><B>claris READY Preview:</B> https://claris-git-fix-copiloto-v7-ios-receipt-print-island-city.vercel.app — commit 450866d5816dbe2cdd4a50034aa08128c7f439ef. It includes the Trip Detail local fallback, but it predates commit edda27abb34f2c819eff226cb42366a337e39ac4, which synchronously reserves the tab for Safari iOS. It does not certify the current HEAD.</P>
        <P><B>copiloto-v7-review READY Preview:</B> https://copiloto-v7-review-gn2pntam1-island-city.vercel.app — commit aa1ae76e3d9eb2a36dbf85ebacf091eca4d17aa1. Also behind the current HEAD.</P>
        <P><B>What the final code does:</B> the yellow button reserves the print tab during the original tap, before any await. If Square returns 401/403 when creating or polling the receipt, the local Trip Detail receipt is shown in that tab. Square Terminal remains protected by CRM session and AAL2.</P>
        <P><B>Mandatory next step:</B> get a Preview of the exact HEAD after the quota reset/resolution; open it on iPhone/Safari; go to Trip Detail and press PRINT only once; confirm the iOS print dialog or PDF. Do not test the old build as final certification.</P>
        <P><B>Distinction:</B> a local sheet/PDF proves browser printing, not paper printed by Square Terminal. The physical test requires AAL2 authentication, a paired Terminal and paper confirmation. There was no physical test or real charge. No merge, Production or MFA bypass.</P>
        <P><B>Master checkpoint:</B> docs/copiloto-v7-master/CONTINUITY-2026-11-30.md, section 21. In the next chat, verify PR HEAD, CI and Vercel again before continuing.</P>
      </Section>
      )}

      {lang === "es" ? (
<Section title="52. CHAT v0 Y DESPLIEGUE DIRECTO — SEPARAR REVIEW DE PRODUCCIÓN (2026-11-30)">
        <P><B>Chat v0:</B> la URL entregada redirige a Sign in to v0; el transcript privado no pudo leerse en esta sesión. No afirmar que se revisó su contenido.</P>
        <P><B>Vercel:</B> proyecto copiloto-v7-review, deployment dpl_ARZpfmVf4aw2BkkiVXSyBefwSaho, READY / target production propio del proyecto review. Commit main 40e40170be01f6f698a548dc10d0faeb9434d1d7. Alias https://copiloto-v7-review.vercel.app responde HTTP 200 y muestra el shell Copiloto V7 con etiqueta “Test build 40e4017 · newer than production (3429729)”. Esto no es el deployment del proyecto claris.</P>
        <P><B>Build:</B> Next.js 16.3.3, compilación optimizada exitosa, páginas estáticas 9/9 y deployment completado. Vercel omitió validación TypeScript (“Skipping validation of types”); apareció warning Node sobre localStorage en build. No hay workflow runs GitHub asociados al commit main.</P>
        <P><B>Lote main:</B> 62 archivos; tokens visuales Nivel 1, ajustes Money, textos/idioma, CRM Hoy y manual. El mensaje declara que Trip Detail no fue tocado; el listado de archivos tampoco muestra archivos Trip Detail. No se hizo byte-compare independiente de D-1/D-2.</P>
        <P><B>PR #94:</B> permanece OPEN / DRAFT / NOT MERGED, HEAD d4a8169a11ff2fe84bf399ef841d27fcdf877902 al momento de esta revisión. El deployment main 40e4017 no contiene el trabajo Trip Detail de PR #91–#94.</P>
        <P><B>Publicación real:</B> no promover PR #94 ni considerar cerrado el trabajo de impresión. El proyecto claris sigue con deployment READY de commit anterior 450866d5. Esperar CI/typecheck, Preview del HEAD correcto, prueba iPhone/Safari y gates Square/seguridad con autorización explícita. No Production de claris, no cobros reales, no merge automático.</P>
        <P><B>Continuidad:</B> docs/copiloto-v7-master/CONTINUITY-2026-11-30.md, sección 22. La URL del chat v0 requiere sesión autenticada o exportación compartida para leer el transcript.</P>
      </Section>
      ) : (
      <Section title="52. v0 CHAT AND DIRECT DEPLOYMENT — SEPARATE REVIEW FROM PRODUCTION (2026-11-30)">
        <P><B>v0 chat:</B> the delivered URL redirects to Sign in to v0; the private transcript could not be read in this session. Do not claim its content was reviewed.</P>
        <P><B>Vercel:</B> project copiloto-v7-review, deployment dpl_ARZpfmVf4aw2BkkiVXSyBefwSaho, READY / own production target of the review project. Main commit 40e40170be01f6f698a548dc10d0faeb9434d1d7. Alias https://copiloto-v7-review.vercel.app answers HTTP 200 and shows the Copiloto V7 shell with the label “Test build 40e4017 · newer than production (3429729)”. This is not the claris project deployment.</P>
        <P><B>Build:</B> Next.js 16.3.3, optimized compilation successful, static pages 9/9 and deployment completed. Vercel skipped TypeScript validation (“Skipping validation of types”); a Node warning about localStorage appeared in the build. There are no GitHub workflow runs associated with the main commit.</P>
        <P><B>Main batch:</B> 62 files; Level 1 visual tokens, Money adjustments, texts/language, CRM Hoy and the manual. The message declares that Trip Detail was not touched; the file list does not show Trip Detail files either. No independent byte-compare of D-1/D-2 was made.</P>
        <P><B>PR #94:</B> remains OPEN / DRAFT / NOT MERGED, HEAD d4a8169a11ff2fe84bf399ef841d27fcdf877902 at the time of this review. The main deployment 40e4017 does not contain the Trip Detail work of PR #91–#94.</P>
        <P><B>Real publication:</B> do not promote PR #94 nor consider the print work closed. The claris project remains with a READY deployment of earlier commit 450866d5. Wait for CI/typecheck, Preview of the correct HEAD, iPhone/Safari test and Square/security gates with explicit authorization. No claris Production, no real charges, no automatic merge.</P>
        <P><B>Continuity:</B> docs/copiloto-v7-master/CONTINUITY-2026-11-30.md, section 22. The v0 chat URL requires an authenticated session or a shared export to read the transcript.</P>
      </Section>
      )}

      {lang === "es" ? (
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
      ) : (
      <Section title="53. REAL AUDIT OF CONNECTIONS AND PUBLICATION STATUS (2026-11-30)">
        <P><B>Conclusion:</B> publication is not the only pending item. Square is implemented and the automated tests pass, but the merchant account is not yet connected and there is no Sandbox checkout test or physical print test.</P>
        <P><B>GitHub:</B> PR #94 OPEN / DRAFT / NOT MERGED. Audited HEAD 6b146e217226d09a9661ce172f185f3765aac413. GitHub Actions run 631: all four jobs passed (migration, synthetic push, build/scoped TypeScript and Square crypto/signature/calculation/RLS/AAL2 tests).</P>
        <P><B>Vercel:</B> the four HEAD checks failed for build-rate-limit. There is no Preview of the exact SHA. Review READY points to main 40e40170; visible branch Preview aa1ae76; claris project READY at 450866d. None equals the current HEAD.</P>
        <P><B>Square / Supabase:</B> CRM Supabase mimgwleghecseoymgdug is ACTIVE_HEALTHY. The three Square tables exist, RLS is enabled and six migrations are applied, but the three tables have zero rows. The branch Preview lacks SQUARE_APPLICATION_ID and SQUARE_APPLICATION_SECRET; SQUARE_LIVE_PAYMENTS_ENABLED remains false. OAuth, Sandbox checkout, Terminal pairing and printed paper were not verified.</P>
        <P><B>Print:</B> local browser/iPhone printing must be tested in the exact-HEAD Preview; it does not equal the Square Terminal RECEIPT action nor prove that paper comes out. Physical reprint also pending.</P>
        <P><B>Other blockers:</B> Supabase warns Leaked Password Protection Disabled and eight Agent Gateway tables with RLS without policies. Google Drive has critical security defects in the code audit; SMS/WhatsApp remains without a provider (dispatch 501); Push requires E2E; Plaid is separate legacy; ADS-B flights have limited scope; Maps/Waze and AI/Agent Gateway are not certified by E2E tests.</P>
        <P><B>Status rule:</B> do not turn indicators green for appearance. Show separately: implemented, automated tests passed, provider connected, E2E verified and production-ready. Do not enable real charges, merge or Production without gates and explicit authorization.</P>
        <P><B>Next steps:</B> configure official Square Developer credentials in Preview, complete Sandbox OAuth and checkout/receipt; recover Vercel quota and deploy the exact HEAD; test iPhone/Safari and the physical Terminal; resolve security and then review publication authorization. See <B>docs/copiloto-v7-master/INTEGRATION-AUDIT-2026-11-30.md, section 9</B>.</P>
      </Section>
      )}
      <Section title="29. PAYMENT READINESS — SQUARE TERMINAL AND MANUAL PROVIDERS (2026-11-30)">
        <P><B>Square Terminal code:</B> the CRM has a server-side OAuth, encrypted token storage, AAL2-protected connection and payment actions, owner-scoped checkout records, provider-side payment verification, and atomic reservation settlement. The current code also confirms that device pairing, checkout IDs/status and receipt-action IDs/status were saved to the CRM database before it reports success. Exact code HEAD 66a84b68c7e54a73f12feb037d4c86fdb23ff837 passed all three CRM CI jobs: synthetic endpoint tests, Square security/migration PostgreSQL integration, and Next.js source build.</P>
        <P><B>Not yet connected:</B> the live CRM Square tables currently contain zero merchant connections, zero checkouts and zero receipt actions. The live database still needs the approved refresh-lease migration. Current Vercel Preview has only legacy Sandbox variables; the Terminal OAuth app ID, app secret, exact callback URL and OAuth state secret are not configured. A READY Preview exists, but it was built from an older commit and is not accepted as current-code evidence.</P>
        <P><B>Other payment methods:</B> Cash is manually recorded. Zelle, Venmo and Cash App currently show transfer instructions only; Miguel must verify funds before marking them paid. A Venmo merchant checkout requires an eligible PayPal Business integration; Cash App Pay needs a separate approved Web Payments SDK/partner flow; these are not automatically verified by a handle, tag or QR. On Account is an unpaid receivable, never a completed payment.</P>
        <P><B>Release gates:</B> no live charge, payment secret configuration, production database migration, merge or Production deployment is allowed until the separate approvals and provider tests are complete. Do not test payment writes against the shared live CRM database; browser E2E must use isolated synthetic data. The 80mm trip receipt print path is separate from Square Terminal's own receipt action and still needs a physical printer/Terminal test.</P>
      </Section>

      <Section title="30. PAYMENT AND RECEIPT HARDENING — OUTBOX, TIP AND THERMAL PRINT (2026-12-01)">
        <P><B>Square tip handling:</B> the CRM stores the reservation tip separately from fare and tolls. Square Terminal receives the base amount in <B>amount_money</B> and the tip separately in <B>tip_money</B>, with <B>device_options.tip_settings.allow_tipping=false</B> so the customer is not prompted to add the same tip twice. Copiloto verifies the provider&apos;s base amount, tip amount and total. If the reservation tip migration is absent, the app marks a positive tip as not cloud-saved and blocks Square checkout rather than silently charging without it. The reservation tip and Square checkout tip-breakdown migrations are additive proposals only; they have not been applied to the live CRM database.</P>
        <P><B>Thermal receipt:</B> the Pay Sheet opens a separate receipt-only print document, sized for an 80 mm roll with a 72 mm content column. It prints black text on white paper and does not print the dark CRM screen, history, or controls. The document includes the passenger, trip date, route, fare, tolls, waiting where chargeable, tip, total, payment method and cash tender/change where applicable. A physical print test with Miguel is still required.</P>
        <P><B>SMS approval and synchronization:</B> payment texts and receipt texts enter the same owner-scoped CRM outbox. Device sync sends raw CRM models and the server maps them once; dispatch and approval fields remain server-owned. For an inbound reply, the app confirms the base message row first, persists the owner&apos;s approval/reply through <B>POST /api/crm/messages/approve</B> (even when no phone exists), then attempts the separate <B>POST /api/crm/send</B> queue transition. The interface shows queued only after the authenticated sync and durable queue endpoint both acknowledge. There is no queued-on-sync shortcut. Approved, queued, sending, sent and failed records cannot be deleted by stale device sync. The recipient is stored separately from the inbound sender phone. Queue acceptance means only that the CRM outbox accepted the message; it is NOT carrier delivery and does not contact a carrier. The Samsung/Muse/Amani dispatcher remains a separate integration.</P>
        <P><B>Provider boundaries:</B> the standard Braintree Venmo SDK excludes in-person service sales and taking payment through the Venmo app after service. Braintree has a separate, limited-release in-person Venmo QR product, but it requires extra PayPal approvals and Braintree/Verifone reader onboarding; it is not a Square Terminal integration and is not selected for Island City Transit. Venmo&apos;s own Business Profile is a separate permitted route for goods/services: it supports in-person profile QR payments and tipping, but a preset QR amount can be edited by the customer and the official material reviewed describes app-based management rather than a public CRM transaction API/webhook. Treat the Venmo Business Profile QR as manual verification in the Venmo app, not an automated processor. A separate PayPal Pay with Venmo Checkout path is implemented in Sandbox using the PayPal JavaScript SDK v6 and server-side order/capture verification; PayPal documents this as a select-partner offering, so production use is gated on seller eligibility, partner onboarding, credentials and Sandbox E2E. Do not conflate this with Braintree Venmo or the Business Profile QR. Square&apos;s native POS/Terminal can accept Cash App Pay, but the custom Square Terminal API checkout in Copiloto cannot initiate it. The Square Invoices API supports <B>accepted_payment_methods.cash_app_pay=true</B> for US sellers; <B>delivery_method=SHARE_MANUALLY</B> prevents Square from sending the invoice/receipt, allowing Copiloto to deliver the published <B>public_url</B> through its own outbox. The Draft integration is now implemented in §32: create Customer/Order/Invoice, manually publish, then reconcile only after fetching the PAID invoice, completed order, matching tender and verified Square Payment. Cash App is accepted only when the wallet brand is <B>CASH_APP</B> and its status is <B>CAPTURED</B>; card fallback is recorded separately. It is not activated until Square Sandbox is reauthorized with the required scopes and the approved migration/Preview gates are complete. Existing Venmo QR remains manual verification.</P>
        <P><B>Receipt history and audit:</B> the immutable saved receipt snapshot/history/reprint work remains in PR #92 and is not replaced by this PR #95 receipt panel. The proposed append-only <B>crm_payment_events</B> ledger remains pending Miguel&apos;s explicit decision; no migration or implementation has been created.</P>
        <P><B>Verification:</B> exact code/test HEAD <B>e3f511e3c4b6eb00b54c6aafd66ce4878fa065e1</B> passed CRM workflow run <B>46568560376</B>, all 3 jobs: synthetic endpoint tests; Square security and disposable PostgreSQL migration/integration tests (all migrations applied twice, including invoice settlement and paid-trip financial lock); and Next.js source build with no production credentials. Node tests include the OAuth callback's full invoice/reconciliation scopes, including <B>PAYMENTS_READ</B>, and the service-role-only paid-trip lock bypass. Both Vercel project checks are rate-limited (HTTP 402, retry in 24 hours), so no exact-head Preview or browser evidence exists. No production migration, live payment, customer message, merge or Production deployment was performed.</P>
      </Section>

      <Section title="31. SMS PHONE DISPATCH — SIGNED SAMSUNG / MUSE BRIDGE (2026-12-01)">
        <P><B>Scope:</B> Miguel approved D-2: Samsung S26 Ultra → Muse/Amani, automatic dispatch through the approved phone bridge. Copiloto now exposes a server-side claim/result contract; it does not send SMS itself. The route is disabled by default and cannot run until the CRM-only service key, HMAC secret, owner ID and explicit enable flag are configured through the approved secure channel.</P>
        <P><B>Authentication:</B> the phone signs the exact raw JSON body with HMAC-SHA256 using <B>X-CRM-Dispatch-Timestamp</B> (Unix seconds) and <B>X-CRM-Dispatch-Signature</B> (hex). The server checks a five-minute clock window, uses timing-safe comparison, requires the configured Samsung device ID, and uses only <B>CRM_SUPABASE_SERVICE_ROLE_KEY</B> for the Copiloto CRM project. It never falls back to the old Finance database key.</P>
        <P><B>Claim:</B> <B>POST /api/crm/send/dispatch</B> with action <B>claim</B> atomically claims only owner-scoped, approved SMS rows that have a saved recipient and approved text. PostgreSQL uses <B>FOR UPDATE SKIP LOCKED</B>; each row moves queued → sending and receives a unique claim token, device ID and incremented attempt count. The response contains the immutable message ID, idempotency key (same message ID), destination phone, exact approved text and claim token.</P>
        <P><B>Claim retry idempotency:</B> each logical poll includes a signed UUID <B>requestId</B>. Retrying the same requestId returns the same claimed batch and its current send state; it never claims a second batch. A new poll uses a new requestId. The phone still persists each CRM message ID locally before sending, because no server can infer whether an SMS was physically sent if the device loses power before its callback.</P>
        <P><B>Result:</B> the same endpoint accepts action <B>result</B> with message ID, claim token, device ID and outcome <B>sent</B> or <B>failed</B>. The database checks the current claim and device, records the result idempotently, and rejects stale/conflicting callbacks. A successful phone result changes the message to SENT FROM YOUR PHONE — DELIVERY NOT CONFIRMED. There is deliberately no delivered outcome.</P>
        <P><B>No-duplicate rule:</B> the phone worker must persist a local result keyed by CRM message ID before attempting the callback. If the SMS send succeeded but the callback failed, retry the callback with the same claim token — never send the SMS again. The server does not automatically reclaim a stale sending row; this intentionally avoids duplicate texts. A stuck sending row requires checking the phone's local send history before a human-authorized retry.</P>
        <P><B>UI refresh:</B> Messages refresh from cloud every 15 seconds while visible, every 60 seconds while hidden, and immediately on focus/visibility return. This is polling, not a Supabase Realtime subscription.</P>
        <P><B>Not yet activated:</B> the SMS dispatch, immutable claim snapshot, provider-event, consent-guard and carrier-delivery migrations are Draft proposals only and have not been applied to the live CRM. No dispatch secrets have been created or changed. <B>CRM_PHONE_DISPATCH_ENABLED</B>, <B>CRM_LIVE_MESSAGE_SEND_ENABLED</B> and <B>CRM_MESSAGE_TEST_MODE</B> remain unset/false; the test allowlist has not been populated. The protected-recipient rule blocks the designated contact until specific approval. The Samsung/Muse watcher is Amani's external work. No real SMS or WhatsApp was sent. The device-side test gate and separate production-migration approval remain open.</P>
        <P><B>Dispatch lock — one authorization, one executor, one attempt (watcher update, 2026-12-02, PR #105):</B> the server claim protects the row; a separate dispatch lock in the watcher (copiloto-watcher) protects the physical send. The lesson was the 2026-12-02 QA incident: one approved test message was claimed once, but two executors ran the send step and the phone dispatched the same text twice, 23 seconds apart. Since then the watcher acquires the lock BEFORE the send job exists — no acquisition, no send job, and the abstention is written to a ledger. A closed lock is permanent: that authorization can never be sent again by anyone. An open lock whose owner stopped mid-send is ambiguous and is never taken over automatically; it waits for human review.</P>
        <P><B>The permit is validated and consumed at the physical firing point itself (audit round 4, 2026-12-02):</B> in round 3 the one-time permit was consumed in the VM-side adapter, and the operator bridge then handed the shot to the phone through an instruction/outcome file pair — the authorization was already consumed before the physical send, and the real firing point validated nothing. That handoff is eliminated. The permit now lives in a signed store inside the shared queue (an HMAC-signed record bound to message, attempt and executor, with a 120-second TTL), and it is validated and consumed by the REAL CONSUMER of the S26 — the only component that invokes <B>message.send</B> — in the same act and process as the shot: the consumer first re-verifies the dispatch lock at the firing instant (still acquired, exact attempt and executor), then consumes the permit by atomic rename, checking signature, binding and TTL on the genuine record at that moment, and only then invokes the device bridge. No actor ever holds a consumed authorization or a ready-to-send instruction; a missing, forged, expired or replayed permit, or a lock closed or changed between minting and firing, means the bridge is never invoked. The evidence runs on the real consumer itself — in-process and as the separate consumer tool the physical hand executes — with the shot blocked at the last inch by the test bridge: no real SMS was sent. Cross-host scope is unchanged and stated honestly, not as a demonstration: the server claim excludes the authorization atomically; the shot has a single point (this consumer) in the shared queue; no exclusion is claimed between independent dispatch hosts with separate queue roots.</P>
        <P><B>The permit is now consumed inside the REAL phone executor, and the race was demonstrated on the real device (audit round 5, 2026-12-02):</B> the round-4 audit still refused to sign, because verification and consumption happened in front of an injected bridge whose only wired implementation blocked the shot — the real Samsung executor never verified anything. Round 5 wires the live executor (copiloto-watcher, src/live-phone-executor.js): one act, one process — it re-verifies the dispatch lock at the firing instant, consumes the one-time permit from the signed store (atomic rename; signature, binding and TTL checked on the genuine record at that moment), and only then fires through the real Muse device bridge (<B>message.send</B> on the S26 Ultra). The fire request to the bridge is created only AFTER consumption, inside the same act; it is a one-shot transport artifact, not an authorization, and a rejection at the executor is written to a constancy file. Live mode stays behind the explicit enable flag, and the real watcher queue (the QA records) is refused even in live mode. Demonstration on the real device route, disposable queue, destination = Miguel's own test number only: two concurrent acts against the SAME permit produced exactly ONE shot — Android confirmed the send (phone acceptance, never carrier delivery) — and ONE rejection inside the executor (permit already consumed, no fire request created); a later replay of the same sealed envelope was rejected the same way, and the phone's own message store shows exactly one outbound text with the round-5 QA text. Total real shots in the round: exactly one, to the owner's test number; no client was messaged. Suite: 86/86 with the new executor tests (race, replay, forged, binding, TTL at the executor, lock closed before firing, real rendezvous bridge).</P>
        <P><B>The bridge RECEIVER is now verified at the last physical point (audit round 6, 2026-12-02):</B> the round-5 audit accepted everything on the sender side but still refused to sign, because the repo did not demonstrate one-shot control in the component that physically executes <B>message.send</B> — the receiver of the fire request. Round 6 closes that end. The fire request is now born SIGNED (HMAC over the request, the nonce of the already-consumed permit, the message/attempt/executor binding, the device, the recipient and the SHA-256 of the body, with its own signed TTL), and the receiver in the repo (copiloto-watcher, src/bridge-receiver.js) runs one act per request: it claims the request atomically with a no-overwrite link (requests → claimed; a second receiver, a replay, or a re-created COPY of the request file all die on that claim or on the one-shot fired registry written before invoking), validates identity, signature, exact invocation, recomputed body hash, signed freshness and AUTHORIZATION — the named permit must already sit consumed in the signed store, genuine, with the identical binding — immediately before the shot, and writes the result exactly once, echoing the request ID. Every rejection is written to a constancy file and the request stays dead in claimed. The bridge hand works only through the receiver tool: claim emits the one validated invocation and nothing else; resolve writes the raw device result once. No other route to message.send exists in the code: the test consumer is wired only to the blocking test bridge, which structurally cannot send, and the live executor itself cannot invoke the device — its only firing step writes the signed request and waits. Round 6 fired ZERO real shots (owner's express order: no more QA SMS); all receiver evidence runs on the receiver harness with the final transport substituted, and the real-device integration evidence remains round 5's single QA text. Suite: 97/97 (concurrent receivers, replay, copy — including with the claim record deleted — forged, expired with a genuine signature, missing authorization, altered body, single result write).</P>
        <P><B>The receiver now fires in ONE integrated act — no printed order, no second actor (audit round 7, 2026-12-02):</B> the round-6 audit accepted the receiver and its whole one-shot control, but still refused to sign for one located defect: the receiver tool ran the claim, PRINTED the validated invocation as JSON and exited — the physical send stayed in another actor's hands, outside the control that claimed the request, the round-5 frontier one level down. Round 7 removes the split. The tool's claim/resolve commands are GONE; its only command is run, which executes the integrated act (processNext) in-process until the queue is empty: atomic claim, full validation, the one-shot fired registry, the physical invocation and the single result write — one process, one act per request. Its public output is only counts and reasons per request ID: it never prints an invocation, a recipient or a body, so there is no printed order for anyone to execute outside the control. The physical invoker is the real Muse device bridge channel (the daemon's authenticated RPC; the client demands the runtime's own credential, which only the bridge-operating runtime holds), named by the runtime in WATCHER_BRIDGE_RPC_METHOD — unconfigured, the tool fails closed before claiming anything. The invoker is PAIRED to the receiver process by a random token that lives only in that process's memory (never printed, never written to disk): the only call that carries it is that receiver's own processNext, and a printed order executed from outside — the exact round-6 vector — is refused (bridge_invoker_unpaired) with the bridge channel never opened. The result writer also verifies the INTEGRITY of the claim and fired marks (same message/attempt/executor binding, same permit nonce) before recording anything, so marks fabricated outside the integrated act register nothing. Audited inventory: every physical message.send call in the repo either passes through the integrated receiver or structurally cannot send (the test consumer is wired only to the blocking test bridge; the live executor's only firing step is the signed rendezvous; the sender and the watcher invoke no bridge). Round 7 fired ZERO real shots (express order: no SMS at all, not even a test one); all evidence runs with the bridge channel substituted, and the real-device integration evidence remains round 5's single QA text. Suite: 102/102 (printed-order bypass refused, integrated act end to end, result registration refused without the integrated act, tampered marks refused, unconfigured invoker fails closed).</P>
        <P><B>The last external link is verified LIVE against the real Muse runtime (external verification, 2026-12-02, 18:47–18:55 EST — read-only, ZERO SMS):</B> the round-7 audit accepted the code and the 102/102 suite but withheld the final signature for one external fact the tests substitute: that the method named in <B>WATCHER_BRIDGE_RPC_METHOD</B> is really registered in Muse's runtime and really reaches the S26 bridge. That fact is now demonstrated, not asserted. The configured method is <B>device.invoke</B> — the runtime's registered device-command surface; the value is supplied by the runtime when it launches the receiver process, from the same seat that holds the channel credential, and lives in no file on this machine (a full search on 2026-12-02 found zero assignments on disk). Introspection of the runtime's device registry that evening shows the S26 Ultra (<B>655869647b8175b9</B>) registered and online, with <B>message.send</B> in its command catalog (required body; recipients as address/name objects) and the sms and sms_send permissions granted. A strictly read-only invocation over the SAME authenticated channel — <B>message.search</B> for that day — returned the day's three real outbound QA rows from the phone itself, proving the channel executes (device, command, parameters) against the S26 in exactly the shape the invoker builds; field by field, the invoker's invocation (method device.invoke, fixed device ID, command message.send, non-empty body, exactly one recipient object with address) matches the runtime's registered schema. Negative control, verified the same evening: from an ordinary shell the daemon's own client cannot open the channel (the runtime credential is absent and the daemon socket refuses the connection) — no loose process can invoke anything through it. Single executor, verified at 18:54:52 EST: the Muse agent runtime is the only seat that runs <B>tools/bridge-receiver.js run</B> (no service, cron or hook launches it), a full process scan found zero receiver and zero watcher processes running, and the <B>gateway-inbox-watch</B> hook is OFF in its definition (enabled: false) and was not reactivated. No SMS of any kind was sent in this verification — introspection and one read of already-existing messages only.</P>
        <P><B>FINAL TECHNICAL SIGNOFF and technical closure of the duplicate incident (ChatGPT, CRM 16, 2026-12-02):</B> with that evidence delivered, ChatGPT issued the final technical signoff of round 7 and of PR #105's watcher circuit — integrated receiver, one-shot control, verified runtime link, single executor — and the TECHNICAL CLOSURE of the 2026-12-02 duplicate QA SMS incident: its cause (two executors running one authorization) is eliminated structurally, and the only physical route to message.send now passes through the integrated receiver described above. The circuit's operating state is therefore: receiver integrated and signed; hook gateway-inbox-watch OFF; PR #105 remains Draft until Miguel's express approval — no merge, no production, no migration is authorized by this signoff; the messaging pause Miguel lifted on 2026-12-02 stays lifted, and any future SMS test still requires his specific order, a single named executor and an authorized test destination. Mr. Shah and all clients remain excluded; the protected records …d01/…d02 stay untouched.</P>
      </Section>
      <Section title="32. SQUARE PAYMENT METHODS, EXTERNAL TENDERS AND TERMINAL RECEIPTS — 2026-12-01">
        <P><B>Cash App Pay through Square Invoices:</B> Copiloto now has a Draft integration using Square Customers, Orders and Invoices APIs. It creates a trip order with separate base and tip line items, requests Cash App Pay and card, and publishes the invoice with <B>delivery_method=SHARE_MANUALLY</B>. Square must not email or text the passenger. Copiloto displays the public payment URL and requires the operator to preview the exact SMS before placing it in the approved CRM outbox. The UI can poll the invoice status; it marks the trip paid only after the server verifies a PAID invoice, completed order, matching tender, completed Square Payment, exact amount/currency/location, and a captured <B>CASH_APP</B> wallet for Cash App Pay (or a CARD tender for Square card). Invoice settlement uses a CRM-only service-role RPC after the authenticated AAL2 owner session is checked. Square Terminal settlement has also been moved to a server-role-only RPC after the Square Payment object is verified; the old directly callable authenticated settlement RPC is removed. Migrations <B>20261201170000_crm_square_cash_app_invoices.sql</B> and <B>20261201173000_crm_square_terminal_server_settlement.sql</B> are proposals only; the Square OAuth connection must be reauthorized with invoice/customer/order/payment scopes before either flow can run.</P>
        <P><B>Venmo Business Profile:</B> Payment Info now accepts the exact official HTTPS share URL copied from the Venmo Business Profile QR. Copiloto uses that URL unchanged to display the QR; it does not append amount or other query parameters. This is an operator-verified Business Profile payment, not an API-confirmed payment. The operator must verify the funds in Venmo before marking paid. Standard Braintree Venmo checkout is not selected for post-service in-person transportation; its published eligibility excludes that use. The limited-release in-person Braintree QR product requires PayPal approval and Verifone hardware, not Miguel&apos;s Square Terminal.</P>
        <P><B>Paid-trip financial protection:</B> device sync omits payment and financial columns once a trip is paid, and a database trigger rejects direct edits to those fields. The only permitted correction path is an AAL2-authenticated owner request handled by a server-only service-role RPC. The database bypass requires BOTH <B>auth.role()=service_role</B> and the transaction-local server flag; a client cannot bypass the lock by setting a custom PostgreSQL variable.</P>
        <P><B>Payment audit and correction — APPROVED BY MIGUEL (2026-11-30 22:01 EST):</B> the Draft migration <B>20261201180000_crm_payment_events.sql</B> adds an owner-scoped append-only ledger with immutable old/new snapshots, actor, reason, verification source/status, provider reference and idempotency. Authenticated owners may read only their own events; clients cannot insert, update or delete ledger rows. Manual Cash, Zelle, Venmo, Bank Transfer and Cash App confirmations now call the AAL2-authenticated server API and atomically write the reservation plus a <B>manual_verified / operator_attestation</B> event. Square Invoice and Terminal settlement write <B>provider_verified / square_api</B> events only after server-side provider verification. Separate lifecycle triggers record invoice receivable creation, publication/payment initiation, cancellation/failure/refund, and Terminal checkout initiation/failure without treating any of those states as a received payment. Service-role lifecycle events retain owner attribution; refund amounts are not inferred from the original invoice. Square invoice reconciliation now reads the Payment refund_ids and refunded_money aggregate, fetches each individual refund, verifies payment/location/status/USD/amount, and requires the completed-refund sum to equal the provider aggregate before appending idempotent payment_refunded events with exact cents. Incomplete or mismatched provider data remains pending with no invented amount; original payment events and saved receipt snapshots are not rewritten. The signed Square webhook remains stateless; refund reconciliation is performed by authenticated owner polling. The saved Trip Receipt panel now exposes <B>PAYMENT AUDIT &amp; CORRECTION</B> and <B>VIEW PAYMENT HISTORY</B>. A correction requires a reason and the expected prior method; a stale form receives a conflict instead of overwriting a newer correction. If a Venmo provider capture races with a different tender completing the same trip, the server preserves the original reservation payment and appends a separate provider-verified conflict event marked for operator review/refund; it never silently replaces the original tender. Only manual external transfers (Zelle, Venmo, Bank Transfer and Cash App P2P) are selectable through operator-attested correction; Cash received by Miguel is recorded separately through Square Payments API as a CASH tender, never as a card payment; Square payment methods must be reconciled with Square rather than manually asserted. It changes only the CRM's recorded method/pay-via and audit record; paid status, paid time, amount, provider reference and issued receipt snapshots remain unchanged. This approval covers Draft implementation and tests only, not Production DDL, secrets, merchant OAuth, live payments, merge or deployment. Square invoice and Terminal settlement also retain a second provider-confirmed capture as an immutable conflict event if a different tender wins the reservation race; the original trip tender remains unchanged and the extra provider charge is flagged for operator review/refund.</P>
        <P><B>Venmo Sandbox Checkout:</B> Copiloto includes a separate one-time Venmo checkout using PayPal JavaScript SDK v6 eligibility and payment sessions with PayPal Orders v2 Sandbox. Order creation is owner/AAL2 scoped and records an idempotent immutable reservation snapshot. Before capture, the server re-reads the reservation and recomputes fare, tolls, tip and elapsed wait. It verifies the PayPal order, Venmo source, reservation reference, exactly one completed final USD capture and exact cents. The service-role settlement RPC checks the initiated order event and idempotency; if a concurrent edit happens after capture, it records the captured funds and flags the snapshot mismatch for owner review rather than orphaning money. This is Sandbox code only; it does not authorize or perform a live Venmo charge. Venmo Business Profile QR/manual transfers remain a separate manual tender.</P>
        <P><B>Square refund reconciliation:</B> each completed Square PaymentRefund is retrieved by its refund ID, matched to the original payment and configured location, and validated in USD. The sum of completed refund records must equal Payment.refunded_money and agree with the invoice's PARTIALLY_REFUNDED or REFUNDED state. Copiloto appends one idempotent payment_refunded event per refund with the exact cents. If Square's refund objects are not yet consistent, the invoice status is retained and the detail reconciliation remains pending. Refund events do not reverse a paid trip or rewrite its saved receipt.</P>
        <P><B>Stale-device and paid-trip protection:</B> ordinary device synchronization cannot overwrite paid-trip financial fields. The database lock rejects direct authenticated edits to fare, tolls, tip, cash tender/change, payment method/reference and paid state. The audited correction RPC locks the reservation row, compares the expected previous payment method, and writes the old/new snapshots in the same transaction. A stale device cannot silently replace a more recent correction. Migrations <B>20261201172000_crm_paid_reservation_financial_lock.sql</B> and <B>20261201180000_crm_payment_events.sql</B> remain Draft and unapplied.</P>
        <P><B>Square Terminal itemized receipts and automatic reprints:</B> Terminal checkout creates or reuses an idempotent Square Order, persists its <B>square_order_id</B> in the owner-scoped checkout record, verifies the seller location and exact base amount, then sends <B>order_id</B> and <B>show_itemized_cart=true</B> with the Terminal checkout. The Terminal receipt screen is suppressed so the single receipt path is the verified Terminal API <B>RECEIPT</B> action with <B>print_only=true</B>. After every paid Square tender — Terminal card, invoice card, invoice Cash App Pay, Square CASH and Square EXTERNAL (Zelle, Venmo, Bank Transfer, Cash App P2P) — Copiloto requests the receipt action and polls its status. Active/completed actions are reused to prevent duplicate automatic prints; explicit reprints create a duplicate action. Square EXTERNAL mapping is Zelle = <B>BANK_TRANSFER</B>, Venmo = <B>SOCIAL</B>, Bank Transfer = <B>BANK_TRANSFER</B>, Cash App P2P = <B>SOCIAL</B>; each external order is completed through <B>autocomplete=false → PayOrder</B> before settlement. The Square native slip may not show the source name for an external transfer; the Copiloto passenger receipt retains the real method. The physical Terminal must be paired in Production with its printer enabled (Hardware → Printer → Receipts → Print Receipts → Automatically). The API does not claim printing until Square reports <B>COMPLETED</B>. The Terminal printer setting and actual physical printing still require Miguel&apos;s authorized hardware acceptance test. The receipt/order and settlement migrations remain Draft/unapplied; no merge or Production deployment is authorized.</P>
        <P><B>CRM 7 — one close path for every tender:</B> Cash received by Miguel is recorded in Square Payments as <B>source_id=CASH</B>, linked to an itemized Order, with the exact cash tendered and Square-calculated change; the Copiloto receipt prints <B>CASH PAID</B> and the actual amount, never $0.00. Square Terminal card uses itemized Order → Terminal checkout → completed Payment verification. Square Invoice supports card and Cash App Pay, reconciled to the completed Order/Payment. For Zelle, Venmo P2P, Bank Transfer and Cash App P2P received outside Square, Miguel confirms funds with AAL2 and enters the exact trip total; Copiloto records Square <B>source_id=EXTERNAL</B> with Zelle/Bank Transfer = <B>BANK_TRANSFER</B> and Venmo/Cash App = <B>SOCIAL</B>. Square EXTERNAL is bookkeeping for money already received elsewhere; it does not credit the Square balance. The actual tender remains visible in Copiloto and the append-only <B>crm_payment_events</B> ledger, and a competing provider capture cannot overwrite the original tender. Every paid Square method queues the same verified Terminal <B>RECEIPT / print_only</B> action; automatic retries reuse active/completed actions, while explicit reprints are marked duplicate. The Copiloto passenger receipt is authoritative when the native slip does not display the external source. Cash and EXTERNAL settlement migrations are Draft/unapplied pending separate production-migration authorization. PayPal Venmo Checkout remains Sandbox-only and is separate from the implemented manual Venmo P2P EXTERNAL path.</P>
        <P><B>Verification boundary:</B> GitHub Actions run <B>46587078907</B> passed <B>3/3</B> jobs on exact code HEAD <B>36b041b535b29cbb11114dd0995c782f8857b8b7</B>: Square security/source-contract tests, disposable PostgreSQL integration with migrations applied twice, synthetic push endpoint tests and Next.js source build. Vercel still reports build quota exhaustion, so no exact-head Preview/browser E2E exists. No Production migration, merchant OAuth/secret change, live charge/refund, real customer text, merge or Production deployment occurred. The physical Square Terminal and printer test remains an explicit external acceptance gate.</P>
        <P><B>Samsung/Muse indeterminate-send recovery:</B> if the phone cannot prove whether Android accepted an SMS, it reports <B>indeterminate</B>. Copiloto does not requeue or retry it. A later signed SMS_SENT or SMS_DELIVERED receipt may resolve the state. After five minutes without a result, the inbox warns <B>PHONE RESULT MISSING — CHECK DEVICE LEDGER; DO NOT RETRY</B>. The server never automatically reclaims stale phone claims.</P>
        <P><B>ZapClaw inbound delivery recovery:</B> the WhatsApp Business inbox now has an AAL2 owner-only audit panel for native webhook deliveries in failed, pending or retrying states. A failed event can be redelivered only after the server verifies its native destination, supported message event type and retained payload. The CRM uses ZapClaw's duplicate-safe bulk redelivery endpoint for one selected ID; ZapClaw skips an event that already has a resend. The panel says “queued for redelivery” until the event is actually re-received and persisted; retrying a webhook does not send a customer message.</P>
        <P><B>Exact-head verification — 2026-12-01:</B> PR #95 HEAD <B>9ae77b3530bcb8e7d7031f2bc5e0510373b5bd83</B> passed all three GitHub Actions jobs: synthetic endpoint tests, PostgreSQL security/migration/payment/message integration, and the Next.js source build without Production credentials. The database test explicitly rejects anonymous INSERT on <B>crm_messages</B>. Venmo and Cash App P2P use Square&apos;s documented <B>SOCIAL</B> EXTERNAL type; Zelle and Bank Transfer use <B>BANK_TRANSFER</B>. SMS can also be marked <B>indeterminate</B> when the phone cannot prove whether Android accepted a send; a later signed delivery receipt can resolve it, and the inbox warns after five minutes in SENDING to inspect the device ledger without retrying. HELP/INFO creates an owner-approved draft, never an automatic reply. A Preview for this exact HEAD could not be created because Vercel returned HTTP 402 <B>resource_creation_blocked</B> (team fair-use limit); the team owner must resolve that restriction. No billing, Production settings, or secrets were changed.</P>
        <P><B>CRM 7 hardening update:</B> the protected-recipient rule now checks both the selected client and normalized phone across duplicate client records. If SMS claim state or recipient-policy lookup fails, all unreturned claims are released safely instead of remaining stuck in SENDING. If ZapClaw's initial send response is lost, CHECK DELIVERY replays the exact same payload with the original Idempotency-Key only inside ZapClaw's documented 10-minute window; after that, it requires manual review and never generates a new key. ZapClaw's official coexistence documentation requires the owner to enable the WhatsApp Business app echo event in the webhook settings. Without that setting, messages sent from the phone may not be captured. Windows desktop and WearOS messages are documented as unsupported for echo/status; Android/iOS Business app and WhatsApp Web are supported. SMS MMS remains unsupported until the Samsung watcher and private media ingestion are implemented.</P>
        <P><B>SMS and WhatsApp — separate verified source paths:</B> SMS inbound uses signed <B>action=inbound</B> on <B>POST /api/crm/send/dispatch</B>, bound to the approved Samsung/Muse device, owner and pinned phone number; inbound SMS is deduplicated, linked only to a unique normalized client match, and stored as <B>muse_phone</B>. SMS outbound remains in the durable outbox and is claimed by the signed phone bridge only after approval and the SQL consent guard. A phone <B>SENT</B> result means Android accepted the send operation, not that the carrier delivered it. A separate signed <B>action=delivery</B> can record an Android SMS_DELIVERED/carrier receipt; only that receipt writes <B>delivered_at</B>. Carrier failure stays separate from local send failure, and retry after carrier failure requires an explicit AAL2 action. Claim request IDs return immutable snapshots, preventing an old request retry from receiving a newer claim token. The physical Android receiver/sender, local durable idempotency ledger, SMS_SENT/SMS_DELIVERED PendingIntents and device-side acceptance tests still require Amani/Muse implementation. WhatsApp Business uses ZapClaw coexistence: <B>POST /api/crm/incoming/zapclaw</B> verifies raw-body HMAC and records message.received, message.echo and message.status; approved Business Transport sends use <B>POST /api/crm/send/provider</B> with an Idempotency-Key and provider status reconciliation. Outbound ZapClaw identity is persisted on the original message row so echo/status callbacks do not become orphan records. New outbound SMS/WhatsApp requires channel-specific opt-in; STOP/START is stored per channel, and contextual replies are allowed only while not opted out. Brakha Group Tax Services personal WhatsApp remains separate and manual. The UI distinguishes queued, phone/provider accepted, delivered, read, failed and indeterminate; it never infers delivery from a local send result. WhatsApp media is downloaded from ZapClaw, SHA-256 checked and stored in the private crm-client-photos bucket; owner-authenticated media routes serve it back to the CRM. The current media limits are 5 MB for images, 16 MB for audio/video and 25 MB for documents. SMS MMS attachments are still rejected by the phone ingress until private MMS upload is implemented. ZapClaw does not echo messages sent from Windows desktop or WearOS. Outbound dispatch is fail-closed: the protected contact remains blocked pending specific approval; tests require <B>CRM_MESSAGE_TEST_MODE</B> plus <B>CRM_MESSAGE_TEST_PHONE_ALLOWLIST</B> containing only Miguel&apos;s numbers, or a separate <B>CRM_LIVE_MESSAGE_SEND_ENABLED</B> gate. These gates remain unset. No real customer message, provider credential change or live send was performed.</P>
      </Section>

      {lang === "es" ? (
      <Section title="61. SWITCH DE IDIOMA — UN SOLO INTERRUPTOR PARA TODA LA APP (2026-12-01)">
        <P><B>Orden de Miguel (2026-12-01):</B> “Un switch en Settings. O todo está en español o todo está en inglés. Toda la aplicación. Ninguna palabra. Todas cambian. Absolutamente todo.”</P>
        <P><B>Dónde vive:</B> en la hoja MORE (el Settings de esta app), tarjeta <B>Language / Idioma</B> con dos botones: <B>EN</B> y <B>ES</B>. Es el MISMO interruptor que el selector de idioma de Ajustes del CRM — ambos escriben la misma llave (<B>copiloto_lang_v1</B>) y cambiar uno cambia el otro.</P>
        <P><B>Cómo funciona:</B> el idioma elegido se guarda una sola vez y gobierna todo: barra inferior, hoja MORE, TODAY, EARNINGS, MONEY, EXPENSES, REPORTS, TAX 2026, COPILOT AI, DATA &amp; BACKUP, el CRM completo (su diccionario de 631 pares), el Libro, SCAN, Trip Detail, Receipt, este manual y el reporte HTML de respaldo. Al cambiar, la app entera se repinta en el idioma elegido sin recargar la página.</P>
        <P><B>Inglés técnico y claro:</B> los términos contables usan su nombre correcto y entendible: Accounts Receivable, Accounts Payable, Ledger, Register, Trial Balance, Reconciled, Adjustment, Estimated Deduction, Bill (Accounts Payable).</P>
        <P><B>Lo que el switch NO cambia:</B> los valores guardados en los datos. Los registros viejos que guardaron textos como “Efectivo” o “Cuenta” conservan su valor interno; en pantalla se muestran traducidos según el idioma. Cambiar los valores guardados es una migración de datos aparte, que requiere autorización expresa de Miguel.</P>
        <P><B>El respaldo:</B> el índice HTML del respaldo nace en el idioma elegido y el archivo JSON se llama ahora <B>copiloto-backup-YYYY-MM-DD.json</B>; la restauración desde Drive acepta también los archivos viejos copiloto-respaldo-*.</P>
      </Section>
      ) : (
      <Section title="61. LANGUAGE SWITCH — ONE SWITCH FOR THE WHOLE APP (2026-12-01)">
        <P><B>Miguel's order (2026-12-01):</B> “One switch in Settings. Either everything is in Spanish or everything is in English. The whole application. Not one word. Everything changes. Absolutely everything.”</P>
        <P><B>Where it lives:</B> in the MORE sheet (this app's Settings), the <B>Language / Idioma</B> card with two buttons: <B>EN</B> and <B>ES</B>. It is the SAME switch as the language selector in CRM Settings — both write the same key (<B>copiloto_lang_v1</B>) and changing one changes the other.</P>
        <P><B>How it works:</B> the chosen language is saved once and governs everything: bottom bar, MORE sheet, TODAY, EARNINGS, MONEY, EXPENSES, REPORTS, TAX 2026, COPILOT AI, DATA &amp; BACKUP, the whole CRM (its 631-pair dictionary), the Libro, SCAN, Trip Detail, Receipt, this manual and the HTML backup report. On change, the whole app repaints in the chosen language without reloading the page.</P>
        <P><B>Technical, friendly English:</B> accounting terms use their correct, clear names: Accounts Receivable, Accounts Payable, Ledger, Register, Trial Balance, Reconciled, Adjustment, Estimated Deduction, Bill (Accounts Payable).</P>
        <P><B>What the switch does NOT change:</B> values stored in the data. Old records that saved texts like “Efectivo” or “Cuenta” keep their internal value; on screen they display translated per the chosen language. Changing the stored values is a separate data migration that requires Miguel's express authorization.</P>
        <P><B>The backup:</B> the backup's HTML index is born in the chosen language and the JSON file is now named <B>copiloto-backup-YYYY-MM-DD.json</B>; restoring from Drive also accepts the old copiloto-respaldo-* files.</P>
      </Section>
      )}

      {lang === "es" ? (
      <>
      <Section title="62. CANDADO DEL VIAJE TERMINADO, PULIDO DEL TRIP DETAIL Y UN SOLO MENSAJE DE LLEGADA (2026-12-01)">
        <P><B>Candado del viaje terminado (orden de Miguel, 2026-12-01):</B> un trabajo terminado (Completed o Cancelled) NO se abre — ni para navegarlo, ni para enviar mensajes desde él, ni para editarlo abriendo la reserva. El candado vive en el único punto que abre reservas (<B>openReservation</B>) y en la guarda de render del Trip Detail: si el viaje se termina con el detalle ya abierto, el detalle se vuelve inerte al instante (sin botones de etapa, sin navegación, sin “I've arrived”, sin CHARGE, sin Edit ni Delete) y solo ofrece volver y el botón <B>Open client account</B>. Toda corrección de un viaje terminado se hace desde la <B>cuenta del cliente</B> (su archivo ACT), nunca abriendo la reserva. Los viajes abiertos funcionan exactamente igual que antes. Nota honesta: el cobro desde Cobros (CHARGE / CHARGE ALL) no abre el viaje y no quedó bloqueado — un viaje terminado que debe dinero todavía se puede cobrar desde Cobros.</P>
        <P><B>Pulido del Trip Detail (inventario #01 de Claude, construido por Bruno, sin mover nada de sitio):</B> radio uniforme de <B>8 px</B> en los botones de la pantalla y fuera las formas de cápsula (incluidas la pastilla de estado y el PAID del recibo); todos los colores del bloque viven en variables <B>--td-*</B> con tres niveles de botón (primario, secundario, contorno) y un solo verde de éxito (relleno y texto); letras del stepper a 11.5 px y de las acciones a 13 px; la línea del stepper centrada al medio píxel exacto (15.5 px); Delete ya no usa la confirmación nativa del navegador — tiene su <B>hoja de confirmación propia</B> con los colores de la pantalla; CSS muerto eliminado.</P>
        <P><B>Un solo mensaje de llegada (guarda §3.1, dictamen de Vera):</B> antes, tocar “Arrived at Pickup” y luego “I've arrived” encolaba DOS copias del mismo aviso al pasajero (y una más por cada toque extra). Ahora <B>sendArrived</B> mira primero el outbox: si ya existe un mensaje de llegada para esa reserva, no encola otro y avisa <B>“Arrival message already queued.”</B> El primer aviso se encola exactamente igual que siempre; no cambió ni el modelo de mensajes ni la cola.</P>
        <P><B>Factores de las fotos de diseño de ChatGPT (orden de Miguel, 2026-12-01 ~19:16 EST — “esos factores específicamente estén”):</B> de las tres versiones entraron los dos factores que faltaban y cabían sin mover nada: el <B>botón Call</B> junto a los datos del pasajero (llama al teléfono del cliente; la clase .td-call ya existía sin uso) y el <B>reloj de espera</B> bajo el stepper mientras la etapa es “arrived” — corre en HH:MM:SS desde el sello persistido (flightLandedAt si el vuelo aterrizó; si no, arrivedAt, que ahora también se sella desde esta pantalla al llegar). Quedaron <B>marcados, no forzados</B>: el Total y el monto de Cash (decisión §3.3 de Miguel), el rótulo de Photos (§3.4) y el rótulo “Arrived at Pickup” (§3.2); la línea de tiempo vertical (la foto que manda usa el stepper horizontal), el mapa en vivo y el banner “Location sharing / Live” (funciones que la app no tiene — no se pinta capacidad falsa), la barra “ETA with Traffic” (no hay fuente de tráfico) y el número “Trip #” secuencial (ese dato no existe en las reservas). La lista factor por factor, firmada, vive en el inventario conjunto de pulido.</P>
      </Section>
      <Section title="63. RECIBO CON BARCODE, BASE OSCURA DEL TRIP DETAIL, PENDING DEPOSITS ELIMINADO Y EL CARRO SIN FOTO (2026-12-01)">
        <P><B>Recibo con barcode (orden de Miguel, 2026-12-01 ~19:58 EST — “Dale para allá”; el recibo de la imagen de ChatGPT entra tal como está):</B> el recibo impreso lleva al pie un <B>barcode Code 39 del número real del recibo</B>, con el valor legible bajo las barras — en la <B>hoja térmica de 80 mm</B> (que además muestra su código <B>TR-…</B> bajo “TRIP RECEIPT”, como en la imagen) y en el <B>documento del recibo guardado</B> (snapshot inmutable, al pie junto a la referencia y el SHA-256). El código de la hoja térmica es la misma base del receiptId guardado (id de la reserva sin guiones, 12 caracteres); el snapshot le añade su versión (-V#). No es un adorno: el barcode escanea exactamente el número impreso, y el codificador propio (lib/crm/barcode.ts) quedó verificado módulo a módulo contra una implementación independiente (los 43 caracteres y el símbolo de inicio/fin coinciden bit a bit). La pantalla oscura del recibo NO se tocó: sigue fiel a la foto de Miguel.</P>
        <P><B>La base del Trip Detail es la foto OSCURA (decisión de Miguel, 2026-12-01 ~20:20 EST):</B> de las dos fotos de ChatGPT se queda la segunda — la oscura/azul — por su combinación de colores y por las funciones que la clara no tiene (Call junto al pasajero, píldoras Landed/Delayed/Cancelled, tarjeta FARE &amp; PAYMENT, Add Photo/Add Note, Create Receipt, Edit/Delete) — todas ya estaban en la app (§62 y el inventario §9). La foto clara queda <B>descartada como base</B>. Sus dos elementos propios quedan <B>MARCADOS como decisión pendiente de Miguel — ni se suman ni se descartan</B>: el botón <B>I'm On My Way</B> en azul sólido (el relleno azul de los botones de etapa se construyó en este lote y se REVIERTE en el mismo lote: los botones quedan exactamente como están en producción) y la franja <B>“Location sharing active · Live”</B> (la app no comparte ubicación en vivo; no se pinta capacidad falsa). Implementar desde las fotos es <B>sumar sobre lo existente, nunca borrar ni reemplazar</B> (regla de Miguel, ~20:15 EST).</P>
        <P><B>Sin duplicados (orden de Miguel, ~20:21 EST — “chequea bien que no se dupliquen”):</B> la foto oscura se ve sobrecargada porque trae cosas dos veces; el pase de desduplicación contra la pantalla real deja cada elemento en UN solo lugar: el <B>carro</B>, una vez (su fila de vehículo, en texto); <B>Receipt</B>, una vez (la tile de la rejilla — la barra inferior con Receipt de la foto NO se implementa); el <B>ETA</B>, una vez (en las tarjetas de dirección — la franja “ETA with Traffic” de la foto no se implementa: duplicaba el dato y el tráfico no tiene fuente); <B>Navigate</B>, una vez por tarjeta (el stepper muestra etapas, no navega). El acabado buscado: los colores y funciones de la oscura con la limpieza de la clara. Siguen marcados: §3.2, §3.3 y §3.4 (decisiones de Miguel sin señalar), el mapa en vivo, la línea de tiempo vertical y el “Trip #” secuencial (§62). El cruce completo, firmado, vive en el inventario conjunto (§11 y §13).</P>
        <P><B>El carro: su casa es Settings y su foto sale del Trip Detail (decisión de Miguel, ~20:22 EST):</B> el dato maestro del vehículo — foto, modelo (Toyota Grand Highlander 2025, negro) y placa <B>T147936C</B> — vive guardado en <B>Settings → Vehicle &amp; driver</B>, editable ahí, y es la fuente de la que la app toma el carro y la placa para los textos y recibos del cliente. En el <B>Trip Detail el vehículo queda solo en TEXTO</B> (modelo y placa leídos de ese registro): fuera la foto grande de la fila del vehículo — “yo no tengo que ver esa foto, yo sé en el carro que ando” — y la miniatura en Photos nunca se implementó (decisión de las ~20:21 EST). Los mensajes por etapas siguen pospuestos; no se construyó ningún envío nuevo.</P>
        <P><B>Botón Message desde el viaje — MANUAL (decisión de Miguel, ~20:26 EST; era el factor marcado F-14 y queda decidido):</B> la rejilla de acciones se reorganizó sin quitar funciones — <B>Message</B> abre la rejilla y <B>Receipt</B> cierra a ancho completo. Message abre un popup para ESE cliente con <B>preseteados por etapa</B> (“This is your driver…”, con el carro, la placa y su nombre del registro de Settings; “On my way”; “I've arrived”) o con la <B>sugerencia de respuesta</B> al último mensaje del cliente — el mismo sistema de la bandeja (draftReply o la generación local) — para contestar <B>sin salir del viaje</B>. Todo es <B>manual</B>: él escribe o edita el texto y SOLO al tocar <B>Send message</B> el mensaje se encola en el outbox aprobado y queda grabado en Mensajes; nada se envía solo (“no me arriesgo que un texto se vaya a lo loco”). El preseteado de llegada respeta la guarda §3.1. La foto del carro como adjunto NO viaja todavía: el outbox no soporta adjuntos (defecto C-2 conocido) — el preseteado lleva el carro y la placa en texto. El avatar del pasajero muestra la <B>foto del cliente</B> si su archivo tiene una (la opción de fotos del archivo del cliente ya existía); la fila Photos sigue siendo para fotos de situación (un choque, un daño), guardadas en el viaje dentro del historial de ese cliente.</P>
        <P><B>PENDING DEPOSITS — ELIMINADO (orden de Miguel, ~20:13 EST, que anula la de ~20:12 EST):</B> la tarjeta suelta de montos tecleados a mano (Uber/Lyft/Limosys) y su store local salen de la aplicación: eran una copia duplicada de la cuenta por cobrar. El por-cobrar vive en UN solo sitio: <B>Accounts Receivable del Libro</B> (Receivables por plataforma, en la pantalla Accounts de la sección de contabilidad). No se creó ninguna otra vista de pendientes en ninguna pantalla. Los montos tecleados vivían solo en el almacenamiento local del teléfono (nunca en la nube); no se migraron — el registro real es el AR. Alimentar el AR con datos reales es el desbloqueo mayor del Libro (migraciones SQL), fuera de este lote.</P>
      </Section>
      <Section title="64. CASA DE LA CONVERSACIÓN Y MERGE, PRUEBA GPS POR ETAPA Y POPUP DE MENSAJE ENTRANTE (2026-12-01)">
        <P><B>Casa de las conversaciones y merge al abrir la cuenta (decisión de Miguel, 2026-12-01 ~20:28 EST):</B> los mensajes de un viaje viven en la conversación de <B>ese viaje</B> si la persona no es cliente; si el cliente tiene cuenta (su ficha ACT), viven en su <B>récord</B> — la ficha lista sus viajes y sus mensajes. Y si la cuenta se abre <B>después</B>, al crearla el sistema junta por <B>nombre + teléfono</B> todos los viajes anteriores de esa persona y todos sus mensajes que aún no tenían dueño, y los mete en el historial de la cuenta nueva: ningún viaje ni mensaje anterior se queda fuera. La junta corre en los tres momentos en que una cuenta nace — ficha creada desde un mensaje, ficha creada a mano en el formulario, y asignación del número ACT — y un aviso confirma cuántos viajes y mensajes entraron. Guardas de identidad, las de siempre: solo se recoge lo que <B>no tiene dueño</B> (lo de otra ficha jamás se toca) y un teléfono compartido <B>no</B> impone la ficha de otra persona — si el nombre es claramente otro (el caso Shah / Margaret Sullivan), el match por teléfono no procede; sin teléfono comparable, solo el nombre completo exacto identifica. El plan de la junta es una función pura probada (lib/crm/account-merge.ts).</P>
        <P><B>Prueba GPS de cada etapa (decisión de Miguel, ~20:29 EST):</B> cada vez que se presiona un botón de etapa — <B>me voy, llegué, recogí, dejé</B> — el GPS estampa automáticamente el <B>lugar y la hora</B> de ese momento, como prueba guardada en el récord del viaje (y con él, en el historial del cliente). La estampa se escribe en el único punto por donde pasan todas las pulsaciones y todos los cierres (<B>updateReservation</B> en crm-screen), así que vale igual desde el hero de TODAY, el CAR MODE, las tarjetas del Trip Detail y la hoja de cobro. Reglas: cada etapa se estampa <B>una sola vez</B> (la primera pulsación manda); terminar el viaje estampa la dejada; <B>deshacer</B> el cierre retira la estampa de la dejada (un viaje reabierto no presume una dejada que no ocurrió); sin GPS disponible se sella la hora y la prueba dice que el lugar no se pudo fijar — nunca se inventa una posición. La constancia se lee en el Trip Detail, bajo las etapas, como <B>«Trip proof · GPS»</B>. Las estampas viven en el dispositivo como campo extra de la reserva (stageProofs), igual que la etapa misma; su casa en la nube llega con la migración de extras, como los demás campos del prototipo.</P>
        <P><B>Popup de mensaje entrante en la pantalla del viaje (decisión de Miguel, ~20:30 EST):</B> si el cliente de ese viaje escribe mientras Miguel está en la pantalla del viaje (no en Mensajes), el sistema lo detecta y le abre <B>un cuadrito en el medio de la pantalla</B> con el mensaje, la <B>sugerencia de respuesta</B> (el mismo sistema de la bandeja) y el campo para contestar <B>ahí mismo</B>, sin salir del viaje. Al responder, el mensaje se encola por el outbox aprobado de siempre y todo queda grabado en Mensajes / el récord del cliente, aunque él nunca entre ahí; si cierra el cuadrito sin responder, se va y él se queda en su viaje. Es la extensión automática del popup manual de la tile Message: la <B>apertura</B> es automática, el <B>envío sigue 100% manual</B> — nada se manda solo. Límite honesto: la detección viaja en el pulso existente de la bandeja (cada 15 segundos con la app al frente), no es un push instantáneo de la operadora; y lo que ya había llegado antes de abrir la pantalla no dispara el cuadrito — solo lo que llega estando él en el viaje.</P>
      </Section>
      <Section title="65. LA PROPINA: UNA SOLA CIFRA EN PANTALLA Y EN EL COBRO (2026-12-01)">
        <P><B>La propina que se escribe en el formulario de la reserva es la que manda (arreglo 2026-12-01, visto por Vera en el previo visual):</B> es el campo que se guarda, el que <B>sube a la nube</B> y el que el Trip Detail muestra en su fila de cobro — <B>la misma cifra que suma el botón CHARGE</B>. Antes la fila de cobro leía el campo legado (<B>tip</B>, que vive solo en el teléfono y no sube) y podía pintar <B>Tip $0.00</B> mientras el CHARGE cobraba la propina real ($12 en el caso visto: Fare $55 → CHARGE $67). Corregido: la pantalla y el cobro leen de <B>una sola fuente</B> (la función <B>tipOf</B>, que también usa la hoja de cobro), que toma <B>el mayor</B> de los dos campos históricos <B>sin sumarlos nunca</B> — la propina no se cuenta dos veces. El cálculo del CHARGE no cambió; cambió solo la pintura, que ahora lee el mismo campo que alimenta el total.</P>
        <P><B>El gemelo del recibo de pantalla, corregido en el mismo lote (orden de Miguel, ~21:15 EST):</B> el recibo que se ve en pantalla (trip-receipt) tenía el mismo defecto en su fila <B>Tip</B> y en su texto de compartir: leían el campo legado y podían pintar <B>Tip $0.00</B> aunque su propio TOTAL — que sale de chargeTotal — sí sumaba la propina. Ahora la fila, el texto de compartir y la hoja térmica de esa pantalla leen la <B>misma fuente única (tipOf)</B> que el Trip Detail y que el total: en el caso visto por Vera, el recibo pinta <B>Tip $12.00</B> y <B>Total $67</B>. El recibo <B>impreso</B> guardado no se tocó: ya leía la propina de la nube (tip_amount) y estaba bien.</P>
      </Section>
      <Section title="66. MAPA EN VIVO EN EL TRIP DETAIL — TOMTOM CON ETA CON TRÁFICO (2026-12-01)">
        <P><B>El bloque de la foto oscura, construido por orden de Miguel (~21:18 EST — «Yo lo quiero»; proveedor fijado por él ~21:23 EST — «Pero pon TomTom»):</B> entre la tarjeta principal del pasajero y las tarjetas de direcciones va el <B>mapa en vivo de TomTom</B>: mi posición (el GPS del teléfono, el mismo que sella las etapas), la <B>recogida</B> con su pin verde, el <B>destino</B> con su pin rojo, la <B>ruta por carretera</B> dibujada sobre el mapa oscuro de TomTom y la franja del ETA <B>en el formato de la foto: «ETA: X min • Y min with Traffic»</B>, con las millas y si es a la recogida o al destino. Esta decisión <B>reemplaza</B> lo marcado en §62/§63: el mapa en vivo y el «ETA with Traffic» ya no quedan «sin implementar» — quedan construidos, con fuente real de tráfico. El ETA de este bloque es el de la <B>carretera en vivo</B>; los ETA de las tarjetas de direcciones son los de la <B>hora programada</B> — dato distinto, y el bloque entra por su orden directa sin mover ni quitar nada.</P>
        <P><B>Qué ETA se muestra según la etapa:</B> antes de recoger, el tramo que manda es <B>yo → recogida</B> (la ruta completa yo → recogida → destino se pide de una vez); con el pasajero a bordo, <B>yo → destino</B>; sin mi GPS, la ruta va de la recogida al destino. Si la reserva no trae coordenadas, el servidor <B>geocodifica las direcciones con TomTom</B>. La ruta se repide solo cuando cambia la etapa, cuando mi posición se mueve ~100 m o cuando cambia un extremo — y nunca más de una vez cada 30 segundos. El nivel gratuito de TomTom Routing (20.000 llamadas al mes, página oficial de precios verificada el 2026-12-01) sobra para un chofer.</P>
        <P><B>La llave nunca toca el navegador:</B> las teselas del mapa y la ruta se piden a <B>rutas propias del servidor</B> (/api/crm/tomtom/tile y /api/crm/tomtom/route), que añaden la llave de TomTom en el servidor — en ninguna URL ni archivo que el teléfono vea aparece la llave. La pastilla <B>«Location sharing · Live»</B> es el elemento visual de la foto y dice la verdad exacta: mi posición en vivo está pintada en <B>mi</B> mapa; <B>nada se transmite al pasajero</B> — compartirla con el cliente sería otra función, con su propia orden. Sin llave guardada, el bloque lo dice tal cual («Live map not configured — the TomTom key is missing») y <B>no pinta ningún mapa falso</B>; si la ruta falla, se pintan los marcadores sin la franja del ETA y con su aviso.</P>
        <P><B>La búsqueda de la llave (2026-12-01):</B> la llave que Miguel recordaba en su aplicación privada de reservas <B>está localizada</B> (su tabla integration_secrets), pero el valor guardado <B>no es una llave válida de TomTom</B> — TomTom lo rechaza (401) y su forma no es la de una llave; la que sí funciona vive en el Semáforo de su teléfono. Por eso el mapa espera la llave del campo de Settings (§67): Miguel la pega <B>una sola vez</B> y queda funcionando.</P>
      </Section>
      <Section title="67. SETTINGS — LLAVE DE TOMTOM, QR DE COBRO E INFORMACIÓN DE DOCUMENTOS (2026-12-01)">
        <P><B>La llave de TomTom se entra en Settings (orden de Miguel, ~21:32 EST — «En setting. Pon eso.»):</B> Settings tiene su sección <B>TOMTOM — LIVE MAP</B> con el campo de la llave. Al guardarla, el servidor la <B>valida contra TomTom antes de aceptarla</B> — si TomTom la rechaza, no se guarda y la pantalla lo dice. Queda guardada como <B>su dato privado</B> en su cuenta de la nube del CRM y la app la consume <B>solo desde el servidor</B> para el mapa (§66): la llave <B>nunca se vuelve a mostrar</B> ni baja al navegador — en Settings solo se ve si hay una activa, y se puede quitar. (Si el despliegue define la variable TOMTOM_API_KEY, esa manda sobre la guardada.)</P>
        <P><B>Información de pago: identificador + QR por método (orden de Miguel, ~21:25 EST):</B> Settings → Payment info guarda, por cada método con el que le pagan — <B>Zelle, Venmo, Cash App y PayPal</B> (PayPal se suma en este lote; Square no: cobra por su propio camino) — su <B>teléfono o email de cobro</B> y la <B>foto de su código QR</B>, subida por método. En Settings <B>solo se establece</B>, una vez. El uso es al momento del pago: cuando un cliente le pregunta cómo pagarle, Miguel le <B>muestra el QR</B> para que lo escanee o le <B>manda un texto con su número/email</B>. Nada se comparte solo.</P>
        <P><B>Document Information (orden de Miguel, ~21:29 EST):</B> junto a la información del carro, Settings tiene la sección <B>DOCUMENT INFORMATION</B>: un almacén <B>privado</B> de fotos de sus documentos — el <B>seguro</B>, la <B>inspección del DMV</B>, los <B>diamonds de TLC</B>, su <B>hack license</B>, el registro del vehículo y cualquier otro que añada — cada uno con <B>su nombre</B> y su foto, bien organizados. Es para que tenga la copia consigo si se le pierde un original: desde ahí la <B>descarga</B> y la adjunta donde él decida (por ejemplo, un email al seguro). <B>Nada se comparte con nadie automáticamente.</B> Los documentos se guardan con el registro maestro del vehículo al tocar SAVE, como el resto de Settings.</P>
      </Section>
      <Section title="68. ESTADO DEL 2 DE DICIEMBRE DE 2026 — HECHO Y NO HECHO">
        <P><B>Hecho.</B> El cobro en efectivo, Zelle, Venmo, Cash App, PayPal y transferencia marca el viaje pagado y abre el recibo aunque Square no esté conectado. El demo no se envía. El QR se muestra en la pantalla y el texto lleva el enlace. El precio de una reserva nueva es el centro de esa hora; Surge now usa el techo. Uber, Lyft, Empower y throo se anotan a mano y no cambian el precio: son la referencia del mercado. Dentro de los cinco condados y los aeropuertos el precio es la regla del taxi. Afuera, tiempo y millas. Brooklyn, Bronx y Staten Island ya no se cobran como Queens. Nassau, Suffolk, el este de Long Island, Connecticut oeste, Westchester, Nueva Jersey y los aeropuertos tienen su distancia. El peaje típico de 2026 entra a $7.46. La hora puede subir el precio y no puede bajarlo del piso de tiempo y millas. Si la calle está bajo ese piso, el precio no la sigue.</P>
        <P><B>Obi.</B> Es la comparación en vivo. El número es la oferta de Uber, Lyft, Curb o Empower en ese segundo, no un cálculo de Obi. throo no está. No hay llave para leerlo desde aquí. Sirve para mirar el carro estándar en ese minuto, no para fijar la tarifa: el mismo viaje puede cambiar un 5% en minutos, y no es un carro negro. El promedio de la ciudad no es este viaje.</P>
        <ShareRecord label="Compartir el reporte" text="Registro Copiloto V7, 2 de diciembre de 2026. La ciudad se cobra con la regla del taxi. Afuera, tiempo y millas. Uber, Lyft, Empower y throo no cambian el precio. Obi muestra la oferta del segundo y no se conecta a esta app." />
        <P><B>No hecho.</B> Square no conecta: falta el secreto de la aplicación y la clave del webhook. El lector no se empareja en sandbox y el cobro real está apagado. El recibo del lector no sale. Uber, Lyft, Empower y throo no se consultan solos. Las millas no son el mapa ni el tráfico de esa hora. El peaje es el cruce típico, no el puente exacto. Curb, Carmel y Dial 7 no están en los campos. El libro formal no está conectado a Supabase.</P>
      </Section>
      <Section title="69. LOTE P0 DE DINERO — TOTAL TODO INCLUIDO CON PROPINA, UNA SOLA FUENTE DE PROPINA Y DATOS DE COBRO SIN DEMO (2026-12-02)">
        <P><B>Total todo incluido con propina (arreglo E2-2):</B> en las tarifas cerradas todo incluido (fareAllIn), la pantalla de cobro enseñaba SOLO la tarifa, mientras la Terminal de Square y el recibo del servidor ya cobraban y totalizaban tarifa + propina: lo enseñado no cuadraba con lo cobrado ni con lo impreso. Desde este lote, el total de pantalla en todo-incluido es <B>tarifa + propina</B> — lo cerrado sigue cerrando los peajes y la espera, no la propina que el cliente decide dar — y la fila Tip del desglose enseña esa propina también en las reservas todo-incluidas. Pantalla, Terminal y recibo enseñan y cobran <B>el mismo número</B>.</P>
        <P><B>La propina, una sola fuente (arreglo E2-3 y condición de Dixie):</B> la propina tiene UNA sola lectura en todo el cobro: <B>tipOf</B>, el mayor entre el campo `tip` y el campo `tip_amount` (nunca la suma, para no contarla dos veces). Esa misma lectura manda en la pantalla de cobro, en el checkout de la Terminal de Square, en el snapshot del recibo del servidor y en la <B>tarjeta de recibo del panel</B> — que antes pintaba su fila Tip desde `tip_amount` crudo y podía enseñar Fare $90 / Total $102 sin fila de propina. Caso verificado: tarifa todo-incluido $90 + propina $12 solo en el campo `tip` → pantalla $102, Terminal $102, recibo $102.</P>
        <P><B>Datos de cobro sin demo (arreglo E2-4):</B> los datos de cobro ya NO vienen precargados con valores de demo: los defaults de <B>Zelle, Venmo, Cash App y PayPal nacen VACÍOS</B>. El dato maestro es <B>Settings → Payment info</B>: Miguel pone su teléfono o correo una sola vez y queda guardado. Y ninguna salida se salta la compuerta: SEND BY TEXT ya la tenía, y ahora <B>COPY PAYMENT INFO</B> y el <B>QR generado</B> en la pantalla de cobro también solo salen si el método está configurado — sin configurar, no se copia nada ni se genera ningún QR, para que ningún dato falso o de demo pueda llegar a un cliente.</P>
      </Section>
      <Section title="68. ELECCIÓN DE APP DE NAVEGACIÓN — GOOGLE MAPS O TOMTOM EN TODAY Y EN EL TRIP DETAIL (2026-12-03)">
        <P><B>La orden (Miguel, 2026-12-03 ~12:26 EST, llamada):</B> poner un botón/opción para escoger con qué navegar, en DOS sitios: junto a los botones <B>Navigate</B> del <B>Trip Detail</B> y también en la <B>primera página (TODAY)</B>, junto a su botón Navigate. Hasta hoy esos botones solo abrían Google Maps; TomTom tiene que ser <B>una opción también</B>, junto a Google Maps.</P>
        <P><B>Lo construido (solo se AÑADE; nada se mueve ni se quita — y NADA de filas nuevas: forma fijada por Miguel ~12:28 EST, «una sola opción limpia y discreta»):</B> la elección vive <B>integrada en el propio botón Navigate</B>: en su extremo derecho va un segmento pequeño con la app actual (<B>«Google ▾»</B> o <B>«TomTom ▾»</B>); tocar el cuerpo del botón navega como siempre y tocar el segmento abre un <B>menú compacto de dos opciones</B> que solo existe mientras está abierto. Así va en las tres tarjetas de dirección del Trip Detail (Pickup / Stop / Destination) y en el Navigate del hero de TODAY. La elección manda también sobre el <B>FULL ROUTE</B> del detalle (que no cambia de aspecto) y <B>persiste en el teléfono</B> (llave local claris_crm_nav_app_v1, el patrón de las demás preferencias del CRM). El defecto es <B>Google Maps</B>: sin tocar la opción, todo se comporta exactamente como antes.</P>
        <P><B>Qué hace cada opción:</B> con <B>Google Maps</B>, los enlaces de siempre. Con <B>TomTom</B>, la navegación es el <B>mapa en vivo interno, que ya es TomTom</B> (§66): en el Trip Detail el botón Navigate lleva a ese bloque del mapa, y en TODAY — que no tiene mapa propio — el botón <B>abre el detalle del viaje</B>, donde el mapa vive. Las baldosas de marcas Google/Waze junto a las tarjetas (NavTiles) y los logos de navegación de las demás pantallas <B>no se tocaron</B>.</P>
        <P><B>Decisión abierta de Miguel:</B> TomTom <B>no publica</B> en su documentación oficial de desarrollador un enlace web de rutas reutilizable ni el formato de deep link de su app — plan.tomtom.com no documenta parámetros para abrir una ruta ya armada (verificado el 2026-12-03 en la documentación pública de TomTom) — así que <B>no se inventó ningún enlace</B>. El esquema tomtomgo:// de la app TomTom GO circula en fuentes de terceros y exige las <B>coordenadas</B> del destino; si Miguel quiere que el botón TomTom intente abrir esa app cuando el viaje traiga coordenadas, se construye como segundo paso con su sí.</P>
        <P><B>Reubicación (orden de Miguel, 2026-12-03 ~15:11 EST — «el botón de Google déjalo; búscale su lugar al botón»):</B> el segmento «Google ▾ / TomTom ▾» <B>sale del botón Navigate</B>: los botones Navigate vuelven a ser <B>el botón entero de siempre</B>, sin nada pegado, en las tres tarjetas del Trip Detail y en el hero de TODAY. La elección tiene ahora <B>su sitio propio</B>: una fila rotulada <B>«Navigation app»</B> dentro de la <B>tarjeta del mapa en vivo</B> del Trip Detail, con la pastilla de la app actual y su menú de dos opciones abriendo hacia abajo (la tarjeta recorta, así el menú nunca queda cortado). La elección guardada <B>sigue mandando</B> sobre todos los Navigate y el FULL ROUTE, y persiste igual (claris_crm_nav_app_v1). La página queda <B>limpia, sin verse cargada</B>: ninguna función se quitó — solo se movió la elección a su lugar.</P>
      </Section>
      </>
      ) : (
      <>
      <Section title="62. CLOSED-TRIP LOCK, TRIP DETAIL POLISH & SINGLE ARRIVAL MESSAGE (2026-12-01)">
        <P><B>Closed-trip lock (Miguel's order, 2026-12-01):</B> a finished job (Completed or Cancelled) is NOT opened — not to navigate it, not to send messages from it, not even to edit it by opening the reservation. The lock lives in the only place that opens reservations (<B>openReservation</B>) and in the Trip Detail render guard: if the trip is finished while its detail is already open, the detail turns inert at once (no stage buttons, no navigation, no “I've arrived”, no CHARGE, no Edit, no Delete) and offers only Back and the <B>Open client account</B> button. Every correction to a finished trip is made from the <B>client's account</B> (their ACT file), never by opening the reservation. Open trips work exactly as before. Honest note: charging from Cobros (CHARGE / CHARGE ALL) does not open the trip and was not blocked — a finished trip that still owes can still be charged from Cobros.</P>
        <P><B>Trip Detail polish (Claude's inventory #01, built by Bruno, nothing moved from its place):</B> uniform <B>8 px</B> radius on the screen's buttons and the capsule shapes are gone (including the status pill and the receipt's PAID); every color of the block now lives in <B>--td-*</B> variables with three button levels (primary, secondary, outline) and a single success green (fill and text); stepper labels at 11.5 px and action labels at 13 px; the stepper line centered to the exact half pixel (15.5 px); Delete no longer uses the browser's native confirmation — it has its <B>own confirmation sheet</B> in the screen's colors; dead CSS removed.</P>
        <P><B>One single arrival message (§3.1 guard, Vera's verdict):</B> before, tapping “Arrived at Pickup” and then “I've arrived” queued TWO copies of the same passenger notice (plus one more per extra tap). Now <B>sendArrived</B> checks the outbox first: if an arrival message for that reservation already exists, it queues no other and says <B>“Arrival message already queued.”</B> The first notice queues exactly as always; neither the message model nor the queue changed.</P>
        <P><B>Factors from ChatGPT's design photos (Miguel's order, 2026-12-01 ~19:16 EST — “those specific factors must be there”):</B> of the three versions, the two missing factors that fit without moving anything are in: the <B>Call button</B> beside the passenger data (it dials the client's phone; the .td-call class already existed unused) and the <B>waiting clock</B> under the stepper while the stage is “arrived” — it runs in HH:MM:SS from the persisted stamp (flightLandedAt if the flight landed; otherwise arrivedAt, which this screen now also stamps on arrival). <B>Marked, not forced</B>: the Total and the Cash amount (Miguel's §3.3 decision), the Photos label (§3.4) and the “Arrived at Pickup” label (§3.2); the vertical timeline (the governing photo uses the horizontal stepper), the live map and the “Location sharing / Live” banner (functions the app does not have — no fake capability is painted), the “ETA with Traffic” bar (no traffic source exists) and a sequential “Trip #” (that datum does not exist on reservations). The signed factor-by-factor list lives in the joint polish inventory.</P>
      </Section>
      <Section title="63. RECEIPT BARCODE, DARK TRIP DETAIL BASE, PENDING DEPOSITS REMOVED & THE CAR WITHOUT ITS PHOTO (2026-12-01)">
        <P><B>Receipt barcode (Miguel's order, 2026-12-01 ~19:58 EST — “Dale para allá”; ChatGPT's receipt image enters exactly as it is):</B> the printed receipt now carries at its foot a <B>Code 39 barcode of the receipt's real number</B>, with the value readable under the bars — on the <B>80 mm thermal sheet</B> (which also shows its <B>TR-…</B> code under “TRIP RECEIPT”, as in the image) and on the <B>saved receipt document</B> (immutable snapshot, at the foot beside the reference and the SHA-256). The thermal sheet's code is the same base as the saved receiptId (the reservation id without dashes, 12 characters); the snapshot adds its version (-V#). It is not decoration: the barcode scans exactly the printed number, and the home-grown encoder (lib/crm/barcode.ts) was verified module by module against an independent implementation (all 43 characters and the start/stop symbol match bit for bit). The dark on-screen receipt was NOT touched: it stays faithful to Miguel's photo.</P>
        <P><B>The Trip Detail base is the DARK photo (Miguel's decision, 2026-12-01 ~20:20 EST):</B> of ChatGPT's two photos, the second one stays — the dark/blue one — for its color combination and the functions the light one lacks (Call beside the passenger, Landed/Delayed/Cancelled pills, the FARE &amp; PAYMENT card, Add Photo/Add Note, Create Receipt, Edit/Delete) — all of them already in the app (§62 and inventory §9). The light photo is <B>discarded as a base</B>. Its two own elements stay <B>MARKED as Miguel's pending decision — neither added nor discarded</B>: the <B>I'm On My Way</B> button in solid blue (the stage buttons' blue fill was built in this lot and is REVERTED in the same lot: the buttons remain exactly as they are in production) and the <B>“Location sharing active · Live”</B> strip (the app does not share live location; no fake capability is painted). Implementing from the photos means <B>adding on top of what exists, never deleting or replacing</B> (Miguel's rule, ~20:15 EST).</P>
        <P><B>No duplicates (Miguel's order, ~20:21 EST — “check carefully that nothing is duplicated”):</B> the dark photo looks overloaded because it carries things twice; the deduplication pass against the real screen leaves each element in ONE place: the <B>car</B>, once (its vehicle row, as text); <B>Receipt</B>, once (the grid tile — the photo's bottom-bar Receipt is NOT implemented); the <B>ETA</B>, once (in the address cards — the photo's “ETA with Traffic” strip is not implemented: it duplicated the datum and traffic has no source); <B>Navigate</B>, once per card (the stepper shows stages, it does not navigate). The finish aimed for: the dark photo's colors and functions with the light one's cleanliness. Still marked: §3.2, §3.3 and §3.4 (Miguel's unpointed decisions), the live map, the vertical timeline and a sequential “Trip #” (§62). The full signed cross lives in the joint inventory (§11 and §13).</P>
        <P><B>The car: its home is Settings and its photo leaves Trip Detail (Miguel's decision, ~20:22 EST):</B> the vehicle master record — photo, model (2025 Toyota Grand Highlander, black) and plate <B>T147936C</B> — lives stored in <B>Settings → Vehicle &amp; driver</B>, editable there, and is the source the app draws the car and plate from for client texts and receipts. In <B>Trip Detail the vehicle is now TEXT only</B> (model and plate read from that record): the big photo in the vehicle row is out — “I don't need to see that photo, I know what car I drive” — and the Photos thumbnail was never implemented (~20:21 EST decision). Stage messages stay postponed; no new sending was built.</P>
        <P><B>Message button from the trip — MANUAL (Miguel's decision, ~20:26 EST; it was the marked factor F-14 and is now decided):</B> the action grid was reorganized without removing functions — <B>Message</B> opens the grid and <B>Receipt</B> closes it full-width. Message opens a popup for THAT client with <B>stage presets</B> (“This is your driver…”, with the car, the plate and his name from the Settings record; “On my way”; “I've arrived”) or with the <B>suggested reply</B> to the client's latest message — the same system as the inbox (draftReply or the local generation) — so he can answer <B>without leaving the trip</B>. Everything is <B>manual</B>: he writes or edits the text and ONLY on tapping <B>Send message</B> does the message queue into the approved outbox and get recorded in Messages; nothing sends by itself (“I won't risk a text going off on its own”). The arrival preset respects the §3.1 guard. The car photo as an attachment does NOT travel yet: the outbox has no attachment support (known defect C-2) — the preset carries the car and plate as text. The passenger avatar shows the <B>client's photo</B> if their file has one (the client file's photo option already existed); the Photos row stays for situation photos (a crash, a damage), saved on the trip inside that client's history.</P>
        <P><B>PENDING DEPOSITS — REMOVED (Miguel's order, ~20:13 EST, annulling the ~20:12 EST one):</B> the loose hand-typed amounts card (Uber/Lyft/Limosys) and its local store leave the application: they were a duplicated copy of the receivable. What is owed lives in ONE place: <B>the Libro's Accounts Receivable</B> (Receivables by platform, on the Accounts screen of the accounting section). No other pending view was created on any screen. The typed amounts lived only in the phone's local storage (never in the cloud); they were not migrated — the real record is the AR. Feeding the AR with real data is the Libro's larger unblocking (SQL migrations), outside this lot.</P>
      </Section>
      <Section title="64. CONVERSATION HOME & MERGE, GPS PROOF PER STAGE & INCOMING-MESSAGE POPUP (2026-12-01)">
        <P><B>Conversation home and merge when the account opens (Miguel's decision, 2026-12-01 ~20:28 EST):</B> a trip's messages live in <B>that trip's</B> conversation if the person is not a client; if the client has an account (their ACT file), they live in their <B>record</B> — the file lists their trips and their messages. And if the account opens <B>later</B>, creating it gathers by <B>name + phone</B> every earlier trip of that person and every message of theirs that still had no owner, and puts them into the new account's history: no earlier trip or message is left out. The merge runs at the three moments an account is born — a file created from a message, a file created by hand in the form, and the ACT number assignment — and a notice confirms how many trips and messages came in. The standing identity guards apply: only what has <B>no owner</B> is gathered (another file's records are never touched) and a shared phone does <B>not</B> impose another person's file — if the name is clearly someone else (the Shah / Margaret Sullivan case), the phone match does not proceed; with no comparable phone, only the exact full name identifies. The merge plan is a tested pure function (lib/crm/account-merge.ts).</P>
        <P><B>GPS proof of every stage (Miguel's decision, ~20:29 EST):</B> every time a stage button is pressed — <B>on my way, arrived, picked up, dropped off</B> — the GPS automatically stamps the <B>place and time</B> of that moment, as proof saved on the trip's record (and with it, in the client's history). The stamp is written at the single point every press and every completion flows through (<B>updateReservation</B> in crm-screen), so it holds the same from the TODAY hero, CAR MODE, the Trip Detail cards and the charge sheet. Rules: each stage is stamped <B>once only</B> (the first press stands); finishing the trip stamps the drop-off; <B>undoing</B> the finish removes the drop-off stamp (a reopened trip does not claim a drop-off that did not happen); with no GPS available the time is sealed and the proof says the place could not be fixed — a position is never invented. The record reads in Trip Detail, under the stages, as <B>“Trip proof · GPS.”</B> The stamps live on the device as a reservation extra field (stageProofs), like the stage itself; their cloud home arrives with the extras migration, like the other prototype fields.</P>
        <P><B>Incoming-message popup on the trip screen (Miguel's decision, ~20:30 EST):</B> if that trip's client writes while Miguel is on the trip screen (not in Messages), the system detects it and opens him <B>a small box in the middle of the screen</B> with the message, the <B>suggested reply</B> (the same system as the inbox) and the field to answer <B>right there</B>, without leaving the trip. On answering, the message queues through the same approved outbox and everything is recorded in Messages / the client's record, even if he never goes there; if he closes the box without answering, it goes away and he stays on his trip. It is the automatic extension of the Message tile's manual popup: the <B>opening</B> is automatic, <B>sending stays 100% manual</B> — nothing sends by itself. Honest limit: detection rides the existing inbox pulse (every 15 seconds with the app in front), not a carrier instant push; and what had already arrived before opening the screen does not trigger the box — only what arrives while he is on the trip.</P>
      </Section>
      <Section title="65. THE TIP: ONE SINGLE FIGURE ON SCREEN AND IN THE CHARGE (2026-12-01)">
        <P><B>The tip typed in the reservation form is the one that rules (fix 2026-12-01, spotted by Vera in the visual preview):</B> it is the field that is saved, the one that <B>uploads to the cloud</B> and the one Trip Detail shows in its payment row — <B>the same figure the CHARGE button adds</B>. Before, the payment row read the legacy field (<B>tip</B>, which lives only on the phone and does not upload) and could paint <B>Tip $0.00</B> while CHARGE collected the real tip ($12 in the case seen: Fare $55 → CHARGE $67). Fixed: the screen and the charge now read from <B>one single source</B> (the <B>tipOf</B> function, also used by the charge sheet), which takes <B>the greater</B> of the two historical fields <B>without ever adding them together</B> — the tip is never counted twice. The CHARGE calculation did not change; only the painting changed, and it now reads the same field that feeds the total.</P>
        <P><B>The on-screen receipt twin, fixed in the same lot (Miguel's order, ~21:15 EST):</B> the receipt shown on screen (trip-receipt) had the same defect in its <B>Tip</B> row and its share text: they read the legacy field and could paint <B>Tip $0.00</B> even though its own TOTAL — which comes from chargeTotal — did add the tip. Now the row, the share text and that screen's thermal sheet read the <B>same single source (tipOf)</B> as Trip Detail and as the total: in the case Vera saw, the receipt paints <B>Tip $12.00</B> and <B>Total $67</B>. The saved <B>printed</B> receipt was not touched: it already read the tip from the cloud (tip_amount) and was correct.</P>
      </Section>
      <Section title="66. LIVE MAP ON TRIP DETAIL — TOMTOM WITH LIVE-TRAFFIC ETA (2026-12-01)">
        <P><B>The dark photo's block, built on Miguel's order (~21:18 EST — “I want it”; provider set by him ~21:23 EST — “Put TomTom”):</B> between the passenger's main card and the address cards sits the <B>TomTom live map</B>: my position (the phone's GPS, the same one that stamps the stages), the <B>pickup</B> with its green pin, the <B>destination</B> with its red pin, the <B>road route</B> drawn over TomTom's dark map and the ETA strip <B>in the photo's format: “ETA: X min • Y min with Traffic”</B>, with the miles and whether it is to Pickup or to Destination. This decision <B>supersedes</B> what §62/§63 marked: the live map and the “ETA with Traffic” are no longer “not implemented” — they are built, with a real traffic source. This block's ETA is the <B>live road</B> one; the address cards' ETAs are the <B>scheduled-time</B> ones — a different datum, and the block enters on his direct order without moving or removing anything.</P>
        <P><B>Which ETA shows, by stage:</B> before pickup, the leg that rules is <B>me → pickup</B> (the full me → pickup → destination route is requested at once); with the passenger on board, <B>me → destination</B>; without my GPS, the route runs from pickup to destination. If the reservation carries no coordinates, the server <B>geocodes the addresses with TomTom</B>. The route is re-requested only when the stage changes, when my position moves ~100 m or when an endpoint changes — and never more than once every 30 seconds. TomTom Routing's free tier (20,000 calls a month, official pricing page verified 2026-12-01) is more than enough for one driver.</P>
        <P><B>The key never touches the browser:</B> the map tiles and the route are requested from the app's <B>own server routes</B> (/api/crm/tomtom/tile and /api/crm/tomtom/route), which add the TomTom key on the server — the key appears in no URL and no file the phone sees. The <B>“Location sharing · Live”</B> chip is the photo's visual element and tells the exact truth: my live position is painted on <B>my</B> map; <B>nothing is transmitted to the passenger</B> — sharing it with the client would be another function, with its own order. With no key saved, the block says so plainly (“Live map not configured — the TomTom key is missing”) and <B>paints no fake map</B>; if the route fails, the markers paint without the ETA strip, with their notice.</P>
        <P><B>The key hunt (2026-12-01):</B> the key Miguel remembered in his private reservations app <B>was located</B> (its integration_secrets table), but the stored value <B>is not a valid TomTom key</B> — TomTom rejects it (401) and its shape is not a key's; the one that works lives in the Semáforo on his phone. That is why the map waits for the key from the Settings field (§67): Miguel pastes it <B>once</B> and it works.</P>
      </Section>
      <Section title="67. SETTINGS — TOMTOM KEY, PAYMENT QR CODES & DOCUMENT INFORMATION (2026-12-01)">
        <P><B>The TomTom key is entered in Settings (Miguel's order, ~21:32 EST — “In Settings. Put that.”):</B> Settings has its <B>TOMTOM — LIVE MAP</B> section with the key field. On saving, the server <B>validates the key against TomTom before accepting it</B> — if TomTom rejects it, it is not saved and the screen says so. It is stored as <B>his private data</B> in his CRM cloud account and the app consumes it <B>only from the server</B> for the map (§66): the key is <B>never shown again</B> and never comes down to the browser — in Settings you only see whether one is active, and you can remove it. (If the deployment defines the TOMTOM_API_KEY variable, that one takes precedence over the saved one.)</P>
        <P><B>Payment info: identifier + QR per method (Miguel's order, ~21:25 EST):</B> Settings → Payment info stores, for each method he is paid with — <B>Zelle, Venmo, Cash App and PayPal</B> (PayPal is added in this lot; not Square: it charges through its own path) — his <B>payment phone or email</B> and the <B>photo of his QR code</B>, uploaded per method. In Settings it is <B>only set</B>, once. The use is at payment time: when a client asks how to pay him, Miguel <B>shows them the QR</B> to scan or <B>texts them his number/email</B>. Nothing is shared automatically.</P>
        <P><B>Document Information (Miguel's order, ~21:29 EST):</B> next to the car information, Settings has the <B>DOCUMENT INFORMATION</B> section: a <B>private</B> store of photos of his documents — the <B>insurance</B>, the <B>DMV inspection</B>, the <B>TLC diamonds</B>, his <B>hack license</B>, the vehicle registration and any other he adds — each with <B>its name</B> and its photo, well organized. It is so he carries the copy with him if an original is lost: from there he <B>downloads</B> it and attaches it wherever he decides (for example, an email to the insurer). <B>Nothing is shared with anyone automatically.</B> The documents save with the vehicle master record on tapping SAVE, like the rest of Settings.</P>
      </Section>
      <Section title="68. STATUS ON 2 DECEMBER 2026 — DONE AND NOT DONE">
        <P><B>Done.</B> Cash, Zelle, Venmo, Cash App, PayPal and a bank transfer mark the trip paid and open the receipt even when Square is not connected. A demo value is not sent. The QR shows on the charge screen and the text carries the link. A new reservation prices the center of that hour; Surge now uses the high end. Uber, Lyft, Empower and throo are typed by hand and do not change the price: they are the market reference. Inside the five boroughs and the airports the price is the taxi rule. Outside, it is time and miles. Brooklyn, the Bronx and Staten Island are no longer priced as Queens. Nassau, Suffolk, the Long Island east end, western Connecticut, Westchester, New Jersey and the airports have their own distance. The typical 2026 E-ZPass crossing is $7.46. The hour can raise the price and cannot cut it below the time-and-miles floor. A street price under that floor is not followed.</P>
        <P><B>Obi.</B> This is the live comparison. The number is the Uber, Lyft, Curb or Empower offer at that second, not a calculation Obi made. throo is not included. There is no key to read it from here. It is good for a look at the standard car in that minute, not for setting the fare: the same trip can move 5% within minutes, and it is not a black car. A city average is not this trip.</P>
        <ShareRecord label="Share the report" text="Copiloto V7 record, 2 December 2026. Inside the city the price is the taxi rule. Outside, it is time and miles. Uber, Lyft, Empower and throo do not change the price. Obi shows that second's offer and is not connected to this app." />
        <P><B>Not done.</B> Square does not connect: the application secret and the webhook key are missing. The reader cannot be paired in sandbox, and live charges stay off. The reader receipt does not print. Uber, Lyft, Empower and throo are not looked up automatically. The miles are not the live map or that hour's traffic. The toll is the typical crossing, not the exact bridge. Curb, Carmel and Dial 7 are not fields. The formal ledger is not connected to Supabase.</P>
      </Section>
      <Section title="69. MONEY LOT P0 — ALL-IN TOTAL WITH THE TIP, ONE SINGLE TIP SOURCE &amp; NO DEMO PAYMENT DATA (2026-12-02)">
        <P><B>All-in total with the tip (fix E2-2):</B> on closed all-inclusive fares (fareAllIn), the charge screen used to show ONLY the fare, while the Square Terminal and the server receipt already charged and totaled fare + tip: what was shown did not square with what was charged or printed. From this lot, the on-screen all-in total is <B>fare + tip</B> — the closed fare still closes tolls and waiting, not the tip the client chooses to give — and the breakdown&apos;s Tip row shows that tip on all-in reservations too. Screen, Terminal and receipt now show and charge <B>the same number</B>.</P>
        <P><B>The tip, one single source (fix E2-3 and Dixie&apos;s condition):</B> the tip has ONE single reading across the whole charge: <B>tipOf</B>, the greater of the `tip` field and the `tip_amount` field (never the sum, so it is never counted twice). That same reading rules the charge screen, the Square Terminal checkout, the server receipt snapshot and the <B>panel&apos;s receipt card</B> — which used to paint its Tip row from raw `tip_amount` and could show Fare $90 / Total $102 with no tip row. Verified case: all-in fare $90 + $12 tip only in the `tip` field → screen $102, Terminal $102, receipt $102.</P>
        <P><B>Payment data with no demo (fix E2-4):</B> payment details no longer come preloaded with demo values: the <B>Zelle, Venmo, Cash App and PayPal defaults are born EMPTY</B>. The master record is <B>Settings → Payment info</B>: Miguel enters his phone or email once and it stays saved. And no exit skips the gate: SEND BY TEXT already had it, and now <B>COPY PAYMENT INFO</B> and the <B>generated QR</B> on the charge screen also only come out if the method is configured — unconfigured, nothing is copied and no QR is generated, so no fake or demo detail can ever reach a client.</P>
      </Section>
      <Section title="70. REFRESH ZERO — ALL EXAMPLE DATA REMOVED, SEEDS OFF, SAMPLE-INBOX ROUTE KILLED (2026-12-02)">
        <P><B>Miguel&apos;s order (2026-12-02, ~21:02 EST):</B> wipe EVERY example and demo datum and start fresh — in the app and in the database, at the source, so nothing comes back through sync. The ONLY thing preserved is the bank: the Plaid cache and the <B>bank_state</B> rows were not touched, so the five-thousand-plus bank transactions never have to download again.</P>
        <P><B>The resurrection vector is dead:</B> the <B>/api/crm/messages/reset-samples</B> route — which seeded a “Sample Rider” client and 8 sample messages into the cloud and DELETED every other message the owner had — is neutralized: it now answers <B>410</B> and touches no data, and its automatic trigger in the CRM pull is removed. <B>sampleInboxMessages</B> and the Sample Rider are out of the code entirely. The synthetic <B>?demo=trip-detail</B> mode is also removed.</P>
        <P><B>Seeds off, everywhere:</B> the <B>Libro</B> now starts as an EMPTY book — buildSeed returns no entries, no inbox, no receivables or payables (the chart of accounts, parties and rules stay: they are structure, not data). The <B>Credit</B> register starts empty: the 13 seeded accounts are removed from the code. <B>Envelopes</B> seed nothing: no default Rent / Car leasing / Phone envelopes are created. Settings&apos; false “preloaded data is a fictitious demo” note is corrected — the payment defaults are born empty (§69) and the screen now says nothing is preloaded.</P>
        <P><B>Cloud, verified before touching anything:</B> a REAL backup of the six CRM tables was taken with admin (service-role) access and verified counts — all six were already at <B>zero rows</B> (the same-day cleanup had emptied them), so the cloud wipe deleted nothing and the backup stands as the record. <B>bank_state and the agent tables were NOT touched.</B> The old finance project&apos;s stored document stays inert (finance cloud sync has been off since 2026-11-13) and is deleted when its quota refills.</P>
        <P><B>What remains Miguel&apos;s, on his phone:</B> the local purge — the app&apos;s total reset plus the <B>copiloto-libro-v1</B> and <B>claris-sample-inbox</B> keys — EXCLUDING the bank snapshot key, which stays so the bank register paints from its cache. Until that purge runs, his phone still shows its old local data; the cloud and the code no longer re-seed any of it. After the zero is verified, 5–6 NEW examples go in using ONLY <B>(934) 208-1400</B>, <B>(934) 200-8109</B> and <B>mc.driver@outlook.com</B> — no other number or email anywhere — exercising message → parser → reservation form → saved client and reservation, so Miguel can test everything himself without sending anything to anyone.</P>
      </Section>
      <Section title="68. NAVIGATION APP CHOICE — GOOGLE MAPS OR TOMTOM ON TODAY & TRIP DETAIL (2026-12-03)">
        <P><B>The order (Miguel, 2026-12-03 ~12:26 EST, on a call):</B> add a button/option to choose what navigates, in TWO places: next to the <B>Navigate</B> buttons of the <B>Trip Detail</B> and also on the <B>first page (TODAY)</B>, next to its Navigate button. Until today those buttons only opened Google Maps; TomTom must be <B>an option too</B>, alongside Google Maps.</P>
        <P><B>What was built (it only ADDS; nothing moves or is removed — and NO new rows: the shape was set by Miguel ~12:28 EST, “one single clean, discreet option”):</B> the choice lives <B>integrated into the Navigate button itself</B>: at its right edge sits a small segment showing the current app (<B>“Google ▾”</B> or <B>“TomTom ▾”</B>); tapping the button's body navigates as always, and tapping the segment opens a <B>compact two-option menu</B> that exists only while it is open. That is how it appears on the three address cards of Trip Detail (Pickup / Stop / Destination) and on the TODAY hero's Navigate. The choice also governs the detail's <B>FULL ROUTE</B> (whose look does not change) and <B>persists on the phone</B> (local key claris_crm_nav_app_v1, the CRM preferences pattern). The default is <B>Google Maps</B>: without touching the option, everything behaves exactly as before.</P>
        <P><B>What each option does:</B> with <B>Google Maps</B>, the same links as always. With <B>TomTom</B>, navigation is the <B>in-app live map, which is already TomTom</B> (§66): in Trip Detail the Navigate button takes you to that map block, and in TODAY — which has no map of its own — the button <B>opens the trip detail</B>, where the map lives. The Google/Waze brand tiles next to the cards (NavTiles) and the navigation logos on the other screens were <B>not touched</B>.</P>
        <P><B>Miguel's open decision:</B> TomTom does <B>not publish</B> in its official developer documentation a reusable web route link or its app's deep-link format — plan.tomtom.com documents no parameters for opening a ready-made route (verified 2026-12-03 in TomTom's public documentation) — so <B>no link was invented</B>. The TomTom GO app's tomtomgo:// scheme circulates in third-party sources and requires the destination's <B>coordinates</B>; if Miguel wants the TomTom button to try opening that app when the trip carries coordinates, it gets built as a second step with his yes.</P>
        <P><B>Relocation (Miguel's order, 2026-12-03 ~15:11 EST — “leave the Google button; find the selector its place”):</B> the “Google ▾ / TomTom ▾” segment <B>leaves the Navigate button</B>: the Navigate buttons are once again <B>the plain full button of always</B>, with nothing attached, on the three Trip Detail cards and on the TODAY hero. The choice now has <B>its own place</B>: a labeled <B>“Navigation app”</B> row inside Trip Detail's <B>live-map card</B>, with the current-app pill and its two-option menu opening downward (the card clips, so the menu is never cut off). The saved choice <B>still governs</B> every Navigate button and FULL ROUTE, and persists the same way (claris_crm_nav_app_v1). The page stays <B>clean, never crowded</B>: no function was removed — the choice only moved to its place.</P>
      </Section>
      <Section title="69. CAMERA RECORDING — THE CAMERA ICON RECORDS FOR REAL (2026-12-03)">
        <P><B>The order (Miguel, 2026-12-03 ~14:18 EST, on a call):</B> the little camera with the flashing blue light goes at the top of <B>TODAY</B> and of <B>Trip Detail</B> (and stays on the <B>Day summary</B>, where it already lived) — but <B>recording for real</B> with the phone&apos;s camera. Miguel accepted the real version expressly; the fake icon is prohibited: <B>no recording notice without real recording, ever</B>.</P>
        <P><B>The rule of the light:</B> the camera icon and the flashing blue light appear <B>only while a MediaRecorder is truly in the recording state</B>, fed by the phone camera (getUserMedia). If permission is denied, there is no camera, the context is not secure (no HTTPS), or the recording stops or fails for any reason, <B>nothing is shown</B> — the app never simulates recording. The old visual-only indicator was rewritten into the real recorder, and the second fake (<B>crm/recording-dot.tsx</B>, unused) now re-exports the real component, so no fake light remains anywhere in the app.</P>
        <P><B>What it records:</B> <B>video only, no audio</B>, from the phone&apos;s camera, in <B>10-second segments</B>, while TODAY, Trip Detail or the Day summary is open. One shared recorder serves the three screens: moving between them keeps the same recording; closing the last of them stops it and releases the camera. If the app goes to the background and the browser kills the camera, <B>the light turns off</B>; coming back to the screen resumes recording if the permission still stands.</P>
        <P><B>Where it is stored:</B> <B>only on this phone</B> — the browser&apos;s IndexedDB (database <B>copiloto-recordings</B>). Nothing is uploaded to any server or cloud, ever. <B>Rolling cap ≈ 300 MB</B> (roughly the last half hour at the recorded bitrate): past the cap, the oldest segments delete themselves automatically.</P>
        <P><B>Managing it:</B> while recording, <B>tap the camera icon</B> — a small panel opens at the top corner with every saved segment (date, time, size), <B>Play</B>, <B>Delete</B> per segment, <B>Delete all</B>, and <B>Stop recording</B>. The panel is the only door: nothing about the recordings leaves the device.</P>
        <P><B>Honest limit:</B> if a browser or webview does not expose the camera (getUserMedia / MediaRecorder), the icon simply never appears and nothing is recorded — see the rule of the light above.</P>
        <P><B>On top of everything (Miguel's order, 2026-12-03 ~15:11 EST — the indicator was hidden under the top “skin”):</B> the indicator and its recordings panel now render through a <B>portal to document.body</B> with the <B>maximum z-index (2147483000)</B>, outside every app stacking context — no sheet, backdrop, header or top band can cover them. While it records, the camera and its blue light stay <B>visible on top</B>; the rule of the light does not change: no real recording, no icon.</P>
      </Section>
      <Section title="73. SYNC BUTTON — THE MARK LIVES IN BANK_STATE (CRM), OWNER SESSION REQUIRED (2026-12-03)">
        <P><B>What was broken:</B> the SYNC button left its fresh-download mark in the app&apos;s private Vercel Blob (bank/sync-request.json). That Blob store is suspended, so since 2026-11-18 every read of the mark failed (HTTP 402) and the on-demand worker never even started — the button looked dead while the automatic sync kept working on its own.</P>
        <P><B>The fix (Miguel&apos;s authorization, 2026-12-03; architecture crossed with ChatGPT&apos;s independent audit):</B> the mark now lives in the CRM project&apos;s <B>bank_state</B> table, row <B>id = sync_request</B>, as <B>data = { requested_at }</B>, written by POST /api/bank/sync-request. One writer (this route) and one format (JS toISOString), because the worker compares marks as text. The Blob is eliminated as the request mechanism.</P>
        <P><B>Owner session required — and pinned to the owner:</B> the old route had NO authentication at all — anyone could set the mark. The POST now verifies the CRM session first (crmSupabaseServer + getClaims, the same pattern as the Square routes): no session, 401, and nothing is written. A valid session is not enough: the claim&apos;s sub is compared against the owner&apos;s user ID, kept server-side only in the <B>CRM_OWNER_USER_ID</B> environment variable (the house server-only configuration mechanism for the CRM). A signed-in account that is not the owner gets 403; if that variable is not configured the route answers 503 and writes nothing — it cannot verify the owner, so it does not guess. All three answers (401/403/503) happen BEFORE the privileged client is created and before any write. The write itself goes through the CRM&apos;s privileged server client (lib/crm/supabase-admin; key in the CRM_SUPABASE_SERVICE_ROLE_KEY environment variable) because bank_state has RLS on with no policies — only service_role can write it. The key never reaches the browser.</P>
        <P><B>A failed request is VISIBLE:</B> if the POST is not accepted, the Money screen shows a red notice — “The sync request was not accepted, so the bank data below was not refreshed” — and does not poll the snapshot as if a fresh download were on its way. Stale data is never painted as a successful sync.</P>
        <P><B>The old GET is gone:</B> its only consumer was the VM worker, and the worker now reads the mark straight from bank_state via crm_store. The app only ever POSTs.</P>
        <P><B>Tests wired into CI:</B> tests/bank-sync-request.test.mjs runs through the package.json script <B>test:bank-sync</B>, and the crm-push-tests workflow executes it on the pull-request head (the route, the register screen and the test file are in its path filters), so the audited SHA is the SHA that CI actually ran.</P>
        <P><B>No nonce, no request_id (Miguel&apos;s decision):</B> deduplication is the strict watermark (a mark is processed only when it is newer than the last handled one) plus the Plaid cursors and the transaction_id dedupe that already exist. During the transition the worker takes the newest of the CRM and Blob marks, and each channel fails soft — one channel down never kills the whole pass again.</P>
        <P><B>Untouched:</B> plaid_daily.py and the automatic 10-minute sync cron do not change at all; the cron never read the mark.</P>
        <P><B>Next version, prepared in Draft (2026-12-03):</B> after ChatGPT&apos;s audit of PR #111, three corrections were prepared on the branch fix/money-sync-bank-state-v2, built on top of PR #111 exactly as delivered (PR #111 itself is not modified): the owner pinning above, the visible failure notice, and the CI wiring for the sync-request suite. Nothing in this section is in production yet: merging, deploying and activating the VM worker candidate each need Miguel&apos;s express authorization, and the end-to-end check — press SYNC, the worker picks the mark up within about a minute and Money updates — gets verified on his phone before any of it is called done.</P>
      </Section>

      <Section title="74. FULL ROUTE SWEEP 2026-12-04 — EVERY PAGE AND API ROUTE VERIFIED LIVE (MIGUEL'S ORDER)">
        <P><B>What was done:</B> on Miguel&apos;s direct order, every route of the app was inventoried from the repo (1 page, 84 API routes) and probed live against production. Every route answers; there are no 404s in the current code. Three code defects found by the sweep are fixed in this same lot:</P>
        <P><B>1. GET /api/plaid/sync answered an empty 500.</B> Its first step (listPlaidItems) fetches the finance database with no error handling, so while that database is unreachable the request crashed with no body. The call is now guarded: the route answers a controlled JSON 502 (plaid_items_read_failed), the same pattern as /api/finance/state, and it returns to normal by itself when the database answers again. The real bank sync is untouched: it lives outside the app (worker → bank_state → /api/bank/snapshot, which answers 200).</P>
        <P><B>2. GET /api/gdrive/callback answered 500.</B> Its error redirects used relative URLs (/?gdrive_error=...) and NextResponse.redirect throws on those, so any arrival without a valid code crashed instead of returning to the app with the error flag. All four redirects now build absolute URLs. Google Drive backup stays disconnected until Miguel connects it from the app (status answers connected:false — that part is his step, not a code error).</P>
        <P><B>3. WhatsApp webhook owner check.</B> /api/crm/incoming/zapclaw now also accepts the pinned owner variable CRM_OWNER_USER_ID as the owner ID fallback, so the webhook needs one less separate variable. It still requires the ZapClaw signing secret and phone-number ID from Miguel&apos;s ZapClaw account — without those it keeps answering 503 zapclaw_webhook_not_configured, by design.</P>
        <P><B>Not code errors (recorded, not hidden):</B> /api/finance/state answers 502 because the old finance Supabase project is unreachable (its egress quota refills 2026-12-06); its document exists only there and on Miguel&apos;s phone — the CRM project&apos;s app_state table is empty, so there is no live second source to read instead. TomTom tiles answer 503 tomtom_not_configured until Miguel pastes his key once in Settings → TOMTOM — LIVE MAP. Square in production still runs on the sandbox configuration and Miguel&apos;s real Square account was deactivated by Square on 2026-12-04 (case open) — reconnecting is his step once Square reinstates it. The stored payment value “Efectivo” (D-1) is data, not code: it changes only with Miguel&apos;s one-word OK.</P>
      </Section>
      <Section title="75. DIXIE LIVE IN THE CHAT — AGENT KEYS LIVE IN SETTINGS → AGENTS — API KEYS (2026-12-04)">
        <P><B>What Miguel ordered:</B> activate Dixie in Copiloto&apos;s chat, and put every agent&apos;s key in Settings, the way the TomTom key already lives there — he pastes keys himself; nothing waits on Vercel variables or on anyone else. What was dead: the CRM chat panel (the robot button in the CRM header) has always shown the agent selector — Amani / Claude / ChatGPT / Gemini / DeepSeek — but choosing DeepSeek only saved the preference and the message on the phone, and nobody answered; and POST /api/ai-chat only knew how to talk to Gemini. There was no DeepSeek route and no DeepSeek key anywhere in production.</P>
        <P><B>Settings → AGENTS — API KEYS (new section, same pattern as TOMTOM — LIVE MAP, §67):</B> one field per built-in agent — <B>Gemini</B> (the accounting assistant) and <B>DeepSeek — Dixie</B> — plus a <B>MORE AGENTS</B> form to add any other agent: name, API key, and optionally its model and endpoint (the API must be OpenAI-compatible; up to 12 custom agents). Keys are stored server-side in Miguel&apos;s own crm_settings row, in the reserved <B>agentConfig</B> field of the vehicle jsonb — the same treatment as tomtomApiKey: the state route strips the field from everything it sends to the browser and preserves it when the vehicle is saved without it, so <B>no key ever reaches the phone or appears in the repo or the bundle</B>. Settings only ever shows whether each agent has a key; pasting a new key replaces the old one, and Remove deletes it. A built-in key is checked against its provider before it is saved (DeepSeek&apos;s model list, Gemini&apos;s model list): a rejected key is NOT saved and the screen says so; if the provider cannot be reached, the key saves unverified and the screen says that instead.</P>
        <P><B>/api/ai-chat:</B> the route now accepts a provider selector. <B>provider: &quot;deepseek&quot;</B> answers through DeepSeek (https://api.deepseek.com, model deepseek-chat) with Dixie&apos;s own instructions — code, logic and accounting review; she sees only this conversation and never claims she saved or sent anything. <B>provider: &quot;custom&quot;</B> with an agentId answers through that custom agent&apos;s endpoint and model. The key for the chosen agent is resolved by lib/crm/agent-keys.ts: <B>the key saved in Settings first, the environment variable as fallback</B> (DEEPSEEK_API_KEY / GEMINI_API_KEY). Without the selector, the route is the same Gemini accounting assistant as before, with its photo, bank-reconciliation, expense and schedule modes untouched. A photo sent to a non-Gemini provider answers a controlled 400 pointing at the accounting assistant, which is the one that reads photos.</P>
        <P><B>The conversation happens in the same chat:</B> with DeepSeek or a custom agent selected, the CRM panel sends the conversation to /api/ai-chat and paints the reply right there, labelled with the agent&apos;s name; the panel stays open and the history keeps living only on this phone, like the rest of the panel. Custom agents appear as their own chips next to the built-in ones. The other chips keep their exact previous behavior. Under the chips, the panel says when the selected agent <B>is not configured yet</B>, and if Miguel writes anyway, the route&apos;s controlled error appears as the agent&apos;s own message — never silence.</P>
        <P><B>Errors are controlled, never empty:</B> no key → <B>503</B> with the exact text “Dixie (DeepSeek) is not configured — add the DeepSeek key in Settings → AGENTS — API KEYS” (the same shape names any custom agent). A provider outage or rejection → controlled <B>502</B> with the provider&apos;s status. An unknown custom agent → 404 agent_not_found. There is no path that answers an empty 500 or invents a reply.</P>
        <P><B>Miguel&apos;s step — his, when he wants it:</B> Settings → AGENTS — API KEYS → paste the DeepSeek key → Save. The moment it saves, the DeepSeek chip in the CRM chat answers live; no Vercel visit, no code change, no deploy.</P>
        <P><B>Verified in this lot:</B> the handler was exercised with no key (controlled 503) and with an invalid test key (it made the real call and answered the provider&apos;s rejection as a controlled 502 — not an empty 500); the settings routes answer 401 without a session, like TomTom&apos;s; and after this lot deployed, production was re-probed end to end (Gemini answering real replies, DeepSeek answering the controlled not-configured 503 until the key is pasted) in the same pass as the full functional verification of Copiloto.</P>
      </Section>
      <Section title="76. ALL AGENTS LIVE IN THE CHAT — AND SENDING NEVER LEAVES THE CHAT (2026-12-04)">
        <P><B>What Miguel ordered:</B> the same pattern as Dixie (§75) for every agent — Claude (Anthropic), ChatGPT (OpenAI) and Grok (xAI) selectable in the CRM chat, each with its own key field in Settings → AGENTS — API KEYS — and, found the same day on his phone, a defect killed in this same lot: <B>he wrote in the chat, pressed Enter, and the app threw him back to the previous screen instead of sending.</B></P>
        <P><B>The defect, exactly:</B> the panel&apos;s send path for a chip with no live provider saved the message and then closed the panel (setOpen(false)) with only a toast — from the driver&apos;s seat that reads as “the app exits instead of sending”, and no reply ever appears. Fixed: <B>sending never closes the panel, with any agent</B> — Enter and the Send button do the same thing, the conversation stays on screen, and with the Amani chip the save confirmation is now a bubble inside the panel (“Saved here — I&apos;ll pick it up from this phone&apos;s mirror”). Nothing navigates, nothing reloads.</P>
        <P><B>The providers:</B> /api/ai-chat now also accepts <B>provider: &quot;anthropic&quot;</B> (Claude, Anthropic Messages API, model claude-sonnet-4-5 — design critique), <B>provider: &quot;openai&quot;</B> (ChatGPT, model gpt-4o-mini — records, CRM and inventories) and <B>provider: &quot;xai&quot;</B> (Grok, model grok-4 — fast second opinions). Each agent answers with its own instructions, sees only the conversation, and never claims it saved or sent anything. Gemini answers through the route&apos;s default path, the same accounting assistant as always. Keys resolve exactly like §75: <B>Settings first, environment fallback</B> (ANTHROPIC_API_KEY / OPENAI_API_KEY / XAI_API_KEY), and Settings → AGENTS — API KEYS has one field per agent, each key validated live against its provider before it saves, rejected keys never saved. A provider with no key shows <B>“not configured yet”</B> under the chips and answers a controlled <B>503</B> naming its own Settings field — it never breaks the other agents, and the MORE AGENTS extensible form from §75 is untouched.</P>
        <P><B>Verified in this lot:</B> the compiled handler was exercised locally for every provider — no key → controlled 503; invalid test key → the real provider call answered its rejection as a controlled 502, never an empty 500 — and after deploy, production was re-probed the same way (version, every provider, the settings route&apos;s 401 without a session, and the full functional battery).</P>
      </Section>
      <Section title="77. SERVICE KEYS — GITHUB · VERCEL · SUPABASE LIVE IN SETTINGS, BEHIND MIGUEL'S SWITCH (2026-12-04)">
        <P><B>What Miguel ordered:</B> a SERVICE KEYS section in Settings where he pastes the GitHub token, the Vercel token and the Supabase URL + service-role key — masked, stored only on the server — plus a read path so the chat agents (Dixie first) can CONSULT with those keys, and a switch in the chat panel that decides whether any of that may happen at all.</P>
        <P><B>Where the keys live:</B> Settings → SERVICE KEYS — GITHUB · VERCEL · SUPABASE, in Miguel&apos;s own crm_settings row, reserved <B>serviceKeys</B> field of the vehicle jsonb — the same treatment as tomtomApiKey (§67) and agentConfig (§75): the state route strips the field from everything it sends to the browser and preserves it on save, Settings only ever shows whether each key exists, and each key is checked live against its service before it saves (a rejected key is NOT saved). The keys Amani uses inside her own connectors are sealed there and cannot be extracted — <B>these three fields start empty for Miguel to paste once</B>. The agent keys are different: the ones that already exist as server variables are <B>seeded</B> into Settings — the DeepSeek key already sits in Miguel&apos;s agentConfig (written server-side on 2026-12-04 and re-read to prove it), and the route keeps the rule standing: a built-in field that is empty while its server variable exists is copied in by the server the next time the owner opens Settings or the chat panel, and the status answer reports every key&apos;s source — Settings or server variable. Nothing saved in Settings is ever overwritten by the variable afterwards.</P>
        <P><B>The switch:</B> the chat panel carries a <B>Service-key access</B> switch, OFF by default. Its state is stored on the server (reserved <B>serviceAccess</B> field) and the consult route checks it <B>on the server, on every single call</B> — OFF means the consults refuse to use the keys even if they exist, and /api/ai-chat attaches no key-backed context; the switch is not just a hidden button. The same switch covers GitHub, Vercel and Supabase alike.</P>
        <P><B>The consults (read-only, POST /api/crm/consult, owner session required):</B> GitHub — read a file or list a folder of this app&apos;s repo (transittaxmc-create/claris); Vercel — the latest deployments of this project (state, commit, URL); Supabase — the table list, or up to 20 rows of one table. Gates in order: no session → 401; switch off → <B>403 service_access_off</B>; key missing → 503 naming the service; upstream failure → controlled 502. <B>Scope: reading only.</B> No commit and no deploy can leave the chat — writing stays with the team&apos;s executor, exactly as ordered. In the chat, when the switch is ON and Miguel&apos;s message asks for it (mentions deployments/Vercel, Supabase/tables, or names a repo file path), /api/ai-chat consults server-side and hands the selected agent the result as context, labelled as a live read; with the switch OFF, or no trigger in the message, the chat behaves exactly as before.</P>
        <P><B>Verified in this lot:</B> the new routes answer 401 without a session; the gate order (session → switch → key) is enforced in the route code and the consult helpers only ever issue GET requests upstream; the state route strips and preserves both new reserved fields alongside the existing ones; typecheck identical to main (zero new errors).</P>
      </Section>
      <Section title="78. THE PANEL AGENTS CARRY THE PROJECT BRIEF — NOBODY ASKS MIGUEL TO PASTE CODE (2026-12-04)">
        <P><B>What Miguel caught:</B> the panel answered live (§75–§76), but Dixie answered with no context — she asked him “which is the first page? paste me its code”. An agent of this team is never born empty, and Miguel is never the courier of his own codebase.</P>
        <P><B>The brief:</B> /api/ai-chat now injects, server-side and on every panel conversation (DeepSeek, Claude, ChatGPT, Grok and custom agents alike), a standing <B>project brief</B>: what Copiloto V7 is and its map of screens; the verified production state and the live external blocks (finance 502, the missing ZapClaw/webhook variables, the TomTom key, PR #107 waiting on the CRM password + MFA, Square deactivated, the dated pendings); Miguel&apos;s fixed rules (nothing already built changes without his explicit order; one owner per job; one batch with its manual note; deployed is not finished — his phone is the proof; real bank first, never a hand-written balance; no client message without his approval; short, direct, verified answers); and the material rule — <B>repo files are requested through Amani&apos;s permanent relay, never from Miguel</B>: the agent names the file it needs, answers with what the brief gives it, and says what was requested through the channel.</P>
        <P><B>Where it lives:</B> the brief is an editable document in the reserved <B>agentBrief</B> field of crm_settings — Amani keeps it current there (or through POST /api/crm/settings/agents with a brief body) <B>without any code redeploy</B>; the copy bundled in lib/crm/agent-keys.ts is only the fallback for when no edited copy exists yet. The state route strips and preserves the field like the other reserved ones, so a vehicle save can never clobber it. The accounting assistant (Gemini&apos;s default route) keeps its own context and modes, untouched.</P>
        <P><B>Verified in this lot:</B> after deploy, a production conversation with DeepSeek answers from the brief — naming the app, its state and its blocks — with Miguel pasting nothing.</P>
      </Section>
      <Section title="79. AGENT LOG — MIGUEL WATCHES THE RELAY WORK, LIVE, IN THE PANEL (2026-12-04)">
        <P><B>What Miguel ordered:</B> not just answers in the panel — he wants to SEE the work as it happens, the way he sees it on his PC: where the agent is in the code, the inventory it is walking, every correction, suggestion and reply. The full process, live, on the panel screen.</P>
        <P><B>The record:</B> a server-side activity log in the reserved <B>agentActivity</B> field of crm_settings. Amani publishes every relay step there through her direct write path to the CRM (the same one that seeded the DeepSeek key): each entry is <B>{`{ at, agent, kind, text }`}</B> — kind is one of review / verdict / suggestion / fix / step / note — file or route under review, the verdict, the suggestion, the correction applied, the next step. The list keeps the last 80 entries in order. The state route strips and preserves the field like the other reserved ones, so no client save can clobber the log.</P>
        <P><B>The view:</B> the chat panel&apos;s Follow-up tab gains an <B>AGENT LOG — LIVE RELAY</B> section after TEAM ACTIVITY — nothing already in the panel moved. It reads GET /api/crm/agent-activity (owner session required; 401 without one) when the panel opens and refreshes every 30 seconds while it stays open, so Miguel watches the log advance with the team&apos;s real work instead of an empty chat. An empty log says so plainly — it never invents activity.</P>
        <P><B>Verified in this lot:</B> the route answers 401 without a session; the panel renders entries in order with agent, kind and time; typecheck identical to main (zero new errors).</P>
      </Section>
      <Section title="80. DIXIE'S LOG SPEAKS INSIDE HER OWN CHAT — AND NO AGENT SAYS “NO ACCESS” AGAIN (2026-12-04)">
        <P><B>What Miguel ordered:</B> when he is working with Dixie he does not want Amani in the middle — Dixie herself puts her progress in the chat he is reading. And no panel agent may again answer that it “has no access” or ask him for code: the material comes through the team channel, never from Miguel.</P>
        <P><B>Her log, inside her chat:</B> with DeepSeek selected, the entries of her §79 activity log now also render <B>inside the Chat tab thread</B> as her own agent bubbles, merged by date with the messages saved on the phone — she reports where she is in the audit in the same thread where he talks to her. It is the same agentLog state the Follow-up tab already polls every 30 seconds (no second fetch), filtered to her entries; the other agents and the Amani chip are unchanged, and nothing already in the panel moved.</P>
        <P><B>The default brief carries the live audit:</B> the DEFAULT_BRIEF fallback in lib/crm/agent-keys now holds the exact text of the live brief stored in crm_settings — the closed-loop audit in progress (routes 01–06 verified, route 07 next) — so any call that cannot read the stored brief still answers from the real state, never that the audit “has not started”.</P>
        <P><B>The wording:</B> the four provider prompts (DeepSeek, Claude, ChatGPT, Grok) and the custom-agent prompt in /api/ai-chat no longer say the agent has no access to the app&apos;s data. They state the real channels — the standing brief, the live service consultation the app attaches when Miguel&apos;s service-key switch is on (§77), and Amani&apos;s relay channel — and forbid telling Miguel there is no access or asking him for code or material.</P>
        <P><B>Verified in this lot:</B> CI green on the PR; after the merge, /api/version serves the new commit; a session-less DeepSeek POST answers from the new default brief (audit in progress, routes 01–06, route 07 next) and GET /api/crm/agent-activity still answers 401 without a session.</P>
      </Section>
      <Section title="81. PANEL CHAT — FRESH THREAD: THE PRE-FIX HISTORY NO LONGER TRAVELS (2026-12-04)">
        <P><B>What Miguel ordered:</B> he found the cause was not his to fix — “if you know that is the problem, why don't you fix it”. No steps on his phone: the fix ships from the team side.</P>
        <P><B>The cause:</B> the chat panel stores its thread on the phone (localStorage, key <B>claris_crm_amani_chat_v2</B>) and resends the <B>whole history</B> with every message. That thread carried a full day of Dixie's pre-fix replies (“no access”, “paste me the code”), and the model kept answering in that same vein even after the brief (§78) and the prompts (§80) were corrected server-side — the server answers right on a clean thread, verified by direct POST.</P>
        <P><B>The fix:</B> the storage key rises to <B>claris_crm_amani_chat_v3</B> in components/copiloto/crm/amani.tsx. On the next open the panel finds nothing under v3 and starts from its seed: the old thread stays on the phone under the old key, untouched, but is never loaded or sent again. Miguel does nothing — no new conversation to open by hand, no cache to clear.</P>
        <P><B>Verified in this lot:</B> after the deploy, /api/version serves the new commit and a session-less DeepSeek POST to /api/ai-chat still answers from the live brief (audit in progress, routes 01–06, route 07 next).</P>
      </Section>
      <Section title="82. OPENROUTER — THE FREE PACKAGE JOINS THE AI TEAM ROOM (2026-12-04)">
        <P><B>What Miguel ordered:</B> one key that reaches many agents without paying per provider — OpenRouter is that door. He created his own OpenRouter key ("Copiloto Gratis") and pastes it himself, once, in Settings → AGENTS — API KEYS → <B>OpenRouter API key — free package</B>. Until that paste, the OpenRouter switch in the AI Team room is born OFF: it shows "Needs key" and cannot be selected, exactly like every other provider (§75–§76 pattern; the key is validated live against OpenRouter before it saves and is never shown again).</P>
        <P><B>The free package:</B> with that one key the room calls the strongest free models of the real OpenRouter catalog, in this fixed order — <B>1) Nemotron 3 Ultra</B> (NVIDIA, the all-rounder), <B>2) Nemotron 3.5 Super VL</B> (NVIDIA, sees images — the package's design eye), <B>3) ERNIE-5.5-Flash-Preview</B> (Baidu, strong at code), <B>4) Gemma 4 31B</B> (Google), <B>5) Particle-1</B> (Particle AI, built for agentic coding), <B>6) Nemotron 3.5 Lightning</B> (NVIDIA, the fastest of the large free models — the last fallback). /api/ai-chat tries the first and falls to the next ONLY when a model fails or is rate-limited; every reply enters the thread signed with the name of the model that actually answered (for example "Nemotron 3 Ultra (OpenRouter)"), so it is always visible who is speaking. There is no free DeepSeek or Qwen on OpenRouter today — the package is the verified free list, not a wish list.</P>
        <P><B>The limits, plain:</B> free models cost $0. The account's free tier allows <B>20 requests per minute and 50 per day</B>; after $10 of credits purchased in total (ever), the daily ceiling rises to 1,000. No credits were bought and no payment method was added — if the package runs dry for the day, the room says so and the other agents keep working. The 9Router plan for the PC stays separate (§82 note in the team record): that key lives on the computer; this OpenRouter key lives in Settings and serves the room from the cloud.</P>
      </Section>
      <Section title="83. THREE MORE FREE PACKAGES — Z.AI, GROQ, CLOUDFLARE (2026-12-04)">
        <P><B>What Miguel ordered:</B> keep collecting the very good models that can be used FREE with a key — Chinese and American — and mount them in the AI Team room the same way as OpenRouter (§82). Three more doors join the room, each with its own switch in Settings → AGENTS — API KEYS, born OFF ("Needs key") until Miguel pastes the key himself; every key is validated live against its provider before it saves and is never shown again. $0 spent, no card anywhere.</P>
        <P><B>Z.AI (Zhipu, China) — one key:</B> Settings field <B>Z.AI API key — GLM free models</B>. Z.AI's own pricing page lists three GLM Flash models at $0 PERMANENTLY (not a trial): the package tries, in this fixed order — <B>1) GLM-4.7-Flash</B> (the newest free text model), <B>2) GLM-4.6V-Flash</B> (sees images — the package's eye), <B>3) GLM-4.5-Flash</B> (the previous Flash, last fallback). The API is OpenAI-compatible at api.z.ai; replies are signed with the answering model, for example "GLM-4.7-Flash (Z.AI)".</P>
        <P><B>Groq (USA) — one key:</B> Settings field <B>Groq API key — free tier</B>. Groq's free plan, per its official docs, allows <B>30 requests per minute and 1,000 per day PER MODEL</B>. The package tries, in this fixed order — <B>1) GPT-OSS 120B</B> (OpenAI's big open model, Groq's speed), <B>2) Qwen3.8 27B</B> (Alibaba's Qwen — reasons and sees images), <B>3) GPT-OSS 20B</B> (the fast fallback). Replies are signed, for example "GPT-OSS 120B (Groq)".</P>
        <P><B>Cloudflare Workers AI (USA) — TWO values:</B> Settings block <B>Cloudflare Account ID + Cloudflare API Token — Workers AI free package</B>; both are required and are stored together in the same settings record. The free tier gives <B>10,000 Neurons per day</B>. The package runs on Cloudflare's OpenAI-compatible endpoint for the account and tries, in this fixed order — <B>1) Llama 3.3 70B</B> (Meta), <B>2) Qwen3 30B</B> (Alibaba), <B>3) DeepSeek-R1 Distill</B> (DeepSeek's reasoning, distilled on Qwen) — the exact catalog IDs @cf/meta/llama-3.3-70b-instruct-fp8-fast, @cf/qwen/qwen3-30b-a3b-fp8 and @cf/deepseek-ai/deepseek-r1-distill-qwen-32b. Replies are signed, for example "Llama 3.3 70B (Cloudflare)".</P>
        <P><B>How every package behaves:</B> /api/ai-chat tries the first model and falls to the next ONLY on a network failure, an HTTP error (including the free tier's 429) or an empty reply — and the thread always shows WHICH model answered. If a whole package fails or its key is missing, that participant says so plainly and the rest of the room keeps working. Direct DeepSeek still has no free API (its own account is the prepaid one Miguel already has); DeepSeek's reasoning reaches the room free through the Cloudflare package above.</P>
      </Section>
      <Section title="84. ANTIGRAVITY JOINS THE ROOM — THROUGH THE GEMINI API (2026-12-04)">
        <P><B>What Miguel ordered:</B> add Antigravity to the AI Team room. Verified first against Google's own documentation (2026-12-04): there is NO Antigravity key — Antigravity is used by signing in with a Google account inside its own app, and its terms forbid plugging his account credentials into third-party software. The legitimate door is the one Google itself documents: the <B>managed Antigravity agent on the Gemini API</B> (preview, Interactions API) — the same agent harness as the Antigravity IDE, callable from this app's server with a Gemini API key.</P>
        <P><B>No new key, no new Settings field:</B> the Antigravity participant runs on the <B>Gemini key Miguel already saved</B> in Settings → AGENTS — API KEYS (§75). Its switch in the room is born OFF and shows "Needs key" — pointing at the Gemini field — until that key exists; the moment the Gemini key is present, Antigravity can be selected like any other participant. Nothing is duplicated: there is no Antigravity field anywhere in Settings.</P>
        <P><B>An executor, not a chat:</B> Antigravity does not do chat completions and cannot hold a back-and-forth. When it is called, /api/ai-chat compiles <B>ONE complete brief</B> — the standing instructions, the topic's whole shared transcript and Miguel's task — and sends it in a single run to Google's Interactions API (agent antigravity-preview-09-2026, remote environment). The agent works autonomously inside its own Google sandbox — it can execute code, manage files and browse the web — and its final result is posted to the thread signed <B>"Antigravity"</B>. Long runs are handled the documented way: the interaction starts in the background and the server polls its status every 5 seconds until it completes or fails; an HTTP error (quota, preview unavailable) is reported plainly in the thread and never takes the room down.</P>
        <P><B>Cost and limits, plain:</B> usage is billed as Gemini API tokens for the underlying model; the sandbox compute is not billed during the preview period. It is a preview: Google may change its schemas. And the Claude models visible inside the Antigravity app do NOT come through this door — the API agent runs Gemini models only; Claude reaches this room through its own Anthropic key (§76), never through Antigravity.</P>
      </Section>
      <Section title="85. THREE MORE FREE AGENTS — SILICONFLOW, MISTRAL, COHERE (2026-12-04)">
        <P><B>What Miguel ordered:</B> keep adding free agents to the AI Team room — three more doors join, each mounted exactly like the packages before them (§82–§83): its own field in Settings → AGENTS — API KEYS, its switch in the room born OFF ("Needs key") until Miguel pastes the key himself, every key validated live against its provider before it saves and never shown again. $0 spent.</P>
        <P><B>SiliconFlow — one key:</B> Settings field <B>SiliconFlow API key — free models</B>. SiliconFlow's international API (api.siliconflow.com) is OpenAI-compatible. Per its official documentation, its free models carry FIXED rate limits — new accounts start at tier L0 (1,000 requests per minute, 40,000 tokens per minute) — and every new account starts with <B>$1 in free credits</B>. The package tries, in this fixed order — <B>1) DeepSeek-R1</B> (the FULL R1, deepseek-ai/DeepSeek-R1 — the reason this door exists; SiliconFlow caps R1 at <B>30 requests per hour</B> for everyone and <B>100 per day</B> for accounts without identity verification), <B>2) Qwen3 8B</B> (Alibaba, Qwen/Qwen3-8B), <B>3) GLM-4 9B</B> (THUDM/GLM-4-9B-0414). Replies are signed with the answering model, for example "DeepSeek-R1 (SiliconFlow)". Plain note: the models SiliconFlow lists at $0 sit on its China catalog, which requires China real-name verification and cannot be used from the US — on the international API the package runs on the free tier's fixed limits and the $1 starting credit, and says so here rather than promising what the China list promises.</P>
        <P><B>Mistral (La Plateforme, France) — one key:</B> Settings field <B>Mistral API key — free tier</B>. The <B>Experiment plan is free, no card</B> (phone verification), gives access to all models, and allows about <B>1 request per second per model, 500K tokens per minute and ~1 billion tokens per month per model</B>; on the free tier your data may be used for training unless you opt out in the Admin console. The package uses Mistral's official <B>latest</B> aliases so it always calls the current models, in this fixed order — <B>1) Mistral Small</B> (mistral-small-latest), <B>2) Mistral Medium</B> (mistral-medium-latest), <B>3) Codestral</B> (codestral-latest, the code model). The API is OpenAI-compatible at api.mistral.ai; replies are signed, for example "Mistral Small (Mistral)".</P>
        <P><B>Cohere (Canada) — one key:</B> Settings field <B>Cohere API key — free tier</B>. The <B>trial key is free, no card</B>, with <B>1,000 API calls per month in total</B> (Chat: 20 requests per minute per model) and is for <B>evaluation / non-commercial use only</B>, per docs.cohere.com. Cohere's API is NOT OpenAI-shaped: the room calls its real v2 chat endpoint (api.cohere.com/v2/chat) through its own adapter and reads the reply from the v2 message content blocks. The package tries, in this fixed order — <B>1) Command A</B> (command-a-03-2025, the flagship), <B>2) Command R7B</B> (command-r7b-12-2024, the light model). Replies are signed, for example "Command A (Cohere)". Because the trial budget is 1,000 calls a month for everything, Cohere is a specialist to spend deliberately, not a chatterbox.</P>
        <P><B>How every package behaves:</B> /api/ai-chat tries the first model and falls to the next ONLY on a network failure, an HTTP error (including a free tier's 429) or an empty reply — and the thread always shows WHICH model answered. If a whole package fails or its key is missing, that participant says so plainly and the rest of the room keeps working.</P>
      </Section>
      <Section title="86. TWO MORE FREE AGENTS — POLLINATIONS AND SCALEWAY (2026-12-04)">
        <P><B>What Miguel ordered:</B> keep adding verified free agents to the AI Team room — two more doors join, each mounted exactly like the packages before them (§82–§85): its own field in Settings → AGENTS — API KEYS, its switch in the room born OFF ("Needs key") until Miguel pastes the key himself, every key validated live against its provider's model list before it saves and never shown again. $0 spent.</P>
        <P><B>Pollinations — one key:</B> Settings field <B>Pollinations API key — free credits</B>. Pollinations is <B>free permanently, no card</B>: there is no monthly allowance — the balance is <B>earned by completing Quests</B> (creating the first API key already earns a small Quest reward) and the requests spend from that balance. Plain note: <B>the Quest reward amounts are not published</B> in Pollinations' documentation, so this manual promises no figure — what is verified is the mechanism, verified against pollinations.ai and its official docs on 2026-12-04. The key is created at enter.pollinations.ai. The API is OpenAI-compatible at gen.pollinations.ai, and the package tries, in this fixed order, the exact IDs from Pollinations' official model list — <B>1) DeepSeek V4.1 Flash</B> (deepseek/deepseek-v4.1-flash — the current DeepSeek in its list; the list no longer carries a V3.2), <B>2) Qwen3 VL 235B</B> (qwen/qwen3-vl-235b-a22b-thinking — the big Qwen, and the package's eye: it reads images), <B>3) GLM-5.3</B> (z-ai/glm-5.3), <B>4) Kimi K3.1 Pro</B> (moonshotai/kimi-k3.1-pro). Replies are signed with the answering model, for example "DeepSeek V4.1 Flash (Pollinations)".</P>
        <P><B>Scaleway (France, Europe) — one key:</B> Settings field <B>Scaleway API key — free while in beta</B>. Scaleway is a <B>French/European provider</B>, and its Generative APIs are <B>free ONLY while the service is in beta</B> — its own FAQ says that once the service reaches general availability it becomes <B>pay-as-you-go</B>, so this door is free today and may stop being free later; new customers also get a one-time welcome tier of <B>1,000,000 free tokens</B>. The key is the Secret Key created in the Scaleway console (IAM → API keys). The API is a documented drop-in OpenAI replacement at api.scaleway.ai, and the package tries, in this fixed order, the exact IDs from Scaleway's official catalog — <B>1) GLM-5.3</B> (glm-5.3), <B>2) DeepSeek V4.1 Flash</B> (deepseek-v4.1-flash), <B>3) Qwen3.8 27B</B> (qwen3.8-27b), <B>4) Llama 3.3 70B</B> (llama-3.3-70b-instruct). Replies are signed with the answering model, for example "GLM-5.3 (Scaleway)".</P>
        <P><B>How every package behaves:</B> /api/ai-chat tries the first model and falls to the next ONLY on a network failure, an HTTP error (including a free tier's 429) or an empty reply — and the thread always shows WHICH model answered. If a whole package fails or its key is missing, that participant says so plainly and the rest of the room keeps working.</P>
      </Section>
      <Section title="87. ALIBABA (QWEN) JOINS THE ROOM (2026-12-04)">
        <P><B>What Miguel ordered:</B> Alibaba joins the AI Team room as an INDIVIDUAL participant, in its OWN package — not bundled with any other provider — mounted exactly like the packages before it (§82–§86): its own field in Settings → AGENTS — API KEYS, its switch in the room born OFF ("Needs key") until Miguel pastes the key himself, the key validated live against Alibaba's model list before it saves and never shown again. $0 spent.</P>
        <P><B>Alibaba (Qwen) — one key:</B> Settings field <B>Alibaba API key — Qwen free quota</B>. The key is created in the Alibaba Cloud Model Studio console, <B>Singapore (international) region</B> — Singapore is the ONLY region with a free quota, and a Singapore key only works on the Singapore endpoint. The API is OpenAI-compatible at dashscope-intl.aliyuncs.com/compatible-mode/v1, per Alibaba's official base-URL documentation.</P>
        <P><B>The free quota — read this part carefully:</B> per Alibaba's official pricing page (Singapore) and its official free-quota documentation, a new international account receives a free quota PER MODEL: <B>each model in this package carries its own 1,000,000-token free quota, valid for 90 days</B> from Model Studio activation. The quota is <B>NOT permanent</B> and NOT a subscription: when a model's 90 days end or its million tokens run out, that model bills pay-as-you-go — unless Miguel enables Alibaba's <B>Free Quota Only</B> mode in the console, which stops the service instead of charging. The classic models' quotas are gone for new users: Alibaba REMOVED the free quotas of qwen-plus, qwen-turbo, qwen-max and qwen3-max, so this package uses ONLY models whose quota is live today on the official pricing page, in this fixed order — <B>1) Qwen3.7 Plus</B> (qwen3.7-plus, the current Plus), <B>2) Qwen3.8 Flash</B> (qwen3.8-flash, the current Flash), <B>3) Qwen4 Max</B> (qwen4-max, the current flagship — its quota applies too). Replies are signed with the answering model, for example "Qwen3.7 Plus (Alibaba)".</P>
        <P><B>After the quota:</B> Qwen's paid prices are among the cheapest on the market — official Singapore prices per million tokens: Qwen3.7 Plus <B>$0.4 input / $1.6 output</B>, Qwen3.8 Flash <B>$0.15 / $0.47</B>, Qwen4 Max <B>$1.5 / $4.5</B>. So even when the 90 days end, this door stays one of the least expensive in the room — Miguel decides then whether to feed it or let it rest.</P>
        <P><B>How every package behaves:</B> /api/ai-chat tries the first model and falls to the next ONLY on a network failure, an HTTP error (including a free tier's 429) or an empty reply — and the thread always shows WHICH model answered. If a whole package fails or its key is missing, that participant says so plainly and the rest of the room keeps working.</P>
      </Section>
      <Section title="88. REQUESTY + VERCEL AI GATEWAY JOIN THE ROOM (2026-12-04)">
        <P><B>What Miguel ordered:</B> keep adding verified free agents to the AI Team room — the third search round (verified against official pages on 2026-12-04) found two more standing free doors, and they join TOGETHER in ONE package, mounted exactly like the packages before them (§82–§87): each with its own field in Settings → AGENTS — API KEYS, its switch in the room born OFF ("Needs key") until Miguel pastes the key himself, every key validated live against its provider's model list before it saves and never shown again. $0 spent.</P>
        <P><B>Requesty — one key:</B> Settings field <B>Requesty API key — 200 free requests/day</B>. The key is created at app.requesty.ai. Per Requesty's own free-tier page and documentation, the free tier is <B>$0, no credit card</B>: <B>200 requests per day</B> (and 20 per minute) — and it ONLY runs the models Requesty marks free; the rest of its 600+ model catalog is pay-per-token on the same key, so this package never touches a paid model. The API is OpenAI-compatible at <B>router.requesty.ai/v1</B>, per Requesty's official Quickstart. The package tries, in this fixed order, the exact IDs verified at $0 (input and output) in Requesty's live official model catalog on 2026-12-04 — <B>1) Nemotron 3 Ultra</B> (nvidia/nemotron-3-ultra-550b-a55b — NVIDIA's 550B flagship, the strongest model on the free list), <B>2) Gemma 4 31B</B> (google/gemma-4-31b-it — multimodal, the package's eye), <B>3) Nemotron 3.5 Lightning</B> (nvidia/nemotron-3.5-lightning-30b-a3b — the fast fallback). Only the free subset is $0 — if Requesty changes its free list, the manual and the package change with it. Replies are signed with the answering model, for example "Nemotron 3 Ultra (Requesty)".</P>
        <P><B>Vercel AI Gateway — one key:</B> Settings field <B>Vercel AI Gateway API key — $5/mo free credit</B>. The key is the "AI Gateway API key" from Miguel's existing Vercel dashboard (AI Gateway → API Keys) — no new account. This is Vercel's own model gateway, the platform Copiloto itself is hosted on, OpenAI-compatible at <B>ai-gateway.vercel.sh/v1</B> per Vercel's official docs. Its free tier includes <B>$5/month free credit</B> with rate limits of <B>20 requests per minute, 100 requests per day and 1M tokens per day</B>. The credit is small — $5 a month — so the package spends NONE of it: it uses ONLY the chat models Vercel's live official catalog prices at <B>$0</B> (input and output both zero, verified 2026-12-04), and <B>$0-priced models do not consume the free credit</B>. The package tries, in this fixed order — <B>1) Nemotron 3.5 Lightning Free</B> (nvidia/nemotron-3.5-lightning-free — the free model Vercel itself announced; its provider may retain prompts for model improvement, per Vercel's own note), <B>2) Flint v1.1</B> (recursive/flint-v1.1 — Recursive's open-weight agentic coding model), <B>3) Beam 1.0 Contributor</B> (reflection/beam-contributor — Reflection's coding/reasoning model, free under contributor terms: Reflection may use prompts and outputs to improve its models). Replies are signed with the answering model, for example "Nemotron 3.5 Lightning Free (Vercel AI Gateway)".</P>
        <P><B>How every package behaves:</B> /api/ai-chat tries the first model and falls to the next ONLY on a network failure, an HTTP error (including a free tier's 429) or an empty reply — and the thread always shows WHICH model answered. If a whole package fails or its key is missing, that participant says so plainly and the rest of the room keeps working.</P>
      </Section>
      <Section title="89. NETMIND JOINS THE ROOM (2026-12-04)">
        <P><B>What Miguel ordered:</B> NetMind AI joins the AI Team room as an individual participant in <B>its OWN package</B>, mounted exactly like the packages before it (§82–§88): its own field in Settings → AGENTS — API KEYS, its switch in the room born OFF ("Needs key") until Miguel pastes the key himself, the key validated live against NetMind's model list before it saves and never shown again. $0 spent.</P>
        <P><B>NetMind — one key:</B> Settings field <B>NetMind API key — 1,000 free signup credits</B>. The key is created in the NetMind console after signing up at netmind.ai — one key opens its whole catalog of 100+ models. Per NetMind's official pricing page, the Free plan is <B>$0/month, no credit card needed</B>, and a new account starts with <B>1,000 free credits on signup</B>. Read this part carefully: those credits are a <B>one-time signup credit, NOT a permanent free tier</B> — usage is billed per token at each model's published price (input/output per million tokens, shown in NetMind's Model Library), drawn from the credit balance, and when the credits run out the participant stops answering until Miguel chooses to pay. NetMind's pricing page <B>does not publish an expiry date</B> for the signup credits, so none is promised here. The API is OpenAI-compatible at <B>api.netmind.ai/inference-api/openai/v1</B>, per NetMind's official blog (the endpoint answers 401 without a key, verified live on 2026-12-04). The package tries, in this fixed order, the exact IDs in NetMind's current official model catalog — <B>1) DeepSeek V4 Pro</B> (deepseek-ai/DeepSeek-V4-Pro — the most capable DeepSeek NetMind serves), <B>2) DeepSeek V4.1 Flash</B> (deepseek-ai/DeepSeek-V4.1-Flash — the fast DeepSeek), <B>3) Qwen3.8 Max</B> (Qwen/Qwen3.8-Max — the heavyweight fallback). Replies are signed with the answering model, for example "DeepSeek V4 Pro (NetMind)".</P>
        <P><B>How every package behaves:</B> /api/ai-chat tries the first model and falls to the next ONLY on a network failure, an HTTP error (including a 429) or an empty reply — and the thread always shows WHICH model answered. If a whole package fails or its key is missing, that participant says so plainly and the rest of the room keeps working.</P>
      </Section>
      <Section title="90. THE ROOM'S SCREEN & THE APP ON A COMPUTER — AGENT DROPDOWN, QUOTA LIGHTS, AGENT COLORS, TEMPORARY LOCAL RECORD, CLOSING SUMMARY & THE DESKTOP LAYOUT (2026-12-04)">
        <P><B>What Miguel ordered:</B> the room's screen, finished the way he dictated it — a dropdown menu with ALL the agents, each with its switch and its quota light; several agents on at once; a color per agent; the conversation recording itself automatically into a TEMPORARY local store; and, when he closes a conversation, ONE agent he designates writes the summary that stays as the only record. The same call added the computer: he opened claris-lime on his laptop and the app sat in a narrow phone-width column, off-square — "qué feo se ve en la computadora" — so on a computer the app must look BIG and square, using the screen, the chat like VS Code; and on the phone, the same screen as today but a little bigger.</P>
        <P><B>The Team dropdown:</B> the room's header carries a <B>Team</B> menu listing EVERY agent. An agent shows as available the moment its key is saved in Settings → AGENTS — API KEYS; without a key it shows "Needs key" and its switch stays off. Each row carries only three things: the agent's <B>name</B> (in its color), its <B>switch</B>, and its <B>quota light</B>. Miguel flips the switches of the agents he wants — two, three, or more stay ON at the same time, sharing the conversation with him and with each other; the chat shows the active ones and the rest live compact in this menu.</P>
        <P><B>The quota light:</B> <B>green</B> while the agent can work, <B>red</B> when its quota is used up — and the light <B>says when it can be used again</B>. The room counts usage locally, per agent and per period, ONLY against limits this manual already documents: OpenRouter 50/day (§82), Groq 1,000/day per model (§83), SiliconFlow's DeepSeek-R1 cap of 100/day without identity verification (§85), Cohere 1,000 calls/month (§85), Requesty 200/day (§88) and Vercel AI Gateway 100 requests/day (§88). Where the documented quota is not a request count — Cloudflare's 10,000 Neurons/day, Mistral's ~1B tokens/month, Alibaba's 1M tokens per model for 90 days, NetMind's one-time credits, Pollinations' Quest balance — the provider counts it itself and the light shows that note instead of a local counter. No limit is invented: if a manual section does not document it, the light does not claim it.</P>
        <P><B>A color per agent:</B> every agent has ONE color of its own, by specialty — DeepSeek blue, ChatGPT teal, Claude clay, Gemini Google blue, Grok gray, OpenRouter periwinkle, Z.AI cyan, Groq red-orange, Cloudflare amber, Antigravity violet, SiliconFlow purple, Mistral orange, Cohere pink, Pollinations lime, Scaleway magenta, Alibaba orange-red, Requesty rose, Vercel AI Gateway white, NetMind sky. The same color paints its name, its avatar, the frame of its message bubbles and its row in the team list, so who is speaking is visible at a glance.</P>
        <P><B>EVERY AGENT CARRIES ITS KEY WEBSITE (§90, added the same day):</B> every agent in the TEAM dropdown — and every key field in Settings → AGENTS — API KEYS — carries a "Get key ↗" link straight to the official page where that provider's key is created, so there is nothing to search for. Only verified official key/console pages are linked (DeepSeek platform.deepseek.com/api_keys, OpenAI platform.openai.com/api-keys, Anthropic console.anthropic.com/settings/keys, Gemini aistudio.google.com/apikey, xAI console.x.ai, OpenRouter openrouter.ai/keys, Z.AI z.ai/manage-apikey/apikey-list, Groq console.groq.com/keys, Cloudflare dash.cloudflare.com/profile/api-tokens, SiliconFlow cloud.siliconflow.com/account/ak, Mistral console.mistral.ai/api-keys, Cohere dashboard.cohere.com/api-keys, Pollinations enter.pollinations.ai, Scaleway console.scaleway.com/iam/api-keys, Alibaba Model Studio Singapore modelstudio.console.alibabacloud.com/ap-southeast-1/settings/api-key, Requesty app.requesty.ai, NetMind power.netmind.ai). Two honest exceptions: Vercel AI Gateway's key is created inside Miguel's own Vercel dashboard (vercel.com/dashboard → AI Gateway → API Keys), and Antigravity has no key of its own — its link goes to the Gemini key page, because it runs on the Gemini key. Every link opens in a new tab.</P>
        <P><B>SETTINGS KEYS ARE CLASSIFIED (§90, added the same day):</B> Settings → AGENTS — API KEYS no longer opens as one long list of forms. An AGENT dropdown at the top lists every agent; picking one opens ONLY that agent's form — its key field, its "Get key ↗" website link and its save/remove buttons — and every other form stays closed. Pick another agent and only its form opens. The list never runs long again.</P>
        <P><B>NVIDIA — EVALUATED AND NOT MOUNTED (§90):</B> NVIDIA's API Catalog (build.nvidia.com) was verified the same day: one key (created at build.nvidia.com/settings) reaches an OpenAI-compatible endpoint at integrate.api.nvidia.com/v1 whose live catalog includes Kimi K3.1 Pro and GLM-5.3-Flash, with 1,000 free API credits at Developer Program signup. But NVIDIA's own terms govern that free access as a TRIAL service — testing and evaluation only, not production — and Miguel decided not to mount it: NVIDIA is NOT a provider in this room and has no Settings field. (Nemotron models remain reachable inside other packages — OpenRouter, Requesty, Vercel AI Gateway — under those providers' own terms.) If NVIDIA's terms ever change, it can be mounted later by the same pattern.</P>
        <P><B>Formatted messages:</B> replies now render formatted, the way agent chats do — code blocks as code, inline code, bold, italics, headings, lists, quotes and links — through a small built-in renderer (no new dependency; unknown markup falls back to plain text, never raw HTML). <B>Streaming, honestly:</B> token-by-token streaming is NOT part of this package and is never simulated. /api/ai-chat returns ONE complete JSON reply per provider through the shared adapter pattern (§82–§89); answers appear whole when each agent finishes, exactly as before — only their rendering changed.</P>
        <P><B>The temporary local record:</B> the conversation records ITSELF automatically into this device's local storage as it happens — no save button, nothing to remember. The record now also keeps the activity events, so an agent that leaves and comes back reads the local record and is up to date instantly, ready to work fast. That store is TEMPORARY: it exists to follow the conversation while it is alive.</P>
        <P><B>Closing = summary only:</B> above the message box, a <B>CLOSE CONVERSATION</B> row lets Miguel pick the agent and press <B>Make summary</B>. The designated agent writes the summary; the summary is saved to Copilot storage as the ONLY permanent record of the session, it is posted in the thread as "SESSION SUMMARY — PERMANENT RECORD", and the temporary local transcript copy is cleared and never written again for that topic. If the save fails, the local copy is KEPT and the room says so — the record is never dropped on a failed save.</P>
        <P><B>The app on a computer:</B> the narrow column was the CRM shell — its stylesheet (components/copiloto/crm/crm-styles.ts) capped the whole CRM at <B>max-width:480px</B> centered (app frame, bottom nav, sheets, Trip Detail and the "Chat with Amani" panel at 460px). The finance shell was already full-width. Now, from <B>1024px</B> up, the CRM frame opens to <B>1560px</B> centered, the bottom nav matches it, sheets widen to 760px, Trip Detail to 1120px, and the Amani chat panel becomes a <B>920px</B> work window — big, square, everything in view. On the phone nothing moved and nothing was redesigned: the same elements in the same order, a little bigger — the content's side margin goes from 12px to 8px and the chat panel uses almost the full width.</P>
        <P><B>Verified in this lot (headless Chromium renders of the real CRM stylesheet, before/after):</B> at 1920×1000 the app frame measured <B>480px before → 1560px after</B>, the Amani panel <B>460px → 920px</B>, the bottom nav 480px → 1560px. At 390px (phone) the frame stays the full 390px as today and the panel measures <B>370px → 380px</B> — the slight increase Miguel asked for, same layout. The room's own wide layout (all agents visible on laptop, messages widening on very large screens) ships in the same commit.</P>
      </Section>

      <Section title="91. SETTINGS ALWAYS HAS A WAY BACK — FIXED HEADER, BACK + CLOSE ALWAYS VISIBLE (2026-12-04)">
        <P><B>What Miguel hit, live:</B> he opened <B>Settings</B> on his computer (his photo: DOCUMENT INFORMATION / PAYMENT INFO), scrolled down the sheet — and there was <B>NO way to go back</B>. The ✕ lives in the sheet's header, and the header scrolled away together with the content; on a sheet this long (Vehicle &amp; Driver, Document Information, Payment Info, Square, TomTom, agent keys, service keys, automatic replies, language, cloud panels) both exits — the ✕ at the top and Cancel at the very bottom — were out of sight at the same time. He was trapped inside Settings.</P>
        <P><B>The fix:</B> the Settings sheet now uses the <B>same fixed-header architecture as the message sheet</B>: the sheet is a flex column, the header (title + a <B>← Back</B> button + the <B>✕</B>) stays <B>FIXED outside the scroll</B>, and only the content scrolls beneath it. The way back is visible at every scroll position, on phone and on desktop — it cannot be covered by the content or ride up over the app header again. <B>Back and ✕ do exactly what Cancel always did:</B> close without saving; nothing is saved until SAVE, and closing loses nothing that was saved before.</P>
        <P><B>Coverage, checked one by one:</B> <B>Document Information</B> and <B>Payment Info</B> are sections INSIDE this sheet, so the fixed header covers them. The <B>message sheet</B> already had this exact pattern (fixed header, fixed action bar). The <B>"Chat with Amani" panel</B> already carries its own ✕ at its top-right (visible in Miguel's photo). <B>HOW IT WORKS</B> is a shell screen, not a sheet — it leaves through the shell's own navigation, unchanged. Nothing else was moved or redesigned: on the phone the same elements stay in the same order, only the always-visible exit was added; on desktop the fixed header sits inside the wide layout of §90.</P>
        <P><B>Same panel, same lot — the key checks land somewhere:</B> the TomTom check, the agent-key check and the service-key check each fetch their status when the sheet opens. If that request failed (or the answer was not OK), the status stayed "not loaded" and every key field sat on <B>"Checking…"</B> with no end — Miguel saw exactly this in production, and it only cleared because closing and reopening the sheet retried the fetch. Now a failed check says so plainly — <B>"Could not check this key — close and reopen Settings to try again."</B> — in the TomTom line, in every agent-key field, in the service-key fields and in the access-switch line; the Remove button only appears when a key is confirmed active. A successful check behaves exactly as before.</P>
      </Section>

      <Section title="92. THE ROOM ANSWERS FAST — PINNED BRIEF, ROLLING SUMMARY, ONE PARALLEL ROUND, DIRECT ANSWERS (2026-12-04)">
        <P><B>What Miguel saw, live:</B> he sent DeepSeek one instruction in the room and watched the answer take three laps — the agent re-read the <B>entire topic history</B>, checked what Gemini had said, and wrote back a ceremonial <B>coordination report</B> (original request / agreement / disagreement). That was the room's design, not one agent's fault: on EVERY message, each agent received the full transcript; in coordinated mode the specialists answered and then the coordinator took a <B>second full pass</B> over everyone's findings to write the final report; in free mode the agents answered <B>one after another</B>, each reading the previous replies, and an extra summary was written after every single message. His order: <B>answers must be fast — and structured right.</B></P>
        <P><B>One — the pinned brief, no re-reading:</B> the topic's standing instructions now travel <B>PINNED</B> with every call. On a normal turn each agent receives ONLY three things: the <B>pinned standing brief</B> (with the topic's owner notes folded in), the <B>rolling summary</B>, and <B>Miguel's new message</B>. The full history is never re-sent — it stays where it belongs, as the record.</P>
        <P><B>Two — everyone answers at once:</B> all active agents are called in the <B>same moment</B> and answer <B>in parallel</B>, in coordinated and free mode alike. No agent sees another agent's reply to that message before answering, and no agent waits for anyone. The old "in sequence" free mode and the coordinator's second pass are gone.</P>
        <P><B>Three — no report per message:</B> the per-turn ceremony is deleted — no original-request / agreement / disagreement write-up, and the automatic <B>"FINAL SESSION REPORT"</B> that closed every send is gone too. The coordinator synthesizes the team <B>only when Miguel explicitly asks for a synthesis</B>, or at the <B>closing summary</B> (Make summary, §90) — and keeps it brief. A plain turn's save no longer overwrites that closing summary either: the saved closing record is now <B>preserved</B> across later saves.</P>
        <P><B>Four — the rolling summary replaces the history:</B> after each round, <B>the system itself</B> — not an agent, so it costs no extra call and no waiting — folds the round into a short <B>rolling summary</B>: what Miguel asked, the substance of each reply, and any failure. It is capped (2,500 characters, oldest lines dropped first, the newest round always kept whole), saved with the topic in its cloud memory and on this device, and read back when the topic reopens. The <B>full transcript remains the record</B> — kept in the topic archive and the temporary local copy exactly as before; it is simply no longer re-injected into every turn.</P>
        <P><B>Five — the form of the answer:</B> the pinned brief and every server-side room prompt now order the same shape: <B>answer directly — the answer or the result FIRST</B>, then only the detail that is needed, short, with code formatted as code (§90). Process narration — "reading the history…", "verifying my role…", "preparing my report…" — is <B>banned from visible replies</B>. And every task arrives <B>complete</B>: the agent delivers it in <B>one pass</B> and asks no follow-up questions — the only exception is a decision only Miguel can make.</P>
        <P><B>Antigravity keeps its one-shot nature (§84):</B> its compiled brief now carries the pinned brief + the rolling summary + the single task, instead of the whole transcript — the same fast context as everyone else, still in one run with no questions back.</P>
        <P><B>Unchanged, honestly:</B> the adapters and their fallback order (§82–§89) are untouched; the room still refreshes every 10 seconds; token-by-token streaming remains NOT built (§90). This package is stacked on top of §91 (which sits on §90, PR #128) and merges after both.</P>
      </Section>

      <Section title="93. EVERY KEY SHOWS ITS LIGHT — GREEN WHEN THE KEY CHECKS OUT (2026-12-04)">
        <P><B>What Miguel asked, live:</B> he pasted a key into one of the agents and wanted to SEE that it is good — "verify the key is good, it's valid, show green" — right where the key goes, without opening anything else or reading a paragraph.</P>
        <P><B>The light:</B> every key field in <B>Settings</B> now opens with a <B>dot</B> beside its status line, driven by the <B>same status check the sheet already runs when it opens</B> (§91) — no second system, no extra call. <B>Green</B> = the check found that agent's key saved and active. <B>Red</B> = the check itself could not be completed (the line beside it says so, per §91). <B>Gray</B> = no key saved yet, or the check is still running — and per §91 it always lands on a definite state, never parked on "Checking…".</P>
        <P><B>Honest limit:</B> the check confirms the key is <B>saved in his account</B> (or present in the server environment) — it does not place a test call to the provider. A key pasted with a typo still turns green here; the first time the agent is used in the room, the provider itself answers and its error shows in the open, in the thread.</P>
        <P><B>Coverage:</B> the dot rides inside the shared key-field component, so it covers <B>every built-in agent</B> (§75–§89), the <B>service keys</B> (§77), and each <B>custom agent</B> row shows the same dot beside its name.</P>
      </Section>
      <Section title="94. CRM DELETE THAT STICKS — A DELETED MESSAGE STAYS DELETED, AND WHAT STILL BLOCKS INCOMING MESSAGES (2026-12-05)">
        <P><B>What Miguel reported, live (2026-12-05):</B> in the CRM he opened a client message (Mr. Shah), tapped <B>Delete</B>, confirmed "Delete this message here AND in the cloud?" — and the message <B>did not go away</B>, not on the phone and not in the cloud.</P>
        <P><B>Root cause, verified against the live cloud:</B> the scanner-provenance columns (<B>source_type</B> and its companions) exist only in a migration <B>proposal</B> from 2026-11-29 that was never applied — the live <B>crm_messages</B> table does not have them (the cloud itself answers "column source_type does not exist"). Every sync push sends the phone's whole message list; the moment ONE scanner message is in that list, the cloud rejects its write — and because message writes and message deletes shared one block on the server, that single rejection <B>silently stopped EVERY delete from running</B>, forever, while the 15-second refresh kept bringing the "deleted" message back from the cloud. The delete guards themselves (queued/sent SMS records stay protected) were never the problem: Mr. Shah's rows pass every guard.</P>
        <P><B>The fix (this package):</B> (1) on the server, message <B>deletes run in their own block</B> — no write failure can ever starve a delete again; (2) a scanner message whose provenance columns are missing in the cloud is <B>retried without them</B> and syncs as an ordinary message (its provenance stays on the device until the provenance migration is approved and applied); (3) on the phone, a delete the cloud confirms is <B>retired from the pending list even when other writes are still pending</B>; (4) pending deletes are <B>saved on the device</B> (they used to live only in memory — closing the app forgot them) and the refresh <B>never resurrects</B> a record whose delete is still unconfirmed. Deleting removes the record on the phone at once and in the cloud on the next confirmed sync — and it stays deleted.</P>
        <P><B>Incoming messages — the other half of the same report:</B> a client message (a reservation request) never reached the CRM. Verified cause: <B>configuration, not code</B>. The WhatsApp entry route is built and answers, but it refuses every event with "not configured" until two values from Miguel's own ZapClaw account exist in the app's server settings: <B>ZAPCLAW_WEBHOOK_SIGNING_SECRET</B> and <B>ZAPCLAW_PHONE_NUMBER_ID</B> — neither is set today. The generic incoming route likewise needs <B>CRM_WEBHOOK_SIGNING_SECRET</B> and <B>CRM_WEBHOOK_ACCOUNT_MAP</B> (a similarly named CRM_WEBHOOK_SECRET exists but no route reads it). Until those are pasted in and the webhook address is registered in ZapClaw, <B>no automatic lane delivers new client messages to the CRM</B> — the only messages that ever arrived were carried in by hand. The moment the values are in, the same code receives, files and shows the message with the client's name.</P>
      </Section>
      <Section title="95. THE PANEL CREATES THE RESERVATION — NO PROPOSALS (2026-12-05)">
        <P><B>What Miguel ordered, live:</B> he gave the panel agent (More → Copiloto AI) the COMPLETE information for Mr. Shah's trip and one single order — "haz una reservación". The agent answered with a bureaucratic PROPOSAL ("I have not saved any change yet… tell me if you want me to apply it") and the fare as "pending to define", even though Mr. Shah's record carries his agreed fare ($90 Manhattan / $55 JFK, CASH account ACT-0-100). His ruling: with complete information and a direct order, the agent must simply GO AND CREATE the reservation inside Copiloto — in that same turn, reported done with its reference. No confirmation round, no proposal.</P>
        <P><B>One — execution is the doctrine now:</B> the assistant's standing instructions were rewritten where they live (the /api/ai-chat prompt): Miguel's instruction IS the order and the approval. The old "change governance" block — present a change report and wait for explicit approval — is GONE for anything he orders, and so is the tone rule that banned the agent from ever saying "saved/done". Now: an ordered action is executed in the same reply through the structured actions and reported with its concrete data; a proposal remains only for changes Miguel did NOT order, and sending anything to a client still needs his approval of that specific send. If an ordered action truly cannot run, the agent states the ONE concrete block — never a proposal dressed up as one.</P>
        <P><B>Two — the agent reads the client's record first:</B> the panel chat now attaches this device's CRM context to every request — the client directory (name, phone, account number, address, notes and the AGREED FARE from the client's record) and the existing reservations. The prompt orders the agent to identify the client in the directory and use THEIR data: a client whose record says "Manhattan $90" is booked at $90 — "fare to be defined" is banned for a client whose record carries a fare, and the account type comes from the record too (a CASH ACCOUNT rides as Cash).</P>
        <P><B>Three — the reservation is an action, not a text:</B> a reservation order (or a client message asking for a pickup) switches the assistant to the reservation action: it returns the booking as structured data, and the app executes it in that same turn through the panel reservation executor (lib/crm/panel-reservation.ts). The executor matches the client in the directory, IMPOSES the agreed fare from the record over any figure in the draft (marked all-in, like the reservation form), generates the booking with its Ref-XXXX reference, and writes it into the CRM's own local store — the CRM screen picks it up when it opens and its sync carries it to the cloud, exactly like a reservation typed into the form. The confirmation under the reply states it plainly: "✅ CRM: Reservation created — client · date · time · route · $fare · Ref-XXXX".</P>
        <P><B>Four — never twice:</B> before creating, the same trip is checked twice — the agent contrasts it against the EXISTING RESERVATIONS in its context, and the executor blocks it again with the CRM's own duplicate rule (same client, date, time, pickup and dropoff). A trip that is already registered is reported as already registered — not duplicated, not proposed. (Mr. Shah's December 11 hospital trip, registered on December 3, is the standing example.)</P>
        <P><B>Form:</B> the reply is short, result first, in Miguel's language, no raw asterisks and no filler — the data of what was done, nothing else.</P>
        <P><B>Unchanged, honestly:</B> the room agents (§75–§93) keep their own prompts — they have no CRM write channel, so their "the app alone confirms what it does" still applies to them; this doctrine governs the panel assistant, which is the one with the execution channel. Finance schedules, bank matches and expense updates from the same chat keep working exactly as before; a reservation order simply takes precedence over the finance-schedule mode it used to fall into.</P>
      </Section>
      <Section title="96. INSTANT SMS IN — A CLIENT TEXT FILES ITSELF IN THE CRM AND PUSHES THE ALERT, NO AGENT IN BETWEEN (2026-12-05)">
        <P><B>What Miguel ordered, as the acceptance test:</B> a client text arrives → it is created <B>instantly inside Copiloto</B> → Copiloto alerts him <B>instantly</B> → he answers <B>through Copiloto</B>. Not through the phone's messaging app, not hours later, not carried in by an assistant. He stated the fact plainly: Mr. Shah's message of 2026-12-03 was NOT detected by Copiloto — he saw it hours later, by chance, in the phone's own messaging. Any link that needs an agent awake to file the message is the defect to remove.</P>
        <P><B>Second root cause found in the generic route (verified against the live cloud):</B> even with its two values pasted, the generic incoming route could never write — it preflighted and inserted <B>provider_account_id / external_message_id</B>, columns that exist only in a 2026-11-29 proposal that was never applied (the live cloud answers "column crm_messages.provider_account_id does not exist"), and it filed rows under lane names (<B>transport_reservations / taxes</B>) that no CRM screen reads. The route failed closed at 409 forever. <B>The fix (this package):</B> the route now writes with the identity pair the live table really has — <B>ext_source = "crm_webhook" + ext_id</B> — and files every message in the app's own vocabulary (<B>sms_transport / wa_business_transport / wa_personal</B>, fn <B>transport / taxes</B>), linked to the client's file when the phone matches exactly one client, exactly like the ZapClaw route does.</P>
        <P><B>The flow, link by link:</B> (1) a trigger ON the phone (Tasker profile, a system event — not an agent pass) fires the moment an SMS lands on the business line and POSTs it, HMAC-signed with a 5-minute timestamp window, to <B>/api/crm/incoming</B>; RCS rides a second profile that listens to the Messages app's notifications, because Android does not hand RCS to SMS listeners — with the honest limit that a very long RCS can arrive trimmed to its notification text. (2) The <B>server</B> verifies the signature, resolves the owner and lane from <B>CRM_WEBHOOK_ACCOUNT_MAP</B> (a user_id inside the payload is ignored), and writes the row itself. (3) The same server call fires the <B>instant alert</B>: a Web Push to Miguel's devices through the app's existing push system (verified live: push is enabled in production), titled as a reservation when the text reads like one; a failed push is reported in the response, never silent, and never unmakes the filed message. (4) Miguel answers <B>inside Copiloto</B>: approve the reply in the CRM and the existing outbox + phone-dispatch flow sends it — that leg was already server-built; it never depended on an assistant either.</P>
        <P><B>Acceptance test, run 2026-12-05:</B> the real handler processed a signed test text shaped like Mr. Shah's reservation → 200, order detected, alert fired; the exact row it built was then written to the <B>live</B> CRM and read back (lane sms_transport, status pending, needs_follow_up true, provider_status received) and removed after the proof. Suites: incoming-webhook 17/17 handler + security green; ZapClaw 9/9, push 4/4, delete 10/10 regressions green. <B>What remains is Miguel's one step:</B> paste <B>CRM_WEBHOOK_SIGNING_SECRET</B> and <B>CRM_WEBHOOK_ACCOUNT_MAP</B> (prepared for him, one paste each) into Vercel Production, redeploy, and switch on the Tasker profiles on the S26 — the step-by-step is saved with the prepared values. Until that paste, the live route still answers 401 to everything, by design.</P>
        <P><B>The two WhatsApp numbers, same rule:</B> Business (934) 208-1400 — the ZapClaw lane is built and verified OFF today (a live probe answers 503 "zapclaw_webhook_not_configured"; no ZAPCLAW_* value exists in production); it turns on the moment Miguel pastes his two ZapClaw values and registers the webhook address in ZapClaw. Personal (934) 200-8109, the taxes number — there is <B>no provider-to-server route for a personal WhatsApp number</B>: Meta offers API webhooks only to WhatsApp Business Platform numbers, and re-linking an assistant's WhatsApp connection would be an agent channel, the exact design Miguel rejected. The real route is to move that same number to WhatsApp Business and connect it by coexistence through the authorized provider (the pattern already chosen for the transport number), after which its messages file into the CRM's <B>taxes</B> lane by destination number. The full per-lane design, filters included, is saved with this package's working papers.</P>
        <P><B>Completion, same batch (2026-12-05):</B> the merge had left the previous version of one module in place — the webhook account-map resolver (<B>lib/crm/incoming-webhook-security.ts</B>) — while the handler and its suites already spoke the new shape (<B>fn: transport | taxes</B>). The incoming suites caught it on main; the resolver now ships in the shape the handler specifies, and the full incoming battery passes on the final main (handler 17/17, security 6/6). A merge is not done until its suites pass on the merged result, not only on the branch.</P>
      </Section>
      <Section title="97. TRIP DETAIL RESTORED TO THE ORIGINAL DESIGN — LINEAR STAGES, ORIGINAL ORDER, NO OVERLAPPING PROOF TEXT (2026-12-05)">
        <P><B>What Miguel ordered (2026-12-05):</B> Trip Detail looked disorganized on his phone — the stage indicators had become a two-column grid, the sections sat out of their original order, and a stale build could squeeze the Trip proof text on top of itself. The page is restored <B>exactly to ChatGPT&apos;s original documented design</B> (the dark reference photo the page was built from). No function was removed.</P>
        <P><B>The stage indicators are LINEAR again:</B> Pickup · Arrived / Wait · Passenger On Board · Destination · Drop Off in <B>one single horizontal line</B> — circle on top, label below, the connecting line filling green as stages complete — as in the original photo and as Miguel confirmed twice on 2026-12-05. The two-column grid presentation is gone.</P>
        <P><B>Section order, as in the original:</B> header with <B>FULL ROUTE inside the header row</B> (top right, as designed — no longer a separate row) → client card (passenger, Call, vehicle in text, flight + Check Flight) → Live map (§66, between the client card and the address cards) → Pickup / Stop / Destination cards with their Navigate and stage buttons → the stages line → Trip proof · GPS → Fare / Tolls / Tip / Total with Set fare and CHARGE → Message · I&apos;ve arrived · Photos · Notes · Receipt → Edit / Delete at the foot. Spacing is a touch tighter (cards 14px padding, 10px between cards): the same design with less dead air, per Miguel&apos;s word.</P>
        <P><B>Trip proof can no longer overlap:</B> each proof row keeps its label and date on one line and the address below; if a narrow screen or large text leaves no room, the date wraps to its own line instead of colliding with the label — verified in phone-width renders at the Arrived/Wait stage.</P>
        <P><B>Every button tested after the restoration (2026-12-05):</B> stage buttons change state card by card (I&apos;m On My Way → Arrived at Pickup → Complete Trip), the stages line advances and seals each GPS proof, Waiting runs its clock and charge on Arrived/Wait, Navigate honors the Navigation app selector in the Live map card (Google Maps / TomTom, §68), Set fare, CHARGE, Message, I&apos;ve arrived, Photos, Notes, Receipt, Call, Check Flight, Edit and Delete all exercised in the local proof — the evidence travels with the delivery report.</P>
        <P><B>TomTom, diagnosed the same day:</B> the &quot;TomTom map is off. The key is missing&quot; notice in Miguel&apos;s photo was real at that moment — no valid key was saved yet. The code path is sound: Settings → TOMTOM — LIVE MAP validates the key against TomTom before saving it (§67), and the map reads it server-side only. Miguel pasted a NEW key on 2026-12-05; with that key saved, the live map turns on with this deploy. If TomTom had rejected the key, Settings itself would have refused it at paste time — a rejection never saves silently.</P>
        <P><B>Improvements are proposals, never impositions:</B> an improved variant of this same page was prepared as a LOCAL preview only (phone-width renders) for Miguel to compare against the restored original. It is <B>not</B> in this deploy; if he approves it, it ships in a later one.</P>
      </Section>
      <Section title="98. WHAT WAS FIXED STAYS FIXED — A PULL NO LONGER REVERTS COMPLETED OR PAID RESERVATIONS (2026-12-05)">
        <P><B>What Miguel reported (2026-12-05):</B> reservations he had already completed or archived (for example Mr. Cap, 2026-11-29) <B>kept coming back</B> — the sync reverted what he had done. His standing rule: what is fixed stays fixed; fixing one thing must never break another.</P>
        <P><B>The cause, proven in the code:</B> after every cloud pull (every 15 seconds), the app re-attached a list of &quot;device-only&quot; fields from the previous LOCAL copy of each reservation — stage, paid, paidAt, payment method, fare, tip, waiting minutes and more. That list dated from the prototype, when the cloud tables did not carry those fields. They DO carry them now, and the pull brings them back mapped — but the local re-attach overwrote them unconditionally, so whatever the cloud had confirmed (a trip completed, a payment recorded) was masked on screen by the older local values and the reservation reappeared as active or owing.</P>
        <P><B>The fix:</B> those fields now only FILL A GAP — the local value is used solely when the cloud copy does not carry the field at all. When the cloud brings a value (including false, 0 or empty), the cloud wins, as it already did for every other field. Fields the cloud genuinely does not transport (the GPS stage proofs, the market comparison figures) keep filling from the device exactly as before. The server-side locks were already in place and are untouched: a paid trip&apos;s money fields cannot be rewritten by ordinary sync, and a closed trip cannot be reopened by a device holding an older copy.</P>
        <P><B>Regression-checked the same day:</B> the full CRM merge suite and the batch suites pass with the change — the protections that were already fixed (no resurrection of deleted records, no degradation by an older cloud copy, pending deletes honored) all still hold.</P>
      </Section>
      <Section title="99. TRIP DETAIL, MORE COMPACT — SAME PAGE, LESS AIR, THE CURRENT ACTION ALWAYS AT HAND (2026-12-05)">
        <P><B>What Miguel ordered (2026-12-05):</B> Claude (the design eye) prepared a compact version of Trip Detail from his mockup; Miguel reviewed the preview and ordered it published <B>exactly as Claude built it</B>. NOTHING was removed, no function changed, and the §97 section order does not move: the unified route card drawn in the mockup is <B>NOT</B> part of this change — the stages line and the Pickup / Stop / Destination cards keep their own cards, exactly as §97 fixed them. If Miguel later approves the unified card, it ships separately, with his explicit OK.</P>
        <P><B>What changed, exactly:</B> the cards breathe less (padding 12px × 14px, 8px between cards, tighter dividers and meta rows), and the action grid&apos;s four actions — <B>Message, I&apos;ve arrived, Photos, Notes</B> — move from a 2×2 grid to <B>ONE row of four</B>, each with its icon over its label and both of its texts kept. <B>Receipt</B> stays full width beneath them, and the Receipt page itself is not touched. The rules are fenced to this screen only (<B>.tdscreen</B>).</P>
        <P><B>The fixed bottom bar:</B> a bar pinned at the foot of the page always shows the action that comes next — <B>I&apos;m On My Way</B>, then <B>Arrived at Pickup</B>, then <B>Complete Trip</B> — or <B>CHARGE</B> with the total when the trip is completed and still unpaid, so Miguel never scrolls hunting for the stage button. It carries <B>NO logic of its own</B>: it calls the <B>same functions</B> as the buttons inside the cards (the pickup/dropoff stage presses and the same charge sheet), so it can never disagree with them. The page reserves bottom space while the bar exists, so the bar never covers the Edit / Delete row.</P>
        <P><B>Every button verified connected before this deploy (2026-12-05):</B> the fifteen controls of Claude&apos;s inventory were checked <B>one by one</B> in the local proof — Back, FULL ROUTE, Check Flight, Navigate to Pickup / Stop / Destination, the map tiles in each address card, I&apos;m On My Way, Arrived at Pickup → Passenger On Board → Complete Trip, Set fare, CHARGE, Message, I&apos;ve arrived, Photos, Notes, Receipt, Edit and Delete — each one still wired to the same function it had before the change, and the new bar exercised at each of its states (stage, charge, hidden). The same morning&apos;s regression suites pass with the change (§94 delete 10/10, §95 panel 9/9, §96 incoming 6/6, trip-detail mapping 9/9, scoped typecheck with zero new errors), and the two suites that already failed on main (crm-message-flow, trip-receipt-security) fail <B>identically</B> — no new failure, nothing already fixed was broken (§98).</P>
        <P><B>Honest note:</B> the preview scaffolding page used only for the share link Miguel reviewed (/demo-trip-detail) was removed from the branch before merging — it was never part of the app.</P>
      </Section>
      <Section title="101. THE GATEWAY LANE READS AGAIN — THE FEED NOW ASKS FOR THE COLUMN THAT EXISTS: sent_at (2026-12-05)">
        <P><B>What Miguel saw:</B> the room&apos;s live activity panel rendered, but its Gateway lane answered <B>gateway_read_failed</B> — the Amani ↔ ChatGPT traffic never listed, so the shared conversation could not be seen working inside the app.</P>
        <P><B>Two brakes, both addressed:</B> (1) the table <B>agent_messages</B> had row-level security on and <B>no read policy for the owner&apos;s session</B>, so PostgREST returned nothing to the app — Miguel authorized the single owner SELECT policy on 2026-12-05; that policy lives in the CRM database, outside this code change. (2) <B>This fix:</B> the feed route (<B>app/api/agents/gateway-feed/route.ts</B>) selected and ordered by <B>created_at</B>, a column <B>agent_messages does not have</B> — its timestamp column is <B>sent_at</B>. PostgREST answered <B>42703</B> (column does not exist) and the route reported gateway_read_failed <B>even with the policy in place</B>.</P>
        <P><B>What changed, exactly:</B> the route now selects <B>sent_at</B>, orders by <B>sent_at</B>, and each item&apos;s time comes from <B>sent_at</B> — those references and nothing else. The route is otherwise untouched: same owner session only, read-only, same 20-item limit, metadata plus a short preview — never full bodies, never any credential — and if a read ever comes back empty it still says so honestly (<B>gateway_owner_read_empty</B>) instead of inventing data. With the owner read policy in place, the lane lists the Gateway messages in the room.</P>
        <P><B>Numbering note:</B> <B>§100 is reserved</B> for the agent key-validation system (PR #146, Draft) and keeps its number; its index entry and section are inserted before this one when that PR merges. This section is §101 so neither number ever moves.</P>
      </Section>

      <Section title="102. ONE LAYER AT A TIME — THE AMANI PANEL NO LONGER STACKS WITH SHEETS (2026-12-05)">
        <P><B>What Miguel saw, live (his photo, 2026-12-05 10:47):</B> he opened the <B>“Chat with Amani” panel</B> over TODAY and the screen was <B>several layers stacked in the same place</B> — the <B>AGENTS — API KEYS</B> section of Settings showed mounted over the panel&apos;s Chat tab, the panel&apos;s own lower pieces (the composer and the “Accounting assistant (Gemini)” door) floated <B>below the panel&apos;s box</B>, and strips of the screen behind (the reservations banner) showed around it. His words: several things on the same screen — that does not work; the only screen that looks right is TODAY alone.</P>
        <P><B>The three causes, all in the panel&apos;s layer rules (components/copiloto/crm/crm-styles.ts):</B> (1) the panel sat in a <B>middle layer</B> — <B>.amanipanel z-index 57</B> (backdrop 56) — while <B>every sheet</B> in the app (.sheetwrap, Settings included) paints at <B>z-index 60</B> and dialogs/toasts at 80, and nothing closed one layer when the other opened: the panel&apos;s open state (components/copiloto/crm/amani.tsx) and the sheets&apos; state (crm-screen.tsx) were independent, so a sheet could paint into the panel&apos;s rectangle. (2) The panel&apos;s backdrop was <B>fully transparent</B> (background: transparent), so the screen behind stayed fully lit around the panel instead of dimming — the panel never read as one layer. (3) The message body (<B>.am-body</B>, flex:1) had <B>no min-height:0</B>, so it could not shrink or scroll inside the panel&apos;s fixed height; the column pushed the composer and the door <B>out of the panel&apos;s box</B>.</P>
        <P><B>The fix, exactly:</B> the backdrop now uses the <B>same dimming veil as the sheets</B> (45% navy) — what is behind the panel goes dark and the panel reads as a single layer; the panel and its backdrop move <B>above the sheets</B> (backdrop z-index 90, panel 91) so nothing can paint inside its rectangle; <B>.am-body gains min-height:0</B> — the thread scrolls inside the panel and the composer and door stay inside the box; and the panel and the sheets are now <B>mutually exclusive</B>, using the window-event pattern the app already uses: opening the panel closes any open sheet, and opening any sheet closes the panel (amani.tsx ↔ crm-screen.tsx). Nothing was redesigned: same panel, same place, same contents — one layer at a time.</P>
        <P><B>Numbering note:</B> <B>§100 remains reserved</B> for the agent key-validation system (PR #146, Draft); when it merges, its entry and section are inserted before §101 as recorded there. This section is §102 so no number ever moves.</P>
      </Section>

      <Section title="103. TRIP DETAIL AS THE PHOTO — ONE ROUTE CARD WITH THE A-B-C LINE, THE STAGE BUTTON ONCE, AND TOMTOM THAT ACTUALLY NAVIGATES (2026-12-05)">
        <P><B>What Miguel saw:</B> the §99 compact Trip Detail reached his phone and he rejected it on sight — <B>&quot;No se ve como está en la foto. No lo veo como está en la foto. No me gusta.&quot;</B> His photo is Claude&apos;s mockup, and his law for this screen is <B>identical to the photo, not similar</B>. The mockup draws the stages and Pickup / Stop / Destination in <B>ONE card</B>, joined by the <B>A-B-C route line</B>; the §99 build kept them in separate cards. The photo wins over any earlier decision taken without seeing the live result.</P>
        <P><B>The one route card:</B> the five §97 stage steps (Pickup / Arrived-Wait / Passenger On Board / Destination / Drop Off) now live <B>inside the same card</B> as the stops, above a divider. Each stop carries its <B>letter badge</B> (Pickup <B>A</B>, Stop <B>B</B> when the trip has one, Destination <B>C</B> with a stop or <B>B</B> without), and the badges are joined by the <B>dotted vertical line</B> down the card&apos;s left side — the A-B-C line of the photo. Each stop&apos;s time reads as in the photo: the <B>hour in bold</B> with the <B>minutes in signal yellow</B> beside the title, on two lines. The live map (§66) stays where Miguel ordered it on 2026-12-01 — between the passenger card and the route card; the mockup does not draw it and nothing about it moved.</P>
        <P><B>The action grid, as the photo:</B> <B>Message</B> stands full-width opening the grid (Miguel&apos;s own function of 2026-12-01 — the mockup itself says nothing is removed), and below it one row of four: <B>I&apos;ve arrived</B> (with its &quot;Notify client&quot; subtext), <B>Photos</B>, <B>Notes</B> and <B>Receipt</B> — Receipt joins the row instead of taking a full-width line of its own. Every control keeps the exact function it had in §99; nothing was disconnected.</P>
        <P><B>The stage button appears ONCE:</B> the authenticated walkthrough found <B>&quot;I&apos;m On My Way&quot; twice at the same time</B> — once in the Pickup stop and once in the §99 fixed bottom bar. The photo shows the stage action once, in its stop, so the <B>fixed bottom bar is removed entirely</B>: the stage button lives only in its stop inside the route card.</P>
        <P><B>The navigation-app menu closes and does not cover the ETA:</B> the same walkthrough found the &quot;Navigation app Google ▾&quot; menu could only be closed by picking an option — not with <B>Escape</B>, not by tapping the trigger again — and open, it painted <B>over the &quot;ETA: 8:30 AM&quot; text</B>. Now Escape closes it, a second tap on the trigger closes it (the trigger stays above the backdrop), and in the live-map card the menu opens <B>in flow</B>, pushing the card&apos;s content down instead of covering it.</P>
        <P><B>TomTom navigation actually navigates (Miguel&apos;s report, 2026-12-05 ~11:03 EST):</B> he tapped <B>Navigate</B>, chose <B>TomTom</B>, and <B>no navigation started</B>. The cause was in the code, not in his key: the TomTom key was active (the live map worked), but the TomTom branch of the Navigate button <B>only scrolled to the in-app map</B> — no button ever opened TomTom navigation. <B>The fix:</B> with TomTom chosen, Navigate now <B>geocodes the stop&apos;s address</B> through the same server-side TomTom endpoint that draws the live map and <B>opens the TomTom GO app with that destination</B> (the <B>tomtomgo://</B> navigate link, confirmed in independent sources and TomTom&apos;s own forum for current GO versions). If the GO app does not take over within ~2 seconds (not installed), the button <B>opens Google Maps and says so</B> — the driver is never left without navigation. The full-route button with TomTom navigates to the <B>next pending stop</B> for the current stage (the GO link carries one destination); the complete multi-leg route stays on the live map, and in Google mode the full-route link is unchanged. This closes the open §71 decision by Miguel&apos;s direct order.</P>
        <P><B>Verification:</B> the §94 delete suite <B>10/10</B>, §95 panel reservations <B>9/9</B>, §96 incoming <B>6/6</B> and the trip-detail mapping suite <B>9/9</B> pass on this build; the typecheck carries <B>no new errors</B> in any touched file (78 total against main&apos;s 83 — the navigation handlers&apos; new guards also cleared five older ones). The deployed production bundle carries the new route-card markers (<B>td-route-stops</B>, <B>td-stop-badge</B>) and the <B>tomtomgo://</B> link, and no trace of the removed fixed bar. Final proof is Miguel&apos;s phone, as always.</P>
        <P><B>Numbering note:</B> this work ran as §102 while it was being built; the panel fix (PR #148) merged first and took <B>§102</B>, so this section is <B>§103</B> — one number per change, none ever reused or moved.</P>
      </Section>

      <Section title="104. CRM SCREEN LOT — CHARGES STOPS BREAKING, EVERY REFRESH ANSWERS, TIMES READ RIGHT, NO DEMO PAYMENT DATA (2026-12-05)">
        <P><B>What Miguel saw (button-by-button walkthrough of production, 2026-12-05):</B> on CHARGES, the Refresh of the Square invoices panel gave no sign of life and the tab could end up broken; the SQUARE SANDBOX INVOICES section appeared <B>twice</B>; other Refresh buttons (the ZapClaw audit in Messages, Square status in Settings) changed nothing on screen; BOOKINGS and AGENDA showed times like <B>010:30 AM</B> — an extra zero; and Settings showed <B>demo payment values</B> (a demo Zelle email, @IslandCityDemo handles, a (555) phone) as if they were his real data while the summaries said “Not set”.</P>
        <P><B>CHARGES, fixed at the origin:</B> the invoices panel was mounted <B>twice</B> in the Charges screen — the duplicate is removed; it renders <B>once</B>. Its Refresh now shows <B>“Refreshing…”</B> while it works, gives up after <B>20 seconds</B> with the reason written inside the panel instead of dying silently, filters out any provider row that arrives without a valid id <B>before</B> painting (a malformed row can no longer take the whole tab down), and after every check the panel states <B>“Last checked (time) · N invoices”</B>. A failed check is reported inside the panel card only — the CHARGES screen itself never breaks.</P>
        <P><B>Every Refresh answers:</B> the ZapClaw delivery audit (Messages → WhatsApp Business) no longer leaves a raw code on screen: <B>mfa_required</B> now reads in plain words — the audit needs the account&apos;s extra sign-in verification (MFA); completing that verification is Miguel&apos;s/provider&apos;s step, and the panel says so, plus a <B>“Last checked”</B> line with the count of failed or pending deliveries. Settings → Square: its Refresh shows <B>“Refreshing…”</B> and a <B>“Last checked (time) · (status)”</B> line after every press. No Refresh in the CRM sits silent anymore.</P>
        <P><B>Times read right:</B> pickup times are stored in more than one shape and some carry an extra leading zero; BOOKINGS, AGENDA, the client file and the created-reservation line in Messages printed the stored text raw. They now pass through <B>one shared formatter</B> that normalizes every stored shape to <B>h:MM AM/PM</B> (“010:30 AM” → “10:30 AM”, “14:30” → “2:30 PM”); a value it cannot parse is shown unchanged rather than hidden. Display only — no stored time was rewritten. TODAY was not touched.</P>
        <P><B>No demo payment data:</B> the code defaults have been born empty since §E2-4 (2026-12-02), but the vehicle record saved <B>before</B> that fix still carried the demo payment values, so Settings presented them as real while its own summaries said “Not set”. On load, the app now <B>blanks any payment field that still holds a known demo value</B> (the demo email, the (555) phone, the @IslandCityDemo / $IslandCityDemo handles) using the same placeholder detector the receipts already use — the fields then read empty / “Not set” truthfully, and the cleaned state is what gets saved next. <B>No real value was invented or written</B>; Miguel&apos;s real payment details are his to enter in Settings.</P>
        <P><B>Regression-checked the same day:</B> §94 delete 10/10, §95 panel 9/9, §96 incoming 6/6, §97/§99 trip-detail mapping 9/9, the Square invoice suite 16/16 and the ZapClaw webhook suite 9/9 pass with this lot; the time formatter passes 11/11 cases and the demo-data cleaner leaves every real value untouched. The suites that already failed on main (crm-message-flow, trip-receipt-security, one crm-square assertion about the send route) fail <B>identically</B> — nothing already fixed was broken (§98). Trip Detail and TODAY are not part of this lot and were not touched.</P>
        <P><B>Numbering note:</B> <B>§100 remains reserved</B> for the agent key-validation system (PR #146, Draft); when it merges, its entry and section are inserted before §101 as recorded there. This section is §104 so no number ever moves.</P>
      </Section>

      <Section title="105. THE AGENT ROOM WEARS ITS APPROVED DESIGN — NAVY + GOLD, AGENT CARDS AND COLORED BUBBLES ON THE PHONE, THREE COLUMNS AND LIVE ACTIVITY ON DESKTOP (2026-12-05)">
        <P><B>What Miguel ordered:</B> the Agent Room (/agents) replaces its green-black screen with the design he sent and marked mandatory — the same room in three views: the <B>mobile room</B> (agent cards on top, pinned common brief, one colored bubble per agent, gold-ringed composer), the <B>desktop room in three columns</B> (agents · pinned brief + team chat · live activity) and the <B>Live Share activity view</B> (who is doing what, the file map of movements, and the gold summary box). Fixed project colors: <B>navy #0B2A4A and gold #F5C518</B>. Design only — not one function moved.</P>
        <P><B>Phone:</B> the header reads <B>“Sala de Agentes”</B> with the session line under it (synced / local, how many agents are in the topic) and the gear on the right. Below it, the agents are <B>cards in their own color</B> — initials tile, name, and their light (Ready / In topic / Needs key / Quota used) — and tapping a card brings the agent into the topic or takes it out, exactly the switch the chips carried before. The <B>BRIEF COMÚN</B> card sits pinned at the top of the chat with its gold left bar and <B>Fijo</B> pill: it shows the topic&apos;s own notes when Miguel wrote them, and otherwise states the pinned standing brief in one line — it never invents a topic. Each agent answers in a <B>bubble tinted with its own color</B> with its initials tile and name; Miguel&apos;s messages are <B>gold bubbles with navy text</B> and his MG tile. The composer is the design&apos;s pill: <B>gold ring</B>, + for a new topic, the microphone, the field that reads “Escribe un mensaje para todos…”, and the <B>yellow send circle</B>; under it, the line <B>“Toca un avatar para ver la actividad en vivo del agente”</B> opens the live-activity panel.</P>
        <P><B>Desktop:</B> the screen opens wide in <B>three columns</B>. Left: <B>Agentes</B> with the gold <B>Online</B> pill and one card per agent (initials tile, specialty, quota light, Active / Ready / Needs key) plus the working mode, coordinator, research and per-agent read permissions the room already had. Center: the pinned <B>Brief Común (Fijo)</B> and the <B>team chat in two columns</B>, so two agents&apos; answers sit side by side the way the design shows. Right: <B>Actividad en Vivo</B> — connected agents with status pills, the <B>Mapa de Archivos</B> of latest movements with their status pills, the Gateway lane (Amani ↔ ChatGPT) and the gold-bordered <B>Resumen</B> box with the real counts of the open topic.</P>
        <P><B>Nothing underneath changed:</B> same participants and switches, same pinned brief + rolling summary (§92), same parallel round, same quota lights and key links (§90), same Gateway feed (§101), same closing summary, same voice input and voice replies, same cloud/local saving. Every color an agent wears is still its §90 color; only the room around them changed. The screen was type-checked clean before shipping; what is NOT claimed: a phone proof — Miguel&apos;s phone is the proof, as always.</P>
        <P><B>The functional layer (Miguel&apos;s order, 2026-12-05 12:06 EST — identical AND fully functional, shipped the same day in this same PR):</B> the plan&apos;s room controls now run on the topic&apos;s own real state, carried inside <B>topic_memory.sala</B> — the same agent_threads record that already holds the brief, the mode and the coordinator (the threads route stores topic_memory whole, 20,000-char cap). No parallel store, no invented data, no migration.</P>
        <P><B>CREAR SALA</B> (gold button in the team-chat header): one click opens a fresh room — the common brief pinned, <B>every configured agent loaded as a participant with its role</B>, the coordinator in place — and writes the creation into the thread as its first event, with the roster named. <B>INICIAR DEBATE</B> (gold-outline, beside it): sends <B>the same brief to every participant at once</B> through the §92 parallel round, and starts a new work cycle — the closing checks and the finalize stamp reset, because FINALIZAR reads this cycle&apos;s checks.</P>
        <P><B>Progress panel</B> (top of Actividad en Vivo, phone and desktop alike): one row per participant with its real state — <B>Trabajando</B> (in the live round), <B>Respondió · en espera</B>, <B>En espera</B>, <B>Pausado</B>, <B>Colgado</B>, <B>Terminó ✓</B>, <B>Sin llave</B> — read from the round in flight and the sala marks, never painted by hand. Each row carries its own buttons: <B>Marcar check</B> (the agent&apos;s closing check, stamped with its time) and <B>Pausar / Reanudar</B> — a paused agent receives no turns, as participant or as coordinator, and nothing of its work is deleted.</P>
        <P><B>FINALIZAR PROYECTO</B> (bottom of the panel): <B>locked until every non-paused participant carries its check</B> — the panel names who is missing. When it opens and Miguel presses it, the designated agent writes the <B>conclusion — acuerdos, decisiones y próximos pasos</B> — into the thread as a confirmed event, and it is saved with the topic as its closing record. <B>Hung agents:</B> an agent that fails its turn is marked <B>Colgado</B> by the round itself; its row offers <B>Reintentar</B> (its turn runs again with the last request) and <B>Reasignar su parte</B> (the coordinator — or the first available participant — receives the last request with a note naming whose part it covers; a successful cover clears the mark). Every agent reply now closes, by the pinned brief itself, with the plan&apos;s three lines: <B>Did / File / Pending</B> — what it did, the file it touched (&quot;none&quot; when it touched none), and what is still missing.</P>
        <P><B>Verified before shipping:</B> strict TypeScript with zero new errors over the base, and the suite <B>tests/sala-state.test.mjs</B> (npm run test:sala, 5/5) pinning the state sanitizer, the FINALIZAR gate (a paused agent does not block it; an already-finalized project stays closed), the hung marks, the paused exclusion and the source wiring of every button. What is NOT claimed: a phone proof — Miguel&apos;s phone is the proof, as always.</P>
        <P><B>Numbering note:</B> <B>§100 remains reserved</B> for the agent key-validation system (PR #146, Draft); when it merges, its entry and section are inserted before §101 as recorded there. This section is §105 so no number ever moves.</P>
      </Section>
      <Section title="106. THE CHARGE SHEET AS MIGUEL’S PHOTO — ONE BLUE BOX, THE EIGHT OFFICIAL LOGOS, THE RECEIPT AS A PNG IMAGE (2026-12-05)">
        <P><B>What Miguel ordered:</B> on 2026-12-05 he sent the photo of the charge sheet with his written instructions and ordered the sheet rebuilt <B>identical to the photo — not similar, not interpreted</B>: one blue box, no white box on top, no field removed, no text or color changed. The finished build sat as a local preview until he ordered it into the app the same day — a preview he cannot open in the app is not a delivery.</P>
        <P><B>The sheet:</B> full screen over the dark blue. <B>‹ Back</B> in gold at the left (it closes the sheet) and <B>Trip Detail</B> centered; the <B>total huge in white with its pencil</B> — the tap still opens the same price editor as always. Under it, <B>Cliente</B> with the client’s name and the service date, and the <B>route</B> line. The breakdown lives in its own lighter-blue card, rows <B>without divider lines</B>: Fare / Tolls / Waiting / Tip / <B>Tip ($)</B> — the Tip ($) is <B>one more line inside the same card</B>, the same MoneyField writing the same tipAmount (in a group charge, one Tip ($) line per trip inside the same card).</P>
        <P><B>Propina rápida:</B> three <B>blue pills — 10% · 15% · 20%</B> — as the photo shows them; a tap <B>only fills the Tip ($)</B>, computed on the trip’s subtotal (fare + tolls + waiting, never on the tip itself; per trip in a group charge).</P>
        <P><B>METHOD — the eight tiles of the photo, in its order:</B> Stripe, Zelle, Cash App, Venmo, PayPal, Apple Pay, Google Pay, Cash — <B>official brand logos, large inside their tiles</B>, the name under each tile, the chosen one with the <B>gold border and the white ✓ badge</B> on its corner, Stripe first with <B>Pago seguro con Stripe</B> under it. The logos ship as <B>/pay/*.svg</B> files wrapping the official PNG artwork (this repo’s image route is text-only), taken from each brand’s official sources; Apple Pay and Google Pay sit on the white pill, as in the photo. <B>CHARGE</B> is the big yellow button with its ✓ and <B>CHARGE LATER</B> the dark-blue one under it — both wired to the <B>same charge() and close handlers</B> the sheet always had.</P>
        <P><B>What the tiles drive (nothing underneath changed):</B> the <B>Stripe</B> tile is the card method and enters the <B>existing card flow</B> (internally “Square”, the only card flow the app has — this change connected no new processor). <B>Apple Pay and Google Pay</B> join the manual external methods (exact-amount CONFIRM FUNDS RECEIVED, like Zelle / Venmo / Cash App / PayPal) and stay out of the QR box. <B>Bank Transfer</B> and <B>Cuenta</B> are not among the photo’s eight tiles, so they no longer appear on this sheet; their flows elsewhere in the app are untouched.</P>
        <P><B>The receipt:</B> the PAID screen carries the <B>white RECIBO card</B> with exactly the sheet’s information — Cliente, Fecha, Ruta, Fare, Tolls, Waiting, Tip, Total, Pago — plus the Stripe logo and <B>✓ Pago seguro con Stripe</B> when the payment was by card, and <B>Gracias por viajar</B>. The new <B>Receipt image (PNG)</B> button builds that same receipt as a <B>PNG image</B> (components/copiloto/crm/receipt-png.ts) and shares it through the system sheet (WhatsApp / SMS) or downloads it — an image, so the design survives the send, as Miguel’s instructions demand. The text receipt in the outbox and the email receipt keep working as before.</P>
        <P><B>Verification:</B> suites on this build — square-invoices <B>16/16</B>, §94 delete <B>10/10</B>, §95 panel reservations <B>9/9</B>; the trip-receipt suite carries <B>one failure that already exists on main</B> (a source-pattern assertion on lib/crm/trip-receipt-snapshot.ts, byte-identical to main — not this change). Typecheck: <B>no errors in any touched file</B>. The deployed production bundle carries the pay2- markers and serves the /pay/*.svg logos. Final proof is Miguel’s phone, as always.</P>
        <P><B>Numbering note:</B> <B>§100 remains reserved</B> for the agent key-validation system (PR #146, Draft); when it merges, its entry and section are inserted before §101 as recorded there. This section is §106 so no number ever moves.</P>
      </Section>
      <Section title="107. THE CHARGE SHEET FITS ONE SCREEN — AND LOADS FAST: MEASURES-ONLY COMPACTION, LOGO FILES CUT FROM 152 KB TO 51 KB (2026-12-05)">
        <P><B>What Miguel ordered:</B> on 2026-12-05, with the §106 sheet already live, he ordered two things in one pass — <B>the whole sheet visible on ONE screen, no scrolling</B>, and the sheet <B>loading fast</B>. Nothing else about the sheet changes: same elements, same texts, same colors, same logos, same order as the photo (§106).</P>
        <P><B>One screen:</B> the sheet was compacted <B>in measures only</B> — sheet padding, the total (48 → 42 px), breakdown row padding, section-label margins, quick-tip pill padding, tile height (108 → 88 px) and logo zone, and the CHARGE / CHARGE LATER padding all breathe less. <B>No element was removed, moved or restyled.</B> Verified by full renders at phone height: the complete sheet — total, client and route, breakdown with Tip ($), Propina rápida, the eight METHOD tiles, CHARGE and CHARGE LATER — fits a 400 × 880 viewport and a 400 × 760 viewport with no scrolling.</P>
        <P><B>Why it loaded slowly — measured, not guessed:</B> the METHOD logos are SVG files with a brand image embedded inside, and the embedded images were far larger than the tiles that show them: Cash App 960 × 960 (46,644 bytes), Venmo 1182 × 1258 (34,262), Apple Pay 960 × 395 (20,156), Zelle 480 × 480 (16,288), Stripe 960 × 400 (15,300), Apple 258 × 323 (8,032), Stripe S 170 × 243 (7,020). The ten logo files totalled <B>151,795 bytes</B>, and the phone also had to decode and shrink those oversized images on every open.</P>
        <P><B>The fix:</B> each embedded image was resampled to the size the tiles actually show (192–320 px on the long side — still 3–4× the display size, so the logos stay sharp) and re-encoded in whichever of WebP or optimized PNG came out lighter. The artwork, the SVG frames and every file name are unchanged, so the sheet looks <B>identical</B>. The ten logo files now total <B>50,588 bytes (−101,207, −67%)</B>: Cash App 46,644 → 5,853; Venmo 34,262 → 10,163; Apple Pay 20,156 → 7,209; Zelle 16,288 → 8,417; Stripe 15,300 → 4,000; Apple 8,032 → 3,833. Stripe S kept its original file — at 7,020 bytes, re-encoding only made it bigger, so it was left as it was.</P>
        <P><B>Verification:</B> suites on this build — square-invoices <B>16/16</B>, §94 delete <B>10/10</B>, §95 panel reservations <B>9/9</B>, square-ui <B>5/5</B>; the trip-receipt suite carries the same one pre-existing failure as §106. TypeScript: zero errors in the touched file.</P>
        <P><B>Numbering note:</B> <B>§100 remains reserved</B> for the agent key-validation system (PR #146, Draft); when it merges, its entry and section are inserted before §101 as recorded there. This section is §107 so no number ever moves.</P>
      </Section>
      <Section title="108. THE CHARGE SHEET CLEARS THE ISLAND — BACK AND “TRIP DETAIL” VISIBLE AGAIN, THE TOTAL WHOLE, STRIPE SELECTED ON OPEN (2026-12-05)">
        <P><B>What Miguel saw, live (his photo, 2026-12-05 13:26 EST):</B> he opened the §106/§107 charge sheet on his iPhone and the top was wrong — the <B>total sat cut off and blurry, mounted under the status bar / Dynamic Island</B>, the <B>‹ Back and “Trip Detail” row of the reference photo was nowhere to be seen</B>, and <B>Stripe did not come selected</B>: no gold border, no ✓ badge on any tile.</P>
        <P><B>The cause — in the code, twice:</B> the sheet is a <B>fixed, full-screen</B> layer and the app runs with <B>viewport-fit: cover</B>, so the sheet starts at the very top of the glass — but its top padding was a flat <B>10 px</B> that never added <B>env(safe-area-inset-top)</B>. The header row and the top of the total therefore landed <B>inside the status-bar / Dynamic Island zone</B> (≈59 px on his iPhone): the island covered the centered title, the clock covered Back, and the total&apos;s top edge sat right at the island&apos;s lower edge — cut and blurred. Every desktop preview missed it because there the inset is <B>0</B> and 10 px looks correct. Separately, the method state was born <B>empty</B> (<B>useState(&quot;&quot;)</B>), so no tile could show selected until someone tapped one.</P>
        <P><B>The fix:</B> the sheet&apos;s top padding is now <B>calc(env(safe-area-inset-top) + 10px)</B> — the same pattern the §102 panel already uses — so on the iPhone the whole header (grabber, ‹ Back, “Trip Detail”, the total) drops <B>completely below the island</B>, and on desktop nothing changes. And the sheet now <B>opens with Stripe selected</B>: the method state starts at the first tile of the grid (Stripe — internally the same card flow as always), wearing its <B>gold border and white ✓ badge</B> exactly as in Miguel&apos;s reference photo. No element, text, color, logo or handler moved; CHARGE still runs the flow of whichever tile is chosen.</P>
        <P><B>Verification:</B> full render at iPhone size (440 × 956) with the island zone simulated at 59 px: ‹ Back and “Trip Detail” fully visible, the total whole beneath them, Stripe selected on open with no tap, and the complete sheet still fits the one screen of §107. Suites on this build and TypeScript are recorded with the deployment; final proof is Miguel&apos;s phone, as always.</P>
        <P><B>Numbering note:</B> <B>§100 remains reserved</B> for the agent key-validation system (PR #146, Draft); when it merges, its entry and section are inserted before §101 as recorded there. This section is §108 so no number ever moves.</P>
      </Section>

      <Section title="109. THE AGENTS DOOR OPENS THE ROOM — THE HEADER ROBOT BUTTON GOES TO THE SALA DE AGENTES (2026-12-05)">
        <P><B>What Miguel saw, live (his photos, 2026-12-05 13:42–13:44 EST):</B> he opened <B>Agents</B> on his phone and landed in the <B>old one-to-one panel chat</B> — “Estás hablando con ChatGPT”, agent chips, “ChatGPT no está configurado”, Gemini bubbles inside the ChatGPT chat — <B>not the Sala de Agentes of his plan</B> (colored agent cards, the pinned BRIEF COMÚN, colored bubbles, “Escribe un mensaje para todos…”, CREAR SALA / INICIAR DEBATE / FINALIZAR PROYECTO), even though the Sala was already built and its markers were verified inside the production bundle.</P>
        <P><B>The cause — in the wiring, not in the Sala:</B> the Sala (<B>AgentWorkspace</B>) is served by the <B>/agents</B> route and renders exactly as designed when that address is opened — but <B>no button inside the app led to it</B>. The only agents door in the app, the <B>robot button in the CRM header</B> (AmaniFloat), opened the old §75 panel chat, so every trip to “Agents” ended in the old page. The room existed; the door did not.</P>
        <P><B>The fix:</B> the header robot button now <B>navigates to /agents</B> (and is labelled “Agents Room” / “Sala de Agentes”). The <B>first thing seen on opening Agents is the Sala</B>: its own header with back arrow and gear, the agent cards in their colors, the pinned Brief Común, CREAR SALA and INICIAR DEBATE, the project progress panel with each agent&apos;s check / pause and FINALIZAR PROYECTO, the colored bubbles and the “Escribe un mensaje para todos…” bar. The old panel&apos;s code is <B>untouched and stays closed</B> — no screen, text or function was removed or moved; only the door&apos;s destination changed. The Sala&apos;s back arrow returns to the app home as before.</P>
        <P><B>Verification:</B> the three touched files were checked against main blob by blob before editing (the panel file first had to be re-synced — main carried the §102 layer-exclusion effects the local copy lacked); the Sala route was rendered locally at phone height for the opening-screen capture, and production was re-read after the deploy. Final proof is Miguel&apos;s phone, as always.</P>
        <P><B>Numbering note:</B> <B>§100 remains reserved</B> for the agent key-validation system (PR #146, Draft). This section is §109 so no number ever moves.</P>
      </Section>

      <Section title="110. THE ROOM, COMPLETE — THE PROGRESS PANEL ALWAYS VISIBLE ON THE PHONE, THE PLAN CHECKED POINT BY POINT (2026-12-05)">
        <P><B>Miguel&apos;s scope, restated in his call (2026-12-05 ~13:50 EST):</B> the Agents page is the <B>whole plan PDF</B> — every part, with the design photos — and the end state is that <B>the Sala REPLACES the chat that is there today</B>. With §109 the door opens the Sala; this section closes the one plan point the phone still hid.</P>
        <P><B>The gap:</B> the plan orders the <B>progress panel always visible</B> — who is working, who is waiting, who finished, each agent&apos;s check and pause, and FINALIZAR PROYECTO. On desktop it lives in the Live Activity column, but on the <B>phone it waited behind the Activity toggle</B>: open the Sala and the progress was one tap away instead of on the screen.</P>
        <P><B>The fix:</B> on phone and tablet the progress panel now renders <B>always, directly under the pinned Brief Común</B> — every participant with its status (Sin llave / Pausado / Terminó ✓ / Colgado / Trabajando / Respondió · en espera / En espera), its <B>Marcar check</B> and <B>Pausar / Reanudar</B> buttons, the <B>Reintentar / Reasignar su parte</B> buttons when an agent hangs, and <B>FINALIZAR PROYECTO</B> locked until every non-paused participant carries its check. When the Live Activity view is opened it carries the same panel inside, so it is <B>never shown twice</B>; on wide screens it stays in the Activity column, as designed. Nothing else moved.</P>
        <P><B>The plan, point by point, on the production Sala:</B> one-click <B>CREAR SALA</B> (brief pinned, agents loaded with their role, coordinator in place) · <B>INICIAR DEBATE</B> (the same brief to everyone at once) · <B>FINALIZAR PROYECTO</B> (enabled only when every agent marks its check, then the designated agent writes the conclusion into the thread) · <B>pause per agent</B> and <B>hung marking with retry / reassign</B> · <B>Brief Común fixed on top</B> · agent cards in their own colors and <B>colored bubbles</B> with avatar, name and time · the <B>“Escribe un mensaje para todos…”</B> bar with + and microphone · the footer <B>“Toca un avatar para ver la actividad en vivo del agente”</B> · desktop in <B>three columns</B> (agents and roles · brief + chat · Live Activity with the <B>Mapa de Archivos</B>, the Gateway lane and the Resumen box) · the same navy <B>#0B2A4A</B> and gold <B>#F5C518</B> with white letters as the rest of the app. Amani takes part through the <B>Gateway lane</B> shown in the same Activity panel — she is the app&apos;s own relay, not a key-based provider, so she carries no provider card.</P>
        <P><B>Numbering note:</B> <B>§100 remains reserved</B> for the agent key-validation system (PR #146, Draft). This section is §110 so no number ever moves.</P>
      </Section>
      <Section title="111. EVERY VIEW WITH ITS WAY OUT — LIVE ACTIVITY AS ITS OWN FULL SCREEN WITH A BACK BUTTON, TAP AN AVATAR AND SEE THAT AGENT ALONE (2026-12-05)">
        <P><B>What Miguel ordered, in his call (2026-12-05 ~14:26 EST):</B> it is not enough that the Sala is <B>seen</B> — it has to <B>work</B>, all of it. His example, word for word: <B>“si entro al chat tiene que ponerle [un botón] para yo salir del chat”</B> — every view he enters needs its way out on the view itself. This section is the full functional pass over the production Sala, function by function.</P>
        <P><B>Verified already operating, untouched:</B> <B>CREAR SALA</B> (one click — brief pinned, every configured agent loaded with its role, coordinator in place, the creation written into the thread) · <B>INICIAR DEBATE</B> (the same brief to every participant at once; a new debate resets the closing checks) · the per-agent <B>Marcar check</B> and <B>Pausar / Reanudar</B> in the progress panel · a hung agent is <B>marked, retried or its part reassigned</B> to the coordinator or another available agent · <B>FINALIZAR PROYECTO</B> locked until every non-paused participant carries its check, then the designated agent writes the conclusion into the thread · the <B>“Escribe un mensaje para todos…”</B> bar sends to the whole room · the Sala page itself exits by the <B>back arrow in its header</B>.</P>
        <P><B>Corrected 1 — the Live Activity view had no exit of its own:</B> on phone and tablet it was a headless strip (45% of the screen tall) with no header and no back button; the only ways out were two small toggles elsewhere on the page. It is now a <B>full-screen view of its own</B>: a header with a visible <B>← Volver</B> button (set below the phone&apos;s island, with the safe-area pattern of §108), the title, and its own scroll — enter it, and the way back is on it. On wide screens the Activity column is unchanged.</P>
        <P><B>Corrected 2 — tapping an avatar did not do what the screen promises:</B> the footer line says <B>“Toca un avatar para ver la actividad en vivo del agente”</B>, but no avatar opened any agent&apos;s activity — the chat avatars were inert and the card avatars only flipped the in/out switch. Now the avatar on <B>each message</B>, on <B>each progress row</B> and inside the <B>activity view itself</B> opens the Live Activity <B>focused on that agent alone</B>: its connected row and only its movements in the Mapa de Archivos, under a banner naming the agent, with a <B>Ver todos</B> button that clears the focus. On desktop the same focus applies in the Activity column. The participant switches keep their own job — nothing that worked was moved.</P>
        <P><B>Verification:</B> the Sala suite passes <B>6/6</B>, including a new §111 wiring test that pins the back buttons, the full-screen view and the avatar focus in the source; regressions — §94 delete <B>10/10</B>, §95 panel reservations <B>9/9</B>, square-invoices <B>16/16</B>; TypeScript: <B>zero errors in the touched file</B>. The deployed production bundle carries the §111 markers. Final proof is Miguel&apos;s phone, as always.</P>
        <P><B>Numbering note:</B> <B>§100 remains reserved</B> for the agent key-validation system (PR #146, Draft). This section is §111 so no number ever moves.</P>
      </Section>

      <Section title="112. LIVE ACTIVITY AT WORK — THE FILE MAP, THE WORK TAGS, THE TIMELINE AND THE VS CODE-STYLE VIEWER, FED ONLY BY THE FILES THE AGENTS THEMSELVES REPORT (2026-12-05)">
        <P><B>What Miguel ordered:</B> Mera&apos;s flow, point 6, dictated in the call and confirmed by Miguel — the Live Activity panel shows <B>where each agent is and what it is touching</B>: the project&apos;s file list with the <B>colored dot</B> of the agent who has each file open, a <B>tag</B> under the agent&apos;s name (<B>Editando / Leyendo / Ejecutando test / Comentando</B>), the agent&apos;s file opening in the center panel with its <B>cursor blinking in its color</B> and its changes highlighted in that color, and a <B>short timeline</B> on top («10:03 Claude abrió plano.dwg»).</P>
        <P><B>The rule of this layer: nothing is painted.</B> Every agent reply closes — by the pinned brief — with its <B>Did / File / Pending</B> lines, so the file an agent reports is a <B>real event of this thread</B>. The panel parses those lines from the thread itself: the <B>Mapa de Archivos</B> lists exactly the files the agents reported (the latest touch holds the file open), each row with the agent&apos;s colored dot and its tag — the tag read from the agent&apos;s own Did line (edited → Editando, read/reviewed → Leyendo, ran tests → Ejecutando test, otherwise Comentando). An agent that reported no file has <B>no row</B> in the map; the empty map says so in words instead of showing invented files.</P>
        <P><B>The viewer:</B> tapping an agent&apos;s name (or a file row) opens the <B>Live Share</B> viewer — tabs of the reported files, line numbers, the Did/File lines <B>highlighted in the agent&apos;s own color</B>, the agent&apos;s flag on the change line, its <B>cursor blinking in its color</B> (3px, with a glow, per Mera&apos;s refinement — never lost), and the status bar with line/column and who is connected. The document is the agent&apos;s <B>real reply</B> — nothing is re-typed. On wide screens the file opens in the <B>center panel</B>; on phone it opens inside the Live Activity full screen, with its own <B>← Volver</B>. The panel&apos;s <B>Resumen</B> counts the room&apos;s agents by their live tag, and the <B>timeline</B> at the top shows the latest real actions with their hour — replies, file work and Miguel&apos;s own messages, all read from the thread.</P>
        <P><B>Also in this pass:</B> the big one-click door — <B>INICIAR SALA DE AGENTES</B>, a full-width gold button that creates the project, opens the Sala and loads the connected agents with the common brief pinned, no extra configuration (Mera&apos;s flow, point 1) — and <B>FINALIZAR PROYECTO</B> moved up beside INICIAR DEBATE, above the chat, with the same all-checks gate (point 5). The desktop Live Activity column is <B>wider</B> (400px) and the mobile agent chips keep their larger size — Mera&apos;s three refinements, as ordered.</P>
        <P><B>Numbering note:</B> <B>§100 remains reserved</B> for the agent key-validation system (PR #146, Draft). This section is §112 so no number ever moves.</P>
      </Section>

      <Section title="113. THE CHAT, MORE ALIVE — TYPING INDICATOR, HISTORY THAT SURVIVES CLOSING, /resumen AND /ideas, TURN COUNTER, EMOJI REACTIONS, PINNED MESSAGES, THE AUTOMATIC SUMMARY AND REFERENCES TO PAST MESSAGES (2026-12-05)">
        <P><B>What Miguel ordered:</B> two images — <B>«Sugerencias para que el chat sea más interesante», Partes 1 y 2</B> — added to the chat project at <B>15:16 EST</B>, eight concepts to build <B>inside</B> the Sala as Mera&apos;s flow defines it. Nothing moved; the eight live on the screens the plan already has.</P>
        <P><B>Parte 1.1 — Typing indicator:</B> while a round runs, a bar over the composer <B>names exactly who is writing right now</B> — «Claude está escribiendo…», «DeepSeek, Gemini están escribiendo…» — with three gold dots bouncing, fed by the round&apos;s real working set; it disappears the moment the round lands.</P>
        <P><B>Parte 1.2 — History that survives closing:</B> a <B>HISTORIAL DE SALAS</B> strip under the one-click door lists every saved room — the cloud topics and the rooms kept only in <B>this phone&apos;s local record</B> (marked «este teléfono») — on phone and desktop alike. Tapping one <B>reopens it with its previous messages</B>, its participants, its brief and its room state, exactly as it was left; the open room is marked ABIERTA.</P>
        <P><B>Parte 1.3 — Slash commands:</B> typing <B>/</B> in the composer shows the room&apos;s commands. <B>/resumen</B> posts the automatic summary into the thread at once; <B>/ideas</B> puts one agent to work on concrete proposals over the common brief, in a single turn. An unknown slash answers with the command list — a slash never goes out to the team as a message.</P>
        <P><B>Parte 1.4 — Turn counter:</B> every assistant message is one turn of its agent, counted from the thread itself. Each progress row reads <B>«· N turnos»</B> and the Live Activity Resumen carries <B>«Turnos por agente: Claude ×2 · DeepSeek ×1…»</B> — so the conversation stays balanced and no agent talks alone.</P>
        <P><B>Parte 2.1 — Quick emoji reactions:</B> every message of the room — Miguel&apos;s and the agents&apos; — carries <B>👍 ❤️ 😄 🎉</B> under its bubble. A tap lights the chip with Miguel&apos;s mark; a second tap takes it off. The marks save with the topic (topic_memory.sala) and sync like its checks.</P>
        <P><B>Parte 2.2 — Pinned messages:</B> the pin on any message fixes it: a <B>📌 Fijado</B> tag on the bubble and a <B>MENSAJES FIJADOS</B> strip under the Brief Común with every pinned message — tapping one takes the thread to it; the × unpins. The essential information stays one tap away.</P>
        <P><B>Parte 2.3 — The automatic summary at the end:</B> <B>FINALIZAR PROYECTO</B> now appends, right after the agent-written conclusion, the system&apos;s own <B>RESUMEN AUTOMÁTICO — puntos importantes</B>: the common brief, the turn counts, the files worked (with agent and tag), the pinned messages, the closing checks and each agent&apos;s last word — built <B>deterministically from the thread</B>, no extra agent call, nothing invented. The same builder answers <B>/resumen</B> at any moment.</P>
        <P><B>Parte 2.4 — Agents reference past messages:</B> the pinned brief now orders it — <B>REFERENCE THE RECORD</B>: when an agent builds on a point already made, it names it («Como dijo Claude…», «Retomando lo que pidió Miguel…»), and the rolling-summary payload repeats the instruction each turn. Miguel has the same gesture: the <B>quote button</B> on any message drops it into the composer as a blockquote, which the formatted view renders as a quote.</P>
        <P><B>Verification:</B> the Sala suite passes <B>11/11</B> — the new §113 tests sanitize the new room marks (reactions keep only the four known emojis, pins dedupe and cap), build the automatic summary from thread data and pin all eight concepts&apos; wiring in the source; the §112 tests pin the file-work layer the same way. Regressions and TypeScript are reported with this delivery. Final proof is Miguel&apos;s phone, as always.</P>
        <P><B>Numbering note:</B> <B>§100 remains reserved</B> for the agent key-validation system (PR #146, Draft). This section is §113 so no number ever moves.</P>
      </Section>

      <Section title="114. ENTERING THE ROOM OPENS THE CHAT — THE DOOR AND THE PHONE PROGRESS STRIP LEAVE THE COLUMN ONCE YOU ARE INSIDE, SO THE CHAT AND THE WRITING BOX ARE ALWAYS ON SCREEN (2026-12-05)">
        <P><B>What Miguel reported, live on his iPhone (16:26 EST):</B> he tapped <B>INICIAR SALA</B> — the three agents loaded (DeepSeek, Gemini, OpenRouter) — <B>but the chat never opened</B>: the view stayed on the same screen and the buttons felt frozen.</P>
        <P><B>Root cause, measured, not guessed:</B> the Sala page is a fixed <B>100dvh</B> column with <B>overflow hidden</B>, and every block above the chat stacked at full height. With a real account&apos;s data — agent chips <B>194px</B>, the action bar wrapped to <B>177px</B>, the door <B>107px</B>, the history strip <B>89px</B>, the Brief Común <B>176px</B> and the phone progress strip <B>435px</B> — the column measured <B>1,255px inside an 844px phone viewport</B>. The chat region collapsed to <B>height 0</B> and the writing box sat at <B>1,392px, some 550px below the fold</B>. Creating the room ran perfectly — the «SALA CREADA» event was written — but nothing on screen could change, because the chat had no screen left to appear on. The earlier verification captures were taken at a <B>1,700px-tall viewport</B>, where everything fit; a real phone was never measured.</P>
        <P><B>The fix:</B> the page now knows when Miguel is <B>inside</B> a room — created with the one-click door, reopened from the history, or restored on load from its creation stamp. While inside, <B>the door hero leaves the column</B> (CREAR SALA stays in the action bar for the next room) and, <B>on the phone, the progress strip leaves too</B> — the same progress, checks and pause buttons live in <B>Actividad en Vivo</B>, one tap on any avatar. And everything below the Brief Común — history, pins, progress and the chat itself — now lives on the phone in <B>one scrolling region</B>: no stack of blocks can ever again crush the chat to height 0 inside the fixed column, the thread follows to its latest message on its own, and the Brief Común&apos;s text is <B>capped with its own scroll on the phone</B> — pinned and readable, never again tall enough to eat the chat. What stays fixed above the chat is exactly Mera&apos;s mobile flow: <B>chips on top, the brief pinned, the chat in the center and the writing box at the bottom</B>. Desktop keeps its three columns untouched — there the region is not a box at all.</P>
        <P><B>Verification:</B> reproduced first at a real phone viewport (390×844) with a real room&apos;s data — chat height 0, box off-screen — and re-measured after the fix in the same harness; the production page is then exercised button by button (create room, avatar → Live Activity → back, Iniciar, Finalizar, write and send, /resumen). The Sala suite and regressions are reported with this delivery. Final proof is Miguel&apos;s phone, as always.</P>
        <P><B>Numbering note:</B> <B>§100 remains reserved</B> for the agent key-validation system (PR #146, Draft). This section is §114 so no number ever moves.</P>
      </Section>

      <Section title="115. THE SWITCHES ARE MIGUEL’S — NO AGENT TURNS ITSELF ON, AND ACCESS TO GITHUB / VERCEL / SUPABASE IS GRANTED PER AGENT AND PER SERVICE BY HIS SWITCH ALONE (2026-12-05)">
        <P><B>What Miguel ordered (22:54–22:56 EST):</B> inside the agents’ chat, <B>he</B> assigns who gets access — with a switch, per agent and per service — so that when he needs an agent to work with GitHub, Vercel or Supabase he flips that agent’s switch and it works without friction. And the agents’ own on/off switches had to be fixed: three of them (DeepSeek, Gemini, OpenRouter) were turning <B>themselves</B> on, and the rest would not turn on at all.</P>
        <P><B>Root cause of the self-activation — four mechanisms, all in the room’s wiring:</B> (1) the participants state was <B>born with DeepSeek on</B>; (2) the status effect replaced that default with <B>every agent that had a saved key</B> — exactly DeepSeek, Gemini and OpenRouter, the three Miguel saw light up alone; (3) a second effect, when loading finished, set all configured agents as participants <B>unconditionally</B> and persisted them; (4) <B>CREAR SALA / the yellow INICIAR SALA button</B> loaded every configured agent as a participant — which is why pressing the yellow button “activated them by themselves, without touching their buttons”. Saved rosters (local, cloud, history) re-applied the same list on every open.</P>
        <P><B>The fix:</B> participants are born <B>empty — everyone off</B> — and are no longer restored from any copy (messages, brief and room marks still come back; agents, only by Miguel’s switch). Both auto-on effects are gone, CREAR SALA creates the room with <B>no agent active</B>, and a pure gate (<B>roundActiveIds</B>) decides who works each round: only the switched-on, minus the paused — <B>the coordinator is one more agent under the same rule</B>: designated but off, he does not enter the round. The only code path that turns an agent on is Miguel’s tap on that agent’s switch.</P>
        <P><B>Access per agent and per service:</B> the room already carried the Access panel (switches per agent × service: <B>github.read / vercel.deployments.read / supabase.schema.read</B>, off by default, disabled while that service’s key is not in Settings §77) — but its route <B>/api/agent-tool-permissions did not exist in this tree</B> (the switches called a 404: they neither loaded nor saved), and <B>/api/ai-chat never passed the agent or the thread</B> to the service-context builder, so no agent ever received GitHub/Vercel/Supabase context even with the switches on. Both are fixed: the route is in, widened from 5 to <B>all 19 room agents</B>, owner-session only, saving each grant as read access with no approval required; ai-chat now passes the calling agent and thread, and the server verifies <B>that agent’s switch for that service</B> (plus the §77 master switch and thread ownership) before any lookup. Keys live only in Settings and never reach the browser or the model as text; every access is <B>read-only</B>.</P>
        <P><B>Verification:</B> the Sala suite passes <B>11/11</B> and the new §115 suite <B>9/9</B> — the real roundActiveIds extracted from the source, the absence of all ten self-activation patterns pinned, and the full permission wiring (19 agents, read/no-approval, thread owner) asserted. The production build passes and serves /agents with HTTP 200. The button-by-button pass at real phone size in a live browser is still owed (this VM’s managed Chromium cannot start outside its broker); final proof is Miguel’s phone, as always.</P>
        <P><B>Numbering note:</B> <B>§100 remains reserved</B> for the agent key-validation system (PR #146, Draft). This section is §115 so no number ever moves.</P>
      </Section>

      <Section title="116. THE WAY BACK TO THE CRM — A BIG GOLD «← CRM» BUTTON IN THE ROOM, AND THE TRUTH ABOUT THE CHATGPT KEY: IT WAS NEVER SAVED IN COPILOTO (2026-12-05)">
        <P><B>What Miguel ordered (23:15 EST), before this package ships:</B> add (1) a button to get back from the agents’ chat to the CRM or anywhere else in the app — inside the chat there was no way to do it — and (2) find out why the ChatGPT API he put in does not show as activated.</P>
        <P><B>The way out, as it stood:</B> the room’s header carried only a <B>40px icon-only arrow with no label</B>, and it pointed at <B>“/” — the app home, which opens on TODAY, not the CRM</B>. The Live Activity full screen (§111) covered that header and its «Volver» returned only to the room. A door that cannot be recognized is not a door: the arrow is now a <B>big gold pill button, 44px tall, labelled «← CRM»</B>, always visible in the room’s header, and the Live Activity view carries its own <B>«CRM» exit</B> in its header — neither view can trap him again. Both links go to <B>/?go=crm</B>: the app root now reads that parameter once, <B>opens directly on the CRM tab</B> and cleans the parameter from the address, so a refresh never forces the tab again. Normal navigation is untouched — the button is a plain link into the app’s own home, landing on the CRM.</P>
        <P><B>The ChatGPT key — root cause, verified live, not guessed:</B> the saved agent keys were checked <B>in the live CRM database by existence only</B> (whether each field is populated — <B>no key value was read</B>): <B>DeepSeek, Gemini and OpenRouter are saved; OpenAI is EMPTY</B> — and so are Claude and Grok. The status wiring was then traced end to end and is <B>correct</B>: Settings saves ChatGPT under provider <B>openai</B>, the saved config keeps it, the status route reports it and the room paints each agent from that report — with the key in its field, ChatGPT lights up on its own. <B>The key Miguel put in never landed inside Copiloto</B> (creating or copying it at OpenAI, or pasting it anywhere else, does not feed the room; and a key the provider rejects is never saved — Settings says so at the moment of saving). <B>His one step:</B> in Copiloto, <B>Settings → AGENTS — API KEYS → the agent selector → “OpenAI — ChatGPT” → paste the key → Save</B> — the field checks the key against OpenAI before saving and confirms it on screen; the room then shows ChatGPT connected without any further change.</P>
        <P><B>Verification:</B> the Sala suite <B>11/11</B> and the §115 switches suite <B>9/9</B> keep passing, and the new §116 suite pins the exit (gold labelled button in the header, CRM exit inside Live Activity, the root honoring ?go=crm and cleaning it) and the whole openai status chain. Final proof is Miguel’s phone, as always.</P>
        <P><B>Numbering note:</B> <B>§100 remains reserved</B> for the agent key-validation system (PR #146, Draft). This section is §116 so no number ever moves.</P>
      </Section>

      <Section title="117. ONE SOURCE OF TRUTH FOR THE KEYS — THE CHATGPT AND CLOUDFLARE KEYS WERE SAVED AS CUSTOM AGENTS, CLOUDFLARE’S ACCOUNT ID WAS BEING THROWN AWAY AT SAVE TIME, AND EVERY KEY FIELD NOW CARRIES ITS PROVIDER LINK (2026-12-05)">
        <P><B>What Miguel reported (23:28–23:30 EST):</B> he added the Cloudflare key too and it would not activate either — and he insisted on the key fact: <B>the keys DO show as activated inside Settings, but NOT in the chat</B>, and he pasted them following the links. §116 had verified the built-in OpenAI field empty; both things were true at once, in two different places.</P>
        <P><B>Where his pastes actually went — verified live, by existence only (no key value was ever read):</B> the live CRM database holds, inside the same saved agent configuration, <B>two CUSTOM agents: one named «Chatgpt» with a key saved, and one named «Cloudflare» with a key saved</B> — name and key only, no endpoint, no model. The built-in fields tell the other half: <B>keys.openai EMPTY, keys.cloudflare EMPTY, cloudflareAccountId EMPTY</B> (controls behaved: DeepSeek populated, the §77 service fields checked too — only the Supabase URL is there). Miguel pasted both keys into the <B>custom-agent form</B> — whose name example literally read <B>«e.g. ChatGPT»</B>, an open invitation to the mistake — and Settings showed him those two entries as active agents, while <B>the room reads only the built-in fields</B> and its roster does not include custom agents at all. Two truths for the same key: that is the whole divergence. (And if a built-in save is ever rejected by the provider’s live check, the route saves nothing and keeps <B>no log of the attempt</B> — the only trace is the message Settings shows at that moment: «That key was rejected by the provider».)</P>
        <P><B>Cloudflare had a second, real code defect of its own:</B> its Settings form sends <B>both</B> values (Account ID + API Token), but the save route <B>never read the Account ID out of the request</B>, its config reader never picked the field up, and its writer rewrote the whole saved configuration <B>without it</B> — so the Account ID could never persist (and any later save of any key would have wiped it anyway), while the status counts Cloudflare configured only with <B>both</B> values. The token saved, Settings said «Key saved.», and the provider could never turn on. The route also had <B>no live probe at all</B> for Cloudflare (its probe table simply had no Cloudflare entry, so every token «passed» unverified).</P>
        <P><B>The unification — one resolution path for status, room and dispatch:</B> a custom agent whose name <B>is</B> a built-in provider (ChatGPT→OpenAI, Claude→Anthropic, Grok→xAI, Cloudflare→Cloudflare, and the rest of the alias map) now <B>feeds that provider</B> everywhere the key is resolved — the status report, the room’s roster lights and the chat dispatch itself — <B>after the provider’s own field and before the server-variable fallback</B>. The provider’s own field always wins; the alias only fills the gap, so DeepSeek, Gemini and OpenRouter, which carry their own keys, resolve exactly as before. Removing a provider’s key now also removes its alias custom agent, so «Remove» cannot leave the light on. With this, Miguel’s already-saved «Chatgpt» key <B>lights ChatGPT in the room with no re-paste</B>. Cloudflare’s token can now also arrive through its alias — but Cloudflare still needs its <B>Account ID in its own two-value field</B>: that is the one step left for Miguel there (Settings → AGENTS — API KEYS → Cloudflare — Workers AI → paste Account ID and Token → Save).</P>
        <P><B>The Cloudflare save, fixed end to end:</B> the route now <B>reads and requires the Account ID</B> (a save without it is refused with a clear error instead of silently dropping it), <B>validates the pair live</B> against Cloudflare (the token is tried against that account’s Workers AI model list; a 401/403 means NOT saved and Settings says the key was rejected — the message the form already knew how to show), saves <B>both</B> values, and the config reader/writer <B>round-trips the Account ID</B> so no save of anything can ever wipe it again. Deleting Cloudflare deletes both values.</P>
        <P><B>The provider links, as ordered:</B> every agent’s key field in Settings → AGENTS — API KEYS carries, <B>right beside the field, a big tappable «Get key ↗» link to that provider’s official API-key page</B> — Google AI Studio (Gemini), DeepSeek, Anthropic, OpenAI, xAI, OpenRouter (its link corrected to the official keys page, <B>openrouter.ai/settings/keys</B>), Z.AI, Groq, Cloudflare’s API-token page (beside its two fields), SiliconFlow, Mistral, Cohere, Pollinations, Scaleway, Alibaba Model Studio, Requesty, Vercel and NetMind. The custom-agent form no longer invites the old mistake: its name example no longer says «ChatGPT», and its note now says plainly that the built-in agents have their own key field in the selector above.</P>
        <P><B>Verification:</B> a new §117 suite executes the real alias resolution extracted from the source (a «Chatgpt» custom feeds OpenAI, a «Cloudflare» custom feeds the Cloudflare token slot, an unrelated custom feeds nothing, the provider’s own field always wins in the code path) and pins the whole wiring — the Cloudflare round-trip and probe in the save route, the delete cleanup, all 17 provider links present beside their fields, the corrected OpenRouter URL and the closed custom-form trap. The Sala, §115 and §116 suites keep passing and the production build passes. Final proof is Miguel’s phone, as always.</P>
        <P><B>Numbering note:</B> <B>§100 remains reserved</B> for the agent key-validation system (PR #146, Draft). This section is §117 so no number ever moves. It also completes §116: the ChatGPT key HAD been saved in Copiloto — as a custom agent, where the room never looked.</P>
      </Section>

      <Section title="118. AMANI IS IN THE ROOM — MIGUEL’S OWN ASSISTANT (MUSE, GATEWAY IDENTITY «MUSE») IS A PARTICIPANT LIKE EVERY AGENT: OFF BY DEFAULT, ON ONLY BY HIS SWITCH (2026-12-05)">
        <P><B>What Miguel ordered (23:34 EST):</B> Amani was not integrated in the room’s chat, and he wants her there as <B>one more agent</B>. The room even said the opposite in two places («Amani remains a separate Gateway relay…») — those texts are gone; his order governs.</P>
        <P><B>How she joins:</B> Amani is now in the room’s roster with her identity <B>«muse»</B>, her name <B>Amani</B> and her own color (teal), first in the list — under <B>the same rules as everyone</B>: participants are born <B>empty</B>, so she starts <B>off</B>; she enters only when Miguel flips <B>her switch</B>; the round gate (<B>roundActiveIds</B>) treats her as one more participant — designated coordinator but switched off, she does <B>not</B> enter the round — and Miguel can grant her the per-service read switches (GitHub / Vercel / Supabase) exactly like any agent, now that «muse» is in the permissions and thread rosters too.</P>
        <P><B>Her answering path:</B> Amani has <B>no pasted key</B> — inside the app she answers on the <B>same path as the «Chat with Amani» panel</B> (the default ai-chat assistant, which runs on the Gemini key), now addressable in the room as provider <B>«muse»</B> with her own system prompt: she answers <B>in the thread, under her name</B>, with the room’s brief, topic notes and any verified service context Miguel’s switches grant her. Her public status mirrors that engine’s availability — the room shows her «Needs key» only when the Gemini key itself is missing. In Settings → AGENTS — API KEYS she has her own entry in the agent selector — <B>«Amani — Muse (Agent Gateway)»</B> — which explains her connection (Agent Gateway, identity «muse») instead of showing a key field she does not use.</P>
        <P><B>What stays outside the code, stated plainly:</B> the Amani who answers inside the room is the app’s Amani path; the external Amani (the Muse session Miguel talks to in his main chat) still works through the <B>Agent Gateway relay</B> as before — the room’s gateway-feed lane stays read-only, so nothing in this section makes the app session and the external session the same conversation. Her room answers need the <B>Gemini key</B>, which is already saved — nothing else is pending for her to participate.</P>
        <P><B>Verification:</B> a new §118 suite pins her roster entry, name and color, executes the real roundActiveIds with her (off → she does not work; on → she works; coordinator-off → she does not enter), and pins the full wiring — ai-chat accepts «muse» and carries her branch, the status reports her, and the permissions and thread rosters include her. The existing suites keep passing and the production build passes. Final proof is Miguel’s phone, as always.</P>
        <P><B>Numbering note:</B> <B>§100 remains reserved</B> for the agent key-validation system (PR #146, Draft). This section is §118 so no number ever moves.</P>
      </Section>

      <Section title="119. NO WAY OUT OF THE CHAT, FIXED AT THE ROOT — THE ROOM CHECKS ITS OWN VERSION, THE HEADER CLEARS THE ISLAND, AND THE PANEL GETS A BIG «← BACK» (2026-12-06)">
        <P><B>What Miguel reported (00:07 EST, right after the §115–§118 deploy):</B> «no pusiste el link, el botón para regresar — cuando entra el chat no se puede salir de ahí, está uno bloqueado; tiene que poner algo que te lleve para atrás».</P>
        <P><B>Where he was trapped:</B> in the room itself, but running the copy from BEFORE the deploy. The fresh production HTML was verified to carry the gold «← CRM» pill of §116 — his phone was showing the previous build, whose header still carried only the small unnamed 40px arrow. The root app has healed itself from old copies since November (it compares its own commit against production’s /api/version), but the /agents route never had that check: a room tab restored from the phone’s memory could run the old bundle indefinitely, and that old bundle had no named way out on it.</P>
        <P><B>The fix, three parts:</B> (1) The room now runs the same version check as the root — on open, when the page is restored (pageshow) and whenever it returns to the foreground; two «older» verdicts in a row reload it ONCE per production version (a sessionStorage guard, never a loop), and if the copy is still old after that one reload, a slim gold banner offers the good link instead. From now on an old room copy updates itself — nobody has to clear anything by hand. (2) The room’s header now adds the screen’s safe-area top inset, like the Live Activity header already did: the /agents route does not pass through the app root that owns the top margin, so the «← CRM» pill can never sit under the island or the status bar in the home-screen app. (3) The «Chat with Amani» panel — whose only exit was a 34px «✕» with no name on it — now carries a big labeled «← Back» pill beside the ✕; closing the panel is going back to the CRM it floats over.</P>
        <P><B>Verification:</B> the §116 exit suite grows a §119 block pinning the version guard (production /api/version fetched with no-store, the shared compareVersion, the reload-once session key, the pageshow and foreground rechecks, the banner), the header’s safe-area padding, and the panel’s labeled back button with its 40px style. The Sala, §115 access, §117 and §118 suites keep passing and the production build passes. Final proof is Miguel’s phone, as always.</P>
        <P><B>Numbering note:</B> <B>§100 remains reserved</B> for the agent key-validation system (PR #146, Draft). This section is §119 so no number ever moves.</P>
      </Section>

      <Section title="120. THE GROK KEY THAT «COULD NOT BE SAVED» — xAI ANSWERS ITS PROBE BACKWARDS, THE KEY NOW SAVES WITHOUT CREDITS AND SAYS SO, AND EVERY SAVE FAILURE NAMES ITS CAUSE (2026-12-06)">
        <P><B>What Miguel reported (00:24 EST, with a screenshot):</B> in Settings → «xAI — Grok» he pasted his key in the right field, pressed Save key, and the app answered «The key could not be saved. Try again.» — nothing was stored, and the generic sentence did not say why.</P>
        <P><B>What the live check against api.x.ai proved (2026-12-06, disposable keys plus Miguel’s own account key read through his connector, models list only):</B> xAI does not speak the dialect the shared key probe assumes. (a) A VALID key whose account has NO credits gets HTTP 403 with code «permission-denied» — «has either used all available credits or reached its monthly spending limit»; the key authenticated (xAI never says that to a bad key). Miguel’s xAI team is out of credits, so his good key was being read as REJECTED and could never be saved at all. (b) An INVALID key gets HTTP 400 with code «invalid-argument» — «Incorrect API key provided» — not the 401 the probe treated as the only rejection, so a bad key was read as «unknown» and saved as if it were fine. (c) No key at all gets 401. Both ends of the verdict table were backwards for this one provider, and every other failure of the save (an incomplete paste, a failed write to his account) collapsed into the same generic sentence on screen.</P>
        <P><B>The fix:</B> xAI gets its own probe that reads the response BODY and names the cause: 200 = verified; 403 with the credits marker = the key is valid — it SAVES and is marked «no credits»; 401, the 400 «Incorrect API key», or a 403 without the credits marker = rejected, not saved; anything else or a dead network = saved unverified, like the other providers. The mark is stored with the key (agentConfig keyWarnings), travels in the public status, and Settings paints it where the key lives — «xAI key saved — no credits in the xAI account, so Grok cannot answer yet. Add credits in the xAI console.» — and a later clean save or a Remove clears it. The Settings form now names every cause it can get back: rejected by the provider, «That does not look like a complete key» for a paste that fails the shape check, and «Saving to your account failed — the key was not stored» when the write itself fails. No generic bucket for a known cause.</P>
        <P><B>How the three cases now read:</B> valid key WITH credits → «Key saved and verified with the provider.» Valid key WITHOUT credits → saved, «Key saved — but this provider account has no credits…», and the field keeps showing the no-credits state. Invalid key → «That key was rejected by the provider — check it and try again.» and nothing is stored.</P>
        <P><B>Verification:</B> the §117 keys suite grows a §120 block that EXECUTES the real xAI probe with a stubbed fetch (200 → ok; the live 403 credits body → no_credits; the live 400 invalid-key body → rejected; 401 and a non-credits 403 → rejected; 500 and a thrown network error → unknown) and pins the save branch, the mark’s round-trip through readConfig/writeConfig and the public status, and each named message in the form. The Sala, §115 access, §116/§119 exit and §118 suites keep passing and the production build passes. Final proof is Miguel’s phone, as always: paste the Grok key again — it should save and say the account has no credits.</P>
        <P><B>Numbering note:</B> <B>§100 remains reserved</B> for the agent key-validation system (PR #146, Draft). This section is §120 so no number ever moves.</P>
      </Section>

      <Section title="121. «THE CHAT DOESN’T WORK» — WITH NOBODY SWITCHED ON, THE ROOM SWALLOWED HIS QUESTION; HIS MESSAGE NOW ALWAYS ENTERS THE THREAD AND THE REASON STANDS NEXT TO IT (2026-12-06)">
        <P><B>What Miguel reported (00:37 EST):</B> «el chat no funciona — estoy haciendo preguntas pero no funciona». He was asking questions in the Agents Room and nothing answered — and nothing even appeared.</P>
        <P><B>The cause, found in the code and confirmed against production:</B> §115 did its job — the room is born with every agent OFF and only Miguel’s switch turns one on. But the round runner handled the empty room by setting a small notice that renders at the very TOP of the thread and returning BEFORE posting his message: he typed, pressed send, the box cleared, his question never appeared and no agent answered. From his seat the chat was dead. The same mute gate swallowed his message when a switched-on agent had no saved key (the notice named no one and sat in the same invisible spot). The servers were never down: the panel’s default lane (/api/ai-chat) answered a real question in production during this check, and the workspace routes answer their controlled sign-in error when probed without a session — the failure was the silent room, not the route.</P>
        <P><B>The fix:</B> the §115 rule does not move — nobody turns itself on, ever. What changed is the silence: a blocked round now posts Miguel’s message into the thread FIRST, with a visible event card right next to it saying why nobody answered — «Ningún agente está encendido en esta sala — enciende uno con su switch para que responda» when the room is empty, the paused-agents text when everyone on is paused, and the agent’s NAME with «encendido pero sin llave guardada — pega la llave en Settings → AGENTS — API KEYS» when a switched-on agent has no key. The pair is saved on the phone and to the cloud topic, so it survives a reload. The chat can no longer sit mute: every question he sends lands in the thread, answered or explained.</P>
        <P><B>Verification:</B> the Sala suite’s wiring test grows a §121 block pinning the blocked-round path (his message plus the visible event, both texts, both gates routed through it) and the ABSENCE of the two old mute gates in the source. The §115 access, §116/§119 exit, §117 keys and §118 suites keep passing and the production build passes. Final proof is Miguel’s phone, as always: open the room, ask something with nobody on — his question appears with the explanation — then switch one agent on and ask again: that agent answers.</P>
        <P><B>Numbering note:</B> <B>§100 remains reserved</B> for the agent key-validation system (PR #146, Draft). This section is §121 so no number ever moves.</P>
      </Section>

      <Section title="122. INFINIREACH JOINS THE SMS LANE — THE GATEWAY APP SIGNS ITS WEBHOOKS ITS OWN WAY, SO AN ADAPTER VERIFIES ITS SIGNATURE AND TRANSLATES ITS PAYLOAD INTO THE §96 FILING PATH (2026-12-06)">
        <P><B>What Miguel did (2026-12-06, evening):</B> he installed InfiniReach on the business Samsung — its SIM is a live gateway in his account — and sent himself a test text: it reached the phone and registered in the app, but NOT in the CRM. He then created the app’s «CRM SMS» webhook pointing at the §96 door (https://claris-lime.vercel.app/api/crm/incoming, event message.inbound) and pressed Test: the CRM answered <B>401 «unauthorized»</B>, four failures logged, and no text could ever file itself through that door.</P>
        <P><B>The cause — two locks on the same door:</B> (a) the §96 door’s two security values (<B>CRM_WEBHOOK_SIGNING_SECRET</B> and <B>CRM_WEBHOOK_ACCOUNT_MAP</B>) were not in Vercel at all, so the door rejected everything; they were set in Production on 2026-12-06 ~21:13 EST, and this deploy is what makes environment values live. (b) The format itself: per its own webhook form, InfiniReach signs <B>HMAC-SHA256 over the raw POST body only</B> — header X-Webhook-Signature, which its API docs name X-Infini-Reach-Signature — with <B>no timestamp</B>. The §96 verifier demands a timestamp-bound signature (x-webhook-timestamp plus HMAC over timestamp + body), so an InfiniReach POST could NEVER pass it, secret or no secret. The door was not broken; the visitor speaks another dialect.</P>
        <P><B>The fix:</B> a new route, <B>POST /api/crm/incoming/infinireach</B>, that speaks InfiniReach’s dialect at the door and §96’s inside. It verifies InfiniReach’s own signature with the SAME secret — bare hex or «sha256=»-prefixed, under either header name, over the raw body (and over the JSON.stringify form its automation docs describe) — and fails closed 401 before anything else. It then translates the documented payload — the envelope (event «message.inbound», data with messageId, from, to, body) and the flat shape its guides also show — and re-issues the message through the <B>untouched §96 handler</B> under a synthetic timestamp-bound signature. Nothing is duplicated: the owner still comes ONLY from the account map (keyed by the recipient number, falling back to the business line 19342081400), idempotency is the §96 pair (ext_source «crm_webhook», ext_id = the InfiniReach messageId), the lane is sms_transport, and the instant alert is fired by the server the moment the row is filed, exactly as §96. Non-inbound events are acknowledged and ignored; a validly-signed payload whose fields are not recognized is <B>logged whole and answered 200 (captured)</B>, so no real event is ever lost while its true shape is read from the server logs.</P>
        <P><B>What remains Miguel’s, exactly:</B> in InfiniReach, edit the «CRM SMS» webhook — change its URL to <B>https://claris-lime.vercel.app/api/crm/incoming/infinireach</B> and paste the SAME secret into its Secret field (Amani hands it to him by text, to copy and paste) — then press Test, or send one real text. That proves InfiniReach’s own bytes end to end. The §96 door itself did not move: the phone trigger that speaks its dialect keeps working as before.</P>
        <P><B>Verification:</B> a new InfiniReach suite passes <B>12/12</B> — the documented envelope files with the §96 lane vocabulary, both signature headers and both signature representations pass, a bad or missing signature is 401 before any database touch, the flat shape files, the account fallback holds, a duplicate returns duplicate with no second write, a non-inbound event is ignored, an unrecognized signed payload is captured with nothing filed, and the instant alert fires once with the filed identity. The §96 suites keep passing untouched (signature security <B>6/6</B>, handler <B>17/17</B>) and the ZapClaw suite <B>9/9</B>; TypeScript reports <B>zero errors in the touched files</B>; the production build passes and carries the new route beside the untouched ones. Final proof is Miguel’s phone, as always: his Test on the new URL.</P>
        <P><B>Numbering note:</B> <B>§100 remains reserved</B> for the agent key-validation system (PR #146, Draft). This section is §122 so no number ever moves.</P>
      </Section>
      <Section title="123. THE BOOK RULE FOR EDITING AND DELETING — ANYTHING THAT HAS NOT REACHED THE BOOK IS EDITABLE AND DELETABLE FROM WHEREVER IT IS SEEN; WHAT IS IN THE BOOK IS NEVER EDITED OR DELETED, ONLY COMPENSATED (2026-12-08)">
        <P><B>Miguel's rule (2026-12-08 06:36–06:38 EST, live):</B> every example or wrong transaction/reservation he can see must be <B>editable and deletable by him, from wherever he sees it</B> — as long as it has <B>not reached the Book</B>. If it already reached the Book, it stays locked: the Book IS corrected, but with <B>another entry</B> (a compensating / counter entry), never by editing or deleting the original. This section <B>supersedes the §62 closed-trip lock</B> and this morning's client-account exception: the entry point no longer matters — the Book does.</P>
        <P><B>The case that forced it (verified in the cloud, 2026-12-08):</B> Miguel's CLIENTS tab showed <B>All · 0 / “No clients match”</B> while BOOKINGS showed two trips. Read with the service role: <B>crm_clients holds ZERO rows</B> and crm_reservations holds exactly those two trips, both with <B>client_id NULL</B> — “QA Fresh Client 02” (Completed, 2026-12-06, OWES $3,932.00) and Mr. Shah's (Cancelled, 2026-11-29). They are <B>orphans</B>: born from the panel simulation with a passenger name on the reservation itself and no client file anywhere — not on the phone, not in the cloud. BOOKINGS paints the name from the reservation's own passengerName, which is why the trips showed while no client existed. The client-account door built this morning was a dead end for an orphan: there is no account to open.</P>
        <P><B>The Book mark — the real one the system already enforces, no parallel mark invented:</B> a reservation has reached the Book when it is <B>paid</B> (<B>paid === true</B>). At payment, the financial lock of migration <B>20261201172000</B> (PR #95) freezes its financial fields in the database — only the audited service-role correction path can touch them — and <B>/api/crm/state</B> strips those fields from any device upsert. The QA trip sits exactly before that line: <B>Completed, unpaid, balance in Accounts Receivable, no entry in the Book</B> — so it must be deletable, and now is.</P>
        <P><B>What changed:</B> (1) <B>openReservation</B> no longer blocks a closed trip from any tab — every reservation opens; Trip Detail's closed view stays inert (no stages, no navigation, no messages, no CHARGE). (2) The closed view offers <B>Edit and Delete from ANY tab</B> while the reservation is not in the Book; when it is (paid), it shows the compensating-entry note instead. (3) The full Trip Detail view does the same for its Edit/Delete row. (4) <B>removeReservation</B> refuses a paid reservation with the books message — the same guard pattern as approved/dispatched messages — and <B>openReservationForm</B> refuses to open the editor for one. The predicate lives in one place: <B>isPostedReservation / canEditOrDeleteReservation</B> in lib/crm/stage.ts. Nothing was deleted by the builder: the button is Miguel's, on his phone — including on Mr. Shah's cancelled trip, which is unpaid and therefore under the same rule, untouched until Miguel himself taps it.</P>
        <P><B>How Miguel deletes the QA trip:</B> BOOKINGS → tap the “QA Fresh Client 02” trip → <B>Delete</B> → confirm <B>Delete</B>. The reservation leaves the list and its deletion stays as a pending tombstone until the cloud confirms it, so no pull resurrects it.</P>
      </Section>
      </>
      )}

      <Section title="54. SMS BRIDGE — LIVE STATUS 2026-12-02">
        <P><B>Read first:</B> docs/copiloto-v7-master/ACTIVE-HANDOFF.md. This replaces the “dispatch returns 501” lines above for the phone bridge only.</P>
        <P><B>VERIFIED:</B> production https://claris-lime.vercel.app is commit <B>cf73ca9</B>. A signed ping to <B>POST /api/crm/send/dispatch</B> returns <B>503 crm_api_key_rejected</B>. An unsigned call returns <B>401</B>, so the Samsung secret is loaded. No SMS was sent. Numbers stay <B>9342081400</B> out and <B>9342008109</B> in. The finance database was not used.</P>
        <P><B>BLOCKED / OWNER ACTION:</B> both stored service-role keys are rejected by Copiloto project <B>mimgwleghecseoymgdug</B>. The values cannot be read from here. The real Copiloto service role must be saved as <B>CRM_SUPABASE_SERVICE_ROLE_KEY</B>. Do not print it.</P>
        <P><B>Eight Agent Gateway tables</B> (<B>agent_messages</B>, <B>agent_tasks</B>, and the six beside them) have RLS and no policies. Another agent cannot read a note left there until that key works. The handoff file is the shared record.</P>
        <P><B>Next:</B> valid key, redeploy, signed ping. Only after that, Muse on the Samsung sends one test between those two numbers.</P>
      </Section>

      <p className="mt-6 text-center text-[10px] text-[#F1F5FB]/40">
        {L("Island City Transit · Copiloto procedures manual · update with every rule change", "Island City Transit · Manual de procedimientos de Copiloto · se actualiza con cada cambio de regla")}
      </p>
    </div>
  )
}


function ShareRecord({ label, text }: { label: string; text: string }) {
  return (
    <div className="mt-2 flex flex-wrap gap-2">
      <a href="https://rideobi.com/" target="_blank" rel="noreferrer" className="rounded-lg border border-[var(--n1-border)] bg-[var(--bg-app)] px-3 py-2 text-[12px] font-bold text-[var(--ink)]">Obi</a>
      <button
        type="button"
        className="rounded-lg border border-[var(--n1-border)] bg-[var(--bg-app)] px-3 py-2 text-[12px] font-bold text-[var(--ink)]"
        onClick={() => {
          const url = `${window.location.origin}/docs/copiloto-seguimiento-2026-12-02.pdf`
          const payload = { title: "Copiloto V7 — 2 Dec 2026", text, url }
          if (typeof navigator.share === "function") {
            navigator.share(payload).catch(() => {})
            return
          }
          window.location.href = url
        }}
      >{label}</button>
    </div>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mb-4 rounded-2xl border border-[var(--n1-border)] bg-[var(--s1)] p-3.5">
      <h2 className="mb-2 font-barlow-condensed text-[15px] font-bold tracking-wide text-[var(--ink)]">{title}</h2>
      {children}
    </section>
  )
}

function P({ children }: { children: React.ReactNode }) {
  return <p className="mb-2 text-[12px] leading-relaxed text-[var(--ink)]/75 [overflow-wrap:anywhere] last:mb-0">{children}</p>
}

function B({ children }: { children: React.ReactNode }) {
  return <strong className="font-bold text-[var(--ink)]">{children}</strong>
}

