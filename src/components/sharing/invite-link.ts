/** 32 random bytes, written so that they can stand in an address. */
export function makeToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
}

/** What the backend stores instead of the token. */
export async function hashToken(token: string) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(token),
  );
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

/** Browsers never send the part after "#", so it stays out of server logs. */
export const linkFor = (token: string, origin: string) =>
  `${origin}/join#${token}`;

const waiting = "afterimage:invitation";

/** The token in the address, or the one kept while the person signed in. */
export function currentToken() {
  const inAddress = window.location.hash.slice(1);
  if (inAddress) return inAddress;
  try {
    return sessionStorage.getItem(waiting) ?? "";
  } catch {
    return "";
  }
}
export function keepToken(token: string) {
  try {
    sessionStorage.setItem(waiting, token);
  } catch {
    // Without storage, the person opens the link again after signing in.
  }
}
export function forgetToken() {
  try {
    sessionStorage.removeItem(waiting);
  } catch {}
}
