// The edit token is the teacher's only credential. It lives in the private edit link's
// #fragment (never sent to servers or logs) and is mirrored to localStorage for convenience.
// localStorage can throw (private mode, blocked cookies), so every access is wrapped.

const key = (id: string) => `touchsketch:token:${id}`;
const LIST = "touchsketch:lessons";

export interface KnownLesson { id: string; title: string }

export function saveToken(id: string, token: string) {
  try { localStorage.setItem(key(id), token); } catch { /* fragment still works */ }
}

export function readToken(id: string, hash: string): string | null {
  const fromHash = new URLSearchParams(hash.replace(/^#/, "")).get("t");
  if (fromHash) return fromHash;
  try { return localStorage.getItem(key(id)); } catch { return null; }
}

export function forgetToken(id: string) {
  try { localStorage.removeItem(key(id)); } catch { /* ignore */ }
  try { localStorage.setItem(LIST, JSON.stringify(knownLessons().filter((l) => l.id !== id))); } catch { /* ignore */ }
}

export function knownLessons(): KnownLesson[] {
  try {
    const v = JSON.parse(localStorage.getItem(LIST) ?? "[]");
    return Array.isArray(v) ? v.filter((l) => typeof l?.id === "string" && typeof l?.title === "string") : [];
  } catch {
    return [];
  }
}

export function rememberLesson(l: KnownLesson) {
  try {
    const rest = knownLessons().filter((x) => x.id !== l.id);
    localStorage.setItem(LIST, JSON.stringify([l, ...rest].slice(0, 20)));
  } catch { /* ignore */ }
}

export const editPath = (id: string, token: string) => `/edit/${id}#t=${token}`;
