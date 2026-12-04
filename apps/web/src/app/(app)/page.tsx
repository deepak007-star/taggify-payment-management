"use client";

import { Suspense } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight } from "lucide-react";
import { DATE_PRESET_LABELS, DATE_PRESETS, type Dashboard, type DatePreset } from "@taggify/shared";
import { Amount } from "@/components/app/amount";
import { PageHeader } from "@/components/app/page-header";
import { DateRangeFilter, FilterSelect, RegisterToolbar } from "@/components/app/register-toolbar";
import { ErrorState } from "@/components/app/states";
import { EntityCombobox } from "@/components/app/entity-combobox";
import { HorizontalBarChart } from "@/components/data/bar-chart";
import { DonutChart } from "@/components/data/donut-chart";
import { TrendChart } from "@/components/data/trend-chart";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useListParams } from "@/hooks/use-list-params";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";

export default function HomePage() {
  return (
    <Suspense>
      <DashboardScreen />
    </Suspense>
  );
}

/**
 * Dashboard (PRD 10, DESIGN.md §7.1): date filter with its basis labelled, one headline number
 * on the icy-blue panel, a ledger strip, status counts, agency-wise outstanding, top agencies.
 */
function DashboardScreen() {
  const { me, can } = useAuth();
  const { get, set } = useListParams();
  const allowed = can("campaign.view", "payment.view");

  const preset = (DATE_PRESETS.includes(get("preset") as DatePreset) ? get("preset") : "this_month") as DatePreset;
  const dateFrom = get("dateFrom");
  const dateTo = get("dateTo");
  const agencyId = get("agencyId");
  const pageId = get("pageId");
  const params = { preset, dateFrom, dateTo, agencyId, pageId };

  const dash = useQuery({
    queryKey: ["dashboard", params],
    queryFn: () => api.get<Dashboard>("/api/summary/dashboard", params),
    enabled: allowed,
    placeholderData: (prev) => prev,
  });

  const chips = [
    agencyId ? { key: "agencyId", label: "Agency filter", onRemove: () => set({ agencyId: undefined }) } : null,
    pageId ? { key: "pageId", label: "Page filter", onRemove: () => set({ pageId: undefined }) } : null,
  ].filter(Boolean) as { key: string; label: string; onRemove: () => void }[];

  const scope = `${agencyId ? `&agencyId=${agencyId}` : ""}${pageId ? `&pageId=${pageId}` : ""}`;
  const campaignRange = dash.data?.range.from ? `&dateFrom=${dash.data.range.from}&dateTo=${dash.data.range.to}` : "";

  return (
    <>
      <PageHeader title="Home" eyebrow={me.user.name} />
      {!allowed ? (
        <p className="text-sm text-muted-foreground">You can use the modules in the menu. Financial totals need campaign and payment access.</p>
      ) : (
        <>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <Select value={preset} onValueChange={(v) => set({ preset: v, dateFrom: v === "custom" ? dateFrom : undefined, dateTo: v === "custom" ? dateTo : undefined })}>
              <SelectTrigger className="h-10 w-48" aria-label="Date range">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {DATE_PRESETS.map((p) => (
                  <SelectItem key={p} value={p}>
                    {DATE_PRESET_LABELS[p]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {preset === "custom" && (
              <div className="w-full sm:w-auto">
                <DateRangeFilter label="" from={dateFrom} to={dateTo} onChange={(f, t) => set({ dateFrom: f, dateTo: t })} />
              </div>
            )}
            <p className="text-sm text-muted-foreground">{dash.data?.range.label}</p>
          </div>
          <RegisterToolbar
            search={undefined}
            onSearch={() => undefined}
            searchPlaceholder=""
            filterCount={chips.length}
            chips={chips}
            filters={
              <>
                <div className="space-y-1.5">
                  <Label htmlFor="dash-agency">Agency</Label>
                  <EntityCombobox id="dash-agency" kind="agencies" value={agencyId} onChange={(id) => set({ agencyId: id })} includeId={agencyId} placeholder="All agencies" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="dash-page">Page</Label>
                  <EntityCombobox id="dash-page" kind="pages" value={pageId} onChange={(id) => set({ pageId: id })} includeId={pageId} placeholder="All pages" />
                </div>
                <FilterSelect id="dash-clear" label="Reset" value={undefined} onChange={() => set({ agencyId: undefined, pageId: undefined })} options={[]} allLabel="Clear agency and page" />
              </>
            }
            hideSearch
          />

          {dash.isPending ? (
            <div className="space-y-3" aria-busy>
              <Skeleton className="h-28 w-full" />
              <Skeleton className="h-56 w-full" />
            </div>
          ) : dash.isError ? (
            <ErrorState error={dash.error} onRetry={() => dash.refetch()} />
          ) : (
            <DashboardBody d={dash.data} scope={scope} campaignRange={campaignRange} />
          )}
        </>
      )}
    </>
  );
}

function DashboardBody({ d, scope, campaignRange }: { d: Dashboard; scope: string; campaignRange: string }) {
  const t = d.totals;
  const hasCampaigns = t.campaignCount > 0;
  const trendHasData = d.monthlyTrend.some((m) => Number(m.booked) > 0 || Number(m.received) > 0);
  const statusSlices = [
    { label: "Unpaid", value: t.unpaidCount, color: "var(--muted-foreground)", href: `/campaigns?paymentStatus=unpaid${scope}${campaignRange}` },
    { label: "Partially Paid", value: t.partiallyPaidCount, color: "var(--warning)", href: `/campaigns?paymentStatus=partially_paid${scope}${campaignRange}` },
    { label: "Paid", value: t.paidCount, color: "var(--success)", href: `/campaigns?paymentStatus=paid${scope}${campaignRange}` },
  ];

  return (
    <>
      <section className="glass animate-pop-in rounded-3xl bg-panel px-5 py-6">
        <p className="text-sm text-muted-foreground">Outstanding · campaigns by campaign date</p>
        <p className="mt-1 font-mono text-[32px] leading-10 font-semibold tabular">
          <Amount value={t.totalOutstanding} />
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          {t.campaignCount} campaign{t.campaignCount === 1 ? "" : "s"} in range
        </p>
      </section>

      <ul className="glass mt-4 rounded-3xl px-5 py-1">
        <LedgerLine label="Total campaign value" value={t.totalCampaignValue} href={`/campaigns?x=1${scope}${campaignRange}`} note="campaign date" />
        <LedgerLine label="Received / allocated" value={t.totalAllocated} href={`/payments?x=1${scope}${campaignRange}`} note="payment date" />
        <LedgerLine label="Outstanding" value={t.totalOutstanding} href={`/campaigns?x=1${scope}${campaignRange}`} note="campaign date" />
        <LedgerLine label="Unallocated payments" value={t.totalUnallocated} href={`/payments?withUnallocated=true${scope}${campaignRange}`} note="payment date" />
        <LedgerLine label="Overdue" value={t.totalOverdue} href={`/campaigns?overdue=true${scope}${campaignRange}`} note="campaign date" tone="destructive" />
      </ul>

      <ChartCard title="Booked vs received" subtitle="Last 12 months · booked by campaign date, received by payment date" className="mt-6">
        {trendHasData ? <TrendChart data={d.monthlyTrend} /> : <ChartEmpty text="No campaigns or payments in the last 12 months yet." />}
      </ChartCard>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ChartCard title="Campaigns by status" subtitle="In range">
          {hasCampaigns ? (
            <div className="flex flex-col items-center gap-4 sm:flex-row">
              <div className="w-full max-w-[220px]">
                <DonutChart slices={statusSlices} centerLabel={String(t.campaignCount)} centerSub="campaigns" />
              </div>
              <ul className="w-full flex-1 text-sm">
                {statusSlices.map((s) => (
                  <li key={s.label} className="border-b border-glass-border last:border-0">
                    <Link href={s.href} className="flex min-h-10 items-center gap-2 py-1.5 hover:bg-foreground/[0.03]">
                      <span className="size-2.5 shrink-0 rounded-full" style={{ background: s.color }} aria-hidden />
                      <span className="flex-1">{s.label}</span>
                      <span className="font-mono tabular">{s.value}</span>
                    </Link>
                  </li>
                ))}
                <li className="border-b border-glass-border last:border-0">
                  <Link href={`/campaigns?overdue=true${scope}${campaignRange}`} className="flex min-h-10 items-center gap-2 py-1.5 hover:bg-foreground/[0.03]">
                    <span className="size-2.5 shrink-0 rounded-full bg-destructive" aria-hidden />
                    <span className="flex-1">of which Overdue</span>
                    <span className="font-mono tabular text-destructive">{t.overdueCount}</span>
                  </Link>
                </li>
              </ul>
            </div>
          ) : (
            <ChartEmpty text="No campaigns in this range yet." />
          )}
        </ChartCard>

        <ChartCard title="Agency-wise outstanding" subtitle="Top 10 · in range">
          {d.agencyOutstanding.length > 0 ? (
            <HorizontalBarChart data={d.agencyOutstanding.map((a) => ({ label: a.agencyName, value: Number(a.totalOutstanding) }))} seriesLabel="Outstanding" />
          ) : (
            <ChartEmpty text="Nothing outstanding in this range." />
          )}
        </ChartCard>

        <ChartCard title="Top agencies by campaign value" subtitle="In range">
          {d.topAgenciesByValue.length > 0 ? (
            <HorizontalBarChart data={d.topAgenciesByValue.map((a) => ({ label: a.agencyName, value: Number(a.totalCampaignValue) }))} seriesLabel="Campaign value" />
          ) : (
            <ChartEmpty text="No campaigns in this range yet." />
          )}
        </ChartCard>

        <ChartCard title="Page-wise value" subtitle="Campaign value and outstanding by page · in range">
          {d.pageBreakdown.length > 0 ? (
            <HorizontalBarChart
              data={d.pageBreakdown.map((p) => ({ label: p.pageName, value: Number(p.totalCampaignValue), secondary: Number(p.totalOutstanding) }))}
              seriesLabel="Campaign value"
              secondaryLabel="Outstanding"
            />
          ) : (
            <ChartEmpty text="No campaigns in this range yet." />
          )}
        </ChartCard>
      </div>

      <section className="mt-6 grid grid-cols-1 gap-2 sm:grid-cols-2">
        <div className="glass rounded-3xl px-5 py-4">
          <p className="text-sm text-muted-foreground">Received this month</p>
          <p className="mt-1 text-lg"><Amount value={t.receivedThisMonth} /></p>
        </div>
        <div className="glass rounded-3xl px-5 py-4">
          <p className="text-sm text-muted-foreground">Received this financial year</p>
          <p className="mt-1 text-lg"><Amount value={t.receivedThisFinancialYear} /></p>
        </div>
      </section>
    </>
  );
}

function ChartCard({ title, subtitle, children, className }: { title: string; subtitle?: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={`glass rounded-3xl p-5 ${className ?? ""}`}>
      <h2 className="text-base font-semibold">{title}</h2>
      {subtitle && <p className="mb-2 text-xs text-muted-foreground">{subtitle}</p>}
      {children}
    </section>
  );
}

function ChartEmpty({ text }: { text: string }) {
  return <p className="py-10 text-center text-sm text-muted-foreground">{text}</p>;
}

function LedgerLine({ label, value, href, note, tone }: { label: string; value: string; href: string; note?: string; tone?: "destructive" }) {
  return (
    <li className="border-b border-glass-border last:border-0">
      <Link href={href} className="flex min-h-12 items-center justify-between gap-3 py-2 hover:bg-foreground/[0.03]">
        <span className="min-w-0">
          <span className="text-sm">{label}</span>
          {note && <span className="ml-2 text-xs text-muted-foreground">{note}</span>}
        </span>
        <span className="flex items-center gap-2">
          <Amount value={value} className={tone === "destructive" && Number(value) > 0 ? "text-destructive" : undefined} />
          <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
        </span>
      </Link>
    </li>
  );
}
