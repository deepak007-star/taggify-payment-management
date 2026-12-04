"use client";

import { useEffect, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import type { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { campaignInputSchema, todayInBusinessTimezone, type CampaignInput, type CampaignRow } from "@taggify/shared";
import { EntityCombobox } from "@/components/app/entity-combobox";
import { Field, FormActions, FormSheet, MoneyInput, MoreDetails, SubmitButton } from "@/components/app/form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import { applyApiError } from "@/lib/form-errors";
import { useAppMutation } from "@/lib/queries";

const FIELDS = ["agencyId", "pageId", "name", "campaignDate", "description", "postUrl", "agreedAmount", "dueDate", "remarks"] as const;

export function CampaignFormSheet({
  open,
  onOpenChange,
  campaign,
  defaults,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  campaign?: CampaignRow;
  /** Prefill when opened from an agency or page screen (DESIGN.md §5). */
  defaults?: { agencyId?: string; pageId?: string };
  onSaved?: (row: CampaignRow) => void;
}) {
  const [banner, setBanner] = useState<string | null>(null);
  const form = useForm<z.input<typeof campaignInputSchema>, unknown, CampaignInput>({
    resolver: zodResolver(campaignInputSchema),
    defaultValues: { agencyId: "", pageId: "", name: "", campaignDate: todayInBusinessTimezone(), description: "", postUrl: "", agreedAmount: "", dueDate: "", remarks: "" },
  });

  useEffect(() => {
    if (open) {
      form.reset({
        agencyId: campaign?.agencyId ?? defaults?.agencyId ?? "",
        pageId: campaign?.pageId ?? defaults?.pageId ?? "",
        name: campaign?.name ?? "",
        campaignDate: campaign?.campaignDate ?? todayInBusinessTimezone(),
        description: campaign?.description ?? "",
        postUrl: campaign?.postUrl ?? "",
        agreedAmount: campaign?.agreedAmount ?? "",
        dueDate: campaign?.dueDate ?? "",
        remarks: campaign?.remarks ?? "",
      });
    }
  }, [open, campaign, defaults?.agencyId, defaults?.pageId, form]);

  const close = (next: boolean) => {
    if (!next) setBanner(null);
    onOpenChange(next);
  };

  const save = useAppMutation(
    (values: CampaignInput) => (campaign ? api.patch<CampaignRow>(`/api/campaigns/${campaign.id}`, values) : api.post<CampaignRow>("/api/campaigns", values)),
    {
      invalidate: [["campaigns"], ["agencies"], ["pages"], ["summary"]],
      success: (row) => `${row.code} saved`,
      onSuccess: (row) => {
        close(false);
        onSaved?.(row);
      },
      onError: (err) => {
        setBanner(applyApiError(err, form.setError, FIELDS));
        return true;
      },
    },
  );

  const { errors, isDirty } = form.formState;
  const agencyLocked = !!campaign && Number(campaign.allocatedAmount) > 0;

  return (
    <FormSheet open={open} onOpenChange={close} title={campaign ? `Edit ${campaign.code}` : "New campaign"} dirty={isDirty}
      footer={
        <FormActions>
          <SubmitButton form="campaign-form" pending={save.isPending}>{campaign ? "Save changes" : "Save campaign"}</SubmitButton>
          <Button type="button" variant="outline" size="lg" className="h-11 sm:w-auto" onClick={() => close(false)}>Cancel</Button>
        </FormActions>
      }
    >
      <form id="campaign-form" noValidate className="space-y-4" onSubmit={form.handleSubmit((v) => save.mutate(v))}>
        <Field label="Agency" htmlFor="campaign-agency" required error={errors.agencyId?.message && "Select an agency"} hint={agencyLocked ? "Locked: payments are allocated to this campaign." : undefined}>
          <Controller control={form.control} name="agencyId" render={({ field }) => (
            <EntityCombobox id="campaign-agency" kind="agencies" value={field.value || undefined} onChange={(id) => field.onChange(id)} invalid={!!errors.agencyId} disabled={agencyLocked} includeId={campaign?.agencyId} />
          )} />
        </Field>
        <Field label="Social media page" htmlFor="campaign-page" required error={errors.pageId?.message && "Select a page"}>
          <Controller control={form.control} name="pageId" render={({ field }) => (
            <EntityCombobox id="campaign-page" kind="pages" value={field.value || undefined} onChange={(id) => field.onChange(id)} invalid={!!errors.pageId} includeId={campaign?.pageId} />
          )} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Campaign date" htmlFor="campaign-date" required error={errors.campaignDate?.message}>
            <Input id="campaign-date" type="date" className="h-11" aria-invalid={!!errors.campaignDate} {...form.register("campaignDate")} />
          </Field>
          <Field label="Agreed amount" htmlFor="campaign-amount" required error={errors.agreedAmount?.message}>
            <Controller control={form.control} name="agreedAmount" render={({ field }) => (
              <MoneyInput id="campaign-amount" value={field.value} onChange={field.onChange} invalid={!!errors.agreedAmount} />
            )} />
          </Field>
        </div>
        <MoreDetails storageKey="form.campaign.more">
          <Field label="Campaign name" htmlFor="campaign-name" error={errors.name?.message}>
            <Input id="campaign-name" className="h-11" {...form.register("name")} />
          </Field>
          <Field label="Due date" htmlFor="campaign-due" error={errors.dueDate?.message} hint="Leave empty if there is no agreed due date; the campaign is then never marked overdue.">
            <Input id="campaign-due" type="date" className="h-11" aria-invalid={!!errors.dueDate} {...form.register("dueDate")} />
          </Field>
          <Field label="Post URL" htmlFor="campaign-url" error={errors.postUrl?.message}>
            <Input id="campaign-url" type="url" inputMode="url" className="h-11" aria-invalid={!!errors.postUrl} {...form.register("postUrl")} />
          </Field>
          <Field label="Description" htmlFor="campaign-desc" error={errors.description?.message}>
            <Textarea id="campaign-desc" rows={3} {...form.register("description")} />
          </Field>
          <Field label="Remarks" htmlFor="campaign-remarks" error={errors.remarks?.message}>
            <Textarea id="campaign-remarks" rows={2} {...form.register("remarks")} />
          </Field>
        </MoreDetails>
        {banner && <p role="alert" className="rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">{banner}</p>}
        <button type="submit" className="hidden" aria-hidden tabIndex={-1} />
      </form>
    </FormSheet>
  );
}
