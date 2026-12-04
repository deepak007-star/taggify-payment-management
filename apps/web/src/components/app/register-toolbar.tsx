"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

export type Chip = { key: string; label: string; onRemove: () => void };

/**
 * DESIGN.md §6.2: search, a Filter button with the active count, a Sort control, and removable
 * chips so the user can always see why the list is short.
 */
export function RegisterToolbar({
  search,
  onSearch,
  searchPlaceholder = "Search",
  filterCount,
  filters,
  chips,
  sort,
  trailing,
  hideSearch,
}: {
  search: string | undefined;
  onSearch: (q: string) => void;
  searchPlaceholder?: string;
  filterCount: number;
  filters?: ReactNode;
  chips: Chip[];
  sort?: { value: string; options: { value: string; label: string }[]; onChange: (v: string) => void };
  trailing?: ReactNode;
  /** Dashboard uses the toolbar for filters only. */
  hideSearch?: boolean;
}) {
  const [text, setText] = useState(search ?? "");
  const [open, setOpen] = useState(false);
  // When the URL's search changes from outside (chip removed, back navigation), adopt it.
  const [syncedSearch, setSyncedSearch] = useState(search);
  if (search !== syncedSearch) {
    setSyncedSearch(search);
    setText(search ?? "");
  }
  useEffect(() => {
    const t = setTimeout(() => {
      if ((search ?? "") !== text) onSearch(text);
    }, 300);
    return () => clearTimeout(t);
  }, [text, search, onSearch]);

  return (
    <div className="mb-3 space-y-2">
      <div className="flex gap-2">
        {hideSearch ? <div className="flex-1" /> : (
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            type="search"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            className="pl-11"
          />
        </div>
        )}
        {filters && (
          <Button type="button" variant="outline" onClick={() => setOpen(true)} aria-haspopup="dialog">
            <SlidersHorizontal className="size-4" aria-hidden />
            Filter{filterCount > 0 && <span className="ml-1 rounded-sm bg-primary-subtle px-1.5 font-mono text-xs text-primary-text">{filterCount}</span>}
          </Button>
        )}
        {sort && (
          <Select value={sort.value} onValueChange={sort.onChange}>
            <SelectTrigger className="hidden w-48 sm:flex" aria-label="Sort by">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {sort.options.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        {trailing}
      </div>
      {chips.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {chips.map((c) => (
            <button
              key={c.key}
              type="button"
              onClick={c.onRemove}
              className="pressable glass-soft inline-flex h-9 items-center gap-1 rounded-full px-3 text-sm font-medium text-primary-text hover:bg-brand/10"
              aria-label={`Remove filter ${c.label}`}
            >
              {c.label}
              <X className="size-3.5" aria-hidden />
            </button>
          ))}
        </div>
      )}
      {filters && (
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetContent side="bottom" className="max-h-[85dvh] gap-0 overflow-y-auto p-0 md:inset-y-0 md:right-0 md:left-auto md:h-full md:max-h-none md:w-[400px] md:border-t-0 md:border-l">
            <SheetHeader className="border-b border-border px-4 py-3">
              <SheetTitle>Filters</SheetTitle>
            </SheetHeader>
            <div className="space-y-4 px-4 py-4 pb-safe">
              {filters}
              {sort && (
                <div className="space-y-1.5 sm:hidden">
                  <Label htmlFor="sort-mobile">Sort by</Label>
                  <Select value={sort.value} onValueChange={sort.onChange}>
                    <SelectTrigger id="sort-mobile" className="h-11 w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {sort.options.map((o) => (
                        <SelectItem key={o.value} value={o.value}>
                          {o.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
              <Button type="button" size="lg" className="h-11 w-full" onClick={() => setOpen(false)}>
                Show results
              </Button>
            </div>
          </SheetContent>
        </Sheet>
      )}
    </div>
  );
}

export function FilterSelect({
  id,
  label,
  value,
  onChange,
  options,
  allLabel = "All",
}: {
  id: string;
  label: string;
  value: string | undefined;
  onChange: (v: string | undefined) => void;
  options: { value: string; label: string }[];
  allLabel?: string;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Select value={value ?? "__all"} onValueChange={(v) => onChange(v === "__all" ? undefined : v)}>
        <SelectTrigger id={id} className={cn("h-11 w-full")}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="__all">{allLabel}</SelectItem>
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

export function DateRangeFilter({
  from,
  to,
  onChange,
  label = "Date",
}: {
  from: string | undefined;
  to: string | undefined;
  onChange: (from: string | undefined, to: string | undefined) => void;
  label?: string;
}) {
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      <div className="grid grid-cols-2 gap-2">
        <Input type="date" aria-label={`${label} from`} value={from ?? ""} onChange={(e) => onChange(e.target.value || undefined, to)} className="h-11" />
        <Input type="date" aria-label={`${label} to`} value={to ?? ""} onChange={(e) => onChange(from, e.target.value || undefined)} className="h-11" />
      </div>
    </div>
  );
}

export function Pagination({ page, pageSize, total, onPage }: { page: number; pageSize: number; total: number; onPage: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return null;
  return (
    <div className="mt-3 flex items-center justify-between text-sm text-muted-foreground">
      <span>
        Page {page} of {pages} · {total} records
      </span>
      <div className="flex gap-2">
        <Button variant="outline" size="lg" className="h-10" disabled={page <= 1} onClick={() => onPage(page - 1)}>
          Previous
        </Button>
        <Button variant="outline" size="lg" className="h-10" disabled={page >= pages} onClick={() => onPage(page + 1)}>
          Next
        </Button>
      </div>
    </div>
  );
}
