"use client";
import "../room/room.css";
import "../memories/memories.css";
import { useEffect, useState } from "react";
import { useQuery } from "convex/react";
import Link from "next/link";
import { api } from "../../../convex/_generated/api";
import { sceneFileName } from "../../../convex/lib/files";
import { useScene } from "@/scene/use-scene";
import { opening } from "../room/spots";
import TiltToLook from "../room/tilt-to-look";

/**
 * A room someone shared with a read-only link: look around and read the
 * memories. Nothing here can change the room.
 */
export default function SharedRoom() {
  // This page only renders in the browser, so the address is there to read.
  const [token] = useState(() => location.hash.slice(1));
  const shared = useQuery(api.shares.open, token ? { token } : "skip");
  const { host, overlay, controls } = useScene({ hold: true });
  const [failed, setFailed] = useState(false);
  const [opened, setOpened] = useState(false);
  const { open, showStudy, setMarkers, select, focus, selectedId } = controls;

  useEffect(() => {
    if (!shared || !token) return;
    let stopped = false;
    (async () => {
      if (!shared.scene) return showStudy();
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_CONVEX_SITE_URL}/shared`,
        { method: "POST", body: token, headers: { "Content-Type": "text/plain" } },
      );
      if (!response.ok) throw new Error(String(response.status));
      const file = new File(
        [await response.blob()],
        sceneFileName(shared.scene.contentType),
      );
      if (stopped) return;
      const { startView, transform } = shared;
      if (
        !(await open(file, {
          saved: true,
          arrangement: startView && transform ? { startView, transform } : undefined,
        }))
      )
        setFailed(true);
    })()
      .catch(() => !stopped && setFailed(true))
      .finally(() => !stopped && setOpened(true));
    return () => {
      stopped = true;
    };
  }, [shared, token, open, showStudy]);

  useEffect(() => {
    if (!shared) return;
    setMarkers(shared.memories);
  }, [shared, setMarkers]);

  const picked = shared?.memories.find((m) => m.id === selectedId);
  return (
    <main className="room shared-room" data-reading={!!picked}>
      <div className="picture" data-room={opened ? "ready" : "loading"}>
        <div className="viewport" ref={host} />
        <div className="spots" ref={overlay}>
          {shared?.memories.map((memory) => (
            <button
              key={memory.id}
              className="spot"
              data-spot={memory.id}
              data-view="off"
              aria-pressed={selectedId === memory.id}
              onClick={() => {
                select(memory.id);
                focus(memory);
              }}
            >
              <span>{selectedId === memory.id ? memory.memoryDate : opening(memory.text)}</span>
            </button>
          ))}
        </div>
      </div>
      <header>
        <strong data-covers>Afterimage</strong>
        <nav aria-label="Room" data-covers>
          <Link className="quiet" href="/?add=photo">
            Make your own
          </Link>
        </nav>
      </header>
      <section className="words opening" data-covers aria-live="polite" aria-label="Shared room">
        {token === "" ? (
          <p role="alert">This link is incomplete. Ask for it again.</p>
        ) : shared === null ? (
          <p role="alert">This link is turned off or was copied wrongly.</p>
        ) : !shared ? (
          <p>Opening the room…</p>
        ) : picked ? (
          <>
            <p className="eyebrow">{picked.memoryDate}</p>
            <p className="shared-memory">{picked.text}</p>
            <div className="actions">
              <button onClick={() => { select(""); controls.reset(); }}>Back to the whole room</button>
            </div>
          </>
        ) : (
          <>
            <p className="eyebrow">
              {shared.approximateDate ?? shared.eraLabel} · shared with you to look at
            </p>
            <h1>{shared.title}</h1>
            <p>
              {shared.memories.length
                ? shared.memories.length === 1
                  ? "Drag to look around. Tap the label to read its memory."
                  : `Drag to look around. Tap a label to read one of its ${shared.memories.length} memories.`
                : "Drag to look around."}
            </p>
            {failed && <p role="alert">The 3D room could not open on this device.</p>}
            {shared.startView?.orbit && (
              <div className="actions">
                <TiltToLook lean={controls.lean} reset={controls.reset} />
              </div>
            )}
          </>
        )}
      </section>
      <div className="view-controls" data-covers>
        <button className="quiet" onClick={controls.reset}>
          Reset view
        </button>
      </div>
    </main>
  );
}
