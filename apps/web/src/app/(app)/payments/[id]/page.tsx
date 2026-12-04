"use client";

import { Suspense, use, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { MoreHorizontal } from "lucide-react";
import { formatDate, PAYMENT_MODE_LABELS, type PaymentDetail } from "@taggify/shared";
import { Amount } from "@/components/app/amount";
import { ConfirmReasonDialog } from "@/components/app/confirm-reason-dialog";
import { Facts, PageHeader, Section } from "@/components/app/page-header";
import { RecordStatusBadge } from "@/components/app/status-badge";
import { DetailSkeleton, ErrorState } from "@/components/app/states";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { AllocationList } from "@/features/allocations/allocation-list";
import { AllocationPanel } from "@/features/payments/allocation-panel";
import { PaymentAttachments } from "@/features/payments/attachments";
import { PaymentFormSheet } from "@/features/payments/payment-form";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAppMutation } from "@/lib/queries";

export default function PaymentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return (
    <Suspense>
      <PaymentDetailScreen id={id} />
    </Suspense>
  );
}

function PaymentDetailScreen({ id }: { id: string }) {
  const { can } = useAuth();
  const search = useSearchParams();
  const [editOpen, setEditOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [allocateOpen, setAllocateOpen] = useState(() => search.get("allocate") === "1");

  const payment = useQuery({ queryKey: ["payments", id], queryFn: () => api.get<PaymentDetail>(`/api/payments/${id}`) });
  const cancel = useAppMutation((reason: string) => api.post<PaymentDetail>(`/api/payments/${id}/cancel`, { reason }), {
    invalidate: [["payments"], ["agencies"], ["summary"]],
    success: (row) => `${row.code} cancelled`,
  });

  if (payment.isPending) return <DetailSkeleton />;
  if (payment.isError) return <ErrorState error={payment.error} onRetry={() => payment.refetch()} />;
  const p = payment.data;
  const active = p.status === "active";
  const unallocated = Number(p.unallocatedAmount) > 0;

  return (
    <>
      <PageHeader
        eyebrow={<Link href="/payments" className="hover:underline">Payments</Link>}
        title={<span className="flex items-center gap-2"><span className="font-mono">{p.code}</span><RecordStatusBadge status={p.status} /></span>}
        actions={
          <>
            {can("allocation.create") && active && unallocated && (
              <Button size="lg" className="h-10" onClick={() => setAllocateOpen(true)}>Allocate</Button>
            )}
            {(can("payment.edit") || can("payment.delete")) && active && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild><Button variant="outline" size="icon-lg" className="size-10" aria-label="More actions"><MoreHorizontal className="size-5" /></Button></DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {can("payment.edit") && <DropdownMenuItem className="h-10" onSelect={() => setEditOpen(true)}>Edit payment</DropdownMenuItem>}
                  {can("payment.delete") && <DropdownMenuItem className="h-10 text-destructive" onSelect={() => setCancelOpen(true)}>Cancel payment…</DropdownMenuItem>}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </>
        }
      />

      <div className="glass rounded-3xl bg-panel p-5">
        <p className="text-sm"><Link href={`/agencies/${p.agencyId}`} className="font-medium text-primary-text hover:underline">{p.agencyName}</Link> · {formatDate(p.paymentDate)}</p>
        <dl className="mt-3 grid grid-cols-3 gap-2">
          <div><dt className="text-xs text-muted-foreground">Received</dt><dd className="text-base"><Amount value={p.amountReceived} /></dd></div>
          <div><dt className="text-xs text-muted-foreground">Allocated</dt><dd className="text-base"><Amount value={p.allocatedAmount} /></dd></div>
          <div><dt className="text-xs text-muted-foreground">Unallocated</dt><dd className={`text-lg font-semibold ${unallocated ? "text-warning" : ""}`}><Amount value={p.unallocatedAmount} /></dd></div>
        </dl>
      </div>
      {p.status === "cancelled" && <p className="mt-2 text-sm text-destructive">Cancelled: {p.cancelReason}</p>}

      <Section title="Details">
        <Facts items={[
          { label: "Payment mode", value: p.paymentMode ? PAYMENT_MODE_LABELS[p.paymentMode] : null },
          { label: "UTR / transaction ID", value: p.utr, mono: true },
          { label: "Bank / account", value: p.bankAccount },
          { label: "Remarks", value: p.remarks },
          { label: "Recorded", value: formatDate(p.createdAt), mono: true },
        ]} />
      </Section>

      {can("allocation.view") && (
        <Section title="Allocations">
          <AllocationList allocations={p.allocations} perspective="payment" />
        </Section>
      )}

      {can("attachment.view") && (
        <Section title="Payment proof">
          <PaymentAttachments paymentId={p.id} canUpload={active} />
        </Section>
      )}

      <PaymentFormSheet open={editOpen} onOpenChange={setEditOpen} payment={p} />
      <AllocationPanel payment={p} open={allocateOpen} onOpenChange={setAllocateOpen} />
      <ConfirmReasonDialog
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        title={`Cancel ${p.code}?`}
        description="The payment is kept in history as cancelled. Payments with active allocations cannot be cancelled until those are reversed."
        confirmLabel="Cancel payment"
        onConfirm={async (reason) => { await cancel.mutateAsync(reason); }}
      />
    </>
  );
}
