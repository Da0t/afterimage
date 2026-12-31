"use client";
import "./connections.css";
import Link from "next/link";
import { useEffect, useState } from "react";
import Disclosure from "@/components/disclosure";
import { connectionDefinitions } from "@/lib/connections";
type Connection = (typeof connectionDefinitions)[number] & {
  configured: boolean;
  enabled: boolean;
};
function status({ keys, configured, enabled }: Connection) {
  if (!keys.length) return "No keys needed";
  if (!configured) return "Keys missing";
  return enabled ? "Keys added, free plan confirmed" : "Keys added";
}

/** Sends the person to Composio to connect their own photo source. */
function ConnectPhotos() {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [connected, setConnected] = useState<number | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/cloud-connections", { signal: controller.signal })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error ?? "Could not check your Drive connection.");
        setConnected(data.count);
      })
      .catch((error) => {
        if (!controller.signal.aborted) setProblem(error.message);
      });
    return () => controller.abort();
  }, []);
  return (
    <div className="connect-photos">
      <p role="status">
        {connected === null
          ? "Checking your Google Drive connection…"
          : connected > 0
            ? "Google Drive connected for file metadata. Photo import is not available yet."
            : "Google Drive approval is needed. Only file metadata and account email are requested."}
      </p>
      <button
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setProblem("");
          try {
            const response = await fetch("/api/cloud-connections/connect", {
              method: "POST",
            });
            const data = await response.json();
            if (response.ok && data.url) {
              window.location.assign(data.url);
              return;
            }
            setProblem(data.error ?? "Could not connect your photo source.");
          } catch {
            setProblem("Could not connect your photo source.");
          }
          setBusy(false);
        }}
      >
        {busy ? "Creating your link…" : connected ? "Reconnect Google Drive" : "Connect Google Drive"}
      </button>
      {problem && (
        <p role="alert" className="problem">
          {problem}
        </p>
      )}
    </div>
  );
}

export default function Connections() {
  const [items, setItems] = useState<Connection[]>([]),
    [error, setError] = useState(""),
    [signedOut, setSignedOut] = useState(false);
  useEffect(() => {
    let active = true;
    void fetch("/api/connections")
      .then(async (response) => {
        const data = await response.json().catch(() => null);
        if (response.status === 401) {
          if (active) setSignedOut(true);
          throw new Error("Sign in to view your connections.");
        }
        if (!response.ok || !data)
          throw new Error(data?.error ?? "Could not load your connections.");
        return data;
      })
      .then((data) => {
        if (active) setItems(data);
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, []);
  return (
    <main className="connections">
      <header>
        <strong>Afterimage</strong>
        <Link href="/">Back to the room</Link>
      </header>
      <h1>Connections</h1>
      <p>
        The outside services this copy can use. Every one runs on a free
        account, and nothing here can buy or upgrade a plan.
      </p>
      {error && (
        <p role="alert" className="problem">
          {error} {signedOut && <a href="/sign-in">Sign in</a>}
        </p>
      )}
      {items.length > 0 && (
        <table>
          <thead>
            <tr>
              <th scope="col">Service</th>
              <th scope="col">Used for</th>
              <th scope="col">Setup</th>
              <th scope="col">What works today</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.name}>
                <th scope="row">
                  <a href={item.signup} target="_blank" rel="noreferrer">
                    {item.name}
                  </a>
                </th>
                <td>{item.purpose}</td>
                <td>
                  {item.keys.length ? (
                    <Disclosure title={status(item)}>
                      <ul>
                        {item.keys.map((key) => (
                          <li key={key}>
                            <code>{key}</code>
                          </li>
                        ))}
                      </ul>
                      <p className="hint">
                        Put the values in your local environment file. Never
                        paste them into chat or Git.
                      </p>
                    </Disclosure>
                  ) : (
                    status(item)
                  )}
                </td>
                <td>
                  {item.stage}
                  {item.name === "Composio" &&
                    item.configured &&
                    item.enabled && <ConnectPhotos />}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </main>
  );
}
