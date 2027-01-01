"use client";
import { useRoomState } from "../room/room-context";
import { askToSave } from "./store";

/** Signs in, after which everything made here moves into a private room. */
export default function SignInToSave({ primary }: { primary?: boolean }) {
  const { settled } = useRoomState().visitor;
  return (
    <a
      className={primary ? "button primary" : "button"}
      href="/sign-in"
      onClick={async (e) => {
        askToSave();
        if (e.metaKey || e.ctrlKey || e.shiftKey) return;
        e.preventDefault();
        await settled();
        // A server route that leaves for the sign-in page, so not a page of the app.
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        location.assign("/sign-in");
      }}
    >
      Sign in to save and share
    </a>
  );
}
