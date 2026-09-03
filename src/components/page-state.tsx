import { AlertCircle, Inbox, RefreshCw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

export function PageSkeleton() {
  return (
    <div className="space-y-8" aria-label="Loading page" aria-busy="true">
      <div className="space-y-3">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-9 w-72 max-w-full" />
      </div>
      <div className="grid grid-cols-3 gap-2 sm:gap-4">
        {[0, 1, 2].map((item) => (
          <Skeleton key={item} className="h-20 rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-80 rounded-2xl" />
    </div>
  );
}

export function ErrorState({ retry }: { retry: () => void }) {
  return (
    <div className="flex min-h-[420px] flex-col items-center justify-center rounded-2xl border bg-card px-6 text-center surface-shadow">
      <span className="mb-4 grid size-11 place-items-center rounded-full bg-red-50 text-red-700">
        <AlertCircle className="size-5" aria-hidden="true" />
      </span>
      <h2 className="text-lg font-semibold">We couldn&apos;t load your conversations.</h2>
      <p className="mt-2 max-w-sm text-sm leading-6 text-muted-foreground">
        Check the connection and try again.
      </p>
      <Button variant="outline" className="mt-5 min-h-11" onClick={retry}>
        <RefreshCw className="size-4" />
        Try again
      </Button>
    </div>
  );
}

export function EmptyState() {
  return (
    <div className="flex min-h-[340px] flex-col items-center justify-center rounded-2xl border border-dashed bg-card/70 px-6 text-center">
      <span className="mb-5 grid size-12 place-items-center rounded-full bg-emerald-50 text-emerald-700">
        <Inbox className="size-5" aria-hidden="true" />
      </span>
      <h2 className="text-xl font-semibold tracking-[-0.025em]">You&apos;re all caught up.</h2>
      <p className="mt-2 max-w-sm text-sm leading-6 text-muted-foreground">
        No WhatsApp conversations need your attention.
      </p>
    </div>
  );
}
