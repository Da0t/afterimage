"use client";
import { useEffect } from "react";
import { useConvexAuth } from "convex/react";
import { useRoomState } from "../room/room-context";

/** Brings back what was made in this browser, once it is known who is here. */
export function BeginVisit({ signedIn }: { signedIn: boolean }) {
  const { begin } = useRoomState().visitor;
  useEffect(() => void begin(signedIn), [begin, signedIn]);
  return null;
}
/** The same, with a backend that knows whether someone is signed in. */
export function BeginVisitOrStay() {
  const { isLoading, isAuthenticated } = useConvexAuth();
  return isLoading ? null : <BeginVisit signedIn={isAuthenticated} />;
}
