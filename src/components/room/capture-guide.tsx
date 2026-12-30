export default function CaptureGuide() {
  return (
    <details className="capture-guide">
      <summary>How to capture a room</summary>
      <div>
        <p>Choose one room you have permission to photograph.</p>
        <ol>
          <li>Take 8 to 16 overlapping photos from different positions.</li>
          <li>Keep furniture and lighting consistent during capture.</li>
          <li>
            Include shared details in neighboring views so they can be matched.
          </li>
          <li>Keep photos from different years in separate groups.</li>
          <li>Keep the original files and note an approximate date.</li>
        </ol>
        <p>
          Photos are not reconstructed in this prototype. Generation is disabled
          under the zero-spending rule.
        </p>
      </div>
    </details>
  );
}
