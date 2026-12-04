"use client";

import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { agencyInputSchema, type AgencyInput, type AgencyRow } from "@taggify/shared";
import { Field, FormActions, FormSheet, MoreDetails, SubmitButton } from "@/components/app/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { api, isApiError } from "@/lib/api";
import { applyApiError } from "@/lib/form-errors";
import { useAppMutation } from "@/lib/queries";

const FIELDS = ["name", "contactPerson", "email", "phone", "notes"] as const;

export function AgencyFormSheet({
  open,
  onOpenChange,
  agency,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  agency?: AgencyRow;
  onSaved?: (row: AgencyRow) => void;
}) {
  const [banner, setBanner] = useState<string | null>(null);
  const [duplicate, setDuplicate] = useState<{ name: string; code: string } | null>(null);
  const form = useForm<AgencyInput>({
    resolver: zodResolver(agencyInputSchema),
    defaultValues: { name: "", contactPerson: "", email: "", phone: "", notes: "" },
  });

  useEffect(() => {
    if (open) {
      form.reset({
        name: agency?.name ?? "",
        contactPerson: agency?.contactPerson ?? "",
        email: agency?.email ?? "",
        phone: agency?.phone ?? "",
        notes: agency?.notes ?? "",
      });
    }
  }, [open, agency, form]);

  const close = (next: boolean) => {
    if (!next) {
      setBanner(null);
      setDuplicate(null);
    }
    onOpenChange(next);
  };

  const save = useAppMutation(
    (values: AgencyInput) => (agency ? api.patch<AgencyRow>(`/api/agencies/${agency.id}`, values) : api.post<AgencyRow>("/api/agencies", values)),
    {
      invalidate: [["agencies"]],
      success: (row) => `${row.code} saved`,
      onSuccess: (row) => {
        close(false);
        onSaved?.(row);
      },
      onError: (err) => {
        if (isApiError(err) && err.code === "duplicate_agency") {
          const existing = err.details?.existing as { name: string; code: string } | undefined;
          setDuplicate(existing ?? { name: "another agency", code: "" });
          return true;
        }
        setBanner(applyApiError(err, form.setError, FIELDS));
        return true;
      },
    },
  );

  const { errors, isDirty } = form.formState;

  return (
    <FormSheet open={open} onOpenChange={close} title={agency ? `Edit ${agency.code}` : "New agency"} dirty={isDirty}
      footer={
        <FormActions>
          <SubmitButton form="agency-form" pending={save.isPending}>{duplicate ? "Save anyway" : agency ? "Save changes" : "Save agency"}</SubmitButton>
          <Button type="button" variant="outline" size="lg" className="h-11 sm:w-auto" onClick={() => close(false)}>
            Cancel
          </Button>
        </FormActions>
      }
    >
      <form
        id="agency-form"
        noValidate
        className="space-y-4"
        onSubmit={form.handleSubmit((values) => {
          setBanner(null);
          save.mutate({ ...values, confirmDuplicate: !!duplicate });
        })}
      >
        <Field label="Agency name" htmlFor="agency-name" required error={errors.name?.message}>
          <Input id="agency-name" autoFocus className="h-11" aria-invalid={!!errors.name} {...form.register("name")} />
        </Field>
        {duplicate && (
          <p role="alert" className="rounded-2xl border border-warning/40 bg-warning/10 px-4 py-3 text-sm">
            A similar agency already exists: <strong>{duplicate.name}</strong> {duplicate.code && <span className="font-mono text-xs">{duplicate.code}</span>}. Save anyway only if this is a different agency.
          </p>
        )}
        <MoreDetails storageKey="form.agency.more">
          <Field label="Contact person" htmlFor="agency-contact" error={errors.contactPerson?.message}>
            <Input id="agency-contact" className="h-11" {...form.register("contactPerson")} />
          </Field>
          <Field label="Email" htmlFor="agency-email" error={errors.email?.message}>
            <Input id="agency-email" type="email" inputMode="email" className="h-11" aria-invalid={!!errors.email} {...form.register("email")} />
          </Field>
          <Field label="Phone" htmlFor="agency-phone" error={errors.phone?.message}>
            <Input id="agency-phone" type="tel" inputMode="tel" className="h-11" {...form.register("phone")} />
          </Field>
          <Field label="Address / notes" htmlFor="agency-notes" error={errors.notes?.message}>
            <Textarea id="agency-notes" rows={3} {...form.register("notes")} />
          </Field>
        </MoreDetails>
        {banner && (
          <p role="alert" className="rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
            {banner}
          </p>
        )}
        {/* Enter submits from any field; the visible button is in the footer. */}
        <button type="submit" className="hidden" aria-hidden tabIndex={-1} />
      </form>
    </FormSheet>
  );
}
