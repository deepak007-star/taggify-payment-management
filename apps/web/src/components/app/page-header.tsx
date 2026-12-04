import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function PageHeader({ title, eyebrow, actions, className }: { title: ReactNode; eyebrow?: ReactNode; actions?: ReactNode; className?: string }) {
  return (
    <header className={cn("mb-5 flex items-start justify-between gap-3", className)}>
      <div className="min-w-0">
        {eyebrow && <p className="font-mono text-xs font-medium text-muted-foreground">{eyebrow}</p>}
        <h1 className="truncate text-[25px] leading-8 font-bold tracking-tight">{title}</h1>
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </header>
  );
}

export function Section({ title, children, className, aside }: { title: string; children: ReactNode; className?: string; aside?: ReactNode }) {
  return (
    <section className={cn("mt-6", className)}>
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

/** Label / value pairs for detail screens. Values in mono where they are IDs or money. */
export function Facts({ items }: { items: { label: string; value: ReactNode; mono?: boolean }[] }) {
  return (
    <dl className="glass grid grid-cols-1 gap-x-6 gap-y-1 rounded-3xl px-5 py-3 sm:grid-cols-2">
      {items.map((it) => (
        <div key={it.label} className="flex justify-between gap-4 border-b border-border py-2 sm:block sm:border-0 sm:py-1">
          <dt className="text-sm text-muted-foreground">{it.label}</dt>
          <dd className={cn("text-right text-sm sm:text-left", it.mono && "font-mono tabular")}>{it.value ?? "—"}</dd>
        </div>
      ))}
    </dl>
  );
}
