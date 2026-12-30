"use client";
import { useState } from "react";
export default function CaptureReview() {
  const [count, setCount] = useState(8),
    [era, setEra] = useState(""),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <details className="capture-guide">
      <summary>Prepare a capture</summary>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            const response = await fetch("/api/capture-review", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ sourceCount: count, era }),
            });
            const data = await response.json();
            setMessage(data.guidance ?? data.error);
          } catch {
            setMessage("Could not review this capture. Try again.");
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          Photo count
          <input
            type="number"
            min={1}
            max={100}
            required
            value={count}
            onChange={(e) => setCount(Number(e.target.value))}
          />
        </label>
        <label>
          Date group
          <input
            required
            maxLength={100}
            value={era}
            onChange={(e) => setEra(e.target.value)}
            placeholder="For example, December 2026"
          />
        </label>
        <button disabled={busy}>
          {busy ? "Reviewing…" : "Review capture plan"}
        </button>
        <p role="status">{message}</p>
        <p>
          This reviews photo count only. Images are not uploaded or analyzed.
        </p>
      </form>
    </details>
  );
}
