"use client";

import { useEffect, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { pageInputSchema, PLATFORM_LABELS, PLATFORMS, type PageInput, type PageRow } from "@taggify/shared";
import { EntityCombobox } from "@/components/app/entity-combobox";
import { Field, FormActions, FormSheet, MoreDetails, SubmitButton } from "@/components/app/form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import { applyApiError } from "@/lib/form-errors";
import { useAppMutation } from "@/lib/queries";

const FIELDS = ["agencyId", "name", "platform", "handle", "notes"] as const;

export function PageFormSheet({
  open,
  onOpenChange,
  page,
  defaults,
  lockAgency,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  page?: PageRow;
  /** Prefill when opened from an agency screen. */
  defaults?: { agencyId?: string };
  /** The page already has campaigns, so it cannot move to another agency. */
  lockAgency?: boolean;
  onSaved?: (row: PageRow) => void;
}) {
  const [banner, setBanner] = useState<string | null>(null);
  const form = useForm<PageInput>({ resolver: zodResolver(pageInputSchema), defaultValues: { agencyId: "", name: "", handle: "", notes: "" } });

  useEffect(() => {
    if (open) {
      form.reset({ agencyId: page?.agencyId ?? defaults?.agencyId ?? "", name: page?.name ?? "", platform: page?.platform ?? undefined, handle: page?.handle ?? "", notes: page?.notes ?? "" });
    }
  }, [open, page, defaults?.agencyId, form]);

  const close = (next: boolean) => {
    if (!next) setBanner(null);
    onOpenChange(next);
  };

  const save = useAppMutation((values: PageInput) => (page ? api.patch<PageRow>(`/api/pages/${page.id}`, values) : api.post<PageRow>("/api/pages", values)), {
    invalidate: [["pages"]],
    success: (row) => `${row.code} saved`,
    onSuccess: (row) => {
      close(false);
      onSaved?.(row);
    },
    onError: (err) => {
      setBanner(applyApiError(err, form.setError, FIELDS));
      return true;
    },
  });

  const { errors, isDirty } = form.formState;
  const platform = useWatch({ control: form.control, name: "platform" });

  return (
    <FormSheet open={open} onOpenChange={close} title={page ? `Edit ${page.code}` : "New page"} dirty={isDirty}
      footer={
        <FormActions>
          <SubmitButton form="page-form" pending={save.isPending}>{page ? "Save changes" : "Save page"}</SubmitButton>
          <Button type="button" variant="outline" size="lg" className="w-full sm:w-auto" onClick={() => close(false)}>Cancel</Button>
        </FormActions>
      }
    >
      <form id="page-form" noValidate className="space-y-4" onSubmit={form.handleSubmit((v) => save.mutate(v))}>
        <Field
          label="Agency"
          htmlFor="page-agency"
          required
          error={errors.agencyId?.type === "server" ? errors.agencyId.message : errors.agencyId?.message && "Select the agency this page belongs to"}
          hint={lockAgency ? "Locked: this page already has campaigns." : "A page belongs to one agency."}
        >
          <Controller control={form.control} name="agencyId" render={({ field }) => (
            <EntityCombobox id="page-agency" kind="agencies" value={field.value || undefined} onChange={(id) => field.onChange(id)} invalid={!!errors.agencyId} disabled={lockAgency} includeId={page?.agencyId ?? undefined} />
          )} />
        </Field>
        <Field label="Page name" htmlFor="page-name" required error={errors.name?.message}>
          <Input id="page-name" aria-invalid={!!errors.name} {...form.register("name")} />
        </Field>
        <Field label="Platform" htmlFor="page-platform" error={errors.platform?.message}>
          <Select value={platform ?? ""} onValueChange={(v) => form.setValue("platform", v as PageInput["platform"], { shouldDirty: true })}>
            <SelectTrigger id="page-platform" className="w-full"><SelectValue placeholder="Select platform" /></SelectTrigger>
            <SelectContent>
              {PLATFORMS.map((p) => <SelectItem key={p} value={p}>{PLATFORM_LABELS[p]}</SelectItem>)}
            </SelectContent>
          </Select>
        </Field>
        <MoreDetails storageKey="form.page.more">
          <Field label="Page URL / handle" htmlFor="page-handle" error={errors.handle?.message}>
            <Input id="page-handle" inputMode="url" {...form.register("handle")} />
          </Field>
          <Field label="Description / notes" htmlFor="page-notes" error={errors.notes?.message}>
            <Textarea id="page-notes" rows={3} {...form.register("notes")} />
          </Field>
        </MoreDetails>
        {banner && <p role="alert" className="rounded-md border border-destructive/30 bg-destructive-subtle px-3 py-2.5 text-small text-destructive">{banner}</p>}
        <button type="submit" className="hidden" aria-hidden tabIndex={-1} />
      </form>
    </FormSheet>
  );
}
