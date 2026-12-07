"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { formatDate, formatINR, fromPaise, toPaise, type CampaignRow, type Paginated, type PaymentDetail } from "@taggify/shared";
import { Amount } from "@/components/app/amount";
import { FormActions, FormSheet, MoneyInput } from "@/components/app/form";
import { ListSkeleton } from "@/components/app/states";
import { Button } from "@/components/ui/button";
import { api, isApiError } from "@/lib/api";
import { useAppMutation } from "@/lib/queries";

/**
 * DESIGN.md §6.5. The pinned summary updates as the user types; each line is capped at both
 * limits; "Fill oldest first" spreads the balance by campaign date; the button label states
 * any amount left unallocated so the result is clear before the tap.
 */
export function AllocationPanel({ payment, open, onOpenChange }: { payment: PaymentDetail; open: boolean; onOpenChange: (o: boolean) => void }) {
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [lineErrors, setLineErrors] = useState<Record<string, string>>({});
  const [banner, setBanner] = useState<string | null>(null);

  const campaigns = useQuery({
    queryKey: ["campaigns", "allocatable", payment.agencyId],
    queryFn: () => api.get<Paginated<CampaignRow>>("/api/campaigns", { agencyId: payment.agencyId, withOutstanding: true, sort: "campaignDate", dir: "asc", pageSize: 200 }),
    enabled: open,
  });

  const remainingPaise = toPaise(payment.unallocatedAmount);
  const enteredPaise = useMemo(() => Object.values(amounts).reduce((sum, v) => sum + (v && /^\d+(\.\d{1,2})?$/.test(v) ? toPaise(v) : 0), 0), [amounts]);
  const leftPaise = remainingPaise - enteredPaise;

  function setLine(c: CampaignRow, value: string) {
    setAmounts((prev) => ({ ...prev, [c.id]: value }));
    const paise = value && /^\d+(\.\d{1,2})?$/.test(value) ? toPaise(value) : 0;
    const outstanding = toPaise(c.outstandingAmount);
    const others = Object.entries(amounts).filter(([k]) => k !== c.id).reduce((s, [, v]) => s + (v && /^\d+(\.\d{1,2})?$/.test(v) ? toPaise(v) : 0), 0);
    let err = "";
    if (value && !/^\d+(\.\d{1,2})?$/.test(value)) err = "Enter an amount such as 20000";
    else if (paise > outstanding) err = `Maximum ${formatINR(c.outstandingAmount)}, the outstanding on this campaign`;
    else if (paise > remainingPaise - others) err = `Maximum ${formatINR(fromPaise(remainingPaise - others))}, what is left of this payment`;
    setLineErrors((prev) => ({ ...prev, [c.id]: err }));
  }

  function fillOldestFirst() {
    let left = remainingPaise;
    const next: Record<string, string> = {};
    for (const c of campaigns.data?.items ?? []) {
      if (left <= 0) break;
      const take = Math.min(left, toPaise(c.outstandingAmount));
      if (take > 0) next[c.id] = fromPaise(take);
      left -= take;
    }
    setAmounts(next);
    setLineErrors({});
  }

  const save = useAppMutation(
    (lines: { campaignId: string; amount: string }[]) => api.post(`/api/payments/${payment.id}/allocations`, { allocations: lines }),
    {
      invalidate: [["payments"], ["campaigns"], ["agencies"], ["dashboard"]],
      success: () => `Allocated ${formatINR(fromPaise(enteredPaise))} from ${payment.code}`,
      onSuccess: () => onOpenChange(false),
      onError: (err) => {
        if (isApiError(err) && err.code === "exceeds_campaign" && err.details?.campaignId) {
          setLineErrors((prev) => ({ ...prev, [String(err.details!.campaignId)]: err.message }));
          return true;
        }
        setBanner(isApiError(err) ? err.message : "Something went wrong. Please try again.");
        return true;
      },
    },
  );

  const lines = Object.entries(amounts).filter(([, v]) => v && toPaise(v) > 0).map(([campaignId, amount]) => ({ campaignId, amount }));
  const hasErrors = Object.values(lineErrors).some(Boolean);
  const canSave = lines.length > 0 && !hasErrors && leftPaise >= 0;
  const saveLabel = enteredPaise === 0 ? "Enter amounts to allocate" : leftPaise > 0 ? `Save, ${formatINR(fromPaise(leftPaise))} unallocated` : "Save allocation";

  return (
    <FormSheet
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          setAmounts({});
          setLineErrors({});
          setBanner(null);
        }
        onOpenChange(next);
      }}
      title={`Allocate ${payment.code}`}
      description={`${payment.agencyName} · received ${formatDate(payment.paymentDate)}`}
      dirty={lines.length > 0}
      footer={
        <FormActions>
          <Button size="lg" className="w-full sm:w-auto" disabled={!canSave || save.isPending} onClick={() => save.mutate(lines)}>
            {save.isPending ? "Saving…" : saveLabel}
          </Button>
          <Button type="button" variant="outline" size="lg" className="w-full sm:w-auto" onClick={() => onOpenChange(false)}>Cancel</Button>
        </FormActions>
      }
    >
      <div className="sticky -top-6 -mx-6 -mt-6 mb-4 border-b border-divider bg-panel px-6 py-3">
        <dl className="grid grid-cols-3 gap-2 text-sm">
          <div><dt className="text-caption font-normal text-muted-foreground">Received</dt><dd><Amount value={payment.amountReceived} /></dd></div>
          <div><dt className="text-caption font-normal text-muted-foreground">Allocated</dt><dd><Amount value={fromPaise(toPaise(payment.allocatedAmount) + enteredPaise)} /></dd></div>
          <div><dt className="text-caption font-normal text-muted-foreground">Unallocated</dt><dd className={`font-semibold ${leftPaise < 0 ? "text-destructive" : ""}`}><Amount value={fromPaise(leftPaise)} /></dd></div>
        </dl>
      </div>

      {campaigns.isPending ? (
        <ListSkeleton rows={3} />
      ) : campaigns.isError ? (
        <p className="text-sm text-destructive">Could not load this agency&apos;s campaigns.</p>
      ) : campaigns.data.items.length === 0 ? (
        <p className="text-small text-muted-foreground">This agency has no campaigns with an outstanding balance. The payment stays unallocated until a campaign is added.</p>
      ) : (
        <>
          <Button type="button" variant="outline" size="lg" className="mb-3 w-full" onClick={fillOldestFirst} disabled={remainingPaise <= 0}>
            Fill oldest first
          </Button>
          <ul className="card divide-y divide-divider overflow-hidden px-5">
            {campaigns.data.items.map((c) => (
              <li key={c.id} className="py-3">
                <div className="flex items-baseline justify-between gap-3">
                  <p className="min-w-0 truncate font-medium"><span className="font-mono">{c.code}</span>{c.name && ` · ${c.name}`}</p>
                  <p className="shrink-0 text-sm text-muted-foreground">Outstanding <Amount value={c.outstandingAmount} className="text-foreground" /></p>
                </div>
                <p className="mt-0.5 text-sm text-muted-foreground">{c.pageName} · {formatDate(c.campaignDate)}{c.dueDate && ` · due ${formatDate(c.dueDate)}`}</p>
                <div className="mt-2">
                  <label htmlFor={`alloc-${c.id}`} className="sr-only">Amount for {c.code}</label>
                  <MoneyInput id={`alloc-${c.id}`} value={amounts[c.id] ?? ""} onChange={(v) => setLine(c, v)} invalid={!!lineErrors[c.id]} />
                  {lineErrors[c.id] && <p id={`alloc-${c.id}-error`} className="mt-1 text-sm text-destructive">{lineErrors[c.id]}</p>}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
      {banner && <p role="alert" className="mt-3 rounded-md border border-destructive/30 bg-destructive-subtle px-3 py-2.5 text-small text-destructive">{banner}</p>}
    </FormSheet>
  );
}
