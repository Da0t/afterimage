"use client";
import { useEffect, useRef } from "react";
import { yearOf } from "./order";

type Entry = {
  id: string;
  text: string;
  memoryDate: string;
  /** The scene it belongs to, when that is not the open one. */
  scene?: string;
};

/** Every memory in words. It does everything the labels in the room do. */
export default function MemoryIndex({
  entries,
  selectedId,
  onPick,
}: {
  entries: Entry[];
  selectedId: string;
  onPick: (id: string) => void;
}) {
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    list.current
      ?.querySelector("[aria-pressed=true]")
      ?.scrollIntoView({ block: "nearest" });
  }, [selectedId]);
  return (
    <ul className="index" ref={list}>
      {entries.map((entry) => (
        <li key={entry.id}>
          <button
            aria-pressed={entry.id === selectedId}
            onClick={() => onPick(entry.id)}
          >
            <span className="year">
              {yearOf(entry) ?? <span aria-label="No year">?</span>}
            </span>
            <span className="line">{entry.text}</span>
            {entry.scene && <span className="scene">In {entry.scene}</span>}
          </button>
        </li>
      ))}
    </ul>
  );
}
