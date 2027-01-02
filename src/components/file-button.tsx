"use client";
import type { ReactNode } from "react";

type Picker = {
  /** What is chosen here, for people who cannot see the words around it. */
  label: string;
  accept: string;
  multiple?: boolean;
  required?: boolean;
  disabled?: boolean;
  onChoose: (files: File[]) => void;
  /** Someone is about to choose: a pointer over it, or focus on it. */
  onReach?: () => void;
};

/** A button that opens the file picker. The browser's own field lies over it, unseen. */
export default function FileButton({
  label,
  onChoose,
  onReach,
  className = "",
  children,
  ...field
}: Picker & { className?: string; children: ReactNode }) {
  return (
    <label
      className={`button file-button ${className}`}
      data-disabled={field.disabled}
      onPointerEnter={onReach}
      onFocus={onReach}
    >
      {children}
      <input
        {...field}
        type="file"
        aria-label={label}
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          // A required field has to keep its files. Elsewhere choosing the same
          // file again must count as a change.
          if (!field.required) e.target.value = "";
          if (files.length || field.required) onChoose(files);
        }}
      />
    </label>
  );
}

/** One thing to choose: what it is on the left, the button on the right. */
export function FileRow({
  title,
  note,
  children,
  ...picker
}: Picker & {
  className?: string;
  /** What it is, unless the heading over it says so. */
  title?: string;
  /** What fits here, or what was chosen. */
  note?: ReactNode;
  /** The words on the button. */
  children: ReactNode;
}) {
  return (
    <div className="file-row">
      <div>
        {title && <p>{title}</p>}
        {note && <p className="hint">{note}</p>}
      </div>
      <FileButton {...picker}>{children}</FileButton>
    </div>
  );
}
