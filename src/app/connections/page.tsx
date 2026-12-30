"use client";
import "./connections.css";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import Alert from "@/components/alert";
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
    <main className="connections-page">
      <div className="connections-intro">
        <Link href="/">
          <ArrowLeft size={16} strokeWidth={1.5} aria-hidden />
          Back to room
        </Link>
        <h1>Connections</h1>
        <p>
          The outside services Afterimage can use, and which ones are set up on
          this copy. Every one runs on a free account. Nothing here can buy or
          upgrade a plan.
        </p>
        {error && (
          <Alert>
            {error} {signedOut && <a href="/sign-in">Sign in</a>}
          </Alert>
        )}
      </div>
      {items.length > 0 && (
        <ul className="connection-list">
          {items.map((item) => (
            <li key={item.name}>
              <h2>{item.name}</h2>
              <p className="connection-status">{status(item)}</p>
              <p>{item.purpose}</p>
              <p className="hint">{item.stage}</p>
              <div className="connection-links">
                {item.keys.length > 0 && (
                  <Disclosure title="Key names">
                    <ul>
                      {item.keys.map((key) => (
                        <li key={key}>
                          <code>{key}</code>
                        </li>
                      ))}
                    </ul>
                    <p className="hint">
                      Put the values in your local environment file. Never paste
                      them into chat or Git.
                    </p>
                  </Disclosure>
                )}
                <a href={item.signup} target="_blank" rel="noreferrer">
                  Open setup page
                  <ArrowUpRight size={16} strokeWidth={1.5} aria-hidden />
                </a>
              </div>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
