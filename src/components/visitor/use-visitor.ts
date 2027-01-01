"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PhotoRooms } from "../room/photo-rooms";
import {
  dropMemories,
  keepMemory,
  keepOpenId,
  keepRooms,
  loadKept,
  type BrowserMemory,
  type BrowserRoom,
  type Kept,
} from "./store";

/** A browser that never answers must not keep the room closed. */
const PATIENCE = 3000;
const nothing: Kept = { rooms: [], memories: [], openId: null };

/**
 * Keeps photo rooms and a visitor's memories in this browser. Nothing is read
 * until begin says whether someone is signed in.
 */
export function useVisitor({ rooms, openId, restored, restore }: PhotoRooms) {
  const [memories, setMemories] = useState<BrowserMemory[]>([]);
  const [signedIn, setSignedIn] = useState<boolean>();
  /** False once the browser refused to keep something. */
  const [keeps, setKeeps] = useState(true);
  /** What was here when the page opened. */
  const [found, setFound] = useState<Kept>(nothing);

  /** Writes happen in order, and leaving the page waits for the last one. */
  const writes = useRef<Promise<void>>(Promise.resolve());
  const write = useCallback((work: () => Promise<unknown>) => {
    const done = writes.current.then(work).then(
      () => {},
      () => setKeeps(false),
    );
    writes.current = done;
    return done;
  }, []);

  const begun = useRef(false);
  const stored = useRef<readonly BrowserRoom[]>([]);
  const begin = useCallback(
    async (signedIn: boolean) => {
      setSignedIn(signedIn);
      if (begun.current) return;
      begun.current = true;
      const kept = await Promise.race([
        loadKept(),
        new Promise<never>((_, reject) => setTimeout(reject, PATIENCE)),
      ]).catch(() => {
        setKeeps(false);
        return nothing;
      });
      stored.current = kept.rooms;
      setFound(kept);
      setMemories((now) => [...kept.memories, ...now]);
      // A link to a scene, or a room of one's own, goes before the last visit.
      const params = new URLSearchParams(location.search);
      const elsewhere = signedIn || params.has("example") || params.has("build");
      await restore(kept.rooms, elsewhere ? "" : (kept.openId ?? ""));
    },
    [restore],
  );

  useEffect(() => {
    if (!restored) return;
    const before = stored.current;
    stored.current = rooms;
    write(() => keepRooms(before, rooms));
    const gone = before.filter(({ id }) => !rooms.some((room) => room.id === id));
    if (!gone.length) return;
    // The spots of a memory mean nothing without its room.
    const inGone = (memory: BrowserMemory) =>
      gone.some(({ id }) => id === memory.roomId);
    write(async () => {
      const { memories } = await loadKept();
      await dropMemories(memories.filter(inGone).map(({ id }) => id));
    });
    setMemories((now) => now.filter((memory) => !inGone(memory)));
  }, [restored, rooms, write]);
  useEffect(() => {
    if (restored && !signedIn) keepOpenId(openId || null);
  }, [restored, signedIn, openId]);

  /**
   * Adds a memory, or replaces the one with its ID. Resolves when it is stored,
   * or when the browser refused, which sets keeps.
   */
  const putMemory = useCallback(
    async (memory: BrowserMemory) => {
      await write(() => keepMemory(memory));
      setMemories((now) =>
        now.some(({ id }) => id === memory.id)
          ? now.map((other) => (other.id === memory.id ? memory : other))
          : [...now, memory],
      );
    },
    [write],
  );
  const dropMemory = useCallback(
    async (id: string) => {
      await write(() => dropMemories([id]));
      setMemories((now) => now.filter((memory) => memory.id !== id));
    },
    [write],
  );
  /** Resolves when everything so far is stored, or could not be. */
  const settled = useCallback(() => writes.current, []);

  return useMemo(
    () => ({
      /** True only when it is known that nobody is signed in. */
      visiting: signedIn === false,
      memories,
      keeps,
      found,
      begin,
      putMemory,
      dropMemory,
      settled,
    }),
    [signedIn, memories, keeps, found, begin, putMemory, dropMemory, settled],
  );
}
export type Visitor = ReturnType<typeof useVisitor>;
