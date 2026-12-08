const storageKey = "helpero.demo.v1";

export async function initializeStore(createSeed) {
  if (readState()) return;
  const seed = await createSeed();
  if (!readState()) saveState(seed);
}

export function readState() {
  const raw = sessionStorage.getItem(storageKey);
  if (raw === null) return null;
  const state = JSON.parse(raw);
  if (state.schemaVersion !== 1 || !Array.isArray(state.users)) {
    throw new Error("HELPERO demo data could not be loaded.");
  }
  return state;
}

function saveState(state) {
  sessionStorage.setItem(storageKey, JSON.stringify(state));
}

export function updateState(apply) {
  const next = readState();
  if (!next) throw new Error("HELPERO demo data is unavailable.");
  const result = apply(next);
  saveState(next);
  return result;
}

export function activeUser(state) {
  return state?.users.find(user => user.id === state.activeUserId);
}

export function userById(state, id) {
  return state?.users.find(user => user.id === id);
}
