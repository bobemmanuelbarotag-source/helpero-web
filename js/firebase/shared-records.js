import { onSnapshot, runTransaction } from "https://www.gstatic.com/firebasejs/12.11.0/firebase-firestore.js";
import { InputError } from "../domain.js";
import { firstError } from "../validation.js";

export const record = snapshot => snapshot.exists() ? { ...snapshot.data(), id: snapshot.id } : null;
export const rows = snapshot => snapshot.docs.map(record);

export function watch(ref, transform, receive, fail, signal) {
  if (signal.aborted) return;
  const stop = onSnapshot(ref, { includeMetadataChanges: true }, snapshot => {
    if (!signal.aborted && !snapshot.metadata.fromCache && !snapshot.metadata.hasPendingWrites) receive(transform(snapshot));
  }, error => { if (!signal.aborted) fail(error); });
  signal.addEventListener("abort", stop, { once: true });
}

export function validateShared(values, rules) {
  const issue = firstError(values, rules);
  if (issue) throw new InputError(issue.message, issue.field);
}

export async function changeShared(db, work, retryCreate = false) {
  if (!navigator.onLine) throw new InputError("Reconnect before saving.");
  try {
    try {
      return await runTransaction(db, work);
    } catch (error) {
      if (!retryCreate || !["already-exists", "permission-denied"].includes(error.code)) throw error;
      return await runTransaction(db, work);
    }
  } catch (error) {
    if (error instanceof InputError) throw error;
    if (error.code === "permission-denied") throw new InputError("This action is unavailable for your account or the record changed.");
    throw new InputError("Could not save to Firestore. Try again when connected.");
  }
}
