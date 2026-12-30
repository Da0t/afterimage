"use client";
import { useState } from "react";
import Disclosure from "./disclosure";
import { useAction, useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id, Doc } from "../../convex/_generated/dataModel";
export default function SemanticSearch({
  room,
  focus,
}: {
  room: { workspaceId: Id<"workspaces">; versionId: Id<"worldVersions"> };
  focus: (note: Doc<"memories">) => void;
}) {
  const currentNotes = useQuery(api.memories.list, room);
  const state = useQuery(api.search.state, { workspaceId: room.workspaceId });
  const enable = useMutation(api.search.setEnabled),
    retry = useMutation(api.search.retry),
    search = useAction(api.searchProvider.search);
  const [query, setQuery] = useState(""),
    [results, setResults] = useState<Doc<"memories">[]>([]),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <Disclosure title="Search by meaning" className="history">
      <p className="hint">
        Ask in your own words instead of matching exact ones. Turning this on
        sends the latest 100 notes in this room to Supermemory, an outside
        service. Turning it off asks Supermemory to remove them.
      </p>
      {state?.owner && (
        <button
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setMessage("");
            try {
              await enable({ ...room, enabled: !state.enabled });
              setResults([]);
            } catch {
              setMessage("Could not change search settings.");
            } finally {
              setBusy(false);
            }
          }}
        >
          {state.enabled ? "Turn off and remove notes" : "Turn on"}
        </button>
      )}
      {state?.blocked && (
        <>
          <p>
            Search has stopped updating. Check the Supermemory account under
            Connections, then try again.
          </p>
          {state.owner && (
            <button
              onClick={() => void retry({ workspaceId: room.workspaceId })}
            >
              Try again
            </button>
          )}
        </>
      )}
      {state?.pending && (
        <p className="hint">Updating search with your latest notes…</p>
      )}
      {state?.enabled && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setMessage("");
            try {
              const found = await search({ ...room, query });
              setResults(found);
              if (!found.length)
                setMessage(
                  "Nothing found. Try different words, or wait a moment if you just added a note.",
                );
            } catch {
              setMessage(
                "Search is unavailable. Your notes are still saved in the room.",
              );
            } finally {
              setBusy(false);
            }
          }}
        >
          <label>
            Ask about this room
            <input
              maxLength={500}
              required
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Where did we gather?"
            />
          </label>
          <div className="actions">
            <button disabled={busy}>Find memories</button>
          </div>
        </form>
      )}
      <p role="status">{message}</p>
      <ul>
        {results
          .filter((note) =>
            currentNotes?.some(
              (current) =>
                current._id === note._id &&
                (current.revision ?? 0) === (note.revision ?? 0),
            ),
          )
          .map((note) => (
            <li key={note._id}>
              <button className="memory-item" onClick={() => focus(note)}>
                <span className="memory-text">{note.text}</span>
              </button>
            </li>
          ))}
      </ul>
    </Disclosure>
  );
}
