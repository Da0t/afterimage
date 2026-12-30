"use client";
import VoiceNotes from "../voice-notes";
import ContributionInbox from "../contribution-inbox";
import { useRoom, useRoomState } from "./room-context";
export default function Integrations() {
  const room = useRoom();
  const { capture, focus, file, shown } = useRoomState();
  if (!room || file || shown !== room.versionId) return null;
  return (
    <section className="room-integrations">
      <h2>Recordings and contributions</h2>
      <VoiceNotes room={room} capture={capture} focus={focus} />
      <ContributionInbox room={room} capture={capture} />
    </section>
  );
}
