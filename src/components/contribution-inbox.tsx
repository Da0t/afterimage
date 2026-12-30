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
    <details className="history">
      <summary>Family contributions</summary>
      <p>
        Paired iMessage text contributions arrive here for review. No messages
        are sent automatically.
      </p>
      {!state?.configured && (
        <p>
          Free Photon project and webhook setup are required. Photo and audio
          intake are not connected yet.
        </p>
      )}
      {state?.configured && state.owner && (
        <button
          onClick={async () => {
            try {
              setCode(await pair(room));
            } catch {
              setMessage("Could not create pairing code.");
            }
          }}
        >
          Create pairing code
        </button>
      )}
      {code && (
        <p>
          Send <code>AFTERIMAGE {code}</code> to your configured Photon iMessage
          destination within 10 minutes.
        </p>
      )}
      <ul>
        {state?.pairs
          .filter((pair) => pair.active && pair.versionId === room.versionId)
          .map((pair) => (
            <li key={pair._id}>
              <p>Paired contributor</p>
              {state.owner && (
                <button onClick={() => void unpair({ id: pair._id })}>
                  Remove pairing
                </button>
              )}
            </li>
          ))}
      </ul>
      <ul>
        {state?.items.map((item) => (
          <li key={item._id}>
            <p>{item.originalText}</p>
            <small>
              Original contribution sent {item.sentAt}. {item.status}
            </small>
            {item.status === "pending" && state.editor && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const form = new FormData(e.currentTarget),
                    view = capture();
                  if (!view) {
                    setMessage("Choose a point in the room study first.");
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
                      "Contribution approved at this viewpoint. Original preserved.",
                    );
                  } catch {
                    setMessage("Could not approve contribution.");
                  }
                }}
              >
                <label>
                  Memory text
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
                  Memory date
                  <input
                    name="date"
                    maxLength={100}
                    placeholder="Approximate or unknown"
                  />
                </label>
                <button>Approve here</button>
                <button
                  type="button"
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
                      setMessage("Could not reject contribution.");
                    }
                  }}
                >
                  Reject
                </button>
              </form>
            )}
          </li>
        ))}
      </ul>
      <p role="status">{message}</p>
    </details>
  );
}
