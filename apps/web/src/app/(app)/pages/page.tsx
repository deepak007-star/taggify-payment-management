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
  { field: "platform", headerName: "Platform", width: 120, valueFormatter: (v: PageRow["platform"]) => (v ? PLATFORM_LABELS[v] : "") },
  { field: "handle", headerName: "URL / handle", flex: 1, minWidth: 180, sortable: false },
  { field: "status", headerName: "Status", width: 100, valueFormatter: (v: string) => (v === "active" ? "Active" : "Inactive") },
];

function PagesRegister() {
  const { can } = useAuth();
  const { get, set } = useListParams();
  const isDesktop = useIsDesktop();
  const [formOpen, setFormOpen] = useState(() => get("new") === "1");

  const q = get("q");
  const status = get("status");
  const platform = get("platform");
  const sort = get("sort") ?? "name";
  const dir = (get("dir") as "asc" | "desc") ?? (sort === "name" ? "asc" : "desc");
  const page = Number(get("page") ?? 1);
  const pageSize = isDesktop ? Number(get("pageSize") ?? 25) : 25;

  const list = useQuery({
    queryKey: ["pages", "list", { q, status, platform, sort, dir, page, pageSize }],
    queryFn: () => api.get<Paginated<PageRow>>("/api/pages", { q, status, platform, sort, dir, page, pageSize }),
    enabled: can("page.view"),
    placeholderData: (prev) => prev,
  });

  if (!can("page.view")) return <DeniedState />;

  const chips = [
    status ? { key: "status", label: status === "active" ? "Active only" : "Inactive only", onRemove: () => set({ status: undefined }) } : null,
    platform ? { key: "platform", label: PLATFORM_LABELS[platform as keyof typeof PLATFORM_LABELS] ?? platform, onRemove: () => set({ platform: undefined }) } : null,
  ].filter(Boolean) as { key: string; label: string; onRemove: () => void }[];

  return (
    <>
      <PageHeader title="Pages" actions={can("page.create") && <Button size="lg" className="h-10" onClick={() => setFormOpen(true)}><Plus className="size-4" aria-hidden />New page</Button>} />
      <RegisterToolbar
        search={q}
        onSearch={(v) => set({ q: v })}
        searchPlaceholder="Search by name, ID or handle"
        filterCount={chips.length}
        chips={chips}
        filters={
          <>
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
        <EmptyState message={chips.length || q ? "No pages match these filters." : "No pages yet."} action={can("page.create") && !q && !chips.length && <Button size="lg" className="h-10" onClick={() => setFormOpen(true)}>New page</Button>} />
      ) : isDesktop ? (
        <RegisterGrid rows={list.data.items} columns={columns} loading={list.isFetching} page={page} pageSize={pageSize} total={list.data.total} sort={sort} dir={dir}
          onPageChange={(p, ps) => set({ page: p, pageSize: ps }, { resetPage: false })} onSortChange={(s, d) => set({ sort: s, dir: d })} rowHref={(r) => `/pages/${r.id}`} />
      ) : (
        <>
          <ListRows>
            {list.data.items.map((p) => (
              <ListRow key={p.id} href={`/pages/${p.id}`} primary={p.name} trailing={<RecordStatusBadge status={p.status} />}
                secondary={<><span className="font-mono">{p.code}</span>{p.platform && ` · ${PLATFORM_LABELS[p.platform]}`}{p.handle && ` · ${p.handle}`}</>} />
            ))}
          </ListRows>
          <Pagination page={page} pageSize={pageSize} total={list.data.total} onPage={(p) => set({ page: p }, { resetPage: false })} />
        </>
      )}

      <PageFormSheet open={formOpen} onOpenChange={(v) => { setFormOpen(v); if (!v && get("new")) set({ new: undefined }, { resetPage: false }); }} />
    </>
  );
}
