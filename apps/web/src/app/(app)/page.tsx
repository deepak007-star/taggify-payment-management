"use client";

import { Suspense } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, ArrowUpRight, CircleDollarSign, Clock, FileText, IndianRupee, Megaphone, Plus, Wallet } from "lucide-react";
import { DATE_PRESET_LABELS, DATE_PRESETS, formatINR, type Dashboard, type DatePreset } from "@taggify/shared";
import { Panel, Section } from "@/components/app/page-header";
import { DateRangeFilter, RegisterToolbar } from "@/components/app/register-toolbar";
import { StatTile } from "@/components/app/stat-tile";
import { Button } from "@/components/ui/button";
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
 * Home in the reference layout: an intro card (greeting eyebrow, display heading, quick
 * actions), "Needs your decision" tiles, then the Finance pulse panel and the chart panels.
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
  const firstName = me.user.name.trim().split(/\s+/)[0] ?? me.user.name;

  return (
    <>
      <section className="card flex flex-col gap-5 p-6 md:p-8">
        <div className="flex min-w-0 flex-col gap-4">
          <div>
            <p className="text-eyebrow text-primary-text">
              {greeting()}, {firstName}
            </p>
            <h1 className="mt-2 max-w-xl text-display">Here&apos;s where the money stands</h1>
          </div>
          <div className="flex flex-wrap gap-2">
            {can("payment.create") && (
              <Button asChild>
                <Link href="/payments?new=1">Record payment</Link>
              </Button>
            )}
            {can("campaign.create") && (
              <Button asChild variant="outline">
                <Link href="/campaigns?new=1">
                  <Plus aria-hidden />
                  New campaign
                </Link>
              </Button>
            )}
            {can("report.view") && (
              <Button asChild variant="outline">
                <Link href="/reports">
                  <FileText aria-hidden />
                  Reports
                </Link>
              </Button>
            )}
          </div>
        </div>
        <span className="accent-rule" aria-hidden />
      </section>

      {!allowed ? (
        <p className="text-body text-muted-foreground">You can use the modules in the menu. Financial totals need campaign and payment access.</p>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <Select value={preset} onValueChange={(v) => set({ preset: v, dateFrom: v === "custom" ? dateFrom : undefined, dateTo: v === "custom" ? dateTo : undefined })}>
              <SelectTrigger className="w-48" aria-label="Date range">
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
            <p className="text-small text-muted-foreground">{dash.data?.range.label}</p>
            <div className="ml-auto">
              <RegisterToolbar
                search={undefined}
                onSearch={() => undefined}
                searchPlaceholder=""
                filterCount={chips.length}
                chips={chips}
                hideSearch
                filters={
                  <>
                    <div className="space-y-1.5">
                      <Label htmlFor="dash-agency">Agency</Label>
                      <EntityCombobox id="dash-agency" kind="agencies" value={agencyId} onChange={(id) => set({ agencyId: id, pageId: undefined })} includeId={agencyId} placeholder="All agencies" />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="dash-page">Page</Label>
                      <EntityCombobox id="dash-page" kind="pages" agencyId={agencyId} value={pageId} onChange={(id) => set({ pageId: id })} includeId={pageId} placeholder="All pages" />
                    </div>
                  </>
                }
              />
            </div>
          </div>

          {dash.isPending ? (
            <div className="space-y-4" aria-busy>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-24 rounded-xl" />)}
              </div>
              <Skeleton className="h-72 w-full rounded-xl" />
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

function greeting() {
  const h = Number(new Intl.DateTimeFormat("en-IN", { hour: "numeric", hour12: false, timeZone: "Asia/Kolkata" }).format(new Date()));
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

function DashboardBody({ d, scope, campaignRange }: { d: Dashboard; scope: string; campaignRange: string }) {
  const t = d.totals;
  const hasCampaigns = t.campaignCount > 0;
  const trendHasData = d.monthlyTrend.some((m) => Number(m.booked) > 0 || Number(m.received) > 0);
  const decisions = [
    { label: "overdue campaigns", count: t.overdueCount, icon: Clock, tone: "coral", href: `/campaigns?overdue=true${scope}${campaignRange}` },
    { label: "payments with unallocated money", count: Number(t.totalUnallocated) > 0 ? 1 : 0, icon: IndianRupee, tone: "amber", href: `/payments?withUnallocated=true${scope}${campaignRange}`, value: formatINR(t.totalUnallocated), isMoney: true },
    { label: "unpaid campaigns", count: t.unpaidCount, icon: Megaphone, tone: "teal", href: `/campaigns?paymentStatus=unpaid${scope}${campaignRange}` },
    { label: "partially paid campaigns", count: t.partiallyPaidCount, icon: CircleDollarSign, tone: "mint", href: `/campaigns?paymentStatus=partially_paid${scope}${campaignRange}` },
  ] as const;
  const statusSlices = [
    { label: "Unpaid", value: t.unpaidCount, color: "var(--faint)", href: `/campaigns?paymentStatus=unpaid${scope}${campaignRange}` },
    { label: "Partially Paid", value: t.partiallyPaidCount, color: "var(--warning)", href: `/campaigns?paymentStatus=partially_paid${scope}${campaignRange}` },
    { label: "Paid", value: t.paidCount, color: "var(--success)", href: `/campaigns?paymentStatus=paid${scope}${campaignRange}` },
  ];
  const tileIcon: Record<string, string> = { coral: "bg-tile-coral-icon text-destructive", amber: "bg-tile-amber-icon text-warning", teal: "bg-tile-teal-icon text-primary-text", mint: "bg-tile-mint-icon text-success" };

  return (
    <>
      <Section title="Needs your decision" id="attn-title">
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {decisions.map((a) => (
            <li key={a.label}>
              <Link href={a.href} className="flex h-full items-center gap-4 rounded-xl border border-input bg-card p-5 text-foreground shadow-1 transition-colors duration-150 hover:border-brand-line hover:bg-tile-teal focus-visible:outline-none focus-visible:shadow-focus">
                <span className={`grid size-10 shrink-0 place-items-center rounded-md ${tileIcon[a.tone]}`}>
                  <a.icon className="size-5" strokeWidth={1.8} aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className={"isMoney" in a && a.isMoney ? "block font-mono text-kpi tabular" : "block text-display tabular"}>{"isMoney" in a && a.isMoney ? a.value : a.count}</span>
                  <span className="block text-small text-muted-foreground">{a.label}</span>
                </span>
                <ArrowRight className="size-4 text-faint" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      </Section>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile icon={Megaphone} label="Total campaign value" value={formatINR(t.totalCampaignValue)} hint="by campaign date" tone="teal" href={`/campaigns?x=1${scope}${campaignRange}`} />
        <StatTile icon={CircleDollarSign} label="Received / allocated" value={formatINR(t.totalAllocated)} hint="by payment date" tone="mint" href={`/payments?x=1${scope}${campaignRange}`} />
        <StatTile icon={Wallet} label="Outstanding" value={formatINR(t.totalOutstanding)} hint={`${t.campaignCount} campaign${t.campaignCount === 1 ? "" : "s"} in range`} tone="amber" href={`/campaigns?x=1${scope}${campaignRange}`} />
        <StatTile icon={Clock} label="Overdue" value={formatINR(t.totalOverdue)} hint={`${t.overdueCount} campaign${t.overdueCount === 1 ? "" : "s"} past due`} tone="coral" href={`/campaigns?overdue=true${scope}${campaignRange}`} />
      </div>

      <Panel
        eyebrow="Finance pulse"
        title="Payment activity"
        description="Last 12 months · booked by campaign date, received by payment date"
        action={
          <Link href="/reports" className="inline-flex items-center gap-1 text-small font-semibold text-primary-text hover:underline">
            View reports <ArrowUpRight className="size-4" aria-hidden />
          </Link>
        }
      >
        <div className="grid gap-6 lg:grid-cols-[220px_1fr]">
          <dl className="flex flex-col gap-5">
            <div>
              <dt className="text-small text-muted-foreground">Received this month</dt>
              <dd className="mt-1 font-mono text-kpi tabular">{formatINR(t.receivedThisMonth)}</dd>
            </div>
            <div>
              <dt className="text-small text-muted-foreground">Received this financial year</dt>
              <dd className="mt-1 font-mono text-kpi tabular">{formatINR(t.receivedThisFinancialYear)}</dd>
            </div>
            <div>
              <dt className="text-small text-muted-foreground">Unallocated right now</dt>
              <dd className="mt-1 font-mono text-kpi tabular">{formatINR(t.totalUnallocated)}</dd>
            </div>
          </dl>
          <div className="min-w-0">{trendHasData ? <TrendChart data={d.monthlyTrend} /> : <ChartEmpty text="No campaigns or payments in the last 12 months yet." />}</div>
        </div>
      </Panel>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Campaigns by status" description="In range">
          {hasCampaigns ? (
            <div className="flex flex-col items-center gap-4 sm:flex-row">
              <div className="w-full max-w-[220px]">
                <DonutChart slices={statusSlices} centerLabel={String(t.campaignCount)} centerSub="campaigns" />
              </div>
              <ul className="w-full flex-1 text-body">
                {statusSlices.map((s) => (
                  <li key={s.label} className="border-b border-divider last:border-0">
                    <Link href={s.href} className="flex min-h-11 items-center gap-2 py-1.5 hover:text-primary-text">
                      <span className="size-2.5 shrink-0 rounded-full" style={{ background: s.color }} aria-hidden />
                      <span className="flex-1">{s.label}</span>
                      <span className="font-mono font-semibold tabular">{s.value}</span>
                    </Link>
                  </li>
                ))}
                <li>
                  <Link href={`/campaigns?overdue=true${scope}${campaignRange}`} className="flex min-h-11 items-center gap-2 py-1.5 hover:text-primary-text">
                    <span className="size-2.5 shrink-0 rounded-full bg-destructive" aria-hidden />
                    <span className="flex-1">of which Overdue</span>
                    <span className="font-mono font-semibold tabular text-destructive">{t.overdueCount}</span>
                  </Link>
                </li>
              </ul>
            </div>
          ) : (
            <ChartEmpty text="No campaigns in this range yet." />
          )}
        </Panel>

        <Panel title="Agency-wise outstanding" description="Top 10 · in range">
          {d.agencyOutstanding.length > 0 ? (
            <HorizontalBarChart data={d.agencyOutstanding.map((a) => ({ label: a.agencyName, value: Number(a.totalOutstanding) }))} seriesLabel="Outstanding" />
          ) : (
            <ChartEmpty text="Nothing outstanding in this range." />
          )}
        </Panel>

        <Panel title="Top agencies by campaign value" description="In range">
          {d.topAgenciesByValue.length > 0 ? (
            <HorizontalBarChart data={d.topAgenciesByValue.map((a) => ({ label: a.agencyName, value: Number(a.totalCampaignValue) }))} seriesLabel="Campaign value" />
          ) : (
            <ChartEmpty text="No campaigns in this range yet." />
          )}
        </Panel>

        <Panel title="Page-wise value" description="Campaign value and outstanding by page · in range">
          {d.pageBreakdown.length > 0 ? (
            <HorizontalBarChart
              data={d.pageBreakdown.map((p) => ({ label: p.pageName, value: Number(p.totalCampaignValue), secondary: Number(p.totalOutstanding) }))}
              seriesLabel="Campaign value"
              secondaryLabel="Outstanding"
            />
          ) : (
            <ChartEmpty text="No campaigns in this range yet." />
          )}
        </Panel>
      </div>
    </>
  );
}

function ChartEmpty({ text }: { text: string }) {
  return <p className="flex min-h-40 items-center justify-center text-small text-muted-foreground">{text}</p>;
}

