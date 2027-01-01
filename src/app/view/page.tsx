import type { Metadata } from "next";
import SharedRoom from "@/components/view/loader";
import { isAuthConfigured } from "@/lib/auth-config";

export const metadata: Metadata = {
  title: "A room in Afterimage",
  // The link itself is secret, so nothing should list this page.
  robots: { index: false },
};
export default function View() {
  // The same check that decides whether the app has a backend at all.
  return (
    <SharedRoom
      backend={isAuthConfigured() && !!process.env.NEXT_PUBLIC_CONVEX_URL}
    />
  );
}
