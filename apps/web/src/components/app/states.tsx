import Link from "next/link";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { errorMessage, isApiError } from "@/lib/api";

/** DESIGN.md §7.4: every list and detail screen has loading, empty, error and denied states. */

export function ListSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <ul aria-busy aria-label="Loading">
      {Array.from({ length: rows }).map((_, i) => (
        <li key={i} className="glass mb-2.5 rounded-3xl px-4 py-3.5">
          <div className="flex justify-between gap-3">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-5 w-24" />
          </div>
          <Skeleton className="mt-2 h-4 w-56" />
        </li>
      ))}
    </ul>
  );
}

export function DetailSkeleton() {
  return (
    <div aria-busy aria-label="Loading" className="space-y-4">
      <Skeleton className="h-4 w-24" />
      <Skeleton className="h-7 w-64" />
      <Skeleton className="h-24 w-full" />
      <Skeleton className="h-40 w-full" />
    </div>
  );
}

export function EmptyState({ message, action }: { message: string; action?: ReactNode }) {
  return (
    <div className="glass rounded-3xl px-4 py-12 text-center">
      <p className="text-sm text-muted-foreground">{message}</p>
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  if (isApiError(error) && error.status === 403) return <DeniedState />;
  if (isApiError(error) && error.status === 404) return <EmptyState message="This record does not exist or was removed." />;
  return (
    <div role="alert" className="rounded-2xl border border-destructive/40 bg-destructive/10 p-5 backdrop-blur-md">
      <p className="text-sm font-medium text-destructive">Could not load this.</p>
      <p className="mt-1 text-sm text-foreground">{errorMessage(error)}</p>
      {onRetry && (
        <Button variant="outline" size="lg" className="mt-3" onClick={onRetry}>
          Retry
        </Button>
      )}
    </div>
  );
}

export function DeniedState() {
  return (
    <div className="py-12 text-center">
      <p className="font-medium">You do not have access to this.</p>
      <p className="mt-1 text-sm text-muted-foreground">Ask a Super Admin if you need it.</p>
      <Button asChild variant="outline" size="lg" className="mt-4">
        <Link href="/">Back to Home</Link>
      </Button>
    </div>
  );
}
