import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Mobile register row (DESIGN.md §6.1): one tap target at least 64px tall, rows separated by
 * a 1px border, the whole row opens the detail.
 */
export function ListRow({
  href,
  primary,
  trailing,
  secondary,
  footer,
  className,
}: {
  href: string;
  primary: ReactNode;
  trailing?: ReactNode;
  secondary?: ReactNode;
  footer?: ReactNode;
  className?: string;
}) {
  return (
    <li className={cn("glass hover-lift mb-2.5 rounded-3xl", className)}>
      <Link href={href} className="block min-h-16 rounded-3xl px-4 py-3.5 transition-colors duration-150 hover:bg-foreground/[0.03] focus-visible:outline-2 focus-visible:outline-ring active:bg-foreground/5">
        <div className="flex items-baseline justify-between gap-3">
          <p className="min-w-0 truncate font-medium">{primary}</p>
          {trailing && <div className="shrink-0">{trailing}</div>}
        </div>
        {secondary && <p className="mt-0.5 truncate text-sm text-muted-foreground">{secondary}</p>}
        {footer && <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm">{footer}</div>}
      </Link>
    </li>
  );
}

export function ListRows({ children, className }: { children: ReactNode; className?: string }) {
  return <ul className={cn("animate-rows", className)}>{children}</ul>;
}
