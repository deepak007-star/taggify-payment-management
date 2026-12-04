"use client";

import { useEffect, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { pageInputSchema, PLATFORM_LABELS, PLATFORMS, type PageInput, type PageRow } from "@taggify/shared";
import { Field, FormActions, FormSheet, MoreDetails, SubmitButton } from "@/components/app/form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import { applyApiError } from "@/lib/form-errors";
import { useAppMutation } from "@/lib/queries";

const FIELDS = ["name", "platform", "handle", "notes"] as const;

export function PageFormSheet({ open, onOpenChange, page, onSaved }: { open: boolean; onOpenChange: (o: boolean) => void; page?: PageRow; onSaved?: (row: PageRow) => void }) {
  const [banner, setBanner] = useState<string | null>(null);
  const form = useForm<PageInput>({ resolver: zodResolver(pageInputSchema), defaultValues: { name: "", handle: "", notes: "" } });

  useEffect(() => {
    if (open) {
      form.reset({ name: page?.name ?? "", platform: page?.platform ?? undefined, handle: page?.handle ?? "", notes: page?.notes ?? "" });
    }
  }, [open, page, form]);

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
          <Button type="button" variant="outline" size="lg" className="h-11 sm:w-auto" onClick={() => close(false)}>Cancel</Button>
        </FormActions>
      }
    >
      <form id="page-form" noValidate className="space-y-4" onSubmit={form.handleSubmit((v) => save.mutate(v))}>
        <Field label="Page name" htmlFor="page-name" required error={errors.name?.message}>
          <Input id="page-name" autoFocus className="h-11" aria-invalid={!!errors.name} {...form.register("name")} />
        </Field>
        <Field label="Platform" htmlFor="page-platform" error={errors.platform?.message}>
          <Select value={platform ?? ""} onValueChange={(v) => form.setValue("platform", v as PageInput["platform"], { shouldDirty: true })}>
            <SelectTrigger id="page-platform" className="h-11 w-full"><SelectValue placeholder="Select platform" /></SelectTrigger>
            <SelectContent>
              {PLATFORMS.map((p) => <SelectItem key={p} value={p}>{PLATFORM_LABELS[p]}</SelectItem>)}
            </SelectContent>
          </Select>
        </Field>
        <MoreDetails storageKey="form.page.more">
          <Field label="Page URL / handle" htmlFor="page-handle" error={errors.handle?.message}>
            <Input id="page-handle" inputMode="url" className="h-11" {...form.register("handle")} />
          </Field>
          <Field label="Description / notes" htmlFor="page-notes" error={errors.notes?.message}>
            <Textarea id="page-notes" rows={3} {...form.register("notes")} />
          </Field>
        </MoreDetails>
        {banner && <p role="alert" className="rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">{banner}</p>}
        <button type="submit" className="hidden" aria-hidden tabIndex={-1} />
      </form>
    </FormSheet>
  );
}
