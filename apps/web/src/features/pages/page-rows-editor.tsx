"use client";

import { useRef } from "react";
import { Plus, X } from "lucide-react";
import { MAX_PAGES_PER_BATCH, PLATFORM_LABELS, PLATFORMS, type PageBatchItem } from "@taggify/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type Platform = (typeof PLATFORMS)[number];

export type PageDraft = { key: number; name: string; platform: Platform | "" };

let nextKey = 1;
export const emptyPageDraft = (name = ""): PageDraft => ({ key: nextKey++, name, platform: "" });

/**
 * Turns the rows into the API payload. Fully blank rows are ignored; a row with a
 * platform but no name is an error, keyed by the row's key.
 */
export function readPageDrafts(drafts: PageDraft[]): { items: PageBatchItem[]; errors: Record<number, string> } {
  const items: PageBatchItem[] = [];
  const errors: Record<number, string> = {};
  for (const d of drafts) {
    const name = d.name.trim();
    if (!name && !d.platform) continue;
    if (!name) errors[d.key] = "Enter the page name";
    else if (name.length > 200) errors[d.key] = "Keep the page name under 200 characters";
    else items.push({ name, platform: d.platform || undefined });
  }
  return { items, errors };
}

export const hasPageDrafts = (drafts: PageDraft[]) => drafts.some((d) => d.name.trim() || d.platform);

/**
 * Several pages at once: one row per page (name + platform). Enter on the last row adds
 * another; pasting a list with one name per line fills one row per line.
 */
export function PageRowsEditor({
  idPrefix,
  value,
  onChange,
  errors = {},
  autoFocus,
}: {
  idPrefix: string;
  value: PageDraft[];
  onChange: (next: PageDraft[]) => void;
  errors?: Record<number, string>;
  autoFocus?: boolean;
}) {
  const listRef = useRef<HTMLDivElement>(null);
  const full = value.length >= MAX_PAGES_PER_BATCH;

  const patch = (key: number, change: Partial<PageDraft>) => onChange(value.map((d) => (d.key === key ? { ...d, ...change } : d)));

  const focusLast = () =>
    requestAnimationFrame(() => {
      const inputs = listRef.current?.querySelectorAll<HTMLInputElement>("input[data-page-name]");
      inputs?.[inputs.length - 1]?.focus();
    });

  const addRow = () => {
    if (full) return;
    onChange([...value, emptyPageDraft()]);
    focusLast();
  };

  return (
    <div className="space-y-2">
      <div ref={listRef} className="space-y-2">
        {value.map((d, i) => (
          <div key={d.key}>
            <div className="flex items-center gap-2">
              <Input
                id={`${idPrefix}-name-${d.key}`}
                data-page-name
                aria-label={`Page ${i + 1} name`}
                aria-invalid={!!errors[d.key]}
                placeholder="Page name"
                autoFocus={autoFocus && i === 0}
                autoComplete="off"
                className="min-w-0 flex-1"
                value={d.name}
                onChange={(e) => patch(d.key, { name: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key !== "Enter" || i !== value.length - 1 || !d.name.trim() || full) return;
                  e.preventDefault();
                  addRow();
                }}
                onPaste={(e) => {
                  const lines = e.clipboardData.getData("text").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
                  if (lines.length < 2) return;
                  e.preventDefault();
                  const room = MAX_PAGES_PER_BATCH - value.length + 1;
                  const [first, ...rest] = lines.slice(0, room);
                  const next = value.flatMap((row) =>
                    row.key === d.key ? [{ ...row, name: first! }, ...rest.map((name) => ({ ...emptyPageDraft(name), platform: row.platform }))] : [row],
                  );
                  onChange(next);
                }}
              />
              <Select value={d.platform} onValueChange={(v) => patch(d.key, { platform: v as Platform })}>
                <SelectTrigger aria-label={`Page ${i + 1} platform`} className="w-[136px] shrink-0">
                  <SelectValue placeholder="Platform" />
                </SelectTrigger>
                <SelectContent>
                  {PLATFORMS.map((p) => (
                    <SelectItem key={p} value={p}>{PLATFORM_LABELS[p]}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="shrink-0 text-muted-foreground"
                aria-label={`Remove page ${i + 1}`}
                onClick={() => onChange(value.length === 1 ? [emptyPageDraft()] : value.filter((row) => row.key !== d.key))}
              >
                <X className="size-4" aria-hidden />
              </Button>
            </div>
            {errors[d.key] && <p role="alert" className="mt-1 text-small text-destructive">{errors[d.key]}</p>}
          </div>
        ))}
      </div>
      <Button type="button" variant="outline" size="sm" onClick={addRow} disabled={full}>
        <Plus className="size-4" aria-hidden />
        Add another page
      </Button>
      {full && <p className="text-small text-muted-foreground">Up to {MAX_PAGES_PER_BATCH} pages at a time. Save these, then add more.</p>}
    </div>
  );
}
