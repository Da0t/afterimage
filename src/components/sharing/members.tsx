"use client";
import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useAuth } from "@workos-inc/authkit-nextjs/components";
import { api } from "../../../convex/_generated/api";
import NameField, { suggestedName } from "./name-field";
import type { Room } from "./rooms";
import { reason, roleWords, type GuestRole } from "./words";

type Member = FunctionReturnType<typeof api.members.list>[number];

/** Everyone in the room. The owner changes and removes them here. */
export default function Members({
  room,
  onLeave,
}: {
  room: Room;
  onLeave: () => Promise<void>;
}) {
  const members = useQuery(api.members.list, {
    workspaceId: room.workspaceId,
  });
  return (
    <ul className="people">
      {members?.map((member) => (
        <li key={member.membershipId}>
          {member.you ? (
            <You member={member} onLeave={onLeave} />
          ) : (
            <Other member={member} manage={room.role === "owner"} />
          )}
        </li>
      ))}
    </ul>
  );
}

/** Runs one change at a time and keeps the reason when it fails. */
function useChange(fallback: string) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  return {
    busy,
    problem: problem && (
      <p role="alert" className="problem">
        {problem}
      </p>
    ),
    async run(change: () => Promise<unknown>) {
      setBusy(true);
      setProblem("");
      try {
        await change();
        return true;
      } catch (error) {
        setProblem(reason(error, fallback));
        return false;
      } finally {
        setBusy(false);
      }
    },
  };
}

function You({
  member,
  onLeave,
}: {
  member: Member;
  onLeave: () => Promise<void>;
}) {
  const { user } = useAuth();
  const rename = useMutation(api.members.rename);
  const [name, setName] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const { busy, problem, run } = useChange("That did not work. Try again.");
  if (name !== null)
    return (
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (await run(() => rename({ name }))) setName(null);
        }}
      >
        <NameField value={name} onChange={setName} />
        <p className="hint">Everyone in your rooms sees this name.</p>
        {problem}
        <div className="actions">
          <button disabled={busy || !name.trim()}>Save</button>
          <button
            type="button"
            className="quiet"
            disabled={busy}
            onClick={() => setName(null)}
          >
            Cancel
          </button>
        </div>
      </form>
    );
  return (
    <>
      <div className="person">
        <p>
          {member.name ? `${member.name} (you)` : "You"}
          <span className="hint">{roleWords[member.role]}</span>
        </p>
        <button
          className="quiet"
          onClick={() => setName(member.name ?? suggestedName(user))}
        >
          {member.name ? "Change name" : "Add your name"}
        </button>
        {member.role !== "owner" && !confirm && (
          <button className="quiet" onClick={() => setConfirm(true)}>
            Leave
          </button>
        )}
      </div>
      {confirm && (
        <>
          <p>
            Leave this room? What you wrote stays in it, and you need a new link
            to come back.
          </p>
          <div className="actions">
            <button
              className="danger"
              disabled={busy}
              onClick={() => void run(onLeave)}
            >
              Leave the room
            </button>
            <button disabled={busy} onClick={() => setConfirm(false)}>
              Stay
            </button>
          </div>
        </>
      )}
      {problem}
    </>
  );
}

function Other({ member, manage }: { member: Member; manage: boolean }) {
  const changeRole = useMutation(api.members.changeRole);
  const remove = useMutation(api.members.remove);
  const [confirm, setConfirm] = useState(false);
  const { busy, problem, run } = useChange("That did not work. Try again.");
  const { membershipId } = member;
  const name = member.name ?? "Someone without a name";
  return (
    <>
      <div className="person">
        <p>
          {name}
          {!manage && <span className="hint">{roleWords[member.role]}</span>}
        </p>
        {manage && (
          <>
            <select
              aria-label={`What ${name} can do`}
              disabled={busy}
              value={member.role}
              onChange={(e) => {
                const role = e.target.value as GuestRole;
                void run(() => changeRole({ membershipId, role }));
              }}
            >
              <option value="editor">{roleWords.editor}</option>
              <option value="viewer">{roleWords.viewer}</option>
            </select>
            <button
              className="quiet"
              aria-label={`Remove ${name}`}
              aria-expanded={confirm}
              onClick={() => setConfirm(!confirm)}
            >
              Remove
            </button>
          </>
        )}
      </div>
      {confirm && (
        <>
          <p>
            Remove {name}? They lose access right away. What they wrote stays,
            under their name. Cancel any unused link they still have.
          </p>
          <div className="actions">
            <button
              className="danger"
              disabled={busy}
              onClick={() => void run(() => remove({ membershipId }))}
            >
              Remove from the room
            </button>
            <button disabled={busy} onClick={() => setConfirm(false)}>
              Keep
            </button>
          </div>
        </>
      )}
      {problem}
    </>
  );
}
