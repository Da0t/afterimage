"use client";
import dynamic from "next/dynamic";

const Room = dynamic(() => import("."), {
  ssr: false,
  loading: () => <main className="notice">Opening the room…</main>,
});

/** A shared room needs the backend that holds it. */
export default function SharedRoom({ backend }: { backend: boolean }) {
  if (!backend)
    return (
      <main className="notice">
        <p>Shared rooms open on the Afterimage site that made the link.</p>
      </main>
    );
  return <Room />;
}
