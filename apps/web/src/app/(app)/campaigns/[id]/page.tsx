"use client";

import { use, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { MoreHorizontal } from "lucide-react";
import { formatDate, type CampaignDetail } from "@taggify/shared";
import { Amount } from "@/components/app/amount";
import { ConfirmReasonDialog } from "@/components/app/confirm-reason-dialog";
import { Facts, PageHeader, Section } from "@/components/app/page-header";
import { OverdueBadge, PaymentStatusBadge, RecordStatusBadge } from "@/components/app/status-badge";
import { DetailSkeleton, ErrorState } from "@/components/app/states";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { AllocationList } from "@/features/allocations/allocation-list";
import { CampaignFormSheet } from "@/features/campaigns/campaign-form";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAppMutation } from "@/lib/queries";

export default function CampaignPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { can } = useAuth();
  const [editOpen, setEditOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);

  const campaign = useQuery({ queryKey: ["campaigns", id], queryFn: () => api.get<CampaignDetail>(`/api/campaigns/${id}`) });
  const cancel = useAppMutation((reason: string) => api.post<CampaignDetail>(`/api/campaigns/${id}/cancel`, { reason }), {
    invalidate: [["campaigns"], ["agencies"], ["pages"], ["dashboard"]],
    success: (row) => `${row.code} cancelled`,
  });

  if (campaign.isPending) return <DetailSkeleton />;
  if (campaign.isError) return <ErrorState error={campaign.error} onRetry={() => campaign.refetch()} />;
  const c = campaign.data;
  const active = c.status === "active";

  return (
    <>
      <PageHeader
        eyebrow={<Link href="/campaigns" className="hover:underline">Campaigns</Link>}
        title={<span className="flex flex-wrap items-center gap-2"><span className="font-mono">{c.code}</span>{c.name && <span>{c.name}</span>}<RecordStatusBadge status={c.status} /></span>}
        actions={
          <>
            {can("payment.create") && active && Number(c.outstandingAmount) > 0 && (
              <Button asChild><Link href={`/payments?new=1&agencyId=${c.agencyId}`}>Record payment</Link></Button>
            )}
            {(can("campaign.edit") || can("campaign.delete")) && active && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild><Button variant="outline" size="icon" aria-label="More actions"><MoreHorizontal /></Button></DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {can("campaign.edit") && <DropdownMenuItem onSelect={() => setEditOpen(true)}>Edit campaign</DropdownMenuItem>}
                  {can("campaign.delete") && <DropdownMenuItem className="h-10 text-destructive" onSelect={() => setCancelOpen(true)}>Cancel campaign…</DropdownMenuItem>}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </>
        }
      />

      <div className="card p-6">
        <div className="flex flex-wrap items-center gap-1.5">
          <PaymentStatusBadge status={c.paymentStatus} />
          {c.isOverdue && <OverdueBadge />}
          {c.dueDate && <span className="ml-1 text-sm text-muted-foreground">Due {formatDate(c.dueDate)}</span>}
        </div>
        <dl className="mt-3 grid grid-cols-3 gap-2">
          <div><dt className="text-caption font-normal text-muted-foreground">Agreed</dt><dd className="text-base"><Amount value={c.agreedAmount} /></dd></div>
          <div><dt className="text-caption font-normal text-muted-foreground">Received</dt><dd className="text-base"><Amount value={c.allocatedAmount} /></dd></div>
          <div><dt className="text-caption font-normal text-muted-foreground">Outstanding</dt><dd className="text-h2"><Amount value={c.outstandingAmount} /></dd></div>
        </dl>
      </div>
      {c.status === "cancelled" && <p className="mt-2 text-sm text-destructive">Cancelled: {c.cancelReason}</p>}

      <Section title="Details">
        <Facts items={[
          { label: "Agency", value: <Link href={`/agencies/${c.agencyId}`} className="text-primary-text hover:underline">{c.agencyName}</Link> },
          {
            label: c.pages.length > 1 ? `Pages (${c.pages.length})` : "Page",
            value: (
              <span className="flex flex-wrap justify-end gap-x-3 gap-y-1">
                {c.pages.map((p) => (
                  <Link key={p.id} href={`/pages/${p.id}`} className="text-primary-text hover:underline">{p.name}</Link>
                ))}
              </span>
            ),
          },
          { label: "Campaign date", value: formatDate(c.campaignDate), mono: true },
          { label: "Due date", value: c.dueDate ? formatDate(c.dueDate) : "No due date", mono: !!c.dueDate },
          { label: "Post URL", value: c.postUrl ? <a href={c.postUrl} target="_blank" rel="noreferrer" className="text-primary-text underline break-all">{c.postUrl}</a> : null },
          { label: "Description", value: c.description },
          { label: "Remarks", value: c.remarks },
          { label: "Created", value: formatDate(c.createdAt), mono: true },
        ]} />
      </Section>

      {can("allocation.view") && (
        <Section title="Payment allocations">
          <AllocationList allocations={c.allocations} perspective="campaign" />
        </Section>
      )}

      <CampaignFormSheet open={editOpen} onOpenChange={setEditOpen} campaign={c} />
      <ConfirmReasonDialog
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        title={`Cancel ${c.code}?`}
        description="The campaign is kept in history as cancelled. Campaigns with allocated payments cannot be cancelled until those allocations are reversed."
        confirmLabel="Cancel campaign"
        onConfirm={async (reason) => { await cancel.mutateAsync(reason); }}
      />
    </>
  );
}
