"use client";
import dynamic from "next/dynamic";

const SharedRoom = dynamic(() => import("."), {
  ssr: false,
  loading: () => <main className="notice">Opening the room…</main>,
});
export default SharedRoom;
