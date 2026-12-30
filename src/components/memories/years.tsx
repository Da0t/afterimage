"use client";
import { useEffect, useRef, type ReactNode } from "react";
import type { Era } from "../timeline/eras";
import { yearOf } from "./order";

type Entry = { id: string; text: string; memoryDate: string };

/** Widest gap drawn between two years, so one early memory cannot fill the line. */
const WIDEST = 12;

type Mark = { year: number | null } & (
  { entry: Entry; era?: undefined } | { era: Era; entry?: undefined }
);
const noEras: Era[] = [];

/**
 * Every memory as a mark on one line of years, spaced by the time between them.
 * Memories without a year stand together at the end. When the room was scanned
 * more than once, each scan is a taller mark with its date above the line.
 */
export default function Years({
  entries,
  selectedId,
  onPick,
  eras = noEras,
  openEra,
  onEra,
  children,
}: {
  entries: Entry[];
  selectedId: string;
  onPick: (id: string) => void;
  eras?: Era[];
  openEra?: string;
  onEra?: (id: string) => void;
  /** What stands at the right end of the line. */
  children?: ReactNode;
}) {
  const line = useRef<HTMLOListElement>(null);
  useEffect(() => {
    // Only the line scrolls, never the page.
    const frame = line.current;
    const mark = frame?.querySelector<HTMLElement>(
      selectedId ? "[aria-pressed=true]" : "[aria-current=true]",
    );
    if (!frame || !mark) return;
    const item = mark.parentElement!;
    frame.scrollTo({
      left: item.offsetLeft - frame.clientWidth / 2,
      behavior: "instant",
    });
  }, [selectedId, openEra]);
  const at = entries.findIndex(({ id }) => id === selectedId);
  const step = (by: number) => {
    const next = at < 0 ? (by > 0 ? 0 : entries.length - 1) : at + by;
    onPick(entries[(next + entries.length) % entries.length].id);
  };
  const marks: Mark[] = [
    // A scan comes before the memories of its year.
    ...eras.map((era) => ({ year: yearOf(era), era })),
    ...entries.map((entry) => ({ year: yearOf(entry), entry })),
  ].sort((a, b) => (a.year ?? Infinity) - (b.year ?? Infinity) || 0);
  return (
    <div className="years" data-covers data-eras={eras.length > 0}>
      {marks.length > 0 && (
        <ol ref={line}>
          {marks.map(({ year, era, entry }, i) => {
            const next = marks[i + 1]?.year;
            const isNew =
              !!entry &&
              !marks
                .slice(0, i)
                .some((mark) => mark.entry && mark.year === year);
            const gap =
              year && next ? Math.min(WIDEST, next - year) : next ? 0 : 1;
            return (
              <li
                key={era?.id ?? entry?.id}
                data-era={!!era}
                data-labeled={isNew}
                style={{ flexGrow: i === marks.length - 1 ? 0 : gap }}
              >
                {era ? (
                  <button
                    aria-current={era.id === openEra}
                    aria-label={`The room: ${era.title}`}
                    onClick={() => {
                      if (era.id !== openEra) onEra?.(era.id);
                    }}
                  >
                    <span aria-hidden>{era.title}</span>
                  </button>
                ) : (
                  <button
                    aria-pressed={entry.id === selectedId}
                    aria-label={`${entry.memoryDate}: ${entry.text}`}
                    onClick={() => onPick(entry.id)}
                  >
                    <span aria-hidden>{isNew && (year ?? "No year")}</span>
                  </button>
                )}
              </li>
            );
          })}
        </ol>
      )}
      {entries.length > 0 && (
        <>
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
