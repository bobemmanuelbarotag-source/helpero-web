# HELPERO F3 · Direct Booking

**Acceptance environment.** Local Firebase Auth and Firestore emulators, isolated Chrome contexts for the Client, Worker and unrelated Observer. The Client used a 375 px viewport and the Worker used 1280 px. The Firebase console showed the published F1 rules. F3 remains in the local web checkout.

## What passed

| Check | Observed |
|---|---|
| Direct Booking across sessions | The Client submitted a request for a verified and available worker. The Worker saw **Pending Confirmation** in the open Bookings list, opened the same booking, and accepted. The Client saw **Confirmed** on the open details page. |
| Retry and booking isolation | Two Worker tabs confirmed concurrently and the history contained exactly one confirmation. The unrelated account could not open the booking or list all bookings. A client-side attempt to set Confirmed directly was denied. |
| Job lifecycle | Both views agreed through On the way, Arrived, In progress, Awaiting Confirmation and Completed. Recording a demo Cash payment updated the other session. |
| Decline, cancel and conflicts | A worker decline and a client cancellation released the slot. Two clients raced for windows that overlapped across Philippine midnight, and exactly one booked. The other client could retry successfully once the slot was released. |
| Negotiation and problem report | Changing the scheduled time on a confirmed booking required worker reconfirmation. Accepting a counter-offer confirmed the revised terms, and a problem report appeared as Disputed in both sessions. |
| Expiry | Simulated elapsed deadlines exercised pending expiry, release of that time slot, and auto-completion after the client's confirmation deadline. |
| Ask HELPERO | The existing classifier and booking resolver answered a typed status question from the participant's live booking snapshot. The answer changed when the booking completed. |
| Regression | F1 and F2 passed with the F3 rules, including all 15 assistant test groups. Both booking details viewports fit horizontally. |

## Implementation

- The Firebase preview exposes `#/book/:workerId`, `#/bookings`, `#/booking/:bookingId` and booking questions in `#/assistant`. The existing browser demo and its original routes are preserved.
- A booking stores participants, service, terms, status and activity history. Scoped queries load up to 50 records for the signed-in role. The Firebase client checks the current date and Philippine time, hourly rate, duration, payment method, Camarines Norte address, and role eligibility. Firestore rules independently protect these terms and the allowed status transitions. The municipality/barangay allowlist in the rules mirrors `js/data/locations.js`.
- Availability is a sorted set of busy intervals per worker and Philippine day. A booking that crosses midnight reserves both affected days. Only the linked booking can change its entries. Firestore transactions commit the booking, activity entry and affected days as one operation. The availability records carry times and opaque booking IDs.
- For future live testing, a trusted project operator must set `bookingVerified: true` in the designated fictional client's `accounts/{uid}` document. The worker must have an approved profile, offer the chosen skill and be available. The test sets these fields only on emulator fixtures.
- The Firebase preview records payment status, and reports disputes for later review. The original local demo retains its weekly availability editor, address book, chat, notifications, and other legacy features. The connected F3 views use the F2 availability toggle and booking schedule, with expiry and auto-completion checked while a participant's list or detail view is open. Scheduled background jobs and a connected reviewer queue were outside this local test.

## Reproduce

From the web checkout, with the same CLI, Java and Playwright driver as [F1](./firebase-f1.md):

```powershell
firebase emulators:exec --only auth,firestore --project demo-helpero-f1 "node tests/firebase-f3.mjs"
```

The script creates disposable accounts in the emulator. Live configuration, composite index creation on the real project, and a phone-to-laptop run are release checks.
