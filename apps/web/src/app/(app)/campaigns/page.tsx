"use client";

import { Suspense, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { formatDate, formatINR, PAYMENT_STATUS_LABELS, PAYMENT_STATUSES, type AgencyGroup, type CampaignRow, type Dashboard, type Paginated } from "@taggify/shared";
import { Amount } from "@/components/app/amount";
import { ListRow, ListRows } from "@/components/app/list-row";
import { PageHeader } from "@/components/app/page-header";
import { DateRangeFilter, FilterSelect, Pagination, RegisterToolbar } from "@/components/app/register-toolbar";
import { StatusTabs } from "@/components/app/tabs";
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
  { field: "page", headerName: "Pages", width: 170, valueGetter: (_v, row) => row.pageName },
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
  const [localOpen, setFormOpen] = useState(false);
  // Opened by the button here, or by "+ New" from anywhere (?new=1), including on this screen.
  const formOpen = localOpen || get("new") === "1";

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
  // Counts for the tab shelf: all active campaigns in the same agency/page scope, any date.
  const counts = useQuery({
    queryKey: ["dashboard", { preset: "all", agencyId, pageId }],
    queryFn: () => api.get<Dashboard>("/api/summary/dashboard", { preset: "all", agencyId, pageId }),
    enabled: can("campaign.view"),
    staleTime: 30_000,
  });
  const tab = overdue ? "overdue" : (paymentStatus ?? "all");
  const tabs = [
    { value: "all", label: "All", count: counts.data?.totals.campaignCount },
    { value: "unpaid", label: "Unpaid", count: counts.data?.totals.unpaidCount },
    { value: "partially_paid", label: "Partially Paid", count: counts.data?.totals.partiallyPaidCount },
    { value: "paid", label: "Paid", count: counts.data?.totals.paidCount },
    { value: "overdue", label: "Overdue", count: counts.data?.totals.overdueCount },
  ];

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
      <PageHeader title="Campaigns" description="Every campaign booked, what has been received against it and what is still due." actions={can("campaign.create") && <Button onClick={() => setFormOpen(true)}><Plus className="size-4" aria-hidden />New campaign</Button>} />
      <div className="card overflow-hidden">
      <div className="overflow-x-auto bg-muted/30 px-5 pt-2 md:px-6">
        <StatusTabs
          value={tab}
          onChange={(v) => set({ paymentStatus: v === "all" || v === "overdue" ? undefined : v, overdue: v === "overdue" ? "true" : undefined })}
          tabs={tabs}
          className="border-b-0"
        />
      </div>
      <div className="border-t border-divider px-5 py-4 md:px-6">
      <RegisterToolbar
        search={q}
        onSearch={(v) => set({ q: v })}
        searchPlaceholder="Search by ID, agency, campaign or page"
        filterCount={chips.length}
        chips={chips}
        filters={
          <>
            <FilterSelect id="f-status" label="Payment status" value={paymentStatus} onChange={(v) => set({ paymentStatus: v })} options={PAYMENT_STATUSES.map((s) => ({ value: s, label: PAYMENT_STATUS_LABELS[s] }))} />
            <div className="flex min-h-[38px] items-center justify-between rounded-md border border-input bg-card px-3">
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
      <div className="mt-3 flex items-center gap-2 sm:hidden">
        <Switch id="group-agency-m" checked={groupByAgency} onCheckedChange={(v) => set({ group: v ? "agency" : undefined })} />
        <Label htmlFor="group-agency-m">Group by agency</Label>
      </div>
      </div>
      <div className="border-t border-divider">

      {list.isPending ? (
        <ListSkeleton flat />
      ) : list.isError ? (
        <div className="p-5"><ErrorState error={list.error} onRetry={() => list.refetch()} /></div>
      ) : isEmpty ? (
        <EmptyState flat message={chips.length || q ? "No campaigns match these filters." : "No campaigns yet."} action={can("campaign.create") && !q && !chips.length && <Button onClick={() => setFormOpen(true)}>New campaign</Button>} />
      ) : groups ? (
        <div className="divide-y divide-divider">
          {groups.map((g) => (
            <section key={g.agencyId}>
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 bg-muted/60 px-5 py-3 md:px-6">
                <h2 className="text-card-title">{g.agencyName}</h2>
                <p className="text-small text-muted-foreground">
                  {g.campaignCount} campaign{g.campaignCount === 1 ? "" : "s"} · value <Amount value={g.totalCampaignValue} /> · allocated <Amount value={g.totalAllocated} /> · outstanding{" "}
                  <Amount value={g.totalOutstanding} className="text-foreground" />
                </p>
              </div>
              <CampaignRows items={g.campaigns} flat />
            </section>
          ))}
        </div>
      ) : isDesktop && rows ? (
        <RegisterGrid flat rows={rows.items} columns={columns} loading={list.isFetching} page={page} pageSize={pageSize} total={rows.total} sort={sort} dir={dir}
          onPageChange={(p, ps) => set({ page: p, pageSize: ps }, { resetPage: false })} onSortChange={(s, d) => set({ sort: s, dir: d })} rowHref={(r) => `/campaigns/${r.id}`} />
      ) : rows ? (
        <>
          <CampaignRows items={rows.items} flat />
          <div className="border-t border-divider px-5 py-3 md:px-6">
            <Pagination page={page} pageSize={pageSize} total={rows.total} onPage={(p) => set({ page: p }, { resetPage: false })} />
          </div>
        </>
      ) : null}

      </div>
      </div>

      <CampaignFormSheet open={formOpen} defaults={{ agencyId, pageId }} onOpenChange={(v) => { setFormOpen(v); if (!v && get("new")) set({ new: undefined }, { resetPage: false }); }} />
    </>
  );
}

export function CampaignRows({ items, flat }: { items: CampaignRow[]; flat?: boolean }) {
  return (
    <ListRows className={flat ? "rounded-none border-0 shadow-none" : undefined}>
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
                {c.status === "cancelled" && <span className="text-caption font-normal text-muted-foreground">Cancelled</span>}
              </span>
              <span>Due <Amount value={c.outstandingAmount} /></span>
            </>
          }
        />
      ))}
    </ListRows>
  );
}
