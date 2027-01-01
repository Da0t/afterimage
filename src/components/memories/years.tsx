"use client";
import {
  useEffect,
  useRef,
  type PointerEvent,
  type ReactNode,
  type RefObject,
} from "react";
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
 * more than once, each scan is a taller mark with its date above the line, and
 * dragging along the line moves between them.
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
  const slide = useSlide(line, openEra, onEra);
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
  const eraAt = eras.findIndex(({ id }) => id === openEra);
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
        <ol ref={line} data-slides={eras.length > 1} {...slide}>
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
                    data-id={era.id}
                    aria-current={era.id === openEra}
                    aria-label={`The room: ${era.title}`}
                    onClick={() => {
                      if (era.id !== openEra) onEra?.(era.id);
                    }}
                  >
                    <span aria-hidden>{era.title}</span>
                    {era.id === openEra && eras.length > 1 && <i aria-hidden />}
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
      {entries.length === 0 && eras.length > 1 && (
        <div className="steps" data-between="eras">
          <button
            className="quiet step"
            aria-label="Earlier room"
            disabled={eraAt <= 0}
            onClick={() => onEra?.(eras[eraAt - 1].id)}
          >
            <Chevron points="10,3 5,8 10,13" />
          </button>
          <button
            className="quiet step"
            aria-label="Later room"
            disabled={eraAt === eras.length - 1}
            onClick={() => onEra?.(eras[eraAt + 1].id)}
          >
            <Chevron points="6,3 11,8 6,13" />
          </button>
        </div>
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

/** Movement below this is a click, not a drag. */
const STILL = 4;

/**
 * Opens the room nearest to the pointer while it is dragged along the line. A
 * finger starts on the open room, because anywhere else it scrolls the line.
 */
function useSlide(
  line: RefObject<HTMLOListElement | null>,
  openEra: string | undefined,
  onEra: ((id: string) => void) | undefined,
) {
  const drag = useRef<{ from: number; at: string; moved: boolean } | null>(
    null,
  );
  const end = () => {
    drag.current = null;
  };
  return {
    onPointerDown(e: PointerEvent) {
      const handle = (e.target as Element).closest("[aria-current=true]");
      if (!openEra || e.button || (e.pointerType !== "mouse" && !handle))
        return;
      drag.current = { from: e.clientX, at: openEra, moved: false };
    },
    onPointerMove(e: PointerEvent) {
      const now = drag.current;
      if (!now) return;
      // The button was let go outside the window.
      if (!e.buttons) return end();
      if (!now.moved && Math.abs(e.clientX - now.from) < STILL) return;
      if (!now.moved) line.current!.setPointerCapture(e.pointerId);
      now.moved = true;
      const stops = [
        ...line.current!.querySelectorAll<HTMLElement>("[data-id]"),
      ];
      const away = (stop: HTMLElement) =>
        Math.abs(stop.getBoundingClientRect().left - e.clientX);
      const nearest = stops.reduce((a, b) => (away(b) < away(a) ? b : a));
      const id = nearest.dataset.id!;
      if (id === now.at) return;
      now.at = id;
      onEra?.(id);
    },
    onPointerUp: end,
    onPointerCancel: end,
  };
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
