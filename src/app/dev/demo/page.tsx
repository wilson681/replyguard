import { notFound } from "next/navigation";

import { DemoScreen } from "@/features/demo/demo-screen";

export default function DemoPage() {
  if (process.env.NODE_ENV !== "development") notFound();
  return <DemoScreen />;
}
