/**
 * Everything an error report can say. A report is one of these pairs of words
 * and nothing else, so it can never carry a memory, a name, a file or an
 * address. To report something new, add its words here.
 */
export const FAILURES = {
  "viewer.failed": [
    "no-graphics",
    "graphics-lost",
    "built-in-room",
    "scene-file",
  ],
  "upload.failed": ["connection", "server", "save"],
  "download.failed": ["connection", "server", "damaged"],
  "transcription.failed": ["submit", "result", "delete"],
  "capture-review.failed": ["check", "decision"],
  "account.failed": ["cloud", "rooms", "sign-in"],
} as const;
export type FailureCode = keyof typeof FAILURES;
export type FailureReason<Code extends FailureCode = FailureCode> =
  (typeof FAILURES)[Code][number];

export const isFailure = (code: unknown, reason: unknown) =>
  typeof code === "string" &&
  Object.hasOwn(FAILURES, code) &&
  (FAILURES[code as FailureCode] as readonly unknown[]).includes(reason);

/** The whole content of a Sentry event, apart from its ID and time. */
export function failureEvent(code: string, reason: string) {
  return {
    message: code,
    level: "error" as const,
    platform: "javascript",
    tags: { reason },
    fingerprint: [code, reason],
  };
}

/**
 * Sends a report from a Convex action, where the Sentry SDK does not run. This
 * is Sentry's documented envelope format. It never throws, because a failed
 * report must not change how the failure itself is handled.
 */
export async function reportFromAction<Code extends FailureCode>(
  settings: { SENTRY_DSN?: string; SENTRY_FREE_ACCESS_CONFIRMED?: string },
  code: Code,
  reason: FailureReason<Code>,
) {
  if (settings.SENTRY_FREE_ACCESS_CONFIRMED !== "true" || !settings.SENTRY_DSN)
    return;
  try {
    const dsn = new URL(settings.SENTRY_DSN);
    const [, path, project] = dsn.pathname.match(/^(.*)\/(\d+)\/?$/)!;
    const eventId = crypto.randomUUID().replaceAll("-", "");
    await fetch(
      `${dsn.origin}${path}/api/${project}/envelope/?sentry_version=7&sentry_key=${dsn.username}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/x-sentry-envelope" },
        body: [
          { event_id: eventId },
          { type: "event" },
          {
            event_id: eventId,
            timestamp: Date.now() / 1000,
            ...failureEvent(code, reason),
          },
        ]
          .map((line) => JSON.stringify(line))
          .join("\n"),
        signal: AbortSignal.timeout(3000),
      },
    );
  } catch {
    // Sentry is unreachable, or its address is wrong.
  }
}
