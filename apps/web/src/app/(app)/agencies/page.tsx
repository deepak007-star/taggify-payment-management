"use client";

import { Suspense, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import type { AgencyRow, Paginated } from "@taggify/shared";
import { ListRow, ListRows } from "@/components/app/list-row";
import { PageHeader } from "@/components/app/page-header";
import { FilterSelect, Pagination, RegisterToolbar } from "@/components/app/register-toolbar";
import { RecordStatusBadge } from "@/components/app/status-badge";
import { DeniedState, EmptyState, ErrorState, ListSkeleton } from "@/components/app/states";
import { RegisterGrid, type GridColDef } from "@/components/data/register-grid";
import { Button } from "@/components/ui/button";
import { AgencyFormSheet } from "@/features/agencies/agency-form";
import { useIsDesktop } from "@/hooks/use-media-query";
import { useListParams } from "@/hooks/use-list-params";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";

export default function AgenciesPage() {
  return (
    <Suspense>
      <AgenciesRegister />
    </Suspense>
  );
}

const columns: GridColDef<AgencyRow>[] = [
  { field: "code", headerName: "Agency ID", width: 110, cellClassName: "mono" },
  { field: "name", headerName: "Agency", flex: 1, minWidth: 200 },
  { field: "contactPerson", headerName: "Contact", width: 160, sortable: false },
  { field: "phone", headerName: "Phone", width: 140, sortable: false, cellClassName: "mono" },
  { field: "status", headerName: "Status", width: 100, valueFormatter: (v: string) => (v === "active" ? "Active" : "Inactive") },
];

function AgenciesRegister() {
  const { can } = useAuth();
  const { get, set } = useListParams();
  const isDesktop = useIsDesktop();
  const [localOpen, setFormOpen] = useState(false);
  // Opened by the button here, or by "+ New" from anywhere (?new=1), including on this screen.
  const formOpen = localOpen || get("new") === "1";

  const q = get("q");
  const status = get("status");
  const sort = get("sort") ?? "name";
  const dir = (get("dir") as "asc" | "desc") ?? (sort === "name" ? "asc" : "desc");
  const page = Number(get("page") ?? 1);
  const pageSize = isDesktop ? Number(get("pageSize") ?? 25) : 25;

  const list = useQuery({
    queryKey: ["agencies", "list", { q, status, sort, dir, page, pageSize }],
    queryFn: () => api.get<Paginated<AgencyRow>>("/api/agencies", { q, status, sort, dir, page, pageSize }),
    enabled: can("agency.view"),
    placeholderData: (prev) => prev,
  });

  if (!can("agency.view")) return <DeniedState />;

  const chips = [status ? { key: "status", label: status === "active" ? "Active only" : "Inactive only", onRemove: () => set({ status: undefined }) } : null].filter(Boolean) as { key: string; label: string; onRemove: () => void }[];

  return (
    <>
      <PageHeader
        title="Agencies"
        description="Who books campaigns and pays for them."
        actions={
          can("agency.create") && (
            <Button onClick={() => setFormOpen(true)}>
              <Plus className="size-4" aria-hidden />
              New agency
            </Button>
          )
        }
      />
      <RegisterToolbar
        search={q}
        onSearch={(v) => set({ q: v })}
        searchPlaceholder="Search by name, ID or contact"
        filterCount={chips.length}
        chips={chips}
        filters={
          <FilterSelect id="f-status" label="Status" value={status} onChange={(v) => set({ status: v })} options={[{ value: "active", label: "Active" }, { value: "inactive", label: "Inactive" }]} />
        }
        sort={{
          value: `${sort}:${dir}`,
          onChange: (v) => {
            const [s, d] = v.split(":");
            set({ sort: s, dir: d });
          },
          options: [
            { value: "name:asc", label: "Name A–Z" },
            { value: "name:desc", label: "Name Z–A" },
            { value: "createdAt:desc", label: "Newest first" },
            { value: "code:asc", label: "Agency ID" },
          ],
        }}
      />

      {list.isPending ? (
        <ListSkeleton />
      ) : list.isError ? (
        <ErrorState error={list.error} onRetry={() => list.refetch()} />
      ) : list.data.items.length === 0 ? (
        <EmptyState message={q || status ? "No agencies match these filters." : "No agencies yet."} action={can("agency.create") && !q && !status && <Button onClick={() => setFormOpen(true)}>New agency</Button>} />
      ) : isDesktop ? (
        <RegisterGrid
          rows={list.data.items}
          columns={columns}
          loading={list.isFetching}
          page={page}
          pageSize={pageSize}
          total={list.data.total}
          sort={sort}
          dir={dir}
          onPageChange={(p, ps) => set({ page: p, pageSize: ps }, { resetPage: false })}
          onSortChange={(s, d) => set({ sort: s, dir: d })}
          rowHref={(r) => `/agencies/${r.id}`}
        />
      ) : (
        <>
          <ListRows>
            {list.data.items.map((a) => (
              <ListRow
                key={a.id}
                href={`/agencies/${a.id}`}
                primary={a.name}
                trailing={<RecordStatusBadge status={a.status} />}
                secondary={
                  <>
                    <span className="font-mono">{a.code}</span>
                    {a.contactPerson && ` · ${a.contactPerson}`}
                    {a.phone && ` · ${a.phone}`}
                  </>
                }
              />
            ))}
          </ListRows>
          <Pagination page={page} pageSize={pageSize} total={list.data.total} onPage={(p) => set({ page: p }, { resetPage: false })} />
        </>
      )}

      <AgencyFormSheet
        open={formOpen}
        onOpenChange={(v) => {
          setFormOpen(v);
          if (!v && get("new")) set({ new: undefined }, { resetPage: false });
        }}
      />
    </>
  );
}
