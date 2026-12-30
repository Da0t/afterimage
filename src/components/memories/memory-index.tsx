"use client";
import { useEffect, useRef, type ReactNode } from "react";
import { yearOf } from "./order";

type Entry = { id: string; text: string; memoryDate: string };

/** Every memory by year. It does everything the labels in the room do. */
export default function MemoryIndex({
  entries,
  selectedId,
  onPick,
  heading,
  children,
}: {
  entries: Entry[];
  selectedId: string;
  onPick: (id: string) => void;
  heading: ReactNode;
  children?: ReactNode;
}) {
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    // Only the list scrolls. scrollIntoView would also move the page on phones.
    const row = list.current?.querySelector<HTMLElement>("[aria-pressed=true]");
    const frame = list.current;
    if (!row || !frame) return;
    if (row.offsetTop < frame.scrollTop) frame.scrollTop = row.offsetTop;
    const end = row.offsetTop + row.offsetHeight;
    if (end > frame.scrollTop + frame.clientHeight)
      frame.scrollTop = end - frame.clientHeight;
  }, [selectedId]);
  return (
    <div className="index">
      <div className="index-heading">{heading}</div>
      <ul ref={list}>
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
            </button>
          </li>
        ))}
      </ul>
      {children}
    </div>
  );
}
