import "server-only";
import * as Sentry from "@sentry/nextjs";
import {
  failureEvent,
  isFailure,
  type FailureCode,
  type FailureReason,
} from "../../../convex/lib/failures";

/** The free plan counts every event, and one of each kind is enough to act on. */
const QUIET_MS = 10 * 60 * 1000;
const sent = new Map<string, number>();
let started = false;

function start(dsn: string) {
  Sentry.init({
    dsn,
    defaultIntegrations: false,
    attachStacktrace: false,
    maxBreadcrumbs: 0,
    tracesSampleRate: 0,
    sendClientReports: false,
    // Rebuilt from the list of allowed words, whatever the SDK added on the way.
    beforeSend: ({ event_id, timestamp, message, tags }) =>
      isFailure(message, tags?.reason)
        ? {
            type: undefined,
            event_id,
            timestamp,
            ...failureEvent(message!, String(tags!.reason)),
          }
        : null,
  });
  started = true;
}

/** Tells Sentry that something failed, in words from convex/lib/failures.ts only. */
export async function reportFailure<Code extends FailureCode>(
  code: Code,
  reason: FailureReason<Code>,
) {
  const dsn = process.env.SENTRY_DSN;
  if (process.env.SENTRY_FREE_ACCESS_CONFIRMED !== "true" || !dsn) return;
  const kind = `${code} ${reason}`;
  if (Date.now() - (sent.get(kind) ?? -Infinity) < QUIET_MS) return;
  sent.set(kind, Date.now());
  try {
    if (!started) start(dsn);
    Sentry.captureEvent(failureEvent(code, reason));
    await Sentry.flush(1000);
  } catch {
    // A failed report must not change the answer to the person.
  }
}
