import "server-only";
import * as Sentry from "@sentry/nextjs";
let initialized = false;
export async function reportFailure(
  code: "viewer.failed" | "generation.failed" | "transcription.failed",
) {
  if (
    process.env.SENTRY_FREE_ACCESS_CONFIRMED !== "true" ||
    !process.env.SENTRY_DSN
  )
    return;
  if (!initialized) {
    Sentry.init({
      dsn: process.env.SENTRY_DSN,
      defaultIntegrations: false,
      attachStacktrace: false,
      maxBreadcrumbs: 0,
      tracesSampleRate: 0,
      beforeSend: (event) => ({
        type: undefined,
        message: [
          "viewer.failed",
          "generation.failed",
          "transcription.failed",
        ].includes(event.message ?? "")
          ? event.message
          : "generation.failed",
        level: "error",
        platform: "javascript",
      }),
    });
    initialized = true;
  }
  Sentry.captureMessage(code, "error");
  await Sentry.flush(1000);
}
