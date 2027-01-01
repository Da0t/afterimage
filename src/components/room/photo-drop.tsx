"use client";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { stageText } from "@/lib/photo-room";
import { takenAt } from "../capture/taken-at";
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
  const { openPanel, photoRooms } = useRoomState();
  const { rooms, waiting, building, add, build, show } = photoRooms;
  const [problem, setProblem] = useState("");
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);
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

  return (
    <div className="photo-drop">
      {count > 0 && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void make(waiting);
          }}
        >
          <ul className="photo-years">
            {[...oldestFirst(rooms), ...waiting].map((item) => (
              <PhotoYear key={item.id} item={item} required={count > 1} />
            ))}
          </ul>
          {waiting.length > 0 && (
            <>
              <p className="hint">
                When did the room look like this? A guess is fine. Check the
                year on scanned prints, because a file often has the date of the
                scan.
              </p>
              <button className="primary" disabled={working}>
                {working
                  ? `Building ${building.number} of ${building.of}…`
                  : waiting.length === 1
                    ? "Build this room"
                    : `Build ${waiting.length} rooms`}
              </button>
            </>
          )}
        </form>
      )}
      {building && (
        <>
          <p role="status" className="hint">
            {stageText[building.stage]}
          </p>
          <progress aria-label="Making your room" />
        </>
      )}
      <button
        type="button"
        className="drop-zone"
        data-over={over}
        data-more={count > 0}
        disabled={working}
        onClick={() => input.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          void take(Array.from(e.dataTransfer.files));
        }}
      >
        <strong>
          {count
            ? "Add the same room in another year"
            : "Choose photos of a room"}
        </strong>
        <span>
          {count
            ? "Then move between the years."
            : "One old picture is enough. Add the same room in other years to move through time."}
        </span>
      </button>
      <input
        ref={input}
        type="file"
        accept="image/*"
        multiple
        aria-label="Choose photos of a room"
        hidden
        onChange={(e) => {
          const chosen = Array.from(e.target.files ?? []);
          e.target.value = "";
          void take(chosen);
        }}
      />
      {problem && (
        <p role="alert" className="problem">
          {problem}
        </p>
      )}
      <p className="hint">
        Building happens on this device. A photo is only sent when you keep its
        room. Parts the camera never saw stay dark.
      </p>
    </div>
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

function Thumbnail({ photo }: { photo: File }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    const made = URL.createObjectURL(photo);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- An address must be made and freed together.
    setUrl(made);
    return () => URL.revokeObjectURL(made);
  }, [photo]);
  return url ? (
    <Image unoptimized src={url} alt={photo.name} width={96} height={72} />
  ) : (
    <span className="thumbnail" />
  );
}
