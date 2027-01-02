"use client";
import { useEffect, useRef, useState } from "react";
import { useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";

const rooms = (count: number) => (count === 1 ? "1 room" : `${count} rooms`);

/** What goes with the account, in words. */
export function accountLostInWords({
  owned,
  sharedWith,
  joined,
}: {
  owned: number;
  sharedWith: number;
  joined: number;
}) {
  const parts = [
    owned
      ? `Your ${rooms(owned)} and everything in ${owned === 1 ? "it" : "them"} will be deleted` +
        (sharedWith
          ? `, also for the people you shared ${sharedWith === 1 ? "one" : sharedWith} with.`
          : ".")
      : "",
    joined
      ? `You will leave ${rooms(joined)} someone shared with you. What you wrote there stays.`
      : "",
    "Your Google Drive link and your sign-in go too.",
  ];
  return parts.filter(Boolean).join(" ");
}

/**
 * Deletes the account after saying what goes with it. The server does the
 * work, because the sign-in itself is deleted there. Then the person is signed out.
 */
export default function DeleteAccount({
  onDeleted,
}: {
  onDeleted: () => void;
}) {
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const contents = useQuery(api.account.contents, confirm ? {} : "skip");
  const section = useRef<HTMLElement>(null);
  const asking = !!contents;
  useEffect(() => {
    if (asking) section.current?.scrollIntoView({ block: "nearest" });
  }, [asking]);

  async function remove() {
    setBusy(true);
    setProblem("");
    try {
      const response = await fetch("/api/account", { method: "DELETE" });
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new Error(
          typeof body?.error === "string"
            ? body.error
            : "Could not delete your account. Try again.",
        );
      }
      onDeleted();
    } catch (error) {
      setProblem(
        error instanceof Error && error.message !== "Failed to fetch"
          ? error.message
          : "Could not reach Afterimage. Check your connection and try again.",
      );
      setBusy(false);
    }
  }

  return (
    <section className="delete-room delete-account" ref={section}>
      {confirm ? (
        <>
          <h3>Delete your account?</h3>
          <p role="status">
            {contents
              ? `${accountLostInWords(contents)} This cannot be undone.`
              : "Looking at what goes with it…"}
          </p>
          <div className="actions">
            <button
              className="danger"
              disabled={busy || !contents}
              onClick={() => void remove()}
            >
              {busy ? "Deleting…" : "Delete my account"}
            </button>
            <button
              autoFocus
              disabled={busy}
              onClick={() => {
                setProblem("");
                setConfirm(false);
              }}
            >
              Keep it
            </button>
          </div>
        </>
      ) : (
        <button className="quiet" onClick={() => setConfirm(true)}>
          Delete my account
        </button>
      )}
      {problem && (
        <p role="alert" className="problem">
          {problem}
        </p>
      )}
    </section>
  );
}
