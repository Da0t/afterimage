export function reportViewerFailure() {
  void fetch("/api/monitoring", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code: "viewer.failed" }),
  }).catch(() => {});
}
