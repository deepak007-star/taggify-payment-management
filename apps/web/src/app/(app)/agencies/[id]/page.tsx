"use client";

import { use, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { MoreHorizontal } from "lucide-react";
import type { AgencyDetail, CampaignRow, PageRow, Paginated, PaymentRow } from "@taggify/shared";
import { formatDate, PLATFORM_LABELS } from "@taggify/shared";
import { Amount } from "@/components/app/amount";
import { ListRow, ListRows } from "@/components/app/list-row";
import { Facts, PageHeader, Section } from "@/components/app/page-header";
import { OverdueBadge, PaymentStatusBadge, RecordStatusBadge } from "@/components/app/status-badge";
import { DetailSkeleton, EmptyState, ErrorState } from "@/components/app/states";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { AgencyFormSheet } from "@/features/agencies/agency-form";
import { MergeAgencySheet } from "@/features/agencies/merge-dialog";
import { AddPagesSheet } from "@/features/pages/add-pages-sheet";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAppMutation } from "@/lib/queries";

export default function AgencyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { can } = useAuth();
  const [editOpen, setEditOpen] = useState(false);
  const [mergeOpen, setMergeOpen] = useState(false);
  const [pagesOpen, setPagesOpen] = useState(false);

  const agency = useQuery({ queryKey: ["agencies", id], queryFn: () => api.get<AgencyDetail>(`/api/agencies/${id}`) });
  const campaigns = useQuery({
    queryKey: ["campaigns", "list", { agencyId: id, pageSize: 10 }],
    queryFn: () => api.get<Paginated<CampaignRow>>("/api/campaigns", { agencyId: id, pageSize: 10 }),
    enabled: can("campaign.view"),
  });
  const agencyPages = useQuery({
    queryKey: ["pages", "list", { agencyId: id, pageSize: 50 }],
    queryFn: () => api.get<Paginated<PageRow>>("/api/pages", { agencyId: id, pageSize: 50 }),
    enabled: can("page.view"),
  });
  const payments = useQuery({
    queryKey: ["payments", "list", { agencyId: id, pageSize: 10 }],
    queryFn: () => api.get<Paginated<PaymentRow>>("/api/payments", { agencyId: id, pageSize: 10 }),
    enabled: can("payment.view"),
  });

  const setStatus = useAppMutation((status: "active" | "inactive") => api.patch<AgencyDetail>(`/api/agencies/${id}`, { status }), {
    invalidate: [["agencies"]],
    success: (row) => (row.status === "active" ? `${row.code} reactivated` : `${row.code} marked inactive`),
  });

  if (agency.isPending) return <DetailSkeleton />;
  if (agency.isError) return <ErrorState error={agency.error} onRetry={() => agency.refetch()} />;
  const a = agency.data;
  const t = a.totals;

  return (
    <>
      <PageHeader
        eyebrow={<Link href="/agencies" className="hover:underline">Agencies</Link>}
        title={
          <span className="flex items-center gap-2">
            {a.name} <RecordStatusBadge status={a.status} />
          </span>
        }
        actions={
          <>
            {can("payment.create") && a.status === "active" && (
              <Button asChild>
                <Link href={`/payments?new=1&agencyId=${a.id}`}>New payment</Link>
              </Button>
            )}
            {can("agency.edit") && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="icon-lg" className="size-10" aria-label="More actions">
                    <MoreHorizontal className="size-5" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onSelect={() => setEditOpen(true)}>Edit details</DropdownMenuItem>
                  {can("campaign.create") && a.status === "active" && (
                    <DropdownMenuItem asChild>
                      <Link href={`/campaigns?new=1&agencyId=${a.id}`}>New campaign</Link>
                    </DropdownMenuItem>
                  )}
                  {!a.mergedIntoId && (
                    <DropdownMenuItem onSelect={() => setStatus.mutate(a.status === "active" ? "inactive" : "active")}>
                      {a.status === "active" ? "Mark inactive" : "Reactivate"}
                    </DropdownMenuItem>
                  )}
                  {can("agency.delete") && !a.mergedIntoId && (
                    <DropdownMenuItem className="h-10 text-destructive" onSelect={() => setMergeOpen(true)}>Merge into another agency…</DropdownMenuItem>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </>
        }
      />

      {a.mergedIntoId && (
        <p className="mb-3 rounded-md border border-warning/30 bg-warning-subtle px-3 py-2.5 text-small">
          This agency was merged. Its campaigns and payments now belong to{" "}
          <Link href={`/agencies/${a.mergedIntoId}`} className="font-medium text-primary-text underline">the agency it was merged into</Link>.
        </p>
      )}
      <div className="card grid grid-cols-2 gap-4 p-6 sm:grid-cols-4">
        <Figure label="Campaign value" value={t.totalCampaignValue} />
        <Figure label="Allocated" value={t.totalAllocated} />
        <Figure label="Outstanding" value={t.totalOutstanding} emphasis />
        <Figure label="Unallocated payments" value={t.totalUnallocated} />
      </div>
      <p className="mt-2 text-small text-muted-foreground">
        {t.campaignCount} campaigns · {t.unpaidCount} unpaid · {t.partiallyPaidCount} partially paid · {t.paidCount} paid · {t.overdueCount} overdue
      </p>

      <Section title="Details">
        <Facts
          items={[
            { label: "Agency ID", value: a.code, mono: true },
            { label: "Contact person", value: a.contactPerson },
            { label: "Email", value: a.email },
            { label: "Phone", value: a.phone, mono: true },
            { label: "Notes", value: a.notes },
            { label: "Created", value: formatDate(a.createdAt), mono: true },
          ]}
        />
      </Section>

      {can("page.view") && (
        <Section
          title={`Pages${agencyPages.data ? ` (${agencyPages.data.total})` : ""}`}
          aside={
            <span className="flex items-center gap-3">
              {(agencyPages.data?.total ?? 0) > 0 && <Link href={`/pages?agencyId=${a.id}`} className="text-small font-semibold text-primary-text hover:underline">View all</Link>}
              {can("page.create") && a.status === "active" && (
                <Button variant="outline" size="sm" onClick={() => setPagesOpen(true)}>Add pages</Button>
              )}
            </span>
          }
        >
          {agencyPages.data?.items.length ? (
            <ListRows>
              {agencyPages.data.items.map((p) => (
                <ListRow
                  key={p.id}
                  href={`/pages/${p.id}`}
                  primary={p.name}
                  trailing={<RecordStatusBadge status={p.status} />}
                  secondary={<><span className="font-mono">{p.code}</span>{p.platform && ` · ${PLATFORM_LABELS[p.platform]}`}{p.handle && ` · ${p.handle}`}</>}
                />
              ))}
            </ListRows>
          ) : (
            <EmptyState message="This agency has no pages yet. Add its pages before booking campaigns." />
          )}
        </Section>
      )}

      {can("campaign.view") && (
        <Section title="Campaigns" aside={<Link href={`/campaigns?agencyId=${a.id}`} className="text-sm text-small font-semibold text-primary-text hover:underline">View all</Link>}>
          {campaigns.data?.items.length ? (
            <ListRows>
              {campaigns.data.items.map((c) => (
                <ListRow
                  key={c.id}
                  href={`/campaigns/${c.id}`}
                  primary={c.name || c.code}
                  trailing={<Amount value={c.agreedAmount} />}
                  secondary={<><span className="font-mono">{c.code}</span> · {c.pageName} · {formatDate(c.campaignDate)}</>}
                  footer={<><span className="flex gap-1.5"><PaymentStatusBadge status={c.paymentStatus} />{c.isOverdue && <OverdueBadge />}</span><span>Due <Amount value={c.outstandingAmount} /></span></>}
                />
              ))}
            </ListRows>
          ) : (
            <EmptyState message="No campaigns for this agency yet." />
          )}
        </Section>
      )}

      {can("payment.view") && (
        <Section title="Payments" aside={<Link href={`/payments?agencyId=${a.id}`} className="text-sm text-small font-semibold text-primary-text hover:underline">View all</Link>}>
          {payments.data?.items.length ? (
            <ListRows>
              {payments.data.items.map((p) => (
                <ListRow
                  key={p.id}
                  href={`/payments/${p.id}`}
                  primary={<span className="font-mono">{p.code}</span>}
                  trailing={<Amount value={p.amountReceived} />}
                  secondary={<>{formatDate(p.paymentDate)}{p.utr && ` · ${p.utr}`}</>}
                  footer={Number(p.unallocatedAmount) > 0 ? <span className="text-warning">Unallocated <Amount value={p.unallocatedAmount} /></span> : <span className="text-muted-foreground">Fully allocated</span>}
                />
              ))}
            </ListRows>
          ) : (
            <EmptyState message="No payments from this agency yet." />
          )}
        </Section>
      )}

      <AgencyFormSheet open={editOpen} onOpenChange={setEditOpen} agency={a} />
      <AddPagesSheet open={pagesOpen} onOpenChange={setPagesOpen} agency={a} />
      <MergeAgencySheet open={mergeOpen} onOpenChange={setMergeOpen} agency={a} />
    </>
  );
}

function Figure({ label, value, emphasis }: { label: string; value: string; emphasis?: boolean }) {
  return (
    <div>
      <p className="text-caption font-normal text-muted-foreground">{label}</p>
      <p className={emphasis ? "text-h2" : "text-base"}>
        <Amount value={value} />
      </p>
    </div>
  );
}
