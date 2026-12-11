# HELPERO F5 · Shared private text chat

## Implementation

- The Firebase preview uses Firestore for the `#/messages` inbox and `#/chat/:conversationId` threads. Both participants can open the thread from booking details. Verified clients can also start a conversation from an eligible worker's profile. Each client, worker and service category shares one stable conversation ID.
- Firestore rules restrict the inbox and message history to participants and validate both participants' block status when sending. Transactions save messages, inbox previews and unread counts together. A repeat send with the same ID resolves to the original message.
- The composer keeps unsent text in memory for the active account and role. It shows sending feedback until Firestore acknowledges the write. The thread loads the latest 25 messages and offers older pages. The inbox loads up to 50 threads.
- The inbox and thread subscribe to the current display name and shared avatar. The browser demo retains its photo and attachment flow. Connected chat shares text and avatars.

## Acceptance results

| Check | Observed |
| --- | --- |
| Client-to-worker chat and reply | The client sent a Taglish message at 375 px. The worker saw one unread message, opened the thread and replied at 1280 px. The client saw the reply. Both sessions showed the same ordered history after reload. Opening from the inbox cleared each recipient's unread count. |
| Conversation identity | Both participants opened the same plumbing conversation concurrently from booking details. Opening from the worker profile reused it. A different service opened a separate thread. |
| Retry, draft and blocking | Two concurrent sends of the same ID produced one message and one unread increment. An offline send retained the draft. Sender deletion replaced the text and adjusted the unread count. A block stopped sending and unblocking restored it. |
| Private access | The third account had an empty inbox. Firestore denied its attempt to read the conversation, list conversations or messages, or write a message. Signing in as that account in the client's browser also showed an empty inbox and blocked the old conversation URL. |
| Profiles, history and layout | The worker saw the client's new display name and avatar without reloading. The thread loaded 25 recent messages and recovered all 31 in order after requesting older messages. Chat fit at 320 and 1280 px. |

## Reproduce

From the web checkout, with the same Firebase CLI, Java and Playwright setup as [F1](./firebase-f1.md):

```powershell
firebase emulators:exec --only auth,firestore --project demo-helpero-f1 "node tests/firebase-f5.mjs"
```

The script uses disposable emulator accounts and three isolated Chrome sessions on one machine. A physical phone-to-computer test and verification of the live composite indexes belong to release acceptance.
