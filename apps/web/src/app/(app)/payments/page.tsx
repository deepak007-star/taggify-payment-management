"use client";

import { Suspense, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { formatDate, formatINR, PAYMENT_MODE_LABELS, type Paginated, type PaymentRow } from "@taggify/shared";
import { Amount } from "@/components/app/amount";
import { ListRow, ListRows } from "@/components/app/list-row";
import { PageHeader } from "@/components/app/page-header";
import { DateRangeFilter, FilterSelect, Pagination, RegisterToolbar } from "@/components/app/register-toolbar";
import { DeniedState, EmptyState, ErrorState, ListSkeleton } from "@/components/app/states";
import { RegisterGrid, type GridColDef } from "@/components/data/register-grid";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { PaymentFormSheet } from "@/features/payments/payment-form";
import { useIsDesktop } from "@/hooks/use-media-query";
import { useListParams } from "@/hooks/use-list-params";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";

export default function PaymentsPage() {
  return (
    <Suspense>
      <PaymentsRegister />
    </Suspense>
  );
}

const columns: GridColDef<PaymentRow>[] = [
  { field: "code", headerName: "Payment ID", width: 115, cellClassName: "mono" },
  { field: "agency", headerName: "Agency", flex: 1, minWidth: 180, valueGetter: (_v, row) => row.agencyName },
  { field: "paymentDate", headerName: "Date", width: 110, cellClassName: "mono", valueFormatter: (v: string) => formatDate(v) },
  { field: "amountReceived", headerName: "Received", width: 130, align: "right", headerAlign: "right", cellClassName: "mono", valueFormatter: (v: string) => formatINR(v) },
  { field: "allocatedAmount", headerName: "Allocated", width: 130, align: "right", headerAlign: "right", cellClassName: "mono", sortable: false, valueFormatter: (v: string) => formatINR(v) },
  { field: "unallocated", headerName: "Unallocated", width: 130, align: "right", headerAlign: "right", cellClassName: "mono", valueGetter: (_v, row) => row.unallocatedAmount, valueFormatter: (v: string) => formatINR(v) },
  { field: "paymentMode", headerName: "Mode", width: 110, valueFormatter: (v: PaymentRow["paymentMode"]) => (v ? PAYMENT_MODE_LABELS[v] : "") },
  { field: "utr", headerName: "UTR / Txn ID", width: 170, sortable: false, cellClassName: "mono" },
];

function PaymentsRegister() {
  const router = useRouter();
  const { can } = useAuth();
  const { get, set } = useListParams();
  const isDesktop = useIsDesktop();
  const [formOpen, setFormOpen] = useState(() => get("new") === "1");

  const q = get("q");
  const agencyId = get("agencyId");
  const withUnallocated = get("withUnallocated") === "true";
  const status = get("status");
  const dateFrom = get("dateFrom");
  const dateTo = get("dateTo");
  const sort = get("sort") ?? "paymentDate";
  const dir = (get("dir") as "asc" | "desc") ?? "desc";
  const page = Number(get("page") ?? 1);
  const pageSize = isDesktop ? Number(get("pageSize") ?? 25) : 25;

  const filters = { q, agencyId, withUnallocated: withUnallocated || undefined, status, dateFrom, dateTo, sort, dir, page, pageSize };
  const list = useQuery({
    queryKey: ["payments", "list", filters],
    queryFn: () => api.get<Paginated<PaymentRow>>("/api/payments", filters),
    enabled: can("payment.view"),
    placeholderData: (prev) => prev,
  });

  if (!can("payment.view")) return <DeniedState />;

  const chips = [
    agencyId ? { key: "agencyId", label: "Agency filter", onRemove: () => set({ agencyId: undefined }) } : null,
    withUnallocated ? { key: "unalloc", label: "With unallocated balance", onRemove: () => set({ withUnallocated: undefined }) } : null,
    status === "cancelled" ? { key: "status", label: "Cancelled payments", onRemove: () => set({ status: undefined }) } : null,
    dateFrom || dateTo ? { key: "date", label: `${dateFrom ? formatDate(dateFrom) : "…"} – ${dateTo ? formatDate(dateTo) : "…"}`, onRemove: () => set({ dateFrom: undefined, dateTo: undefined }) } : null,
  ].filter(Boolean) as { key: string; label: string; onRemove: () => void }[];

  return (
    <>
      <PageHeader title="Payments" actions={can("payment.create") && <Button size="lg" className="h-10" onClick={() => setFormOpen(true)}><Plus className="size-4" aria-hidden />New payment</Button>} />
      <RegisterToolbar
        search={q}
        onSearch={(v) => set({ q: v })}
        searchPlaceholder="Search by ID, agency or UTR"
        filterCount={chips.length}
        chips={chips}
        filters={
          <>
            <div className="glass-soft flex items-center justify-between rounded-2xl px-4 py-2.5">
              <Label htmlFor="f-unalloc">Unallocated balance only</Label>
              <Switch id="f-unalloc" checked={withUnallocated} onCheckedChange={(v) => set({ withUnallocated: v ? "true" : undefined })} />
            </div>
            <DateRangeFilter label="Payment date" from={dateFrom} to={dateTo} onChange={(f, t) => set({ dateFrom: f, dateTo: t })} />
            <FilterSelect id="f-record" label="Record status" value={status} onChange={(v) => set({ status: v })} options={[{ value: "cancelled", label: "Cancelled" }]} allLabel="Active" />
          </>
        }
        sort={{
          value: `${sort}:${dir}`,
          onChange: (v) => { const [s, d] = v.split(":"); set({ sort: s, dir: d }); },
          options: [
            { value: "paymentDate:desc", label: "Newest first" },
            { value: "paymentDate:asc", label: "Oldest first" },
            { value: "amountReceived:desc", label: "Amount high–low" },
            { value: "unallocated:desc", label: "Unallocated high–low" },
            { value: "code:asc", label: "Payment ID" },
          ],
        }}
      />

      {list.isPending ? (
        <ListSkeleton />
      ) : list.isError ? (
        <ErrorState error={list.error} onRetry={() => list.refetch()} />
      ) : list.data.items.length === 0 ? (
        <EmptyState message={chips.length || q ? "No payments match these filters." : "No payments recorded yet."} action={can("payment.create") && !q && !chips.length && <Button size="lg" className="h-10" onClick={() => setFormOpen(true)}>New payment</Button>} />
      ) : isDesktop ? (
        <RegisterGrid rows={list.data.items} columns={columns} loading={list.isFetching} page={page} pageSize={pageSize} total={list.data.total} sort={sort} dir={dir}
          onPageChange={(p, ps) => set({ page: p, pageSize: ps }, { resetPage: false })} onSortChange={(s, d) => set({ sort: s, dir: d })} rowHref={(r) => `/payments/${r.id}`} />
      ) : (
        <>
          <ListRows>
            {list.data.items.map((p) => (
              <ListRow
                key={p.id}
                href={`/payments/${p.id}`}
                primary={p.agencyName}
                trailing={<Amount value={p.amountReceived} />}
                secondary={<><span className="font-mono">{p.code}</span> · {formatDate(p.paymentDate)}{p.paymentMode && ` · ${PAYMENT_MODE_LABELS[p.paymentMode]}`}{p.utr && <> · <span className="font-mono">{p.utr}</span></>}</>}
                footer={
                  p.status === "cancelled" ? <span className="text-muted-foreground">Cancelled</span>
                  : Number(p.unallocatedAmount) > 0 ? <span className="text-warning">Unallocated <Amount value={p.unallocatedAmount} /></span>
                  : <span className="text-muted-foreground">Fully allocated</span>
                }
              />
            ))}
          </ListRows>
          <Pagination page={page} pageSize={pageSize} total={list.data.total} onPage={(p) => set({ page: p }, { resetPage: false })} />
        </>
      )}

      <PaymentFormSheet
        open={formOpen}
        defaults={{ agencyId }}
        onOpenChange={(v) => { setFormOpen(v); if (!v && get("new")) set({ new: undefined }, { resetPage: false }); }}
        onSaved={(row, allocateNext) => { if (allocateNext) router.push(`/payments/${row.id}?allocate=1`); }}
      />
    </>
  );
}
