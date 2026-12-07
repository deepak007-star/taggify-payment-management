"use client";

import { useState } from "react";
import type { PageRow } from "@taggify/shared";
import { FormActions, FormSheet, SubmitButton } from "@/components/app/form";
import { Button } from "@/components/ui/button";
import { api, isApiError } from "@/lib/api";
import { useAppMutation } from "@/lib/queries";
import { emptyPageDraft, hasPageDrafts, PageRowsEditor, readPageDrafts, type PageDraft } from "./page-rows-editor";

/** Add several pages to one existing agency in a single save. */
export function AddPagesSheet({
  open,
  onOpenChange,
  agency,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  agency: { id: string; name: string };
}) {
  const [drafts, setDrafts] = useState<PageDraft[]>(() => [emptyPageDraft()]);
  const [errors, setErrors] = useState<Record<number, string>>({});
  const [banner, setBanner] = useState<string | null>(null);

  // State is cleared on the way out, so the sheet always opens empty.
  const close = (next: boolean) => {
    if (!next) {
      setDrafts([emptyPageDraft()]);
      setErrors({});
      setBanner(null);
    }
    onOpenChange(next);
  };

  const save = useAppMutation(
    (pages: ReturnType<typeof readPageDrafts>["items"]) => api.post<PageRow[]>("/api/pages/batch", { agencyId: agency.id, pages }),
    {
      invalidate: [["pages"], ["agencies"]],
      success: (rows) => (rows.length === 1 ? `${rows[0]!.code} saved` : `${rows.length} pages added`),
      onSuccess: () => close(false),
      onError: (err) => {
        setBanner(isApiError(err) ? err.message : "Something went wrong. Please try again.");
        return true;
      },
    },
  );

  return (
    <FormSheet
      open={open}
      onOpenChange={close}
      title="Add pages"
      description={`New pages for ${agency.name}. Add as many as you need, then save once.`}
      dirty={hasPageDrafts(drafts)}
      footer={
        <FormActions>
          <SubmitButton form="add-pages-form" pending={save.isPending}>Save pages</SubmitButton>
          <Button type="button" variant="outline" size="lg" className="w-full sm:w-auto" onClick={() => close(false)}>Cancel</Button>
        </FormActions>
      }
    >
      <form
        id="add-pages-form"
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          setBanner(null);
          const read = readPageDrafts(drafts);
          setErrors(read.errors);
          if (Object.keys(read.errors).length) return;
          if (!read.items.length) {
            setBanner("Enter at least one page name.");
            return;
          }
          save.mutate(read.items);
        }}
      >
        <PageRowsEditor idPrefix="add-pages" value={drafts} onChange={setDrafts} errors={errors} autoFocus />
        <p className="text-small text-muted-foreground">Tip: paste a list with one page name per line to fill several rows at once.</p>
        {banner && <p role="alert" className="rounded-md border border-destructive/30 bg-destructive-subtle px-3 py-2.5 text-small text-destructive">{banner}</p>}
      </form>
    </FormSheet>
  );
}
