"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { AgencyRow } from "@taggify/shared";
import { EntityCombobox } from "@/components/app/entity-combobox";
import { Field, FormActions, FormSheet } from "@/components/app/form";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { api, errorMessage } from "@/lib/api";
import { useAppMutation } from "@/lib/queries";

/** PRD 5: controlled merge of a duplicate agency. The source becomes inactive and points at the target. */
export function MergeAgencySheet({ open, onOpenChange, agency }: { open: boolean; onOpenChange: (o: boolean) => void; agency: AgencyRow }) {
  const router = useRouter();
  const [targetId, setTargetId] = useState<string | undefined>();
  const [targetName, setTargetName] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);

  const merge = useAppMutation(() => api.post<AgencyRow>(`/api/agencies/${agency.id}/merge`, { targetAgencyId: targetId, reason: reason.trim() }), {
    invalidate: [["agencies"], ["campaigns"], ["payments"], ["dashboard"]],
    success: () => `${agency.code} merged into ${targetName}`,
    onSuccess: () => {
      onOpenChange(false);
      if (targetId) router.push(`/agencies/${targetId}`);
    },
    onError: (err) => { setError(errorMessage(err)); return true; },
  });

  const close = (next: boolean) => { if (!next) { setTargetId(undefined); setReason(""); setError(null); } onOpenChange(next); };
  const ready = !!targetId && targetId !== agency.id && reason.trim().length > 0;

  return (
    <FormSheet open={open} onOpenChange={close} title={`Merge ${agency.code} into another agency`} dirty={!!targetId || reason.length > 0}
      description="Every campaign and payment of this agency moves to the agency you choose, keeping its IDs and allocation history. This agency becomes inactive."
      footer={
        <FormActions>
          <Button size="lg" variant="destructive" className="w-full sm:w-auto" disabled={!ready || merge.isPending} onClick={() => merge.mutate()}>
            {merge.isPending ? "Merging…" : `Merge ${agency.code}`}
          </Button>
          <Button type="button" variant="outline" size="lg" className="w-full sm:w-auto" onClick={() => close(false)}>Cancel</Button>
        </FormActions>
      }
    >
      <div className="space-y-4">
        <Field label="Merge into" htmlFor="merge-target" required hint="The agency that stays.">
          <EntityCombobox id="merge-target" kind="agencies" value={targetId} onChange={(id, opt) => { setTargetId(id); setTargetName(opt.name); }} />
        </Field>
        {targetId === agency.id && <p className="text-sm text-destructive">Choose a different agency.</p>}
        <Field label="Reason" htmlFor="merge-reason" required>
          <Textarea id="merge-reason" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
        {error && <p role="alert" className="rounded-md border border-destructive/30 bg-destructive-subtle px-3 py-2.5 text-small text-destructive">{error}</p>}
      </div>
    </FormSheet>
  );
}
