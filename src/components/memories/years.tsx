"use client";
import { useEffect, useRef, type ReactNode } from "react";
import { yearOf } from "./order";

type Entry = { id: string; text: string; memoryDate: string };

/** Widest gap drawn between two years, so one early memory cannot fill the line. */
const WIDEST = 12;

/**
 * Every memory as a mark on one line of years, spaced by the time between them.
 * Memories without a year stand together at the end.
 */
export default function Years({
  entries,
  selectedId,
  onPick,
  children,
}: {
  entries: Entry[];
  selectedId: string;
  onPick: (id: string) => void;
  /** What stands at the right end of the line. */
  children?: ReactNode;
}) {
  const line = useRef<HTMLOListElement>(null);
  useEffect(() => {
    // Only the line scrolls, never the page.
    const frame = line.current;
    const mark = frame?.querySelector<HTMLElement>("[aria-pressed=true]");
    if (!frame || !mark) return;
    const item = mark.parentElement!;
    frame.scrollTo({
      left: item.offsetLeft - frame.clientWidth / 2,
      behavior: "instant",
    });
  }, [selectedId]);
  const at = entries.findIndex(({ id }) => id === selectedId);
  const step = (by: number) => {
    const next = at < 0 ? (by > 0 ? 0 : entries.length - 1) : at + by;
    onPick(entries[(next + entries.length) % entries.length].id);
  };
  return (
    <div className="years" data-covers>
      {entries.length > 0 && (
        <>
          <ol ref={line}>
            {entries.map((entry, i) => {
              const year = yearOf(entry);
              const next = entries[i + 1] && yearOf(entries[i + 1]);
              const isNew = i === 0 || year !== yearOf(entries[i - 1]);
              const gap =
                year && next ? Math.min(WIDEST, next - year) : next ? 0 : 1;
              return (
                <li
                  key={entry.id}
                  data-labeled={isNew}
                  style={{ flexGrow: i === entries.length - 1 ? 0 : gap }}
                >
                  <button
                    aria-pressed={entry.id === selectedId}
                    aria-label={`${entry.memoryDate}: ${entry.text}`}
                    onClick={() => onPick(entry.id)}
                  >
                    <span aria-hidden>{isNew && (year ?? "No year")}</span>
                  </button>
                </li>
              );
            })}
          </ol>
          <div className="steps">
            <button
              className="quiet step"
              aria-label="Previous memory"
              onClick={() => step(-1)}
            >
              <Chevron points="10,3 5,8 10,13" />
            </button>
            <button
              className="quiet step"
              aria-label="Next memory"
              onClick={() => step(1)}
            >
              <Chevron points="6,3 11,8 6,13" />
            </button>
          </div>
        </>
      )}
      {children}
    </div>
  );
}

function Chevron({ points }: { points: string }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden>
      <polyline
        points={points}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
      />
    </svg>
  );
}
