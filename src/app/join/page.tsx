import type { Metadata } from "next";
import Invitation from "@/components/sharing/invitation";

export const metadata: Metadata = {
  title: "Join a room in Afterimage",
  // The link itself is secret, so nothing should list this page.
  robots: { index: false },
};
export default function Join() {
  return <Invitation />;
}
