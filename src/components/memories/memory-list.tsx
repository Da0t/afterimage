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
  return (
    <>
      <label>
        Find a memory
        <input
          type="search"
          value={filter}
          onChange={(e) => onFilter(e.target.value)}
          placeholder="Search notes or dates"
        />
      </label>
      <p>Showing up to 100 recent memories.</p>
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
      {notes?.length === 0 && <p>No memories yet.</p>}
      {!!notes?.length && !matches?.length && (
        <p>No memories match your search.</p>
      )}
    </>
  );
}
