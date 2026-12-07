"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { X } from "lucide-react";
import { MAX_CAMPAIGN_PAGES, type CampaignPageRef } from "@taggify/shared";
import { EntityCombobox, type Option } from "@/components/app/entity-combobox";
import { api } from "@/lib/api";

/**
 * The pages a campaign runs on: chosen pages as removable chips, then a picker to add another.
 * One agreed amount covers every page, so adding pages never changes the money.
 */
export function PagesPicker({
  id,
  agencyId,
  value,
  onChange,
  invalid,
  known,
}: {
  id: string;
  agencyId: string | undefined;
  value: string[];
  onChange: (ids: string[]) => void;
  invalid?: boolean;
  /** Labels already at hand (the campaign being edited), so chips render without a fetch. */
  known?: CampaignPageRef[];
}) {
  const queryClient = useQueryClient();
  const full = value.length >= MAX_CAMPAIGN_PAGES;

  function add(pageId: string, option: Option) {
    if (value.includes(pageId)) return;
    queryClient.setQueryData(["pages", "option", pageId], option);
    onChange([...value, pageId]);
  }

  return (
    <div className="space-y-2">
      {value.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label="Selected pages">
          {value.map((pageId) => (
            <PageChip
              key={pageId}
              pageId={pageId}
              known={known?.find((p) => p.id === pageId)}
              onRemove={() => onChange(value.filter((v) => v !== pageId))}
            />
          ))}
        </ul>
      )}
      {full ? (
        <p className="text-small text-muted-foreground">Up to {MAX_CAMPAIGN_PAGES} pages per campaign.</p>
      ) : (
        <EntityCombobox
          id={id}
          kind="pages"
          agencyId={agencyId}
          disabled={!agencyId}
          placeholder={!agencyId ? "Select the agency first" : value.length ? "Add another page" : "Select page"}
          value={undefined}
          excludeIds={value}
          onChange={add}
          invalid={invalid}
        />
      )}
    </div>
  );
}

function PageChip({ pageId, known, onRemove }: { pageId: string; known?: CampaignPageRef; onRemove: () => void }) {
  // Same cache key the picker uses, so a page just picked or created shows its name at once.
  const page = useQuery({
    queryKey: ["pages", "option", pageId],
    queryFn: () => api.get<Option>(`/api/pages/${pageId}`),
    initialData: known?.code ? { id: known.id, code: known.code, name: known.name } : undefined,
    staleTime: 5 * 60_000,
  });
  const label = page.data?.name ?? known?.name ?? "Loading…";

  return (
    <li className="flex h-8 items-center gap-1.5 rounded-md border border-border bg-muted pl-2.5 pr-1 text-small">
      <span className="max-w-56 truncate">{label}</span>
      {page.data?.code && <span className="font-mono text-caption text-muted-foreground">{page.data.code}</span>}
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Remove ${label}`}
        className="grid size-6 place-items-center rounded text-muted-foreground hover:bg-accent hover:text-foreground"
      >
        <X className="size-3.5" aria-hidden />
      </button>
    </li>
  );
}
