"use client";

import { Suspense, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { PLATFORM_LABELS, PLATFORMS, type PageRow, type Paginated } from "@taggify/shared";
import { ListRow, ListRows } from "@/components/app/list-row";
import { PageHeader } from "@/components/app/page-header";
import { FilterSelect, Pagination, RegisterToolbar } from "@/components/app/register-toolbar";
import { RecordStatusBadge } from "@/components/app/status-badge";
import { DeniedState, EmptyState, ErrorState, ListSkeleton } from "@/components/app/states";
import { RegisterGrid, type GridColDef } from "@/components/data/register-grid";
import { Button } from "@/components/ui/button";
import { EntityCombobox } from "@/components/app/entity-combobox";
import { Label } from "@/components/ui/label";
import { PageFormSheet } from "@/features/pages/page-form";
import { useIsDesktop } from "@/hooks/use-media-query";
import { useListParams } from "@/hooks/use-list-params";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";

export default function PagesPage() {
  return (
    <Suspense>
      <PagesRegister />
    </Suspense>
  );
}

const columns: GridColDef<PageRow>[] = [
  { field: "code", headerName: "Page ID", width: 100, cellClassName: "mono" },
  { field: "name", headerName: "Page", flex: 1, minWidth: 200 },
  { field: "agency", headerName: "Agency", flex: 1, minWidth: 180, valueGetter: (_v, row) => row.agencyName ?? "No agency yet" },
  { field: "platform", headerName: "Platform", width: 120, valueFormatter: (v: PageRow["platform"]) => (v ? PLATFORM_LABELS[v] : "") },
  { field: "handle", headerName: "URL / handle", flex: 1, minWidth: 180, sortable: false },
  { field: "status", headerName: "Status", width: 100, valueFormatter: (v: string) => (v === "active" ? "Active" : "Inactive") },
];

function PagesRegister() {
  const { can } = useAuth();
  const { get, set } = useListParams();
  const isDesktop = useIsDesktop();
  const [localOpen, setFormOpen] = useState(false);
  // Opened by the button here, or by "+ New" from anywhere (?new=1), including on this screen.
  const formOpen = localOpen || get("new") === "1";

  const q = get("q");
  const status = get("status");
  const platform = get("platform");
  const agencyId = get("agencyId");
  const sort = get("sort") ?? "name";
  const dir = (get("dir") as "asc" | "desc") ?? (sort === "name" ? "asc" : "desc");
  const page = Number(get("page") ?? 1);
  const pageSize = isDesktop ? Number(get("pageSize") ?? 25) : 25;

  const list = useQuery({
    queryKey: ["pages", "list", { q, status, platform, agencyId, sort, dir, page, pageSize }],
    queryFn: () => api.get<Paginated<PageRow>>("/api/pages", { q, status, platform, agencyId, sort, dir, page, pageSize }),
    enabled: can("page.view"),
    placeholderData: (prev) => prev,
  });

  if (!can("page.view")) return <DeniedState />;

  const chips = [
    agencyId ? { key: "agencyId", label: "Agency filter", onRemove: () => set({ agencyId: undefined }) } : null,
    status ? { key: "status", label: status === "active" ? "Active only" : "Inactive only", onRemove: () => set({ status: undefined }) } : null,
    platform ? { key: "platform", label: PLATFORM_LABELS[platform as keyof typeof PLATFORM_LABELS] ?? platform, onRemove: () => set({ platform: undefined }) } : null,
  ].filter(Boolean) as { key: string; label: string; onRemove: () => void }[];

  return (
    <>
      <PageHeader title="Pages" description="Each agency's own social media pages. A page belongs to one agency." actions={can("page.create") && <Button onClick={() => setFormOpen(true)}><Plus className="size-4" aria-hidden />New page</Button>} />
      <RegisterToolbar
        search={q}
        onSearch={(v) => set({ q: v })}
        searchPlaceholder="Search by page, agency, ID or handle"
        filterCount={chips.length}
        chips={chips}
        filters={
          <>
            <div className="space-y-1.5">
              <Label htmlFor="f-agency">Agency</Label>
              <EntityCombobox id="f-agency" kind="agencies" value={agencyId} onChange={(id) => set({ agencyId: id })} includeId={agencyId} placeholder="All agencies" />
            </div>
            <FilterSelect id="f-platform" label="Platform" value={platform} onChange={(v) => set({ platform: v })} options={PLATFORMS.map((p) => ({ value: p, label: PLATFORM_LABELS[p] }))} />
            <FilterSelect id="f-status" label="Status" value={status} onChange={(v) => set({ status: v })} options={[{ value: "active", label: "Active" }, { value: "inactive", label: "Inactive" }]} />
          </>
        }
        sort={{
          value: `${sort}:${dir}`,
          onChange: (v) => { const [s, d] = v.split(":"); set({ sort: s, dir: d }); },
          options: [
            { value: "name:asc", label: "Name A–Z" },
            { value: "name:desc", label: "Name Z–A" },
            { value: "agency:asc", label: "Agency" },
            { value: "platform:asc", label: "Platform" },
            { value: "createdAt:desc", label: "Newest first" },
          ],
        }}
      />

      {list.isPending ? (
        <ListSkeleton />
      ) : list.isError ? (
        <ErrorState error={list.error} onRetry={() => list.refetch()} />
      ) : list.data.items.length === 0 ? (
        <EmptyState message={chips.length || q ? "No pages match these filters." : "No pages yet."} action={can("page.create") && !q && !chips.length && <Button onClick={() => setFormOpen(true)}>New page</Button>} />
      ) : isDesktop ? (
        <RegisterGrid rows={list.data.items} columns={columns} loading={list.isFetching} page={page} pageSize={pageSize} total={list.data.total} sort={sort} dir={dir}
          onPageChange={(p, ps) => set({ page: p, pageSize: ps }, { resetPage: false })} onSortChange={(s, d) => set({ sort: s, dir: d })} rowHref={(r) => `/pages/${r.id}`} />
      ) : (
        <>
          <ListRows>
            {list.data.items.map((p) => (
              <ListRow key={p.id} href={`/pages/${p.id}`} primary={p.name} trailing={<RecordStatusBadge status={p.status} />}
                secondary={<>{p.agencyName ?? "No agency yet"} · <span className="font-mono">{p.code}</span>{p.platform && ` · ${PLATFORM_LABELS[p.platform]}`}</>} />
            ))}
          </ListRows>
          <Pagination page={page} pageSize={pageSize} total={list.data.total} onPage={(p) => set({ page: p }, { resetPage: false })} />
        </>
      )}

      <PageFormSheet open={formOpen} defaults={{ agencyId }} onOpenChange={(v) => { setFormOpen(v); if (!v && get("new")) set({ new: undefined }, { resetPage: false }); }} />
    </>
  );
}
