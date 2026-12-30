import { CircleAlert } from "lucide-react";
import type { ReactNode } from "react";

/** An error message. The icon carries the meaning, so no extra color is needed. */
export default function Alert({ children }: { children: ReactNode }) {
  return (
    <div className="alert">
      <CircleAlert size={16} strokeWidth={1.5} aria-hidden />
      <p role="alert">{children}</p>
    </div>
  );
}
