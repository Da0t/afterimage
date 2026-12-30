"use client";
import { useState } from "react";
import Disclosure from "./disclosure";
export default function CaptureReview() {
  const [count, setCount] = useState(8),
    [era, setEra] = useState(""),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <Disclosure title="Check your photo plan" className="capture-review">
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
        <p className="hint">
          Tells you whether you have enough photos. It looks at the count, not
          the pictures.
        </p>
        <label>
          How many photos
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
          When they were taken
          <input
            required
            maxLength={100}
            value={era}
            onChange={(e) => setEra(e.target.value)}
            placeholder="For example, December 2026"
          />
        </label>
        <button disabled={busy}>{busy ? "Checking…" : "Check my plan"}</button>
        <p role="status">{message}</p>
      </form>
    </Disclosure>
  );
}
