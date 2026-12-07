"use client";

import { useState } from "react";
import Link from "next/link";
import { formatDate, formatDateTime, formatINR, type AllocationRow } from "@taggify/shared";
import { Amount } from "@/components/app/amount";
import { ConfirmReasonDialog } from "@/components/app/confirm-reason-dialog";
import { EmptyState } from "@/components/app/states";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAppMutation } from "@/lib/queries";

/** Allocation history shared by the campaign and payment detail screens, with Reverse. */
export function AllocationList({ allocations, perspective }: { allocations: AllocationRow[]; perspective: "campaign" | "payment" }) {
  const { can } = useAuth();
  const [target, setTarget] = useState<AllocationRow | null>(null);
  const reverse = useAppMutation(({ id, reason }: { id: string; reason: string }) => api.post<AllocationRow>(`/api/allocations/${id}/reverse`, { reason }), {
    invalidate: [["campaigns"], ["payments"], ["agencies"], ["dashboard"]],
    success: (row) => `${row.code} reversed`,
  });

  if (allocations.length === 0) return <EmptyState message={perspective === "campaign" ? "No payments allocated to this campaign yet." : "Nothing allocated from this payment yet."} />;

  return (
    <>
      <ul className="card divide-y divide-divider overflow-hidden px-5">
        {allocations.map((a) => {
          const other = perspective === "campaign"
            ? { href: `/payments/${a.paymentId}`, code: a.paymentCode, label: `Payment ${a.paymentCode}`, date: a.paymentDate }
            : { href: `/campaigns/${a.campaignId}`, code: a.campaignCode, label: a.campaignName ? `${a.campaignCode} · ${a.campaignName}` : a.campaignCode, date: a.campaignDate };
          return (
            <li key={a.id} className={`border-b border-border py-3 ${a.status === "reversed" ? "opacity-70" : ""}`}>
              <div className="flex items-baseline justify-between gap-3">
                <Link href={other.href} className="min-w-0 truncate font-medium hover:underline">{other.label}</Link>
                <Amount value={a.amount} className={a.status === "reversed" ? "line-through" : ""} />
              </div>
              <p className="mt-0.5 text-sm text-muted-foreground">
                <span className="font-mono">{a.code}</span> · {formatDate(other.date)} · allocated {formatDateTime(a.createdAt)}{a.createdByName && ` by ${a.createdByName}`}
              </p>
              {a.status === "reversed" ? (
                <p className="mt-1 text-sm text-destructive">Reversed {formatDateTime(a.reversedAt)}{a.reversedByName && ` by ${a.reversedByName}`}: {a.reason}</p>
              ) : can("allocation.reverse") ? (
                <Button variant="ghost" size="sm" className="mt-1 h-8 px-2 text-destructive hover:text-destructive" onClick={() => setTarget(a)}>
                  Reverse
                </Button>
              ) : null}
            </li>
          );
        })}
      </ul>
      <ConfirmReasonDialog
        open={!!target}
        onOpenChange={(v) => !v && setTarget(null)}
        title={target ? `Reverse ${target.code}?` : ""}
        description={target ? `${formatINR(target.amount)} goes back to the payment's unallocated balance and ${target.campaignCode}'s outstanding rises by the same amount. The record stays in history.` : undefined}
        confirmLabel={target ? `Reverse ${formatINR(target.amount)}` : "Reverse"}
        onConfirm={async (reason) => {
          if (target) await reverse.mutateAsync({ id: target.id, reason });
        }}
      />
    </>
  );
}
