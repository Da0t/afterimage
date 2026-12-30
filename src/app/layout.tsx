import { Suspense } from "react";
import { Providers } from "@/components/providers";
import { isAuthConfigured } from "@/lib/auth-config";
import type { Metadata } from "next";
import "@fontsource-variable/geist";
import "@fontsource-variable/newsreader/opsz.css";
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
      <body>
        <Suspense
          fallback={<main className="notice">Opening Afterimage…</main>}
        >
          <Providers enabled={isAuthConfigured()}>{children}</Providers>
        </Suspense>
      </body>
    </html>
  );
}
