import { formatINR } from "@taggify/shared";
import { cn } from "@/lib/utils";

/** Money is always mono, tabular and right-aligned where it sits in a column. */
export function Amount({ value, className, muted }: { value: string | number | null | undefined; className?: string; muted?: boolean }) {
  return <span className={cn("font-mono tabular", muted && "text-muted-foreground", className)}>{formatINR(value)}</span>;
}
