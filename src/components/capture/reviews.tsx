"use client";
import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import Findings from "./findings";

const INSTRUCTIONS =
  "https://github.com/Da0t/afterimage/blob/main/scripts/README.md";

type Review = FunctionReturnType<typeof api.captureReviews.list>[number];

/** Checked photo sets of the room, the ones waiting for a decision among them. */
export default function Reviews({
  workspaceId,
}: {
  workspaceId: Id<"workspaces">;
}) {
  const reviews = useQuery(api.captureReviews.list, { workspaceId });
  if (!reviews?.length) return null;
  return (
    <section>
      <h3>Checked photos</h3>
      <ul className="reviews">
        {reviews.map((review) => (
          <li key={review._id}>
            <OneReview review={review} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function OneReview({ review }: { review: Review }) {
  const { _id, status, approximateDate, photoCount, requestedBy } = review;
  const removeReview = useMutation(api.captureReviews.remove);
  const [busy, setBusy] = useState(false),
    [problem, setProblem] = useState("");

  /** Resolves to a reason when the change did not happen. */
  async function run(change: () => Promise<string | void>) {
    setBusy(true);
    setProblem("");
    const otherwise = "That did not work. Try again.";
    setProblem((await change().catch(() => otherwise)) ?? "");
    setBusy(false);
  }
  const decide = (approved: boolean) =>
    run(async () => {
      const response = await fetch(`/api/capture-review/${_id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ approved }),
      });
      if (!response.ok) return (await response.json()).error;
    });

  return (
    <>
      <h4>{approximateDate}</h4>
      <p className="hint">
        {photoCount} photos
        {requestedBy && `, checked by ${requestedBy}`}
      </p>
      {status === "ready" ? (
        <p>
          Approved.{" "}
          <a href={INSTRUCTIONS} target="_blank" rel="noreferrer">
            Make the room on your computer
          </a>
          , then open the scene file here.
        </p>
      ) : status === "cancelled" ? (
        <p>Turned down. Choose other photos.</p>
      ) : (
        <>
          <Findings findings={review.findings} />
          {!review.canDecide && <p>Waiting for the owner to decide.</p>}
        </>
      )}
      <div className="actions">
        {review.canDecide && (
          <>
            <button disabled={busy} onClick={() => decide(true)}>
              Use these photos
            </button>
            <button
              className="quiet"
              disabled={busy}
              onClick={() => decide(false)}
            >
              Turn down
            </button>
          </>
        )}
        {review.canRemove && (
          <button
            className="quiet"
            disabled={busy}
            onClick={() =>
              run(async () => {
                await removeReview({ reviewId: _id });
              })
            }
          >
            Remove
          </button>
        )}
      </div>
      {problem && (
        <p role="alert" className="problem">
          {problem}
        </p>
      )}
    </>
  );
}
