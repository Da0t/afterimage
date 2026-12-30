import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";

/** A section that opens in place. Sections sharing a `group` close each other. */
export default function Disclosure({
  title,
  group,
  className,
  children,
}: {
  title: string;
  group?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <details className={className} name={group}>
      <summary>
        {title}
        <ChevronDown size={16} strokeWidth={1.5} aria-hidden />
      </summary>
      {children}
    </details>
  );
}
