"use client";
import { useState } from "react";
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
    <details className="history">
      <summary>Search by meaning</summary>
      <p>
        Optional. Enabling sends the latest 100 notes in this room to
        Supermemory. Turning it off queues removal of indexed notes.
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
          {state.enabled
            ? "Disable and remove index"
            : "Enable with Supermemory"}
        </button>
      )}
      {state?.blocked && (
        <>
          <p>
            Indexing is blocked. Check the free account configuration before
            retrying.
          </p>
          {state.owner && (
            <button
              onClick={() => void retry({ workspaceId: room.workspaceId })}
            >
              Retry indexing
            </button>
          )}
        </>
      )}
      {state?.pending && <p>Updating the search index.</p>}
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
                  "No current memories found. Try different words or wait for indexing.",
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
          <button disabled={busy}>Find memories</button>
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
                {note.text}
              </button>
            </li>
          ))}
      </ul>
    </details>
  );
}
