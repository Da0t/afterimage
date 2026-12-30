"use client";
import "./invitation.css";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { useAuth } from "@workos-inc/authkit-nextjs/components";
import { api } from "../../../convex/_generated/api";
import { BackendEnabled } from "../providers";
import { currentToken, forgetToken, keepToken } from "./invite-link";
import { keepLastRoom } from "./last-room";
import NameField, { suggestedName } from "./name-field";
import { reason } from "./words";

function onAddressChange(changed: () => void) {
  addEventListener("hashchange", changed);
  return () => removeEventListener("hashchange", changed);
}

/** The page an invitation link opens, over a still picture of the room. */
export default function Invitation() {
  const backendEnabled = useContext(BackendEnabled);
  // Null until the browser takes over: servers never see the token.
  const token = useSyncExternalStore(onAddressChange, currentToken, () => null);
  return (
    <main className="invitation">
      <strong>Afterimage</strong>
      <div className="invitation-words">
        {!backendEnabled ? (
          <Refused title="Invitations do not work on this copy of Afterimage.">
            Sign-in is not configured yet.
          </Refused>
        ) : token === null ? (
          <p role="status">Opening the invitation…</p>
        ) : !token ? (
          <Refused title="Open the link you were sent.">
            Invitations work through a link from the owner of a room.
          </Refused>
        ) : (
          <Opened key={token} token={token} />
        )}
      </div>
      <a
        className="invitation-credit"
        href="http://qianyi.info/scenedata.html"
        rel="noreferrer"
        target="_blank"
      >
        Room scan by Zhou and Koltun, 2013
      </a>
    </main>
  );
}

function Refused({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
      <h1>{title}</h1>
      <p>{children}</p>
      <div className="actions">
        <Link className="button" href="/">
          Go to Afterimage
        </Link>
      </div>
    </>
  );
}

const refusals = {
  unknown: {
    title: "This link does not lead anywhere.",
    text: "Part of it may be missing. Copy the whole link and open it again.",
  },
  used: {
    title: "This link was already used.",
    text: "Each link lets one person in. If that was you, sign in with the same account. Otherwise ask for a new link.",
  },
  revoked: {
    title: "This link was cancelled.",
    text: "Ask the person who sent it for a new one.",
  },
  expired: {
    title: "This link has expired.",
    text: "Links work for seven days. Ask the person who sent it for a new one.",
  },
};

function Opened({ token }: { token: string }) {
  const router = useRouter();
  const { isAuthenticated, isLoading } = useConvexAuth();
  const { user, signOut } = useAuth();
  const invitation = useQuery(
    api.invitations.preview,
    isLoading ? "skip" : { token },
  );
  const myName = useQuery(api.members.myName, isAuthenticated ? {} : "skip");
  const accept = useMutation(api.invitations.accept);
  const [typed, setTyped] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const name = typed ?? myName ?? suggestedName(user);

  // Signing in comes back without the token in the address.
  useEffect(() => keepToken(token), [token]);

  async function enter() {
    setBusy(true);
    setProblem("");
    try {
      const workspaceId = await accept({ token, name });
      if (user) keepLastRoom(user.id, workspaceId);
      forgetToken();
      router.push("/");
    } catch (error) {
      setProblem(reason(error, "Could not join. Try again."));
      setBusy(false);
    }
  }

  if (!invitation || (isAuthenticated && myName === undefined))
    return <p role="status">Opening the invitation…</p>;
  // Joining turns the link into a used one a moment before the room opens.
  if (busy) return <p role="status">Opening the room…</p>;
  const { status } = invitation;
  if (status === "member")
    return (
      <>
        <h1>You are already in {invitation.roomName}.</h1>
        <div className="actions">
          <button className="primary" onClick={() => void enter()}>
            Open the room
          </button>
        </div>
        {problem && (
          <p role="alert" className="problem">
            {problem}
          </p>
        )}
      </>
    );
  if (status !== "open")
    return (
      <>
        <Refused title={refusals[status].title}>
          {refusals[status].text}
        </Refused>
        {status === "used" && !isAuthenticated && (
          <a href="/sign-in?to=join">Sign in</a>
        )}
      </>
    );
  return (
    <>
      <h1>
        {invitation.invitedBy ?? "Someone"} invited you to {invitation.roomName}
        .
      </h1>
      <p>
        {invitation.role === "editor"
          ? "Look around the room, read what your family remembers, and leave memories of your own where they happened."
          : "Look around the room and read what your family remembers in it."}
      </p>
      {isAuthenticated ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void enter();
          }}
        >
          <NameField value={name} onChange={setTyped} />
          {problem && (
            <p role="alert" className="problem">
              {problem}
            </p>
          )}
          <div className="actions">
            <button className="primary" disabled={!name.trim()}>
              Join the room
            </button>
            <button
              type="button"
              className="quiet"
              onClick={() => void signOut()}
            >
              Not {user?.email ?? "you"}? Sign out
            </button>
          </div>
        </form>
      ) : (
        <div className="actions">
          <a className="button primary" href="/sign-in?to=join">
            Sign in to join
          </a>
        </div>
      )}
    </>
  );
}
