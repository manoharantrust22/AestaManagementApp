import { V2_NAV } from "./nav";

export type AppChoice = "old" | "v2";

const PREF_KEY = "aesta.app";
const V2_PREFIX = "/v2";
/** Where "Switch to new app" lands when the current page has no v2 version. */
const V2_LANDING = "/v2/site/attendance";
const OLD_LANDING = "/site/dashboard";

function splitQuery(path: string): [string, string] {
  const i = path.search(/[?#]/);
  return i === -1 ? [path, ""] : [path.slice(0, i), path.slice(i)];
}

/** The v2 path for an old page, or null when it has not been rebuilt. */
export function toV2Path(oldPath: string): string | null {
  const [pathname, query] = splitQuery(oldPath);
  const item = V2_NAV.find((n) => n.oldPath === pathname && n.v2Path);
  return item?.v2Path ? item.v2Path + query : null;
}

/** The old-app path for a v2 path (strips `/v2`). */
export function toOldPath(v2Path: string): string {
  const [pathname, query] = splitQuery(v2Path);
  const stripped = pathname.startsWith(V2_PREFIX)
    ? pathname.slice(V2_PREFIX.length)
    : pathname;
  return (stripped === "" || stripped === "/" ? OLD_LANDING : stripped) + query;
}

/** Where the switch button should take the user from `currentPath`. */
export function switchTarget(currentPath: string, to: AppChoice): string {
  if (to === "old") return toOldPath(currentPath);
  return toV2Path(currentPath) ?? V2_LANDING;
}

export function readAppPreference(): AppChoice {
  try {
    return window.localStorage.getItem(PREF_KEY) === "v2" ? "v2" : "old";
  } catch {
    return "old";
  }
}

export function writeAppPreference(choice: AppChoice): void {
  try {
    window.localStorage.setItem(PREF_KEY, choice);
  } catch {
    // Storage blocked (private mode / site data cleared) — the switch still navigates.
  }
}
