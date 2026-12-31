"use client";
import type { MeaningSearch } from "./use-meaning-search";

/** Turning search by meaning on or off, and what that sends where. */
export default function SearchSettings({
  search: { state, changing, problem, toggle, retry },
  onClose,
}: {
  search: MeaningSearch;
  onClose: () => void;
}) {
  return (
    <div className="settings">
      <h3>Search by meaning</h3>
      <p>
        Ask “where did we gather?” and find the table, even if nobody wrote
        “gather”. Turning this on sends the words and dates of the latest 100
        memories in each scene of this room, and every new one, to Supermemory,
        an outside service. Turning it off asks Supermemory to remove them.
      </p>
      {state?.blocked && (
        <p className="problem">
          Search has stopped updating. Check the Supermemory account under
          Connections, then try again.
        </p>
      )}
      {state?.pending && <p>Updating search with the latest changes…</p>}
      {state && !state.owner && (
        <p>Only the owner of this room can change this.</p>
      )}
      <p role="status">{problem}</p>
      <div className="actions">
        {state?.owner && (
          <button disabled={changing} onClick={() => void toggle()}>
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
