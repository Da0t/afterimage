"use client";
import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { useRoom } from "../room/room-context";
import { hashToken, makeToken } from "./invite-link";
import { day } from "./words";

/** Browsers never send the part after "#", so the link stays out of server logs. */
export const viewLinkFor = (token: string, origin: string) =>
  `${origin}/view#${token}`;

/**
 * A link anyone can open to look at this version of the room and read its
 * memories. No account, no names, and it stops working when turned off.
 */
export default function ShareView({
  workspaceId,
}: {
  workspaceId: Id<"workspaces">;
}) {
  const room = useRoom();
  const versionId =
    room && room.workspaceId === workspaceId ? room.versionId : undefined;
  const links = useQuery(
    api.shares.list,
    versionId ? { workspaceId, versionId } : "skip",
  );
  const create = useMutation(api.shares.create);
  const revoke = useMutation(api.shares.revoke);
  const [made, setMade] = useState("");
  const [copied, setCopied] = useState(false);
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  if (!versionId) return null;
  return (
    <section className="share-view" aria-labelledby="share-view-title">
      <h3 id="share-view-title">Share to look, not to edit</h3>
      <p>
        Anyone with the link can look around this room and read its memories,
        without an account. They do not see names, photos or the people here.
      </p>
      {made ? (
        <div className="made-link">
          <input readOnly aria-label="Read-only link" value={made} onFocus={(e) => e.target.select()} />
          <button
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(made);
                setCopied(true);
              } catch {
                setProblem("Copy the link from the box.");
              }
            }}
          >
            {copied ? "Copied" : "Copy link"}
          </button>
        </div>
      ) : (
        <button
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setProblem("");
            try {
              const token = makeToken();
              await create({ workspaceId, versionId, tokenHash: await hashToken(token) });
              setMade(viewLinkFor(token, location.origin));
              setCopied(false);
            } catch (error) {
              setProblem(
                error instanceof ConvexError && typeof error.data === "string"
                  ? error.data
                  : "The link could not be made. Try again.",
              );
            } finally {
              setBusy(false);
            }
          }}
        >
          Make a read-only link
        </button>
      )}
      {problem && <p role="alert">{problem}</p>}
      {!!links?.length && (
        <ul className="view-links" aria-label="Read-only links">
          {links.map((link) => (
            <li key={link._id}>
              Made {day(link.createdAt)}
              <button
                className="quiet"
                onClick={async () => {
                  await revoke({ workspaceId, linkId: link._id });
                  setMade("");
                }}
              >
                Turn off
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
