import type { Metadata } from "next";

import { PendingScreen } from "@/features/conversations/pending-screen";

export const metadata: Metadata = { title: "Pending" };

export default function PendingPage() {
  return <PendingScreen />;
}
