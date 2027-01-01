"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { OpenOptions } from "@/scene/types";
import { photoToRoom, printNotes, type PhotoRoomStage } from "@/lib/photo-room";

/** One room at one time, made here from a photo and not kept in a room yet. */
export type PhotoRoom = {
  id: string;
  scene: File;
  /** The view.json that belongs to the scene. */
  view: File;
  /** The original picture. */
  photo?: File;
  /** When the room looked like this, in someone's own words. Empty when unknown. */
  date: string;
  /** How the room was made, up to 200 characters. */
  made?: string;
};
/** A photo that has not become a room yet. */
export type WaitingPhoto = {
  id: string;
  photo: File;
  date: string;
  problem?: string;
};
type Building = {
  id: string;
  stage: PhotoRoomStage;
  number: number;
  of: number;
};

/** Each room is a few megabytes and stays in memory until the page closes. */
export const MOST_PHOTO_ROOMS = 10;
const MADE = "Depth estimated from one photo";

const changed = <T extends { id: string }>(
  list: readonly T[],
  id: string,
  change: Partial<T>,
) => list.map((item) => (item.id === id ? { ...item, ...change } : item));

/**
 * The rooms someone made from photos in this browser, each with its own date.
 * `openFiles` puts a scene on screen and `file` is the one that is there now.
 */
export function usePhotoRooms(
  file: File | null,
  openFiles: (files: File[], options?: OpenOptions) => Promise<boolean>,
) {
  const [rooms, setRooms] = useState<PhotoRoom[]>([]);
  const [waiting, setWaiting] = useState<WaitingPhoto[]>([]);
  const [building, setBuilding] = useState<Building | null>(null);
  /** The room that was asked for last, until it is on screen. */
  const [opening, setOpening] = useState("");
  // False until a stored list was put back, so an empty one never replaces it.
  const [restored, setRestored] = useState(false);
  /** What is happening while the rooms are being stored. Empty otherwise. */
  const [keeping, setKeeping] = useState("");
  const openId = rooms.find(({ scene }) => scene === file)?.id ?? "";

  const now = useRef({ rooms, waiting });
  useEffect(() => {
    now.current = { rooms, waiting };
  });
  const busy = useRef(false);

  const show = useCallback(
    async (room: PhotoRoom) => {
      setOpening(room.id);
      await openFiles([room.scene, room.view], { blend: true });
      // A later request may have taken over while this one was loading.
      setOpening((id) => (id === room.id ? "" : id));
    },
    [openFiles],
  );
  const open = useCallback(
    async (id: string) => {
      const room = now.current.rooms.find((room) => room.id === id);
      if (room) await show(room);
    },
    [show],
  );

  /** Lines photos up. Nothing is made of them until build is called. */
  const add = useCallback((photos: { photo: File; date?: string }[]) => {
    const added = photos.map(({ photo, date = "" }) => ({
      id: crypto.randomUUID(),
      photo,
      date,
    }));
    setWaiting((list) => [...list, ...added]);
    return added;
  }, []);

  /**
   * Makes a room of each photo, one after the other. Resolves to the new rooms.
   * A photo that fails stays in line with the reason.
   */
  const build = useCallback(async (photos: WaitingPhoto[]) => {
    if (busy.current) return [];
    busy.current = true;
    const made: PhotoRoom[] = [];
    try {
      for (const [i, { id, photo, date }] of photos.entries()) {
        const at = { id, number: i + 1, of: photos.length };
        setBuilding({ ...at, stage: "model" });
        setWaiting((list) => changed(list, id, { problem: undefined }));
        try {
          const [scene, view] = await photoToRoom(photo, (stage) =>
            setBuilding({ ...at, stage }),
          );
          // The date may have been changed meanwhile.
          const latest = now.current.waiting.find((item) => item.id === id);
          const room = {
            id,
            scene,
            view,
            photo,
            date: latest?.date ?? date,
            // Also says what was changed in a scanned print.
            made: [MADE, ...(printNotes.get(scene) ?? [])].join(", "),
          };
          made.push(room);
          setRooms((list) => [...list, room]);
          setWaiting((list) => list.filter((item) => item.id !== id));
        } catch (error) {
          const problem = (error as Error).message;
          setWaiting((list) => changed(list, id, { problem }));
        }
      }
    } finally {
      busy.current = false;
      setBuilding(null);
    }
    return made;
  }, []);

  const setDate = useCallback((id: string, date: string) => {
    setRooms((list) => changed(list, id, { date }));
    setWaiting((list) => changed(list, id, { date }));
  }, []);
  /** Takes a photo or a finished room off the list. Close an open room first. */
  const remove = useCallback((id: string) => {
    setRooms((list) => list.filter((item) => item.id !== id));
    setWaiting((list) => list.filter((item) => item.id !== id));
  }, []);
  /** Puts a stored list back. Call it once, also when nothing was stored. */
  const restore = useCallback(
    async (stored: PhotoRoom[], openId = "") => {
      setRooms((list) => [
        ...stored.filter(({ id }) => !list.some((room) => room.id === id)),
        ...list,
      ]);
      setRestored(true);
      const room = stored.find(({ id }) => id === openId);
      if (room) await show(room);
    },
    [show],
  );

  return useMemo(
    () => ({
      rooms,
      openId,
      opening,
      waiting,
      building,
      restored,
      keeping,
      setKeeping,
      add,
      build,
      open,
      show,
      setDate,
      remove,
      restore,
    }),
    [
      rooms,
      openId,
      opening,
      waiting,
      building,
      restored,
      keeping,
      add,
      build,
      open,
      show,
      setDate,
      remove,
      restore,
    ],
  );
}
export type PhotoRooms = ReturnType<typeof usePhotoRooms>;
