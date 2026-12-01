# Trip Detail — Visual Proposal & Approval Gate (2026-11-30)

Status: **VISUAL PROPOSAL ONLY — NOT APPROVED FOR IMPLEMENTATION**  
Target: PR #91, `feat/copiloto-v7-trip-detail-handout`  
Source of truth: original three-page PDF “Copiloto V7 - Trip Detail - Instrucciones para el constructor”; existing Trip Detail screenshot; supplemental mockup reference supplied in chat.  
Scope: Trip Detail page only. Preserve current dark navy Copiloto styling, typography, colors, structure and functioning behavior; make only scoped changes.

## Source PDF — required changes (must not be silently altered)

1. Flight check prominent above pickup; status colors: green Landed, yellow Delayed, red Cancelled (do not proceed); after Completed hide control and retain flight status/time as text.
2. Two ready navigation controls: Navigate to Pickup and Navigate to Destination; Waze/Google Maps choice and launch selected app without manual typing.
3. ETA messaging, including traffic only if provider actually supports traffic. Example in PDF is illustrative.
4. Tip field separate from Fare.
5. Display passenger count and luggage count.
6. Waiting timer after flight landing; display elapsed landed/waiting time as applicable.
7. Vehicle/plate identification for passenger to find driver; NOT GPS.
8. Quick message specified: “Ya llegué, estoy en Terminal 8.” PDF says one tap; any send action must be explicitly scoped and authorized; do not send messages during development.
9. Receipt always accessible: Create receipt if absent; if present, print and resend via WhatsApp/SMS/email. Receipt fields: name, date, from, to, total, cash, tolls, tip.
10. Avoid duplicated Total and Cash values. Hide Tolls $0 and Change $0; show these only when >0.

## GPS behavior (required)

- Mode 1: Upcoming / en route to pickup; show driver, pickup and destination on map; pickup navigation. At proximity under 100 m, offer Arrived / Start Trip only after server-side validation.
- Mode 2: after Arrived / Start Trip, navigate to destination and show destination route.
- Completed: route controls become FULL ROUTE, view-only (no operational navigation).
- Addresses preloaded; one tap to select Waze or Google Maps.

## Additional PDF requirements

- Full address, readable, two lines, not truncated.
- One date and one time presentation, avoiding duplicate display.
- Back behaves as Trips arrow.
- Darker detail background as specified, within existing design palette.
- One pin icon per address.
- FULL ROUTE large button.
- Call button beside passenger name.
- Add Photo and Add Note controls when empty.
- Edit and Delete at bottom, separate; Delete confirmation.
- Preferential Rate label should be “Special Price”/“Precio especial” or omitted when it does not change price.
- Preserve passenger name clarity, origin/destination clarity, Fare structure, green PAID Cash treatment, and bottom Completed status selector.

## Supplemental image/mockup interpretation (not source requirements)

The user's supplemental reference suggests a more operational grouping: passenger/phone, vehicle and flight, route/map, stage timeline, compact passengers/luggage/fare/tolls summary, photo access, and bottom quick actions. The generated visual concept explores this grouping in dark navy.

**The generated concept is illustrative, not a faithful pixel rendering or implementation.** It contains known visual inaccuracies that must not be copied literally:
- flight statuses should not all appear as simultaneously active options unless the UI represents a deliberate selector; present the actual current state clearly;
- values, passenger, vehicle, flight, fare and elapsed time shown are placeholders;
- avoid duplicate Receipt access if both a persistent receipt panel and bottom action are not needed;
- GPS stage transitions, timer, provider, and sharing state must be real and verified, never visually fabricated.

## Proposed layout for review

1. Header: Trips back arrow; Trip Detail title; FULL ROUTE only in its valid state/phase.
2. Passenger block: name, call, passenger count, luggage, Trip ID.
3. Vehicle / flight block: vehicle, plate, flight, flight check/status and landed-time text after Completed.
4. Map and addresses: complete pickup and destination; one pin per address.
5. Navigation controls: stage-aware Navigate to Pickup OR Navigate to Destination, plus app/provider choice; do not show conflicting operational controls.
6. ETA row: honest ETA source/traffic label; no unsupported traffic claim.
7. Trip timeline: en route, arrival/wait, passenger onboard, destination, completion; clear active next action.
8. Fare summary: Total, Cash/payment status, Tip separately; hide zero Toll/change fields; avoid duplicate values.
9. Documentation: Add Photo/Add Note empty-state CTAs; photos and notes accessible.
10. Receipt: persistent access, Create if absent, Print/share draft controls if present, required receipt fields.
11. Quick actions: message, tip, receipt, more only if these are non-duplicative and fit.
12. Edit/Delete at bottom; destructive confirmation.

## Suggested supplementary engineering/UX safeguards (recommendations, not PDF requirements)

- State consistency and persistence across refresh/session; no success state without confirmed server response.
- GPS arrival validation server-side and explicit permission/privacy boundaries.
- Timer reconstructed from persisted timestamps.
- Prevent duplicate actions/events on retry.
- Auditable state changes and receipt generation.
- Traffic-aware ETA only when provider capability verified; label fallback estimates honestly.
- Large touch targets, clear accessible labels and mobile-safe spacing.
- Progressive disclosure for secondary information without changing the overall page identity.
- Location sharing is **not assumed to be required or implemented**. The reference shows sharing, but adding it requires separate verified consent, provider, privacy, stop-sharing and authorization scope.

## Approval gate

No code changes based on this proposal until the user approves the visual/functional scope. Upon approval, implement only the approved items on PR #91's existing branch, inspect the diff to ensure no unrelated files/behavior changed, run relevant synthetic tests/type checks/build and visual QA when preview is available, update the How This Works screen and master continuity documentation with evidence and remaining gates. Do not merge, deploy production, use live customer data, send real messages, process payments, or change access/RLS without explicit authorization.

## Continuity — next session

1. Read this proposal and original PDF before code work.
2. Re-open PR #91 and its latest diff/CI/preview state; do not assume previous CI results are current.
3. Await/verify user's visual approval (the proposal in this document is the approval reference).
4. Implement the approved scope surgically in `feat/copiloto-v7-trip-detail-handout`.
5. Validate navigation stage transitions, flight control, receipt behavior, photos/notes, fare zero suppression, delete confirmation and visual parity using synthetic data.
6. Document actual evidence, test run IDs, screenshots/preview status, and any permission gate; update `components/copiloto/how-it-works-screen.tsx` and `docs/copiloto-v7-master/` as required.
7. Keep PR #90 untouched; do not merge PR #91 or deploy Production without explicit user authorization.

