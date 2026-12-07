import Link from "next/link";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { errorMessage, isApiError } from "@/lib/api";

/** DESIGN.md §7.4: every list and detail screen has loading, empty, error and denied states. */

export function ListSkeleton({ rows = 6, flat }: { rows?: number; flat?: boolean }) {
  return (
    <ul className={flat ? "overflow-hidden" : "card overflow-hidden"} aria-busy aria-label="Loading">
      {Array.from({ length: rows }).map((_, i) => (
        <li key={i} className="border-b border-divider px-5 py-4 last:border-0">
          <div className="flex justify-between gap-3">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-4 w-24" />
          </div>
          <Skeleton className="mt-2.5 h-3.5 w-56" />
        </li>
      ))}
    </ul>
  );
}

export function DetailSkeleton() {
  return (
    <div aria-busy aria-label="Loading" className="space-y-4">
      <Skeleton className="h-4 w-24" />
      <Skeleton className="h-9 w-64" />
      <Skeleton className="h-28 w-full rounded-xl" />
      <Skeleton className="h-40 w-full rounded-xl" />
    </div>
  );
}

export function EmptyState({ message, action, flat }: { message: string; action?: ReactNode; flat?: boolean }) {
  return (
    <div className={flat ? "px-5 py-12 text-center" : "card px-5 py-12 text-center"}>
      <p className="text-body text-muted-foreground">{message}</p>
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  if (isApiError(error) && error.status === 403) return <DeniedState />;
  if (isApiError(error) && error.status === 404) return <EmptyState message="This record does not exist or was removed." />;
  return (
    <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive-subtle p-5">
      <p className="text-body-strong text-destructive">Could not load this.</p>
      <p className="mt-1 text-body text-foreground">{errorMessage(error)}</p>
      {onRetry && (
        <Button variant="outline" className="mt-3" onClick={onRetry}>
          Retry
        </Button>
      )}
    </div>
  );
}

export function DeniedState() {
  return (
    <div className="card px-5 py-12 text-center">
      <p className="text-body-strong">You do not have access to this.</p>
      <p className="mt-1 text-small text-muted-foreground">Ask a Super Admin if you need it.</p>
      <Button asChild variant="outline" className="mt-4">
        <Link href="/">Back to Home</Link>
      </Button>
    </div>
  );
}
