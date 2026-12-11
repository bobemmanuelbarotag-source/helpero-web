# HELPERO F2 acceptance · Shared profiles and avatars

**Result:** Pass against the Firebase emulators on 11 December 2026. Tests used isolated Client, Worker and Observer Chrome sessions on one Windows PC. The linked Spark project still showed the F1 account rules. Live Firebase and physical-device checks are pending a release.

## Profile routes

- **Account Settings** (`#/account`) edits the shared display name, bio, municipality and photo. Worker mode adds skills and availability. A separate form stores the optional private phone and address. Firebase email/password credentials remain under Authentication.
- **My Profile** (`#/profile`) shows the current account's shared identity. After the first save, it provides a link another signed-in HELPERO member can open to see the same profile.
- **Find Workers** (`#/workers` and `#/workers/:categoryId`) lists available workers with owner-approved verification and completed worker setup. The worker can edit availability, skills and municipality. Only a trusted operator may approve a listing. A category filter uses the existing HELPERO categories.
- **Worker Profile** (`#/worker/:workerId`) reads the same public fields and photo by UID. It updates while the page is open. Chat and bookings are still handled by their later phases in the Firebase preview.

## Data and access

- `profiles/{uid}` holds display fields. `directoryApproved` is a trusted field. For the emulated demonstration, a trusted fixture grants that flag to the synthetic worker. When setting up an authorized live demo, the project owner should grant it only after verification, worker role, setup and terms are confirmed for the designated demo worker. Existing F1 accounts can create their shared profile through Account Settings.
- `avatars/{uid}` stores one JPEG derivative with a server revision. It uses the same UID across replacement, caps the long edge at 256 px and stores at most 160 KiB. The image field is excluded from indexing. The UI accepts JPEG, PNG and WebP inputs up to 10 MiB. Initials appear after removal or if a photo cannot load.
- `accounts/{uid}/private/contact` holds the optional private address and normalized PH mobile number. `phoneClaims` reserves a phone in the same transaction as the contact save. A change or removal releases the old claim. The collection denies client reads and listing. Existing Firebase Auth rules continue handling account identity and email uniqueness.
- Shared-data subscriptions use server-confirmed snapshots. Profile changes and photo writes are atomic. Listeners and photo URLs are released during navigation and sign-out.

## What passed

| Check | Observation |
|---|---|
| Worker edit sync | The client directory updated to the worker's new name, municipality and JPEG. Worker details updated while open. Filtering by category and changing availability showed the right worker and empty states. |
| Client edit sync | The worker opened the client's shared profile link and saw a name change and replacement photo while the page was open. |
| Avatar lifecycle | A 1024 × 768 PNG became a 256 × 192 JPEG. Worker photo replacement and removal survived refresh. Initials appeared after removal. Oversized input and a write exceeding the Firestore byte limit were rejected. |
| Account isolation | Signed-out requests could not read a profile or avatar. The observer could not read another user's private phone or address, edit another profile, remove another photo or read phone claims. Workers could not grant themselves listing approval or an administrator role. |
| Phone uniqueness | Local `09` input normalized to `+639`. A second account could claim the number only after the first released it. |
| Sign-in and navigation | A dual-role account kept its profile when switching roles. Logging out cleared the session and blocked the shared route. Account Settings fit 320, 375 and 768 px. Worker and client flows ran at 1280 and 375 px respectively. |
| Regression | Original demo launch and F1 authentication/authorization tests passed. All 15 existing assistant test groups passed. |

## Reproduce locally

With the Firebase CLI, Node, a supported Java JDK, and the Playwright driver set up as in [F1](./firebase-f1.md), run from the web checkout:

```powershell
firebase emulators:exec --only auth,firestore --project demo-helpero-f1 "node tests/firebase-f2.mjs"
```

The script creates disposable fixtures only within the loopback emulator project. It opens separate browser storage contexts and verifies actual Firestore reads and writes. Deploying hosting, F2 rules or indexes and testing on physical devices are separate release steps.
