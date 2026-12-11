import {
  Bytes, collection, doc, getDocFromServer, limit, onSnapshot, query, runTransaction,
  serverTimestamp, where,
} from "https://www.gstatic.com/firebasejs/12.11.0/firebase-firestore.js";

import { categoryMatches, categories } from "../data/categories.js";
import { barangaysByMunicipality, municipalities } from "../data/locations.js";
import { InputError } from "../domain.js";
import { firstError, normalizeMobile, signupRules, workerDetailRules } from "../validation.js";

const maxAvatarBytes = 160 * 1024;
const maxSourceBytes = 10 * 1024 * 1024;
const nameRule = signupRules([]).name;

function profileDefaults(name = "") {
  return { displayName: name, about: "", municipality: "", skillIds: [], available: false, directoryApproved: false };
}

function contactDefaults() {
  return { phone: "", municipality: "", barangay: "", street: "" };
}

export function isListedWorker(profile) {
  return profile?.directoryApproved === true && profile.available === true && profile.skillIds?.length > 0;
}

function validate(values, rules) {
  const error = firstError(values, rules);
  if (error) throw new InputError(error.message, error.field);
}

export function createProfileRepository(db) {
  const profileRef = uid => doc(db, "profiles", uid);
  const avatarRef = uid => doc(db, "avatars", uid);
  const contactRef = uid => doc(db, "accounts", uid, "private", "contact");
  const claimRef = phone => doc(db, "phoneClaims", phone);

  function listen(target, onData, onError, signal) {
    if (signal.aborted) return;
    const stop = onSnapshot(target, { includeMetadataChanges: true }, snapshot => {
      if (!signal.aborted && !snapshot.metadata.hasPendingWrites && !snapshot.metadata.fromCache) onData(snapshot);
    }, error => {
      if (!signal.aborted) onError(error);
    });
    signal.addEventListener("abort", stop, { once: true });
  }

  return {
    async editorData(user) {
      const [profile, contact] = await Promise.all([
        getDocFromServer(profileRef(user.id)),
        getDocFromServer(contactRef(user.id)),
      ]);
      return {
        profile: { ...profileDefaults(user.name), ...profile.data() },
        contact: { ...contactDefaults(), ...contact.data() },
      };
    },
    watchProfile(uid, onData, onError, signal) {
      listen(profileRef(uid), snapshot => onData(snapshot.data()), onError, signal);
    },
    watchAvatar(uid, onData, onError, signal) {
      listen(avatarRef(uid), snapshot => onData(snapshot.data()), onError, signal);
    },
    watchDirectory(categoryId, onData, onError, signal) {
      const workers = query(collection(db, "profiles"), where("directoryApproved", "==", true),
        where("available", "==", true), limit(25));
      listen(workers, snapshot => {
        const matches = snapshot.docs.map(item => ({ ...item.data(), id: item.id }))
          .filter(item => isListedWorker(item) && (!categoryId || categoryMatches(item, categoryId)))
          .sort((a, b) => a.displayName.localeCompare(b.displayName));
        onData(matches);
      }, onError, signal);
    },
    async saveProfile(user, values, avatarEdit) {
      validate(values, {
        displayName: ({ displayName }) => nameRule({ name: displayName }) ||
          (displayName.trim().length > 80 ? "Keep your name under 81 characters." : ""),
        about: values => workerDetailRules.about(values) || (values.about.trim().length > 300 ? "Keep your bio under 301 characters." : ""),
        municipality: ({ municipality }) => municipality === "" || municipalities.includes(municipality) ? "" : "Choose a municipality.",
      });
      const fields = { displayName: values.displayName.trim(), about: values.about.trim(), municipality: values.municipality };
      if (user.role === "worker") {
        const skillIds = [...new Set(values.skillIds)];
        if (!skillIds.every(id => categories.some(category => category.id === id))) throw new InputError("Choose skills from the list.");
        if (values.available && (!skillIds.length || !values.municipality)) {
          throw new InputError("Choose a municipality and at least one skill before turning on availability.");
        }
        Object.assign(fields, { skillIds, available: values.available });
      }
      if (!navigator.onLine) throw new InputError("Connect to the internet before saving your profile.");

      const target = profileRef(user.id);
      await runTransaction(db, async transaction => {
        const previous = (await transaction.get(target)).data();
        const next = { ...profileDefaults(), ...previous, ...fields };
        if (next.available && !next.municipality) throw new InputError("Choose a municipality for your worker listing.", "municipality");
        transaction.set(target, next);
        if (avatarEdit === null) transaction.delete(avatarRef(user.id));
        else if (avatarEdit) {
          transaction.set(avatarRef(user.id), {
            image: Bytes.fromUint8Array(avatarEdit), mime: "image/jpeg", revision: serverTimestamp(),
          });
        }
      });
    },
    async saveContact(uid, values) {
      const phone = normalizeMobile(values.phone);
      if (values.phone.trim() && !phone) throw new InputError("Enter a valid PH mobile number, such as 09171234567.", "phone");
      const { municipality, barangay } = values;
      const street = values.street.trim();
      if (municipality || barangay || street) {
        if (!municipalities.includes(municipality)) throw new InputError("Choose a municipality.", "contactMunicipality");
        if (!barangaysByMunicipality[municipality]?.includes(barangay)) {
          throw new InputError("Choose a barangay in your municipality.", "barangay");
        }
        if (street.length < 3 || street.length > 150) throw new InputError("Enter a street address with 3 to 150 characters.", "street");
      }
      if (!navigator.onLine) throw new InputError("Connect to the internet before saving your contact details.");

      const target = contactRef(uid);
      try {
        await runTransaction(db, async transaction => {
          const previous = (await transaction.get(target)).data();
          const oldPhone = previous?.phone || "";
          if (oldPhone !== phone) {
            if (oldPhone) transaction.delete(claimRef(oldPhone));
            if (phone) transaction.set(claimRef(phone), { uid });
          }
          transaction.set(target, { phone, municipality, barangay, street });
        });
      } catch (error) {
        // A conflicting reservation is opaque to the caller. Privileged records are never queried.
        if (error.code === "permission-denied" && phone) {
          throw new InputError("Could not save this number. It may already belong to another account.", "phone");
        }
        throw error;
      }
    },
  };
}

export async function resizeAvatar(file) {
  if (!file?.size || !["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    throw new InputError("Choose a JPEG, PNG or WebP photo.", "photo");
  }
  if (file.size > maxSourceBytes) throw new InputError("Choose a photo no larger than 10 MB.", "photo");

  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 256 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.85, 0.65, 0.45]) {
      const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/jpeg", quality));
      if (blob?.type === "image/jpeg" && blob.size <= maxAvatarBytes) {
        return new Uint8Array(await blob.arrayBuffer());
      }
    }
    throw new InputError("This photo is too large after resizing. Choose a smaller photo.", "photo");
  } catch (error) {
    if (error instanceof InputError) throw error;
    throw new InputError("Could not open this photo. Choose another image.", "photo");
  } finally {
    bitmap?.close();
  }
}
