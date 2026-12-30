import type { ReactNode } from "react";

/** A section that opens in place. The browser draws the marker. */
export default function Disclosure({
  title,
  className,
  children,
}: {
  title: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <details className={className}>
      <summary>{title}</summary>
      {children}
    </details>
  );
}
