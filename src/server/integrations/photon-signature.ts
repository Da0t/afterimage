import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
/** Photon Spectrum verifier. Pair senders and deduplicate event IDs before accepting content. */
export function verifyPhotonDelivery(
  raw: string,
  timestamp: string | null,
  signature: string | null,
  secret: string,
): boolean {
  if (!secret || !timestamp || !signature) return false;
  const age = Math.abs(Math.floor(Date.now() / 1000) - Number(timestamp));
  if (!Number.isFinite(age) || age > 300) return false;
  const expected = Buffer.from(
    "v0=" +
      createHmac("sha256", secret)
        .update(`v0:${timestamp}:${raw}`)
        .digest("hex"),
  );
  const actual = Buffer.from(signature);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
