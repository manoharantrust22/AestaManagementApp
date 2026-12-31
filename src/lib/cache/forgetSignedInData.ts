import { clearPersistedCache } from "./persistor";

/** Lists saved on the phone that belong to the person who was signed in. */
const PERSONAL_KEYS = ["cachedSites", "cachedCompanies"];

/**
 * Remove the previous person's saved data from this phone at sign-out, so the
 * next person to sign in on a shared phone never sees it. The last chosen site
 * is kept: it is only an id, and access to it is checked again on sign-in.
 */
export async function forgetSignedInData(): Promise<void> {
  if (typeof window === "undefined") return;
  for (const storage of [window.localStorage, window.sessionStorage]) {
    for (const key of PERSONAL_KEYS) {
      try {
        storage.removeItem(key);
      } catch {
        // Storage can be blocked in private windows; nothing was saved then.
      }
    }
  }
  await clearPersistedCache();
}
