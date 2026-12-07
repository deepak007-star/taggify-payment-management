"use client";

import { Suspense, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { formatDateTime, USER_STATUS_LABELS, USER_STATUSES, type Paginated, type UserSummary } from "@taggify/shared";
import { ListRow, ListRows } from "@/components/app/list-row";
import { PageHeader } from "@/components/app/page-header";
import { FilterSelect, Pagination, RegisterToolbar } from "@/components/app/register-toolbar";
import { UserStatusBadge } from "@/components/app/status-badge";
import { DeniedState, EmptyState, ErrorState, ListSkeleton } from "@/components/app/states";
import { RegisterGrid, type GridColDef } from "@/components/data/register-grid";
import { Button } from "@/components/ui/button";
import { UserFormSheet } from "@/features/users/user-form";
import { useIsDesktop } from "@/hooks/use-media-query";
import { useListParams } from "@/hooks/use-list-params";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";

export default function UsersPage() {
  return (
    <Suspense>
      <UsersRegister />
    </Suspense>
  );
}

const roleLabel = (r: string) => (r === "super_admin" ? "Super Admin" : "Admin");

const columns: GridColDef<UserSummary>[] = [
  { field: "name", headerName: "Name", flex: 1, minWidth: 180 },
  { field: "email", headerName: "Email", flex: 1, minWidth: 220 },
  { field: "role", headerName: "Role", width: 130, sortable: false, valueFormatter: (v: string) => roleLabel(v) },
  { field: "status", headerName: "Status", width: 130, sortable: false, renderCell: (p) => <UserStatusBadge status={p.row.status} /> },
  { field: "lastLoginAt", headerName: "Last sign-in", width: 160, sortable: false, cellClassName: "mono", valueFormatter: (v: string | null) => formatDateTime(v) },
];

function UsersRegister() {
  const { isSuperAdmin } = useAuth();
  const { get, set } = useListParams();
  const isDesktop = useIsDesktop();
  const [localOpen, setFormOpen] = useState(false);
  // Opened by the button here, or by "+ New" from anywhere (?new=1), including on this screen.
  const formOpen = localOpen || get("new") === "1";

  const q = get("q");
  const status = get("status");
  const role = get("role");
  const sort = get("sort") ?? "name";
  const dir = (get("dir") as "asc" | "desc") ?? "asc";
  const page = Number(get("page") ?? 1);
  const pageSize = 25;

  const list = useQuery({
    queryKey: ["users", "list", { q, status, role, sort, dir, page }],
    queryFn: () => api.get<Paginated<UserSummary>>("/api/users", { q, status, role, sort, dir, page, pageSize }),
    enabled: isSuperAdmin,
    placeholderData: (prev) => prev,
  });

  if (!isSuperAdmin) return <DeniedState />;

  const chips = [
    status ? { key: "status", label: USER_STATUS_LABELS[status as keyof typeof USER_STATUS_LABELS] ?? status, onRemove: () => set({ status: undefined }) } : null,
    role ? { key: "role", label: roleLabel(role), onRemove: () => set({ role: undefined }) } : null,
  ].filter(Boolean) as { key: string; label: string; onRemove: () => void }[];

  return (
    <>
      <PageHeader title="Users" description="Who can sign in and what each person is allowed to do." actions={<Button onClick={() => setFormOpen(true)}><Plus className="size-4" aria-hidden />New user</Button>} />
      <RegisterToolbar
        search={q}
        onSearch={(v) => set({ q: v })}
        searchPlaceholder="Search by name or email"
        filterCount={chips.length}
        chips={chips}
        filters={
          <>
            <FilterSelect id="f-role" label="Role" value={role} onChange={(v) => set({ role: v })} options={[{ value: "admin", label: "Admin" }, { value: "super_admin", label: "Super Admin" }]} />
            <FilterSelect id="f-status" label="Status" value={status} onChange={(v) => set({ status: v })} options={USER_STATUSES.map((s) => ({ value: s, label: USER_STATUS_LABELS[s] }))} />
          </>
        }
        sort={{ value: `${sort}:${dir}`, onChange: (v) => { const [s, d] = v.split(":"); set({ sort: s, dir: d }); }, options: [
          { value: "name:asc", label: "Name A–Z" }, { value: "email:asc", label: "Email" }, { value: "createdAt:desc", label: "Newest first" },
        ] }}
      />

      {list.isPending ? (
        <ListSkeleton />
      ) : list.isError ? (
        <ErrorState error={list.error} onRetry={() => list.refetch()} />
      ) : list.data.items.length === 0 ? (
        <EmptyState message="No users match." />
      ) : isDesktop ? (
        <RegisterGrid rows={list.data.items} columns={columns} loading={list.isFetching} page={page} pageSize={pageSize} total={list.data.total} sort={sort} dir={dir}
          onPageChange={(p) => set({ page: p }, { resetPage: false })} onSortChange={(s, d) => set({ sort: s, dir: d })} rowHref={(r) => `/users/${r.id}`} />
      ) : (
        <>
          <ListRows>
            {list.data.items.map((u) => (
              <ListRow key={u.id} href={`/users/${u.id}`} primary={u.name} trailing={<UserStatusBadge status={u.status} />} secondary={<>{u.email} · {roleLabel(u.role)}</>} />
            ))}
          </ListRows>
          <Pagination page={page} pageSize={pageSize} total={list.data.total} onPage={(p) => set({ page: p }, { resetPage: false })} />
        </>
      )}

      <UserFormSheet open={formOpen} onOpenChange={(v) => { setFormOpen(v); if (!v && get("new")) set({ new: undefined }, { resetPage: false }); }} />
    </>
  );
}
