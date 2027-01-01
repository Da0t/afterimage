"use client";
import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import type { Viewpoint } from "@/scene/types";
export default function ContributionInbox({
  room,
  capture,
}: {
  room: { workspaceId: Id<"workspaces">; versionId: Id<"worldVersions"> };
  capture: () => Viewpoint | null;
}) {
  const state = useQuery(api.photon.list, room);
  const pair = useMutation(api.photon.pairCode),
    unpair = useMutation(api.photon.unpair),
    review = useMutation(api.photon.review);
  const [code, setCode] = useState(""),
    [message, setMessage] = useState("");
  return (
    <section className="arrivals">
      <h3>Messages from family</h3>
      <p className="hint">
        Texts sent to this room by iMessage wait here until someone places them.
      </p>
      {!state?.configured && (
        <p className="hint">iMessage is not connected in this copy yet.</p>
      )}
      {state?.configured && state.owner && (
        <button
          onClick={async () => {
            try {
              setCode(await pair(room));
            } catch {
              setMessage("Could not make a code.");
            }
          }}
        >
          Connect a phone
        </button>
      )}
      {code && (
        <p>
          From that phone, text <code>AFTERIMAGE {code}</code> to this room’s
          iMessage number within 10 minutes.
        </p>
      )}
      <ul className="phones">
        {state?.pairs
          .filter((pair) => pair.active && pair.versionId === room.versionId)
          .map((pair) => (
            <li key={pair._id}>
              <p>A connected phone</p>
              {state.owner && (
                <button
                  className="quiet"
                  onClick={() => void unpair({ id: pair._id })}
                >
                  Disconnect
                </button>
              )}
            </li>
          ))}
      </ul>
      <ul>
        {state?.items.map((item) => (
          <li key={item._id}>
            {/* Someone who can add it gets the same words in the field below. */}
            {!(item.status === "pending" && state.editor) && (
              <p>{item.originalText}</p>
            )}
            <p className="hint">
              Sent {item.sentAt}
              {item.status !== "pending" && `, ${item.status}`}
            </p>
            {item.status === "pending" && state.editor && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const form = new FormData(e.currentTarget),
                    view = capture();
                  if (!view) {
                    setMessage("Click a spot in the room first.");
                    return;
                  }
                  try {
                    await review({
                      id: item._id,
                      approve: true,
                      text: String(form.get("text") ?? ""),
                      memoryDate: String(form.get("date") ?? "Unknown"),
                      ...view,
                    });
                    setMessage(
                      "Added to the room. The message stays as it was sent.",
                    );
                  } catch {
                    setMessage("Could not add this message.");
                  }
                }}
              >
                <label>
                  What the memory says
                  <textarea
                    required
                    maxLength={2000}
                    name="text"
                    defaultValue={(item.originalText ?? item.text ?? "").slice(
                      0,
                      2000,
                    )}
                  />
                </label>
                <label>
                  When was it?
                  <input
                    name="date"
                    maxLength={100}
                    placeholder="Summer 1998, or a guess"
                  />
                </label>
                <div className="actions">
                <button>Add at this view</button>
                <button
                  type="button"
                  className="quiet"
                  onClick={async () => {
                    try {
                      await review({
                        id: item._id,
                        approve: false,
                        text: "",
                        memoryDate: "",
                        position: [],
                        camera: [],
                        target: [],
                      });
                    } catch {
                      setMessage("Could not turn this message down.");
                    }
                  }}
                >
                  Turn down
                </button>
                </div>
              </form>
            )}
          </li>
        ))}
      </ul>
      <p role="status">{message}</p>
    </section>
  );
}
