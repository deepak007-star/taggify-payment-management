"use client";

import { Suspense, use, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { toast } from "sonner";
import {
  formatDate,
  formatDateTime,
  formatINR,
  PAYMENT_STATUS_LABELS,
  PAYMENT_STATUSES,
  REPORT_META,
  REPORT_TYPES,
  type ExportFormat,
  type ReportResult,
  type ReportType,
} from "@taggify/shared";
import { EntityCombobox } from "@/components/app/entity-combobox";
import { PageHeader } from "@/components/app/page-header";
import { DateRangeFilter, FilterSelect } from "@/components/app/register-toolbar";
import { DeniedState, EmptyState, ErrorState, ListSkeleton } from "@/components/app/states";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useListParams } from "@/hooks/use-list-params";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";

export default function ReportPage({ params }: { params: Promise<{ type: string }> }) {
  const { type } = use(params);
  if (!REPORT_TYPES.includes(type as ReportType)) return <EmptyState message="This report does not exist." />;
  return (
    <Suspense>
      <ReportScreen type={type as ReportType} />
    </Suspense>
  );
}

function ReportScreen({ type }: { type: ReportType }) {
  const { can } = useAuth();
  const { get, set } = useListParams();
  const [exporting, setExporting] = useState<ExportFormat | null>(null);
  const meta = REPORT_META[type];

  const query = {
    dateFrom: get("dateFrom"),
    dateTo: get("dateTo"),
    agencyId: get("agencyId"),
    pageId: get("pageId"),
    paymentStatus: get("paymentStatus"),
    overdueOnly: get("overdueOnly") === "true" || undefined,
  };
  const report = useQuery({
    queryKey: ["reports", type, query],
    queryFn: () => api.get<ReportResult>(`/api/reports/${type}`, query),
    enabled: can("report.view"),
    placeholderData: (prev) => prev,
  });

  if (!can("report.view")) return <DeniedState />;

  async function exportAs(format: ExportFormat) {
    setExporting(format);
    try {
      const qs = new URLSearchParams();
      for (const [k, v] of Object.entries({ ...query, format })) if (v !== undefined) qs.set(k, String(v));
      const res = await fetch(`/api/reports/${type}/export?${qs}`, { credentials: "same-origin" });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
        throw new Error(body?.error?.message ?? `Export failed (${res.status})`);
      }
      const blob = await res.blob();
      const name = res.headers.get("content-disposition")?.match(/filename="([^"]+)"/)?.[1] ?? `${type}-report.${format}`;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      a.click();
      URL.revokeObjectURL(url);
      toast.success(`${name} downloaded`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Export failed");
    } finally {
      setExporting(null);
    }
  }

  const showCampaignFilters = type !== "payment" && type !== "unallocated";
  const showPage = showCampaignFilters;

  return (
    <>
      <PageHeader
        eyebrow={<Link href="/reports" className="hover:underline">Reports</Link>}
        title={meta.title}
        actions={
          can("report.export") && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="lg" className="h-10" disabled={!!exporting || !report.data}>
                  <Download className="size-4" aria-hidden />
                  {exporting ? `Preparing ${exporting.toUpperCase()}…` : "Export"}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem className="h-10" onSelect={() => exportAs("xlsx")}>Excel (.xlsx)</DropdownMenuItem>
                <DropdownMenuItem className="h-10" onSelect={() => exportAs("pdf")}>PDF</DropdownMenuItem>
                <DropdownMenuItem className="h-10" onSelect={() => exportAs("csv")}>CSV</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )
        }
      />
      <p className="mb-4 text-sm text-muted-foreground">{meta.description} Date basis: {report.data?.dateBasis ?? "…"}.</p>

      <div className="glass mb-4 grid grid-cols-1 gap-3 rounded-3xl p-4 sm:grid-cols-2 lg:grid-cols-4">
        <DateRangeFilter label={meta.dateBasis === "payment" ? "Payment date" : meta.dateBasis === "both" ? "Date" : "Campaign date"} from={query.dateFrom} to={query.dateTo} onChange={(f, t) => set({ dateFrom: f, dateTo: t })} />
        <div className="space-y-1.5">
          <Label htmlFor="rep-agency">Agency</Label>
          <EntityCombobox id="rep-agency" kind="agencies" value={query.agencyId} onChange={(id) => set({ agencyId: id })} includeId={query.agencyId} placeholder="All agencies" />
        </div>
        {showPage && (
          <div className="space-y-1.5">
            <Label htmlFor="rep-page">Page</Label>
            <EntityCombobox id="rep-page" kind="pages" value={query.pageId} onChange={(id) => set({ pageId: id })} includeId={query.pageId} placeholder="All pages" />
          </div>
        )}
        {showCampaignFilters && (
          <div className="space-y-3">
            <FilterSelect id="rep-status" label="Payment status" value={query.paymentStatus} onChange={(v) => set({ paymentStatus: v })} options={PAYMENT_STATUSES.map((s) => ({ value: s, label: PAYMENT_STATUS_LABELS[s] }))} />
            <div className="flex items-center justify-between">
              <Label htmlFor="rep-overdue">Overdue only</Label>
              <Switch id="rep-overdue" checked={!!query.overdueOnly} onCheckedChange={(v) => set({ overdueOnly: v ? "true" : undefined })} />
            </div>
          </div>
        )}
        {(query.agencyId || query.pageId || query.dateFrom || query.dateTo || query.paymentStatus || query.overdueOnly) && (
          <Button variant="ghost" size="lg" className="h-10 justify-start sm:col-span-2 lg:col-span-4" onClick={() => set({ dateFrom: undefined, dateTo: undefined, agencyId: undefined, pageId: undefined, paymentStatus: undefined, overdueOnly: undefined })}>
            Clear filters
          </Button>
        )}
      </div>

      {report.isPending ? (
        <ListSkeleton />
      ) : report.isError ? (
        <ErrorState error={report.error} onRetry={() => report.refetch()} />
      ) : report.data.rows.length === 0 ? (
        <EmptyState message="No records match the selected filters." />
      ) : (
        <ReportTable r={report.data} />
      )}
      {report.data && (
        <p className="mt-3 text-xs text-muted-foreground">
          {report.data.rows.length} rows · generated {formatDateTime(report.data.generatedAt)} · {report.data.currency}
        </p>
      )}
    </>
  );
}

function ReportTable({ r }: { r: ReportResult }) {
  const fmt = (key: string, v: string | number | null) => {
    const c = r.columns.find((x) => x.key === key)!;
    if (v === null || v === undefined || v === "") return "—";
    if (c.kind === "money") return formatINR(v);
    if (c.kind === "date") return formatDate(String(v));
    return String(v);
  };
  const numeric = (kind: string) => kind === "money" || kind === "int";
  return (
    <div className="glass overflow-x-auto rounded-3xl">
      <table className="w-full min-w-[640px] text-sm">
        <thead className="bg-brand/10 text-left">
          <tr>
            {r.columns.map((c) => (
              <th key={c.key} scope="col" className={cn("px-3 py-2 font-medium", numeric(c.kind) && "text-right")}>{c.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {r.rows.map((row, i) => (
            <tr key={i} className="border-t border-border">
              {r.columns.map((c) => (
                <td key={c.key} className={cn("px-3 py-2", (numeric(c.kind) || c.kind === "date") && "font-mono tabular", numeric(c.kind) && "text-right")}>{fmt(c.key, row[c.key] ?? null)}</td>
              ))}
            </tr>
          ))}
        </tbody>
        {Object.keys(r.totals).length > 0 && (
          <tfoot>
            <tr className="border-t-2 border-border-strong font-medium">
              {r.columns.map((c, i) => (
                <td key={c.key} className={cn("px-3 py-2", numeric(c.kind) && "text-right font-mono tabular")}>
                  {i === 0 ? "Total" : c.key in r.totals ? (c.kind === "money" ? formatINR(r.totals[c.key]!) : String(r.totals[c.key])) : ""}
                </td>
              ))}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}
