"use client";
import VoiceNotes from "../voice-notes";
import ContributionInbox from "../contribution-inbox";
import { useRoom, useRoomState } from "./room-context";

/** Memories that arrive as sound or as a text message, under the written ones. */
export default function Integrations() {
  const room = useRoom();
  const { capture, focus, file, shown } = useRoomState();
  if (!room || file || shown !== room.versionId) return null;
  return (
    <>
      <VoiceNotes room={room} capture={capture} focus={focus} />
      <ContributionInbox room={room} capture={capture} />
    </>
  );
}
