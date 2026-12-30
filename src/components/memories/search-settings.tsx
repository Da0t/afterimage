"use client";
import type { MeaningSearch } from "./use-meaning-search";

/** Turning search by meaning on or off, and what that sends where. */
export default function SearchSettings({
  search: { state, busy, message, toggle, retry },
  onClose,
}: {
  search: MeaningSearch;
  onClose: () => void;
}) {
  return (
    <div className="opening settings">
      <h2>Search by meaning</h2>
      <p>
        Ask “where did we gather?” and find the table, even if nobody wrote
        “gather”. Turning this on sends the latest 100 memories in this room to
        Supermemory, an outside service. Turning it off asks Supermemory to
        remove them.
      </p>
      {state?.blocked && (
        <p className="problem">
          Search has stopped updating. Check the Supermemory account under
          Connections, then try again.
        </p>
      )}
      {state?.pending && <p>Updating search with your latest memories…</p>}
      {state && !state.owner && (
        <p>Only the owner of this room can change this.</p>
      )}
      <p role="status">{message}</p>
      <div className="actions">
        {state?.owner && (
          <button disabled={busy} onClick={() => void toggle()}>
            {state.enabled ? "Turn off and remove memories" : "Turn on"}
          </button>
        )}
        {state?.blocked && state.owner && (
          <button onClick={() => void retry()}>Try again</button>
        )}
        <button className="quiet" onClick={onClose}>
          Done
        </button>
      </div>
    </div>
  );
}
