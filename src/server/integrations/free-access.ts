import "server-only";
/** Only call after workspace authorization and explicit approval of submitted data. */
export function freeAccess(provider: string, keyName: string) {
  if (process.env[`${provider}_FREE_ACCESS_CONFIRMED`] !== "true")
    throw new Error(`${provider}: free allowance has not been confirmed`);
  const key = process.env[keyName];
  if (!key) throw new Error(`${provider}: configuration required`);
  return key;
}
