"use client";
import { useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { useAuth } from "@workos-inc/authkit-nextjs/components";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { hashToken, linkFor, makeToken } from "./invite-link";
import NameField, { suggestedName } from "./name-field";
import { day, reason, roleWords, type GuestRole } from "./words";

type Made = {
  invitationId: Id<"invitations">;
  expiresAt: number;
  link: string;
};

/** Making a link for one person, and cancelling links nobody used yet. */
export default function Invite({
  workspaceId,
}: {
  workspaceId: Id<"workspaces">;
}) {
  const { user } = useAuth();
  const myName = useQuery(api.members.myName);
  const open = useQuery(api.invitations.list, { workspaceId });
  const create = useMutation(api.invitations.create);
  const revoke = useMutation(api.invitations.revoke);
  const rename = useMutation(api.members.rename);
  const field = useRef<HTMLInputElement>(null);
  const [role, setRole] = useState<GuestRole>("editor");
  const [typed, setTyped] = useState<string | null>(null);
  const [made, setMade] = useState<Made | null>(null);
  const [copied, setCopied] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const name = typed ?? suggestedName(user);
  // Gone once it was used, cancelled or expired.
  const fresh = open?.find((link) => link.invitationId === made?.invitationId);
  const others = open?.filter((link) => link !== fresh);

  async function make() {
    setBusy(true);
    setProblem("");
    setCopied("");
    try {
      if (!myName) await rename({ name });
      const token = makeToken();
      const invitation = await create({
        workspaceId,
        role,
        tokenHash: await hashToken(token),
      });
      setMade({ ...invitation, link: linkFor(token, window.location.origin) });
    } catch (error) {
      setProblem(reason(error, "Could not make a link. Try again."));
    } finally {
      setBusy(false);
    }
  }
  async function cancel(invitationId: Id<"invitations">) {
    setProblem("");
    try {
      await revoke({ invitationId });
    } catch (error) {
      setProblem(reason(error, "Could not cancel the link. Try again."));
    }
  }
  async function copy() {
    field.current?.select();
    try {
      await navigator.clipboard.writeText(made!.link);
      setCopied("Copied. Send it to one person.");
    } catch {
      setCopied("Copy the selected link yourself.");
    }
  }
  return (
    <section>
      <h3>Invite someone</h3>
      {fresh && made ? (
        <>
          <label>
            Link for one person
            <input
              ref={field}
              readOnly
              value={made.link}
              onFocus={(e) => e.target.select()}
            />
          </label>
          <p className="hint">
            {roleWords[fresh.role]}. It works once, until {day(made.expiresAt)}.
            Anyone who has it can use it, and it is not shown again.
          </p>
          <div className="actions">
            <button onClick={() => void copy()}>Copy link</button>
            <button className="quiet" onClick={() => setMade(null)}>
              Make another
            </button>
            <button
              className="quiet"
              onClick={() => void cancel(fresh.invitationId)}
            >
              Cancel link
            </button>
          </div>
          <p role="status">{copied}</p>
        </>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void make();
          }}
        >
          {myName === null && <NameField value={name} onChange={setTyped} />}
          <label>
            What they can do
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as GuestRole)}
            >
              <option value="editor">{roleWords.editor}</option>
              <option value="viewer">{roleWords.viewer}</option>
            </select>
          </label>
          <button
            disabled={busy || myName === undefined || (!myName && !name.trim())}
          >
            {busy ? "Making the link…" : "Make a link"}
          </button>
        </form>
      )}
      {problem && (
        <p role="alert" className="problem">
          {problem}
        </p>
      )}
      {!!others?.length && (
        <>
          <h4>Links nobody used yet</h4>
          <ul className="people">
            {others.map((link) => (
              <li key={link.invitationId}>
                <div className="person">
                  <p>
                    {roleWords[link.role]}
                    <span className="hint">Until {day(link.expiresAt)}</span>
                  </p>
                  <button
                    className="quiet"
                    onClick={() => void cancel(link.invitationId)}
                  >
                    Cancel link
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
