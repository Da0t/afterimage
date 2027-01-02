"use client";
import { useEffect, useEffectEvent, useState } from "react";
import { getReady, stageText } from "@/lib/photo-room";
import { takenAt } from "../capture/taken-at";
import FileButton from "../file-button";
import Thumbnail from "../thumbnail";
import { oldestFirst } from "../timeline/eras";
import {
  MOST_PHOTO_ROOMS,
  type PhotoRoom,
  type WaitingPhoto,
} from "./photo-rooms";
import { useRoomState } from "./room-context";

const isPhoto = (file: File) =>
  /^image\//.test(file.type) ||
  /\.(jpe?g|png|webp|heic|heif)$/i.test(file.name);

/** The year a camera wrote into the file. A scanner writes the year of the scan. */
async function yearIn(photo: File) {
  const start = await photo.slice(0, 256 * 1024).arrayBuffer();
  return takenAt(new Uint8Array(start))?.slice(0, 4) ?? "";
}

/**
 * Drop or choose photos. One photo opens as a room a moment later. Several are
 * the same room at different times, so each is asked for its year first.
 */
export default function PhotoDrop() {
  const { panel, openPanel, photoRooms } = useRoomState();
  const { rooms, waiting, building, add, build, show } = photoRooms;
  const [problem, setProblem] = useState("");
  const [over, setOver] = useState(false);
  const count = rooms.length + waiting.length;
  const working = !!building;

  async function make(photos: WaitingPhoto[]) {
    const made = await build(photos);
    if (!made.length) return;
    await show(oldestFirst(made)[0]);
    // Show the rooms themselves, unless a photo still needs attention here.
    if (made.length === photos.length) openPanel(null);
  }
  async function take(chosen: File[]) {
    if (!chosen.length || working) return;
    setProblem("");
    if (!chosen.every(isPhoto)) {
      setProblem("That isn't a photo. Choose JPG or PNG pictures of a room.");
      return;
    }
    if (count + chosen.length > MOST_PHOTO_ROOMS) {
      setProblem(
        `Up to ${MOST_PHOTO_ROOMS} photos fit here at a time. Remove one first, or choose fewer.`,
      );
      return;
    }
    if (!count && chosen.length === 1) return make(add([{ photo: chosen[0] }]));
    add(
      await Promise.all(
        chosen.map(async (photo) => ({
          photo,
          date: await yearIn(photo).catch(() => ""),
        })),
      ),
    );
  }

  const choose = (words: string, className?: string) => (
    <FileButton
      className={className}
      label="Choose photos of a room"
      accept="image/*"
      multiple
      disabled={working}
      onChoose={(chosen) => void take(chosen)}
      onReach={getReady}
    >
      {words}
    </FileButton>
  );
  const dropped = useEffectEvent((photos: File[]) => void take(photos));
  const shown = panel === "scenes";
  // Photos can be dropped anywhere in the window while the panel is open.
  useEffect(() => {
    if (!shown) return;
    const holdsFiles = (e: DragEvent) =>
      !!e.dataTransfer?.types.includes("Files");
    const drag = (e: DragEvent) => {
      if (!holdsFiles(e)) return;
      e.preventDefault();
      setOver(true);
    };
    const leave = (e: DragEvent) => {
      if (!e.relatedTarget) setOver(false);
    };
    const drop = (e: DragEvent) => {
      if (!holdsFiles(e)) return;
      e.preventDefault();
      setOver(false);
      dropped(Array.from(e.dataTransfer!.files));
    };
    addEventListener("dragover", drag);
    addEventListener("dragleave", leave);
    addEventListener("drop", drop);
    return () => {
      setOver(false);
      removeEventListener("dragover", drag);
      removeEventListener("dragleave", leave);
      removeEventListener("drop", drop);
    };
  }, [shown]);

  return (
    <section
      className="photo-drop"
      data-over={over}
      // A photo on its way will need the depth model: it can come now.
      onDragEnter={getReady}
    >
      {count > 0 ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void make(waiting);
          }}
        >
          <h3>
            {waiting.length
              ? "When did the room look like this?"
              : "Rooms from your photos"}
          </h3>
          {waiting.length > 0 && (
            <p className="hint">
              A guess is fine. On a scanned print, check the year: the file may
              hold the date of the scan.
            </p>
          )}
          <ul className="photo-years">
            {[...oldestFirst(rooms), ...waiting].map((item) => (
              <PhotoYear key={item.id} item={item} required={count > 1} />
            ))}
          </ul>
          <div className="actions">
            {waiting.length > 0 && (
              <button className="primary" disabled={working}>
                {working
                  ? `Building ${building.number} of ${building.of}…`
                  : waiting.length === 1
                    ? "Build this room"
                    : `Build ${waiting.length} rooms`}
              </button>
            )}
            {choose("Add photos")}
          </div>
        </form>
      ) : (
        <>
          <p>
            One photo is enough. If you have the same room in other years, add
            those too and move between them.
          </p>
          <div className="actions">
            {choose("Choose photos", "primary")}
            <span className="hint drop-hint">or drop them here</span>
          </div>
        </>
      )}
      {building && (
        <div>
          <progress aria-label="Making your room" />
          <p role="status" className="hint">
            {stageText[building.stage]}
          </p>
        </div>
      )}
      {problem && (
        <p role="alert" className="problem">
          {problem}
        </p>
      )}
      <p className="hint">
        Rooms are built on this device. A photo is only sent if you save its
        room.
      </p>
    </section>
  );
}

/** One photo, its year, and the room it became. */
function PhotoYear({
  item,
  required,
}: {
  item: PhotoRoom | WaitingPhoto;
  required: boolean;
}) {
  const { closeFile, openPanel, photoRooms } = useRoomState();
  const { openId, building, open, setDate, remove } = photoRooms;
  const [asking, setAsking] = useState(false);
  const finished = "scene" in item;
  const { id, photo, date } = item;
  const name = photo?.name ?? (finished ? item.scene.name : "photo");
  const problem = finished ? "" : item.problem;
  return (
    <li>
      {photo && <Thumbnail photo={photo} />}
      <div>
        <input
          aria-label={`When the room looked like ${name}`}
          required={required}
          maxLength={100}
          value={date}
          placeholder="1988, or a guess"
          onChange={(e) => setDate(id, e.target.value)}
        />
        {asking ? (
          <>
            <p>Remove this room, and any memories in it?</p>
            <div className="actions">
              <button
                type="button"
                className="danger"
                onClick={() => {
                  if (id === openId) closeFile();
                  remove(id);
                }}
              >
                Remove
              </button>
              <button type="button" onClick={() => setAsking(false)}>
                Keep it
              </button>
            </div>
          </>
        ) : (
          <div className="actions">
            {finished &&
              (id === openId ? (
                <span className="here">You are here</span>
              ) : (
                <button
                  type="button"
                  className="quiet"
                  disabled={!!building}
                  onClick={async () => {
                    await open(id);
                    // On a phone the panel covers the room.
                    if (matchMedia("(max-width: 800px)").matches)
                      openPanel(null);
                  }}
                >
                  Go there
                </button>
              ))}
            <button
              type="button"
              className="quiet"
              disabled={!!building}
              aria-label={`Remove ${name}`}
              onClick={() => (finished ? setAsking(true) : remove(id))}
            >
              Remove
            </button>
          </div>
        )}
        {problem && (
          <p role="alert" className="problem">
            {problem}
          </p>
        )}
      </div>
    </li>
  );
}
