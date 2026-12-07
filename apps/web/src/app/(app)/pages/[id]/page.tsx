"use client";

import { use, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { MoreHorizontal } from "lucide-react";
import { formatDate, PLATFORM_LABELS, type CampaignRow, type PageDetail, type Paginated } from "@taggify/shared";
import { Amount } from "@/components/app/amount";
import { ListRow, ListRows } from "@/components/app/list-row";
import { Facts, PageHeader, Section } from "@/components/app/page-header";
import { OverdueBadge, PaymentStatusBadge, RecordStatusBadge } from "@/components/app/status-badge";
import { DetailSkeleton, EmptyState, ErrorState } from "@/components/app/states";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { PageFormSheet } from "@/features/pages/page-form";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAppMutation } from "@/lib/queries";

export default function PageDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { can } = useAuth();
  const [editOpen, setEditOpen] = useState(false);

  const page = useQuery({ queryKey: ["pages", id], queryFn: () => api.get<PageDetail>(`/api/pages/${id}`) });
  const campaigns = useQuery({
    queryKey: ["campaigns", "list", { pageId: id, pageSize: 10 }],
    queryFn: () => api.get<Paginated<CampaignRow>>("/api/campaigns", { pageId: id, pageSize: 10 }),
    enabled: can("campaign.view"),
  });
  const setStatus = useAppMutation((status: "active" | "inactive") => api.patch<PageDetail>(`/api/pages/${id}`, { status }), {
    invalidate: [["pages"]],
    success: (row) => (row.status === "active" ? `${row.code} reactivated` : `${row.code} marked inactive`),
  });

  if (page.isPending) return <DetailSkeleton />;
  if (page.isError) return <ErrorState error={page.error} onRetry={() => page.refetch()} />;
  const p = page.data;

  return (
    <>
      <PageHeader
        eyebrow={<Link href="/pages" className="hover:underline">Pages</Link>}
        title={<span className="flex items-center gap-2">{p.name} <RecordStatusBadge status={p.status} /></span>}
        actions={
          <>
            {can("campaign.create") && p.status === "active" && p.agencyId && (
              <Button asChild><Link href={`/campaigns?new=1&agencyId=${p.agencyId}&pageId=${p.id}`}>New campaign</Link></Button>
            )}
            {can("page.edit") && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild><Button variant="outline" size="icon" aria-label="More actions"><MoreHorizontal /></Button></DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onSelect={() => setEditOpen(true)}>Edit details</DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => setStatus.mutate(p.status === "active" ? "inactive" : "active")}>{p.status === "active" ? "Mark inactive" : "Reactivate"}</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </>
        }
      />

      {!p.agencyId && (
        <p className="rounded-md border border-warning/30 bg-warning-subtle px-3 py-2.5 text-small">
          This page has no agency yet, so it cannot be used on campaigns. Use Edit details to assign its agency.
        </p>
      )}
      <div className="card grid grid-cols-3 gap-4 p-6">
        <div><p className="text-caption font-normal text-muted-foreground">Campaigns</p><p className="font-mono text-base tabular">{p.totals.campaignCount}</p></div>
        <div><p className="text-caption font-normal text-muted-foreground">Campaign value</p><p className="text-base"><Amount value={p.totals.totalCampaignValue} /></p></div>
        <div><p className="text-caption font-normal text-muted-foreground">Outstanding</p><p className="text-h2"><Amount value={p.totals.totalOutstanding} /></p></div>
      </div>
      {p.totals.sharedCampaignCount > 0 && (
        <p className="-mt-3 text-small text-muted-foreground">
          {p.totals.sharedCampaignCount === 1 ? "1 campaign runs" : `${p.totals.sharedCampaignCount} campaigns run`} on other pages too. This page counts an equal share of each one&apos;s value and outstanding.
        </p>
      )}

      <Section title="Details">
        <Facts items={[
          { label: "Agency", value: p.agencyId ? <Link href={`/agencies/${p.agencyId}`} className="font-medium text-primary-text hover:underline">{p.agencyName}</Link> : "No agency yet" },
          { label: "Page ID", value: p.code, mono: true },
          { label: "Platform", value: p.platform ? PLATFORM_LABELS[p.platform] : null },
          { label: "URL / handle", value: p.handle ? (/^https?:\/\//i.test(p.handle) ? <a href={p.handle} target="_blank" rel="noreferrer" className="text-primary-text underline break-all">{p.handle}</a> : p.handle) : null },
          { label: "Notes", value: p.notes },
          { label: "Created", value: formatDate(p.createdAt), mono: true },
        ]} />
      </Section>

      {can("campaign.view") && (
        <Section title="Campaigns" aside={<Link href={`/campaigns?pageId=${p.id}`} className="text-sm text-small font-semibold text-primary-text hover:underline">View all</Link>}>
          {campaigns.data?.items.length ? (
            <ListRows>
              {campaigns.data.items.map((c) => (
                <ListRow key={c.id} href={`/campaigns/${c.id}`} primary={c.agencyName} trailing={<Amount value={c.agreedAmount} />}
                  secondary={<><span className="font-mono">{c.code}</span>{c.name && ` · ${c.name}`} · {formatDate(c.campaignDate)}</>}
                  footer={<><span className="flex gap-1.5"><PaymentStatusBadge status={c.paymentStatus} />{c.isOverdue && <OverdueBadge />}</span><span>Due <Amount value={c.outstandingAmount} /></span></>} />
              ))}
            </ListRows>
          ) : <EmptyState message="No campaigns on this page yet." />}
        </Section>
      )}

      <PageFormSheet open={editOpen} onOpenChange={setEditOpen} page={p} lockAgency={!!p.agencyId && (campaigns.data?.total ?? p.totals.campaignCount) > 0} />
    </>
  );
}
