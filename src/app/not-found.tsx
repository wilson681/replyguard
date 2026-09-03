import { ArrowLeft, SearchX } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="grid min-h-[60dvh] place-items-center px-6 text-center">
      <div><span className="mx-auto grid size-12 place-items-center rounded-full bg-secondary"><SearchX className="size-5" /></span><h1 className="mt-5 text-2xl font-semibold tracking-tight">Page not found</h1><p className="mt-2 text-sm text-muted-foreground">The page you&apos;re looking for doesn&apos;t exist.</p><Button asChild variant="outline" className="mt-6"><Link href="/pending"><ArrowLeft className="size-4" />Back to Pending</Link></Button></div>
    </div>
  );
}
