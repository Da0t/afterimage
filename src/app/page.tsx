"use client";
import dynamic from "next/dynamic";
const Room = dynamic(() => import("@/components/room"), {
  ssr: false,
  loading: () => <main className="notice">Opening the room…</main>,
});
export default function Page() {
  return <Room />;
}
