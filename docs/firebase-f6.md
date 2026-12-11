# HELPERO F6 · Shared Post & Hire, reviews and notifications

## Data and permissions

- `tasks/{taskId}` keeps the service, municipality, terms and spot count. The exact address is in an owner-only document. The agreed address is carried into each participant-only booking. The task details page shows the client's applicant list or the worker's own application.
- `taskApplications/{taskId}~{workerId}` uses one record per worker per task. The worker can withdraw and reapply while a task is open. The client can decline or hire a pending applicant. Hiring commits the application, task count, Confirmed booking and worker availability together. The agreed rate comes from the worker's application. After the final spot is taken, other pending applicants see **Not selected** from the shared task status.
- Hiring and task chat reuse the participant/category conversation. Gemini's existing **Use draft** action fills the editable service and description. The client must review the complete form before posting.
- `reviews/{bookingId}` uses the booking ID as its unique key. The client can submit and edit the review, and the assigned worker can reply. The directory and worker profile compute the displayed average from the latest 50 reviews. Task photos and review photos remain available in the local browser demo.
- Notifications are derived from authorized task, application, booking and review records. One account cannot write notifications to another account. Read receipts are stored per recipient and event ID. The screen displays the latest 100 authorized events from bounded queries.

The hire uses a Firestore transaction and rules that check the connected writes before commit. [Firestore transaction rules](https://firebase.google.com/docs/firestore/manage-data/transactions)

## Observed acceptance

| Check | Local result |
| --- | --- |
| Post, match and apply | The client posted a two-worker plumbing task. A worker saw the matching lead in a separate Chrome session, opened its notification, applied, withdrew and reapplied. The client opened their application notification to review the applicant. |
| Hire, schedule and chat | The client hired at the worker's proposed ₱725 hourly rate. Both participants opened the same Confirmed booking with GCash and the original address and schedule. The appointment crossed Philippine midnight. Repeating the hire returned its original booking. The hiring thread reused the earlier applicant conversation. |
| Capacity and privacy | Racing two applicants for the last spot produced one additional booking. The third applicant saw Not selected and could not open the winner's booking. Worker sessions could not read another worker's application or the private task address. An unrelated client could not open the task or read another recipient's notification receipts. |
| Reviews and replies | Cancelled and declined bookings rejected the review route. One completed booking accepted one review despite a double click. The worker saw the live rating and replied. The client saw the reply both on the open review and through the notification link after reload. |
| Draft and existing flows | The F4 mock suite used an editable Taglish Gemini suggestion and confirmed the edited description survived shared posting and reload. F1–F5 passed in the emulator environment. |

## Reproduce

From the web checkout, with the Firebase CLI, Java and Playwright setup described in [F1](./firebase-f1.md):

```powershell
firebase emulators:exec --only auth,firestore --project demo-helpero-f1 "node tests/firebase-f6.mjs"
```

The suite provisions synthetic accounts in the emulators and signs them in through separate Chrome sessions. Production rules, composite index creation in the live project, and testing on physical devices belong to release acceptance.
