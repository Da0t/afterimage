"use client";
import dynamic from "next/dynamic";
const Viewer = dynamic(() => import("@/components/viewer"), {
  ssr: false,
  loading: () => <main className="notice">Opening the room…</main>,
});
export default function Page() {
  return <Viewer />;
}
