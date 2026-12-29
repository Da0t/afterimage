import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "Afterimage",
  description: "Revisit places that time took away.",
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
