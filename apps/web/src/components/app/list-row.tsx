import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Phone register row, the reference's listing row: 64px minimum, hairline dividers inside one
 * white card, the whole row opens the detail.
 */
export function ListRow({
  href,
  primary,
  trailing,
  secondary,
  footer,
  leading,
  className,
}: {
  href: string;
  primary: ReactNode;
  trailing?: ReactNode;
  secondary?: ReactNode;
  footer?: ReactNode;
  leading?: ReactNode;
  className?: string;
}) {
  return (
    <li className={cn("border-b border-divider last:border-0", className)}>
      <Link href={href} className="flex min-h-16 items-center gap-3 px-5 py-3.5 transition-colors duration-150 hover:bg-accent focus-visible:outline-none focus-visible:shadow-focus">
        {leading}
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-3">
            <p className="min-w-0 truncate text-body-strong">{primary}</p>
            {trailing && <div className="shrink-0 text-body">{trailing}</div>}
          </div>
          {secondary && <p className="mt-0.5 truncate text-small text-muted-foreground">{secondary}</p>}
          {footer && <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-small">{footer}</div>}
        </div>
      </Link>
    </li>
  );
}

export function ListRows({ children, className }: { children: ReactNode; className?: string }) {
  return <ul className={cn("animate-rows card overflow-hidden", className)}>{children}</ul>;
}
