import {
  EmailAuthProvider, onAuthStateChanged, reauthenticateWithCredential, sendPasswordResetEmail,
  signInWithEmailAndPassword, signOut, updatePassword,
} from "https://www.gstatic.com/firebasejs/12.11.0/firebase-auth.js";
import { doc, getDocFromServer } from "https://www.gstatic.com/firebasejs/12.11.0/firebase-firestore.js";
import { InputError } from "../domain.js";
import { isRole, normalizeEmail } from "../validation.js";

export function createAuthSession({ auth, db }) {
  let user;
  let error;
  let revision = 0;
  let preferredRole;
  let notify = () => {};

  function changeIdentity(identity) {
    const currentRevision = ++revision;
    const requestedRole = preferredRole;
    preferredRole = undefined;
    const hadPrivateView = Boolean(user);
    user = undefined;
    error = undefined;
    if (!identity) {
      notify();
      return;
    }
    if (hadPrivateView) notify();

    return (async () => {
      try {
        const record = await getDocFromServer(doc(db, "accounts", identity.uid));
        if (currentRevision !== revision || auth.currentUser?.uid !== identity.uid) return;
        const account = record.data();
        const roles = Array.isArray(account?.roles) ? [...new Set(account.roles.filter(isRole))] : [];
        if (!roles.length) {
          error = "This account needs a Client or Worker role from the project owner.";
          return;
        }
        const stored = sessionStorage.getItem("helpero.firebase.role." + identity.uid);
        const role = [requestedRole, stored].find(value => roles.includes(value)) ?? roles[0];
        user = { id: identity.uid, name: account.displayName || "Demo member", roles, role, bookingVerified: account.bookingVerified === true };
        sessionStorage.setItem("helpero.firebase.role." + identity.uid, role);
      } catch {
        if (currentRevision === revision) {
          user = undefined;
          error = "Could not load your Firebase account. Retry after checking the connection.";
        }
      } finally {
        if (currentRevision === revision) notify();
      }
    })();
  }

  async function signIn(role, { email, password }) {
    if (auth.currentUser) throw new InputError("Sign out of the current account first.");
    preferredRole = role;
    try {
      await signInWithEmailAndPassword(auth, normalizeEmail(email), password);
    } catch (failure) {
      preferredRole = undefined;
      if (failure.code === "auth/network-request-failed") throw new InputError("Could not reach Firebase. Check the connection.");
      if (failure.code === "auth/too-many-requests") throw new InputError("Too many attempts. Try again in a few minutes.");
      throw new InputError("Could not sign in with that email and password.");
    }
  }

  return {
    restore() {
      return new Promise(resolve => {
        onAuthStateChanged(auth, async identity => {
          await changeIdentity(identity);
          resolve();
        });
      });
    },
    onChange(listener) { notify = listener; },
    issue() { return error; },
    retry() { changeIdentity(auth.currentUser); },
    state() {
      const current = auth.currentUser?.uid === user?.id ? user : undefined;
      return { users: current ? [current] : [], activeUserId: current?.id ?? null };
    },
    signIn,
    requestReset(email) {
      return sendPasswordResetEmail(auth, normalizeEmail(email)).catch(failure => {
        if (failure.code !== "auth/user-not-found") throw failure;
      });
    },
    async changePassword({ currentPassword, newPassword }) {
      const identity = auth.currentUser;
      if (!identity?.email || user?.id !== identity.uid) throw new InputError("Sign in again to change your password.");
      try {
        await reauthenticateWithCredential(identity, EmailAuthProvider.credential(identity.email, currentPassword));
        await updatePassword(identity, newPassword);
      } catch (failure) {
        if (["auth/invalid-credential", "auth/wrong-password"].includes(failure.code)) {
          throw new InputError("Check your current password and try again.", "currentPassword");
        }
        throw failure;
      }
    },
    switchRole(nextRole) {
      if (auth.currentUser?.uid !== user?.id || !user?.roles.includes(nextRole)) return;
      sessionStorage.setItem("helpero.firebase.role." + user.id, nextRole);
      user = { ...user, role: nextRole };
      notify();
    },
    logout: () => signOut(auth),
  };
}
