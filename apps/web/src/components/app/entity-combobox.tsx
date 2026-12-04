"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ChevronsUpDown, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { api, errorMessage } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";
import type { PermissionKey } from "@taggify/shared";

export type Option = { id: string; code: string; name: string; status?: string };

/**
 * Searchable picker for agencies and pages with inline "Create 'name'" (DESIGN.md §5), so a
 * missing record never adds a step to the flow.
 */
export function EntityCombobox({
  id,
  kind,
  value,
  onChange,
  invalid,
  disabled,
  includeId,
  placeholder,
}: {
  id: string;
  kind: "agencies" | "pages";
  value: string | undefined;
  onChange: (id: string, option: Option) => void;
  invalid?: boolean;
  disabled?: boolean;
  /** Keep an inactive record selectable when editing something that already uses it. */
  includeId?: string;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [creating, setCreating] = useState(false);
  const { can } = useAuth();
  const queryClient = useQueryClient();
  const createKey: PermissionKey = kind === "agencies" ? "agency.create" : "page.create";
  const noun = kind === "agencies" ? "agency" : "page";

  const options = useQuery({
    queryKey: [kind, "options", search, includeId],
    queryFn: () => api.get<Option[]>(`/api/${kind}/options`, { q: search, include: includeId }),
    placeholderData: (prev) => prev,
  });

  // Resolve the label of the current value even when it is not in the search results.
  const selected = useQuery({
    queryKey: [kind, "option", value],
    queryFn: () => api.get<Option>(`/api/${kind}/${value}`),
    enabled: !!value,
    staleTime: 5 * 60_000,
  });

  const current = options.data?.find((o) => o.id === value) ?? selected.data;
  const trimmed = search.trim();
  const exact = options.data?.some((o) => o.name.toLowerCase() === trimmed.toLowerCase());
  const canCreate = can(createKey) && trimmed.length > 0 && !exact;

  async function createInline() {
    setCreating(true);
    try {
      const created = await api.post<Option>(`/api/${kind}`, kind === "pages" ? { name: trimmed } : { name: trimmed, confirmDuplicate: true });
      await queryClient.invalidateQueries({ queryKey: [kind] });
      onChange(created.id, created);
      toast.success(`${created.code} created`);
      setOpen(false);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setCreating(false);
    }
  }

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setSearch("");
      }}
    >
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          aria-invalid={invalid}
          disabled={disabled}
          className={cn("h-11 w-full justify-between font-normal", !current && "text-muted-foreground")}
        >
          <span className="truncate">
            {current ? (
              <>
                {current.name} <span className="font-mono text-xs text-muted-foreground">{current.code}</span>
              </>
            ) : (
              (placeholder ?? `Select ${noun}`)
            )}
          </span>
          <ChevronsUpDown className="size-4 opacity-50" aria-hidden />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
        <Command shouldFilter={false}>
          <CommandInput placeholder={`Search ${noun} by name or ID`} value={search} onValueChange={setSearch} />
          <CommandList>
            {options.isPending ? (
              <div className="p-3 text-sm text-muted-foreground">Loading…</div>
            ) : (
              <>
                <CommandEmpty>{canCreate ? "No match yet." : `No ${noun} found.`}</CommandEmpty>
                <CommandGroup>
                  {options.data?.map((o) => (
                    <CommandItem
                      key={o.id}
                      value={o.id}
                      onSelect={() => {
                        onChange(o.id, o);
                        setOpen(false);
                      }}
                      className="h-10"
                    >
                      <Check className={cn("size-4", value === o.id ? "opacity-100" : "opacity-0")} aria-hidden />
                      <span className="truncate">{o.name}</span>
                      <span className="ml-auto font-mono text-xs text-muted-foreground">{o.code}</span>
                    </CommandItem>
                  ))}
                </CommandGroup>
                {canCreate && (
                  <CommandGroup>
                    <CommandItem value={`__create__${trimmed}`} onSelect={createInline} disabled={creating} className="h-10 text-primary-text">
                      <Plus className="size-4" aria-hidden />
                      {creating ? "Creating…" : `Create "${trimmed}"`}
                    </CommandItem>
                  </CommandGroup>
                )}
              </>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
