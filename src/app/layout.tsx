import { Suspense } from "react";
import { Providers } from "@/components/providers";
import { isAuthConfigured } from "@/lib/auth-config";
import type { Metadata } from "next";
import "@fontsource-variable/instrument-sans";
import "./globals.css";
export const metadata: Metadata = {
  // Apps that show a preview of a link need the picture's full address.
  metadataBase: new URL("https://afterimage-memories.vercel.app"),
  title: "Afterimage: step back into a room from one old photo",
  description:
    "Turn a picture into a room you can look around, then leave memories on the exact spot where they happened.",
  // Previews take each page's own title and description, so none are set here.
  openGraph: { type: "website", siteName: "Afterimage" },
  twitter: { card: "summary_large_image" },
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
