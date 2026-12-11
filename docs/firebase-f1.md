# HELPERO Firebase F1 preview

F1 adds a separate Firebase sign-in preview to the current website. It uses the existing hash router and validation components. The normal URL opens the full browser demo. Add `?firebase=emulator` before the hash for local Firebase or `?firebase=connected` for a configured team project.

| Capability | Firebase F1 preview | Original browser demo |
|---|---|---|
| Client and worker sign-in, refresh and sign-out | Firebase Authentication with owner-provisioned accounts | Existing browser accounts |
| Password change and reset | Firebase Auth. The emulator generates a reset link locally. A live inbox is needed to receive a live reset link. | Existing local password and reset flow |
| Role selection and switching | Firestore account lists granted roles. Select or switch among them without changing UID. | Existing role creation and switching |
| Sign-up, onboarding, profiles, avatars, verification and discovery | Pending | Existing local flows |
| Direct Booking, availability, status, search/filtering, reviews and Post & Hire | Pending | Existing local flows |
| Chat and attachments, notifications, accounts and support/reviewer workflows | Pending, apart from the password settings described above | Existing local flows |
| Ask HELPERO and live Gemini | Pending | Existing local classifier and resolver |
| Static legal information | Available | Available |

## Local tests

Use a supported Node release, Firebase CLI and JDK. The tested versions are recorded in the acceptance report. Start emulators from the web repo:

```powershell
firebase emulators:start --only auth,firestore --project demo-helpero-f1
```

In a second terminal, install the Playwright browser driver in a local test environment and run `node tests/firebase-f1.mjs`. For a separate driver install, set `HELPERO_PLAYWRIGHT_PATH` to the absolute path of its `playwright-core/index.mjs`. Set `HELPERO_CHROME` to your Chrome executable or provide Playwright's Chromium binary. Optionally set `HELPERO_SCREENSHOTS` to an output directory. The script serves the web repo on an ephemeral loopback port, creates three unique fictional accounts in the emulator, checks browser and database behavior, and exits. The temporary accounts are discarded when the emulator stops unless deliberately exported. The browser needs access to the pinned SDK modules at `www.gstatic.com`.

## Team-owned Firebase project

1. The project owner signs in at [Firebase Console](https://console.firebase.google.com/), selects or creates a Spark project and registers a web app. For a new Firestore database, confirm its permanent location before creation. Singapore (`asia-southeast1`) is an option for the team in the Philippines. Create the default Standard database in production mode, which starts closed. [Available database locations](https://firebase.google.com/docs/firestore/locations)
2. Under Authentication, enable Email/Password. In Authentication settings, add the Pages hostname `bobemmanuelbarotag-source.github.io` and add `localhost` or `127.0.0.1` only if testing a connected preview from that host. Send the public web SDK configuration from Project Settings so it can replace `connectedConfig` in `js/firebase/config.js`. Keep any private credentials in your own account. [Firebase Auth web setup](https://firebase.google.com/docs/auth/web/start)
3. Use the project's authenticated console or CLI to apply the narrow F1 rules. In an existing database, merge the F1 account rule with the project's approved rules before applying changes. Avoid deploying the empty F1 index list to an existing database with indexes. Under Authentication → Users, add a fictional client, worker and unrelated test account. For each, use the Auth UID as the document ID in the Firestore `accounts` collection. Create `displayName` (string) and `roles` (array of strings, for example one value `client` or `worker`). Application users may read only their own account document. Console/IAM access governs provisioning.
4. Serve the branch locally and open it in two independent browsers using `?firebase=connected#/login/client` and `?firebase=connected#/login/worker`. Confirm sign-in, correct role, refresh, logout and private record isolation against the intended project. Reserve public publishing for the release workflow.
5. For the Gemini feasibility check, use the same project's AI Logic console to inspect the Gemini Developer API free tier and check that web App Check can register the Pages hostname. Record the intended model and any account or plan requirement. The live Gemini call and UI belong to F4. [AI Logic pricing](https://firebase.google.com/docs/ai-logic/pricing) · [App Check for AI Logic](https://firebase.google.com/docs/ai-logic/app-check)

Firebase project console access is separate from Gmail. Whoever owns the project can perform the console steps directly or grant a collaborator product-level project access for the specific changes. The Google AI Pro subscription applies to its own benefits. The Gemini API used by HELPERO has project-level tiers and quotas. [Google AI plans](https://one.google.com/about/google-ai-plans/) · [Gemini API billing](https://ai.google.dev/gemini-api/docs/billing)

## F1 acceptance

Baseline `11c2f93` matched GitHub `main` at review. Test environment was Chrome on Windows with Node 24.24.0, Firebase CLI 15.39.0, Firestore Emulator 1.22.0, JDK 26.0.2 and Playwright 1.66.0.

| Check | Status | Observed |
|---|---|---|
| Original browser demo at phone and desktop widths | Pass | Landing loaded at 375 px and 1280 px without horizontal scroll. |
| Existing assistant tests | Pass | 15 of 15 development test groups passed. |
| Independent Client and Worker sessions | Pass · emulator | Two isolated Chrome contexts signed in under distinct Firebase UIDs and retained them after refresh. |
| Protected routes and logout | Pass · emulator | Signed-out account deep link returned to entry. Sign-out cleared the client session and the worker stayed signed in. |
| Account privacy | Pass · emulator | Owner read succeeded. Other signed-in user and signed-out read attempts were denied. Listing and client-side deletion were denied. |
| Credential and role controls | Pass · emulator | Wrong password was rejected. Password change and subsequent sign-in worked. Firebase generated an emulator reset link. A provisioned dual-role account retained its selected role on refresh and lacked admin access. |
| Live Auth and private routes | Pass · live project | Client, Worker and Observer signed into three isolated Chrome contexts at 375, 1280 and 768 px. Each session restored its UID on refresh. Client logout blocked the account deep link and left the Worker session signed in. |
| Live Firestore account rules | Pass · live project | Both owner reads succeeded. An unrelated account, the other role and a signed-out request could not read another account. Listing and a delete request on a synthetic probe path were denied. |
| Live password reset email delivery | Not run | The live fixtures use synthetic email addresses. Reset-link generation passed in the emulator. |
| Gemini provider feasibility | Pass · console | Firebase AI Logic offers the Gemini Developer API with a no-cost option on Spark. Model availability, App Check registration and a real Gemini response are F4 checks. |

The connected preview uses project `helpero-8ba0b` and its default Standard Firestore database in Singapore. The published Firestore rules allow each signed-in user to get only their own account document. The three live F1 fixture accounts are synthetic. The GitHub Pages release remains outside this phase. Open the branch on a local server with `?firebase=connected#/login/client` or `?firebase=connected#/login/worker`.
