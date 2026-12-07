"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useMediaQuery } from "@/hooks/use-media-query";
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

  const isWide = useMediaQuery("(min-width: 768px)");
  const params = useSearchParams();

  /** Removes every filter from the URL; search text, sort, grouping and the dashboard's date preset stay. */
  const clearAll = () => {
    const keep = new URLSearchParams();
    for (const k of ["q", "sort", "dir", "group", "preset", "pageSize"]) {
      const v = params.get(k);
      if (v) keep.set(k, v);
    }
    const qs = keep.toString();
    window.history.replaceState(null, "", qs ? `${window.location.pathname}?${qs}` : window.location.pathname);
  };

  const filterButton = (onClick?: () => void) => (
    <Button type="button" variant="outline" onClick={onClick} aria-haspopup="dialog" aria-expanded={open} className={cn(open && "border-brand-line bg-brand-soft text-primary-text")}>
      <SlidersHorizontal aria-hidden />
      Filters
      {filterCount > 0 && (
        <span className="ml-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded-sm bg-brand-soft px-1.5 text-[11px] font-semibold text-primary-text tabular">{filterCount}</span>
      )}
    </Button>
  );

  const panelHeader = (
    <div className="flex items-center justify-between gap-3">
      <div>
        <p className="text-card-title">Filters</p>
        <p className="text-caption font-normal text-muted-foreground">{filterCount === 0 ? "No filters applied" : `${filterCount} applied · results update as you choose`}</p>
      </div>
      <Button type="button" variant="ghost" size="sm" disabled={filterCount === 0} onClick={clearAll} className="text-primary-text">
        Clear all
      </Button>
    </div>
  );

  const mobileSort = sort && (
    <div className="space-y-1.5 sm:hidden">
      <Label htmlFor="sort-mobile">Sort by</Label>
      <Select value={sort.value} onValueChange={sort.onChange}>
        <SelectTrigger id="sort-mobile" className="w-full">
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
  );

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        {hideSearch ? <div className="flex-1" /> : (
        <div className="relative min-w-[220px] flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-[18px] -translate-y-1/2 text-muted-foreground" strokeWidth={1.8} aria-hidden />
          <Input
            type="search"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            className="pl-10 [&::-webkit-search-cancel-button]:hidden"
          />
        </div>
        )}
        {filters && isWide && (
          <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>{filterButton()}</PopoverTrigger>
            <PopoverContent align="end" sideOffset={8} className="w-[min(380px,calc(100vw-2rem))] gap-0 rounded-xl p-0">
              <div className="border-b border-divider px-5 pt-4 pb-3">{panelHeader}</div>
              <div className="max-h-[min(60vh,520px)] space-y-4 overflow-y-auto px-5 py-4">{filters}</div>
              <div className="flex justify-end border-t border-divider px-5 py-3">
                <Button type="button" onClick={() => setOpen(false)}>Done</Button>
              </div>
            </PopoverContent>
          </Popover>
        )}
        {filters && !isWide && (
          filterButton(() => setOpen(true))
        )}
        {sort && (
          <Select value={sort.value} onValueChange={sort.onChange}>
            <SelectTrigger className="hidden w-52 sm:flex" aria-label="Sort by">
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
        <div className="flex flex-wrap items-center gap-1.5">
          {chips.map((c) => (
            <button
              key={c.key}
              type="button"
              onClick={c.onRemove}
              className="pressable animate-pop-in inline-flex h-7 items-center gap-1.5 rounded-full bg-brand-soft pr-1.5 pl-3 text-small font-medium text-primary-text hover:brightness-95"
              aria-label={`Remove filter ${c.label}`}
            >
              {c.label}
              <span className="flex size-4 items-center justify-center rounded-full bg-card/70"><X className="size-3" aria-hidden /></span>
            </button>
          ))}
          {chips.length > 1 && (
            <button type="button" onClick={clearAll} className="h-7 rounded-full px-2 text-small font-semibold text-primary-text hover:underline">
              Clear all
            </button>
          )}
        </div>
      )}
      {filters && !isWide && (
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetContent side="bottom" showCloseButton={false} className="max-h-[88dvh] gap-0 p-0">
            <div className="mx-auto mt-2.5 h-1.5 w-10 rounded-full bg-foreground/20" aria-hidden />
            <SheetHeader className="border-b border-divider px-5 pt-3 pb-3">
              <SheetTitle className="sr-only">Filters</SheetTitle>
              <SheetDescription className="sr-only">Narrow down the list</SheetDescription>
              {panelHeader}
            </SheetHeader>
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
              {filters}
              {mobileSort}
            </div>
            <div className="border-t border-divider px-5 pt-3 pb-safe">
              <Button type="button" size="lg" className="mb-3 w-full" onClick={() => setOpen(false)}>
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
        <SelectTrigger id={id} className="w-full">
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
      {label && <Label>{label}</Label>}
      <div className="grid grid-cols-2 gap-2">
        <Input type="date" aria-label={`${label || "Date"} from`} value={from ?? ""} onChange={(e) => onChange(e.target.value || undefined, to)} className="px-3 font-mono text-sm" />
        <Input type="date" aria-label={`${label || "Date"} to`} value={to ?? ""} onChange={(e) => onChange(from, e.target.value || undefined)} className="px-3 font-mono text-sm" />
      </div>
    </div>
  );
}

export function Pagination({ page, pageSize, total, onPage }: { page: number; pageSize: number; total: number; onPage: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return null;
  return (
    <div className="flex items-center justify-between gap-3 text-small text-muted-foreground">
      <span>
        Page {page} of {pages} · {total} records
      </span>
      <div className="flex gap-2">
        <Button variant="outline" disabled={page <= 1} onClick={() => onPage(page - 1)}>
          Previous
        </Button>
        <Button variant="outline" disabled={page >= pages} onClick={() => onPage(page + 1)}>
          Next
        </Button>
      </div>
    </div>
  );
}
