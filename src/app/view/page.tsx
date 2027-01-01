import type { Metadata } from "next";
import SharedRoom from "@/components/view/loader";

export const metadata: Metadata = {
  title: "A room in Afterimage",
  // The link itself is secret, so nothing should list this page.
  robots: { index: false },
};
export default function View() {
  return <SharedRoom />;
}
