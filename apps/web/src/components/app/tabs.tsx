"use client";

import { cn } from "@/lib/utils";

/**
 * Reference tabs: text tabs on a hairline, the active one in the brand colour with a 3px
 * underline ("All (12)  Waiting (0) …"). Counts are optional.
 */
export function StatusTabs({
  value,
  onChange,
  tabs,
  className,
  label = "Filter by status",
}: {
  value: string;
  onChange: (value: string) => void;
  tabs: { value: string; label: string; count?: number }[];
  className?: string;
  label?: string;
}) {
  return (
    <div role="tablist" aria-label={label} className={cn("flex max-w-full items-end gap-6 overflow-x-auto border-b border-input", className)}>
      {tabs.map((t) => {
        const active = t.value === value;
        return (
          <button
            key={t.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(t.value)}
            className={cn(
              "-mb-px inline-flex shrink-0 items-center gap-1.5 border-b-[3px] px-2 pt-2 pb-3 text-body font-medium whitespace-nowrap transition-colors duration-150 hover:text-foreground focus-visible:outline-none focus-visible:shadow-focus",
              active ? "border-brand font-semibold text-primary-text" : "border-transparent text-muted-foreground",
            )}
          >
            {t.label}
            {t.count !== undefined && <span className={cn("tabular", active ? "" : "text-faint")}>({t.count})</span>}
          </button>
        );
      })}
    </div>
  );
}
