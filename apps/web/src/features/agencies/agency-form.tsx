"use client";

import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { agencyInputSchema, type AgencyInput, type AgencyRow } from "@taggify/shared";
import { Field, FormActions, FormSheet, MoreDetails, SubmitButton } from "@/components/app/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { emptyPageDraft, hasPageDrafts, PageRowsEditor, readPageDrafts, type PageDraft } from "@/features/pages/page-rows-editor";
import { api, isApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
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
  const { can } = useAuth();
  // Pages can be added together with a new agency; an existing one uses "Add pages" on its screen.
  const withPages = !agency && can("page.create");
  const [pageDrafts, setPageDrafts] = useState<PageDraft[]>(() => [emptyPageDraft()]);
  const [pageErrors, setPageErrors] = useState<Record<number, string>>({});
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
      setPageDrafts([emptyPageDraft()]);
      setPageErrors({});
    }
    onOpenChange(next);
  };

  const save = useAppMutation(
    (values: AgencyInput) => (agency ? api.patch<AgencyRow>(`/api/agencies/${agency.id}`, values) : api.post<AgencyRow>("/api/agencies", values)),
    {
      invalidate: [["agencies"], ["pages"]],
      success: (row) => {
        const n = withPages ? readPageDrafts(pageDrafts).items.length : 0;
        return n ? `${row.code} saved with ${n} ${n === 1 ? "page" : "pages"}` : `${row.code} saved`;
      },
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

  const { errors } = form.formState;
  const isDirty = form.formState.isDirty || (withPages && hasPageDrafts(pageDrafts));

  return (
    <FormSheet open={open} onOpenChange={close} title={agency ? `Edit ${agency.code}` : "New agency"} dirty={isDirty}
      footer={
        <FormActions>
          <SubmitButton form="agency-form" pending={save.isPending}>{duplicate ? "Save anyway" : agency ? "Save changes" : "Save agency"}</SubmitButton>
          <Button type="button" variant="outline" size="lg" className="w-full sm:w-auto" onClick={() => close(false)}>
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
          const pages = withPages ? readPageDrafts(pageDrafts) : { items: [], errors: {} };
          setPageErrors(pages.errors);
          if (Object.keys(pages.errors).length) return;
          save.mutate({ ...values, confirmDuplicate: !!duplicate, pages: pages.items.length ? pages.items : undefined });
        })}
      >
        <Field label="Agency name" htmlFor="agency-name" required error={errors.name?.message}>
          <Input id="agency-name" autoFocus aria-invalid={!!errors.name} {...form.register("name")} />
        </Field>
        {duplicate && (
          <p role="alert" className="rounded-md border border-warning/30 bg-warning-subtle px-3 py-2.5 text-small">
            A similar agency already exists: <strong>{duplicate.name}</strong> {duplicate.code && <span className="font-mono text-xs">{duplicate.code}</span>}. Save anyway only if this is a different agency.
          </p>
        )}
        {withPages && (
          <fieldset className="space-y-1.5">
            <legend className="text-[13px] font-medium">Pages</legend>
            <PageRowsEditor idPrefix="agency-pages" value={pageDrafts} onChange={setPageDrafts} errors={pageErrors} />
            <p className="text-small text-muted-foreground">Optional. Add this agency&apos;s pages now, or later from the agency screen.</p>
          </fieldset>
        )}
        <MoreDetails storageKey="form.agency.more">
          <Field label="Contact person" htmlFor="agency-contact" error={errors.contactPerson?.message}>
            <Input id="agency-contact" {...form.register("contactPerson")} />
          </Field>
          <Field label="Email" htmlFor="agency-email" error={errors.email?.message}>
            <Input id="agency-email" type="email" inputMode="email" aria-invalid={!!errors.email} {...form.register("email")} />
          </Field>
          <Field label="Phone" htmlFor="agency-phone" error={errors.phone?.message}>
            <Input id="agency-phone" type="tel" inputMode="tel" {...form.register("phone")} />
          </Field>
          <Field label="Address / notes" htmlFor="agency-notes" error={errors.notes?.message}>
            <Textarea id="agency-notes" rows={3} {...form.register("notes")} />
          </Field>
        </MoreDetails>
        {banner && (
          <p role="alert" className="rounded-md border border-destructive/30 bg-destructive-subtle px-3 py-2.5 text-small text-destructive">
            {banner}
          </p>
        )}
        {/* Enter submits from any field; the visible button is in the footer. */}
        <button type="submit" className="hidden" aria-hidden tabIndex={-1} />
      </form>
    </FormSheet>
  );
}
