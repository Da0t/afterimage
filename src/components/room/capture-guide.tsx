import Disclosure from "../disclosure";

export default function CaptureGuide() {
  return (
    <Disclosure title="How to photograph a room" className="capture-guide">
      <div>
        <ol>
          <li>Pick one room you have permission to photograph.</li>
          <li>
            Take 20 to 40 photos from different spots, each overlapping the last.
          </li>
          <li>Leave the furniture and the lights alone until you finish.</li>
          <li>Keep photos from different years in separate folders.</li>
          <li>
            Save the originals and write down roughly when they were taken.
          </li>
        </ol>
        <p className="hint">
          Build the scene with Afterimage’s free local reconstruction tool, then
          open the resulting room.spz or room.room.json here. Photo checks
          alone do not build a scene.
        </p>
        <a href="https://github.com/Da0t/afterimage/blob/main/scripts/README.md"
          target="_blank" rel="noreferrer">
          Build a room from your photos
        </a>
      </div>
    </Disclosure>
  );
}
