"use client";
import { useCallback, useEffect, useRef, type ReactNode } from "react";
import { useRoomState, type OpenPanel } from "./room-context";

/** The panel on the right. It stays mounted, so closing it loses nothing. */
export default function SidePanel({
  name,
  title,
  children,
}: {
  name: NonNullable<OpenPanel>;
  title: string;
  children: ReactNode;
}) {
  const { panel, openPanel } = useRoomState();
  const frame = useRef<HTMLElement>(null);
  const shown = panel === name;
  const close = useCallback(() => {
    openPanel(null);
    document
      .querySelector<HTMLElement>(`[aria-controls="${name}"]`)
      ?.focus({ preventScroll: true });
  }, [name, openPanel]);
  useEffect(() => {
    if (!shown) return;
    const inside = frame.current!;
    const first =
      inside.querySelector<HTMLElement>("input[type=search]") ??
      inside.querySelector<HTMLElement>("button");
    first?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [shown, close]);
  return (
    <aside
      id={name}
      ref={frame}
      className="panel"
      aria-label={title}
      hidden={!shown}
    >
      <div className="panel-heading">
        <h2>{title}</h2>
        <button className="quiet" onClick={close}>
          Close
        </button>
      </div>
      {children}
    </aside>
  );
}
