import type { FailureCode, FailureReason } from "../../convex/lib/failures";

/** Reports a failure from the browser. Expected refusals are not failures. */
export function reportFailure<Code extends FailureCode>(
  code: Code,
  reason: FailureReason<Code>,
) {
  // Without a connection it cannot arrive, and nothing here is broken.
  if (!navigator.onLine) return;
  void fetch("/api/monitoring", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code, reason }),
    keepalive: true,
  }).catch(() => {});
}
