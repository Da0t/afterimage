"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { connectionDefinitions } from "@/lib/connections";
type Connection = (typeof connectionDefinitions)[number] & {
  configured: boolean;
  enabled: boolean;
};
export default function Connections() {
  const [message, setMessage] = useState("");
  const [items, setItems] = useState<Connection[]>([]),
    [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    void fetch("/api/connections")
      .then(async (response) => {
        if (!response.ok) throw new Error("Sign in to view your connections.");
        return response.json();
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
    <main className="connections-page">
      <Link href="/">Back to room</Link>
      <h1>Connections</h1>
      <p>Free accounts only. No purchases, upgrades or automatic top-ups.</p>
      {error && (
        <p role="alert">
          {error} <a href="/sign-in">Sign in</a>
        </p>
      )}
      <p role="status">{message}</p>
      <div className="connection-grid">
        {items.map((item) => (
          <section key={item.name}>
            <h2>{item.name}</h2>
            <p>{item.purpose}</p>
            <p className="connection-status">
              {item.configured ? "Credentials present" : "Setup incomplete"}
              {item.enabled ? ". Free-access flag enabled" : ""}
            </p>
            <p>{item.stage}</p>
            {!!item.keys.length && (
              <details>
                <summary>Configuration names</summary>
                <ul>
                  {item.keys.map((key) => (
                    <li key={key}>
                      <code>{key}</code>
                    </li>
                  ))}
                </ul>
                <p>
                  Keep values in your local environment file. Do not paste keys
                  into chat or Git.
                </p>
              </details>
            )}
            {item.name === "Composio" && item.configured && item.enabled && (
              <button
                onClick={async () => {
                  setMessage("Creating your connection link.");
                  try {
                    const response = await fetch(
                      "/api/cloud-connections/connect",
                      { method: "POST" },
                    );
                    const data = await response.json();
                    if (!response.ok || !data.url) {
                      setMessage(data.error ?? "Connection unavailable");
                      return;
                    }
                    window.location.assign(data.url);
                  } catch {
                    setMessage("Could not connect your photo source.");
                  }
                }}
              >
                Connect photo source
              </button>
            )}
            <a href={item.signup} target="_blank" rel="noreferrer">
              Provider setup
            </a>
          </section>
        ))}
      </div>
    </main>
  );
}
