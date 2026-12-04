"use client";

import { Suspense, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { formatDate, formatINR, PAYMENT_STATUS_LABELS, PAYMENT_STATUSES, type AgencyGroup, type CampaignRow, type Paginated } from "@taggify/shared";
import { Amount } from "@/components/app/amount";
import { ListRow, ListRows } from "@/components/app/list-row";
import { PageHeader } from "@/components/app/page-header";
import { DateRangeFilter, FilterSelect, Pagination, RegisterToolbar } from "@/components/app/register-toolbar";
import { OverdueBadge, PaymentStatusBadge } from "@/components/app/status-badge";
import { DeniedState, EmptyState, ErrorState, ListSkeleton } from "@/components/app/states";
import { RegisterGrid, type GridColDef } from "@/components/data/register-grid";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { CampaignFormSheet } from "@/features/campaigns/campaign-form";
import { useIsDesktop } from "@/hooks/use-media-query";
import { useListParams } from "@/hooks/use-list-params";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";

export default function CampaignsPage() {
  return (
    <Suspense>
      <CampaignsRegister />
    </Suspense>
  );
}

const columns: GridColDef<CampaignRow>[] = [
  { field: "code", headerName: "Campaign ID", width: 120, cellClassName: "mono" },
  { field: "agency", headerName: "Agency", flex: 1, minWidth: 160, valueGetter: (_v, row) => row.agencyName },
  { field: "name", headerName: "Campaign", flex: 1, minWidth: 160, sortable: false },
  { field: "page", headerName: "Page", width: 150, valueGetter: (_v, row) => row.pageName },
  { field: "campaignDate", headerName: "Date", width: 110, cellClassName: "mono", valueFormatter: (v: string) => formatDate(v) },
  { field: "agreedAmount", headerName: "Agreed", width: 130, align: "right", headerAlign: "right", cellClassName: "mono", valueFormatter: (v: string) => formatINR(v) },
  { field: "allocatedAmount", headerName: "Received", width: 130, align: "right", headerAlign: "right", cellClassName: "mono", sortable: false, valueFormatter: (v: string) => formatINR(v) },
  { field: "outstanding", headerName: "Outstanding", width: 130, align: "right", headerAlign: "right", cellClassName: "mono", valueGetter: (_v, row) => row.outstandingAmount, valueFormatter: (v: string) => formatINR(v) },
  {
    field: "paymentStatus",
    headerName: "Status",
    width: 190,
    renderCell: (p) => (
      <span className="flex items-center gap-1.5">
        <PaymentStatusBadge status={p.row.paymentStatus} />
        {p.row.isOverdue && <OverdueBadge />}
      </span>
    ),
  },
];

const SORTS = [
  { value: "campaignDate:desc", label: "Newest first" },
  { value: "campaignDate:asc", label: "Oldest first" },
  { value: "agreedAmount:desc", label: "Amount high–low" },
  { value: "agreedAmount:asc", label: "Amount low–high" },
  { value: "outstanding:desc", label: "Outstanding high–low" },
  { value: "dueDate:asc", label: "Due date" },
  { value: "paymentStatus:asc", label: "Status" },
  { value: "code:asc", label: "Campaign ID" },
];

function CampaignsRegister() {
  const { can } = useAuth();
  const { get, set } = useListParams();
  const isDesktop = useIsDesktop();
  const [formOpen, setFormOpen] = useState(() => get("new") === "1");

  const q = get("q");
  const agencyId = get("agencyId");
  const pageId = get("pageId");
  const paymentStatus = get("paymentStatus");
  const overdue = get("overdue") === "true";
  const status = get("status");
  const dateFrom = get("dateFrom");
  const dateTo = get("dateTo");
  const groupByAgency = get("group") === "agency";
  const sort = get("sort") ?? "campaignDate";
  const dir = (get("dir") as "asc" | "desc") ?? "desc";
  const page = Number(get("page") ?? 1);
  const pageSize = isDesktop ? Number(get("pageSize") ?? 25) : 25;

  const filters = { q, agencyId, pageId, paymentStatus, overdue: overdue || undefined, status, dateFrom, dateTo, sort, dir };
  const paged = useQuery({
    queryKey: ["campaigns", "list", { ...filters, page, pageSize }],
    queryFn: () => api.get<Paginated<CampaignRow>>("/api/campaigns", { ...filters, page, pageSize }),
    enabled: can("campaign.view") && !groupByAgency,
    placeholderData: (prev) => prev,
  });
  const grouped = useQuery({
    queryKey: ["campaigns", "grouped", filters],
    queryFn: () => api.get<{ groups: AgencyGroup[] }>("/api/campaigns", { ...filters, groupByAgency: true }),
    enabled: can("campaign.view") && groupByAgency,
    placeholderData: (prev) => prev,
  });
  const list = groupByAgency ? grouped : paged;

  if (!can("campaign.view")) return <DeniedState />;

  const chips = [
    agencyId ? { key: "agencyId", label: "Agency filter", onRemove: () => set({ agencyId: undefined }) } : null,
    pageId ? { key: "pageId", label: "Page filter", onRemove: () => set({ pageId: undefined }) } : null,
    paymentStatus ? { key: "paymentStatus", label: PAYMENT_STATUS_LABELS[paymentStatus as keyof typeof PAYMENT_STATUS_LABELS] ?? paymentStatus, onRemove: () => set({ paymentStatus: undefined }) } : null,
    overdue ? { key: "overdue", label: "Overdue only", onRemove: () => set({ overdue: undefined }) } : null,
    status === "cancelled" ? { key: "status", label: "Cancelled campaigns", onRemove: () => set({ status: undefined }) } : null,
    dateFrom || dateTo ? { key: "date", label: `${dateFrom ? formatDate(dateFrom) : "…"} – ${dateTo ? formatDate(dateTo) : "…"}`, onRemove: () => set({ dateFrom: undefined, dateTo: undefined }) } : null,
  ].filter(Boolean) as { key: string; label: string; onRemove: () => void }[];

  const rows = !groupByAgency ? (paged.data ?? null) : null;
  const groups = groupByAgency ? (grouped.data?.groups ?? null) : null;
  const isEmpty = rows ? rows.items.length === 0 : groups ? groups.length === 0 : false;

  return (
    <>
      <PageHeader title="Campaigns" actions={can("campaign.create") && <Button size="lg" className="h-10" onClick={() => setFormOpen(true)}><Plus className="size-4" aria-hidden />New campaign</Button>} />
      <RegisterToolbar
        search={q}
        onSearch={(v) => set({ q: v })}
        searchPlaceholder="Search by ID, agency, campaign or page"
        filterCount={chips.length}
        chips={chips}
        filters={
          <>
            <FilterSelect id="f-status" label="Payment status" value={paymentStatus} onChange={(v) => set({ paymentStatus: v })} options={PAYMENT_STATUSES.map((s) => ({ value: s, label: PAYMENT_STATUS_LABELS[s] }))} />
            <div className="glass-soft flex items-center justify-between rounded-2xl px-4 py-2.5">
              <Label htmlFor="f-overdue">Overdue only</Label>
              <Switch id="f-overdue" checked={overdue} onCheckedChange={(v) => set({ overdue: v ? "true" : undefined })} />
            </div>
            <DateRangeFilter label="Campaign date" from={dateFrom} to={dateTo} onChange={(f, t) => set({ dateFrom: f, dateTo: t })} />
            <FilterSelect id="f-record" label="Record status" value={status} onChange={(v) => set({ status: v })} options={[{ value: "cancelled", label: "Cancelled" }]} allLabel="Active" />
          </>
        }
        sort={{ value: `${sort}:${dir}`, onChange: (v) => { const [s, d] = v.split(":"); set({ sort: s, dir: d }); }, options: SORTS }}
        trailing={
          <div className="hidden items-center gap-2 sm:flex">
            <Switch id="group-agency" checked={groupByAgency} onCheckedChange={(v) => set({ group: v ? "agency" : undefined })} />
            <Label htmlFor="group-agency" className="whitespace-nowrap">Group by agency</Label>
          </div>
        }
      />
      <div className="mb-3 flex items-center gap-2 sm:hidden">
        <Switch id="group-agency-m" checked={groupByAgency} onCheckedChange={(v) => set({ group: v ? "agency" : undefined })} />
        <Label htmlFor="group-agency-m">Group by agency</Label>
      </div>

      {list.isPending ? (
        <ListSkeleton />
      ) : list.isError ? (
        <ErrorState error={list.error} onRetry={() => list.refetch()} />
      ) : isEmpty ? (
        <EmptyState message={chips.length || q ? "No campaigns match these filters." : "No campaigns yet."} action={can("campaign.create") && !q && !chips.length && <Button size="lg" className="h-10" onClick={() => setFormOpen(true)}>New campaign</Button>} />
      ) : groups ? (
        <div className="space-y-6">
          {groups.map((g) => (
            <section key={g.agencyId}>
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 rounded-md bg-panel px-3 py-2">
                <h2 className="font-semibold">{g.agencyName}</h2>
                <p className="text-sm text-muted-foreground">
                  {g.campaignCount} campaign{g.campaignCount === 1 ? "" : "s"} · value <Amount value={g.totalCampaignValue} /> · allocated <Amount value={g.totalAllocated} /> · outstanding{" "}
                  <Amount value={g.totalOutstanding} className="text-foreground" />
                </p>
              </div>
              <CampaignRows items={g.campaigns} />
            </section>
          ))}
        </div>
      ) : isDesktop && rows ? (
        <RegisterGrid rows={rows.items} columns={columns} loading={list.isFetching} page={page} pageSize={pageSize} total={rows.total} sort={sort} dir={dir}
          onPageChange={(p, ps) => set({ page: p, pageSize: ps }, { resetPage: false })} onSortChange={(s, d) => set({ sort: s, dir: d })} rowHref={(r) => `/campaigns/${r.id}`} />
      ) : rows ? (
        <>
          <CampaignRows items={rows.items} />
          <Pagination page={page} pageSize={pageSize} total={rows.total} onPage={(p) => set({ page: p }, { resetPage: false })} />
        </>
      ) : null}

      <CampaignFormSheet open={formOpen} defaults={{ agencyId, pageId }} onOpenChange={(v) => { setFormOpen(v); if (!v && get("new")) set({ new: undefined }, { resetPage: false }); }} />
    </>
  );
}

export function CampaignRows({ items }: { items: CampaignRow[] }) {
  return (
    <ListRows>
      {items.map((c) => (
        <ListRow
          key={c.id}
          href={`/campaigns/${c.id}`}
          primary={c.agencyName}
          trailing={<Amount value={c.agreedAmount} />}
          secondary={<><span className="font-mono">{c.code}</span>{c.name && ` · ${c.name}`} · {c.pageName} · {formatDate(c.campaignDate)}</>}
          footer={
            <>
              <span className="flex gap-1.5">
                <PaymentStatusBadge status={c.paymentStatus} />
                {c.isOverdue && <OverdueBadge />}
                {c.status === "cancelled" && <span className="text-xs text-muted-foreground">Cancelled</span>}
              </span>
              <span>Due <Amount value={c.outstandingAmount} /></span>
            </>
          }
        />
      ))}
    </ListRows>
  );
}
