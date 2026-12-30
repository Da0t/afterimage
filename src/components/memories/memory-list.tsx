"use client";
import { useAuth } from "@workos-inc/authkit-nextjs/components";
import type { Doc } from "../../../convex/_generated/dataModel";
import { useRoomState } from "../room/room-context";
import MemoryItem from "./memory-item";

export default function MemoryList({
  notes,
  filter,
  onFilter,
}: {
  /** Undefined while loading. */
  notes: Doc<"memories">[] | undefined;
  filter: string;
  onFilter: (filter: string) => void;
}) {
  const { selectedId, select, focus } = useRoomState();
  const { user } = useAuth();
  const matches = notes?.filter((note) =>
    (note.text + " " + note.memoryDate)
      .toLowerCase()
      .includes(filter.toLowerCase()),
  );
  if (!notes) return <p className="hint">Loading memories…</p>;
  if (!notes.length)
    return (
      <p className="hint">
        Nothing here yet. The first memory you add will show up in this list and
        as a light in the room.
      </p>
    );
  return (
    <>
      <label className="find">
        Find a memory
        <input
          type="search"
          value={filter}
          onChange={(e) => onFilter(e.target.value)}
          placeholder="A word or a year"
        />
      </label>
      <ul>
        {matches?.map((note) => (
          <MemoryItem
            key={note._id}
            note={note}
            own={note.author === user?.id}
            selected={selectedId === note._id}
            focus={(view) => {
              select(note._id);
              focus(view);
            }}
          />
        ))}
      </ul>
      {!matches?.length && (
        <p className="hint">Nothing matches. Try another word or year.</p>
      )}
      {notes.length >= 100 && (
        <p className="hint">Showing the 100 most recent memories.</p>
      )}
    </>
  );
}
