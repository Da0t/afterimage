import type { ReactNode } from "react";

/** One memory, read in full. Long ones are set smaller so more fits at once. */
export default function Reading({
  note,
  byline,
  children,
}: {
  note: { text: string; memoryDate: string };
  byline: string;
  children?: ReactNode;
}) {
  return (
    <article className="reading">
      <div aria-live="polite">
        <p className="when">
          <strong>{note.memoryDate}</strong> {byline}
        </p>
        <blockquote data-long={note.text.length > 180}>{note.text}</blockquote>
      </div>
      {children}
    </article>
  );
}
