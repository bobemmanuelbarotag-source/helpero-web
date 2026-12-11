# HELPERO F4 · Ask HELPERO and task drafting

## Scope

The blue Ask HELPERO launcher opens a right-side keyboard-accessible chat panel on desktop and a full-width panel on small phones. Signed-in users can also open the existing `#/assistant` URL. Both surfaces use the same controller. Client drafts live in memory for the active identity and keep their category and description while navigating. Opening or closing the panel leaves the surrounding form in place.

**Ask about HELPERO** uses the existing classifier, FAQ answers and participant-only booking data where Firebase is connected. **Help me write a task** is available to clients. It validates the model's category and description and displays them as a suggestion. **Use draft** fills only the editable category and description fields. In the Firebase preview, **Review draft** validates those fields. F6 adds saving and publishing shared tasks. The original browser demo retains its task-posting workflow and manual input.

The Gemini adapter selects `gemini-3.5-flash-lite` via Firebase AI Logic and the Gemini Developer API. It sends the typed job wording and category choices, asks for structured JSON, bounds requests and handles failures. The request excludes booking records, profile data, chat, pricing and credentials. Clients can switch to manual entry after a quota, connection or response error. The emulator and original browser demo use manual entry by default.

## Local acceptance

| Check | Result |
|---|---|
| Taglish and English draft flow | Browser tests exercised the actual adapter and UI using mocked Gemini SDK responses. The Taglish kitchen-faucet draft selected Plumbing, populated the description, and accepted a user edit before review. |
| Fall back safely | An unknown category was rejected. Simulated quota and offline errors left manual task entry available. Duplicate clicks were disabled during generation. |
| Account scope | Workers could open booking help. Their drawer offered no task drafting, and direct access to the client draft route was denied. |
| Responsive and keyboard behavior | The drawer opened at 320, 375, 768 and 1280 px without horizontal scrolling. Close and Escape preserved the form and restored focus. |
| Regression | All 15 existing assistant test groups and the F3 cross-session booking suite passed. |
| Real Gemini generation | Pass on Spark. The registered reCAPTCHA Enterprise provider exchanged a real App Check token with HTTP 200. Two Firebase AI Logic requests to `gemini-3.5-flash-lite` returned HTTP 200. English and Taglish both selected Plumbing. I applied each draft, edited its text, and passed Review draft. |
| Public hostname | The isolated Chrome session loaded local F4 files at the authorized GitHub Pages origin. Live Firebase Auth, App Check and AI Logic handled the calls. The hosted GitHub Pages copy was outside the test. |

## Verification

Run from the web checkout with the emulator and browser driver setup described in [F1](./firebase-f1.md):

```powershell
firebase emulators:exec --only auth,firestore --project demo-helpero-f1 "node tests/firebase-f4.mjs"
```

HELPERO Web is registered with the domain-restricted, score-based **HELPERO Web App Check** key. The public site key is in `js/firebase/config.js`. AI Logic uses Basic enforcement and the project is on Spark. The pinned Firebase SDK rejected the combined response schema and JSON MIME options. The adapter now requests JSON with explicit field instructions and validates the category and description before displaying the draft. For a separate loopback-only run, use a registered debug token injected before the SDK initializes and keep it out of tracked files. [AI Logic pricing](https://firebase.google.com/docs/ai-logic/pricing) · [App Check setup](https://firebase.google.com/docs/ai-logic/app-check) · [Local debug provider](https://firebase.google.com/docs/app-check/web/debug-provider)

Sign in to the local connected preview as a fictional client. Generate one English job draft and one Taglish kitchen-faucet draft, then click **Use draft**, edit the text and click **Review draft**. Record the actual model, output, origin and App Check behavior separately from fixture results.

## Live sample outputs

- English, Plumbing. “Check the kitchen faucet and fix the leak.”
- Taglish, Plumbing. “May tumutulong gripo sa kusina. Kailangan ng tubero para i-check at ayusin ang leak.”

Verified on 11 December 2026. The live check used one fictional client and two fictional task prompts. It applied and reviewed the drafts without publishing tasks.