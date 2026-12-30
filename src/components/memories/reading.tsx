import type { ReactNode } from "react";

export type Account = {
  id: string;
  text: string;
  memoryDate: string;
  byline: string;
};

/**
 * One memory, read in full. Long ones are set smaller so more fits at once.
 * What other people remember about the same moment stands beside it.
 */
export default function Reading({
  note,
  byline,
  others = [],
  onOther,
  children,
}: {
  note: { text: string; memoryDate: string };
  byline: string;
  others?: Account[];
  onOther?: (id: string) => void;
  children?: ReactNode;
}) {
  return (
    <article className="reading" data-shared={others.length > 0}>
      <div className="accounts">
        <div aria-live="polite">
          <p className="when">
            <strong>{note.memoryDate}</strong> {byline}
          </p>
          <blockquote data-long={note.text.length > 180}>
            {note.text}
          </blockquote>
        </div>
        {others.length > 0 && (
          <ul aria-label="The same moment, told by others">
            {others.map((other) => (
              <li key={other.id}>
                <button onClick={() => onOther?.(other.id)}>
                  <span className="when">
                    <strong>{other.memoryDate}</strong> {other.byline}
                  </span>
                  <span className="told">{other.text}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      {children}
    </article>
  );
}
