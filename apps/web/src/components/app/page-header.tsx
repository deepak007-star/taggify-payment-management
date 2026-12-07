import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Reference page heading: optional uppercase eyebrow in the brand colour, a 32px display title,
 * a one-line description under it, actions on the right, and a hairline underneath.
 */
export function PageHeader({
  title,
  eyebrow,
  description,
  actions,
  className,
  divider = true,
}: {
  title: ReactNode;
  eyebrow?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  className?: string;
  divider?: boolean;
}) {
  return (
    <header className={cn("flex min-w-0 flex-wrap items-start gap-4", divider && "border-b border-border pb-6", className)}>
      <div className="min-w-0 flex-1 basis-full sm:basis-64">
        {eyebrow && <p className="mb-2 text-eyebrow text-primary-text">{eyebrow}</p>}
        <h1 className="text-display break-words text-foreground">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-body text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2 sm:ml-auto">{actions}</div>}
    </header>
  );
}

/** Section title with the short accent bar in front (reference .section-heading). */
export function Section({ title, children, className, aside, id }: { title: string; children: ReactNode; className?: string; aside?: ReactNode; id?: string }) {
  return (
    <section className={cn("flex flex-col gap-3", className)} aria-labelledby={id}>
      <div className="flex items-center justify-between gap-3">
        <h2 id={id} className="section-heading text-section">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

/** White card with a titled header row; the reference's section panel. */
export function Panel({
  title,
  eyebrow,
  description,
  action,
  children,
  className,
  bodyClassName,
}: {
  title?: ReactNode;
  eyebrow?: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section className={cn("card min-w-0 overflow-hidden", className)}>
      {(title || action) && (
        <div className="flex flex-wrap items-center gap-3 border-b border-divider px-5 py-5 md:px-6">
          <div className="min-w-0 flex-1">
            {eyebrow && <p className="mb-1 text-eyebrow text-primary-text">{eyebrow}</p>}
            {title && <h2 className="text-section">{title}</h2>}
            {description && <p className="mt-0.5 text-small text-muted-foreground">{description}</p>}
          </div>
          {action}
        </div>
      )}
      <div className={cn("p-5 md:p-6", bodyClassName)}>{children}</div>
    </section>
  );
}

/** Label / value pairs for detail screens, inside a card. Values in mono where they are IDs or money. */
export function Facts({ items }: { items: { label: string; value: ReactNode; mono?: boolean }[] }) {
  return (
    <dl className="card grid grid-cols-1 gap-x-8 px-5 py-2 sm:grid-cols-2 md:px-6">
      {items.map((it) => (
        <div key={it.label} className="flex items-baseline justify-between gap-4 border-b border-divider py-3 last:border-0 sm:[&:nth-last-child(2)]:border-0">
          <dt className="text-small text-muted-foreground">{it.label}</dt>
          <dd className={cn("text-right text-body text-foreground", it.mono && "font-mono tabular")}>{it.value ?? "—"}</dd>
        </div>
      ))}
    </dl>
  );
}
