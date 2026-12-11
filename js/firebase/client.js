import { initializeApp } from "https://www.gstatic.com/firebasejs/12.11.0/firebase-app.js";
import { getAuth, connectAuthEmulator } from "https://www.gstatic.com/firebasejs/12.11.0/firebase-auth.js";
import { getFirestore, connectFirestoreEmulator } from "https://www.gstatic.com/firebasejs/12.11.0/firebase-firestore.js";
import { connectedConfig, emulatorConfig } from "./config.js";

export function initializeFirebase(mode) {
  const emulator = mode === "emulator";
  if (!emulator && mode !== "connected") throw new Error("Unknown Firebase mode.");
  if (emulator && !["127.0.0.1", "localhost", "[::1]"].includes(location.hostname)) {
    throw new Error("Use the emulator mode from a local development server.");
  }
  const config = emulator ? emulatorConfig : connectedConfig;
  if (!config?.apiKey || !config.projectId || !config.appId || (!emulator && config.projectId.startsWith("demo-"))) {
    throw new Error("The team's Firebase web configuration is required.");
  }

  const app = initializeApp(config);
  const auth = getAuth(app);
  const db = getFirestore(app);
  if (emulator) {
    connectAuthEmulator(auth, "http://127.0.0.1:9099");
    connectFirestoreEmulator(db, "127.0.0.1", 8080);
  }
  return { app, auth, db };
}
