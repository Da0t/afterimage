import type { Finding } from "../../../convex/lib/capture";

const FEW = 3;

/** What was found about a set, with the photos it is about. */
export default function Findings({ findings }: { findings: Finding[] }) {
  if (!findings.length)
    return <p className="hint">Nothing looks wrong with these photos.</p>;
  return (
    <ul className="findings">
      {findings.map(({ code, text, photos }) => (
        <li key={code}>
          {text}
          {photos.length > FEW ? (
            <details>
              <summary>Which photos</summary>
              <p className="hint">{photos.join(", ")}</p>
            </details>
          ) : (
            photos.length > 0 && <p className="hint">{photos.join(", ")}</p>
          )}
        </li>
      ))}
    </ul>
  );
}
