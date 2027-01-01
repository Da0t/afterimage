import Link from "next/link";
import Disclosure from "../disclosure";

export default function CaptureGuide() {
  return (
    <Disclosure title="How to photograph a whole room" className="capture-guide">
      <ol>
        <li>Ask first if the room is not yours.</li>
        <li>
          Take 20 to 40 photos from different spots, each overlapping the last.
        </li>
        <li>Leave the furniture and the lights alone until you finish.</li>
        <li>Keep photos from different years in separate folders.</li>
      </ol>
      <p>
        Then <Link href="/build-room">build a room you can walk through</Link>.
      </p>
    </Disclosure>
  );
}
