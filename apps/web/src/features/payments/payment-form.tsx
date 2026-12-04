"use client";

import { useEffect, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { PAYMENT_MODE_LABELS, PAYMENT_MODES, paymentInputSchema, todayInBusinessTimezone, type PaymentDetail, type PaymentInput, type PaymentRow } from "@taggify/shared";
import { EntityCombobox } from "@/components/app/entity-combobox";
import { Field, FormActions, FormSheet, MoneyInput, MoreDetails } from "@/components/app/form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { api, isApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { applyApiError } from "@/lib/form-errors";
import { useAppMutation } from "@/lib/queries";

const FIELDS = ["agencyId", "paymentDate", "amountReceived", "paymentMode", "bankAccount", "utr", "remarks", "utrOverrideReason"] as const;

/**
 * Step 2 of "Record a payment" (DESIGN.md §5). Two ways out: save unallocated, or save and go
 * straight to the allocation panel on the payment's detail screen (step 3).
 */
export function PaymentFormSheet({
  open,
  onOpenChange,
  payment,
  defaults,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  payment?: PaymentRow;
  defaults?: { agencyId?: string };
  onSaved?: (row: PaymentDetail, allocateNext: boolean) => void;
}) {
  const { can } = useAuth();
  const [banner, setBanner] = useState<string | null>(null);
  const [duplicate, setDuplicate] = useState<{ code: string } | null>(null);
  const [intent, setIntent] = useState<"save" | "allocate">("save");
  const form = useForm<PaymentInput>({
    resolver: zodResolver(paymentInputSchema),
    defaultValues: { agencyId: "", paymentDate: todayInBusinessTimezone(), amountReceived: "", bankAccount: "", utr: "", remarks: "", utrOverrideReason: "" },
  });

  useEffect(() => {
    if (open) {
      form.reset({
        agencyId: payment?.agencyId ?? defaults?.agencyId ?? "",
        paymentDate: payment?.paymentDate ?? todayInBusinessTimezone(),
        amountReceived: payment?.amountReceived ?? "",
        paymentMode: payment?.paymentMode ?? undefined,
        bankAccount: payment?.bankAccount ?? "",
        utr: payment?.utr ?? "",
        remarks: payment?.remarks ?? "",
        utrOverrideReason: "",
      });
    }
  }, [open, payment, defaults?.agencyId, form]);

  const close = (next: boolean) => {
    if (!next) {
      setBanner(null);
      setDuplicate(null);
    }
    onOpenChange(next);
  };

  const save = useAppMutation(
    (values: PaymentInput) => {
      if (payment) {
        const rest: Partial<PaymentInput> = { ...values };
        delete rest.agencyId;
        delete rest.allocations;
        return api.patch<PaymentDetail>(`/api/payments/${payment.id}`, rest);
      }
      return api.post<PaymentDetail>("/api/payments", values);
    },
    {
      invalidate: [["payments"], ["agencies"], ["summary"]],
      success: (row) => `${row.code} saved`,
      onSuccess: (row) => {
        close(false);
        onSaved?.(row, intent === "allocate");
      },
      onError: (err) => {
        if (isApiError(err) && err.code === "duplicate_utr") {
          const existing = err.details?.existing as { code: string } | undefined;
          setDuplicate(existing ?? { code: "another payment" });
          form.setError("utr", { type: "server", message: err.message });
          return true;
        }
        setBanner(applyApiError(err, form.setError, FIELDS));
        return true;
      },
    },
  );

  const { errors, isDirty } = form.formState;
  const mode = useWatch({ control: form.control, name: "paymentMode" });
  const submit = (next: "save" | "allocate") => {
    setIntent(next);
    void form.handleSubmit((v) => save.mutate(v))();
  };

  return (
    <FormSheet open={open} onOpenChange={close} title={payment ? `Edit ${payment.code}` : "New payment"} dirty={isDirty}
      footer={
        <FormActions>
          {!payment && can("allocation.create") && (
            <Button type="button" size="lg" className="h-11 w-full sm:w-auto" disabled={save.isPending} onClick={() => submit("allocate")}>
              {save.isPending && intent === "allocate" ? "Saving…" : "Save and allocate"}
            </Button>
          )}
          <Button type="button" size="lg" variant={!payment && can("allocation.create") ? "outline" : "default"} className="h-11 w-full sm:w-auto" disabled={save.isPending} onClick={() => submit("save")}>
            {save.isPending && intent === "save" ? "Saving…" : payment ? "Save changes" : "Save unallocated"}
          </Button>
          <Button type="button" variant="ghost" size="lg" className="h-11 sm:w-auto" onClick={() => close(false)}>Cancel</Button>
        </FormActions>
      }
    >
      <form id="payment-form" noValidate className="space-y-4" onSubmit={(e) => { e.preventDefault(); submit("save"); }}>
        <Field label="Agency" htmlFor="payment-agency" required error={errors.agencyId?.message && "Select an agency"} hint={payment ? "The agency cannot change after a payment is recorded." : undefined}>
          <Controller control={form.control} name="agencyId" render={({ field }) => (
            <EntityCombobox id="payment-agency" kind="agencies" value={field.value || undefined} onChange={(id) => field.onChange(id)} invalid={!!errors.agencyId} disabled={!!payment} includeId={payment?.agencyId} />
          )} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Payment date" htmlFor="payment-date" required error={errors.paymentDate?.message}>
            <Input id="payment-date" type="date" className="h-11" aria-invalid={!!errors.paymentDate} {...form.register("paymentDate")} />
          </Field>
          <Field label="Amount received" htmlFor="payment-amount" required error={errors.amountReceived?.message}>
            <Controller control={form.control} name="amountReceived" render={({ field }) => (
              <MoneyInput id="payment-amount" value={field.value} onChange={field.onChange} invalid={!!errors.amountReceived} />
            )} />
          </Field>
        </div>
        <Field label="UTR / transaction ID" htmlFor="payment-utr" error={errors.utr?.message}>
          <Input id="payment-utr" className="h-11 font-mono" autoCapitalize="characters" aria-invalid={!!errors.utr} {...form.register("utr")} />
        </Field>
        {duplicate && (
          <Field label="Reason to save anyway" htmlFor="payment-override" required error={errors.utrOverrideReason?.message} hint={`This UTR is already on ${duplicate.code}. The reason is recorded in the audit log.`}>
            <Input id="payment-override" className="h-11" autoFocus {...form.register("utrOverrideReason")} />
          </Field>
        )}
        <MoreDetails storageKey="form.payment.more">
          <Field label="Payment mode" htmlFor="payment-mode" error={errors.paymentMode?.message}>
            <Select value={mode ?? ""} onValueChange={(v) => form.setValue("paymentMode", v as PaymentInput["paymentMode"], { shouldDirty: true })}>
              <SelectTrigger id="payment-mode" className="h-11 w-full"><SelectValue placeholder="Select mode" /></SelectTrigger>
              <SelectContent>{PAYMENT_MODES.map((m) => <SelectItem key={m} value={m}>{PAYMENT_MODE_LABELS[m]}</SelectItem>)}</SelectContent>
            </Select>
          </Field>
          <Field label="Bank / account" htmlFor="payment-bank" error={errors.bankAccount?.message}>
            <Input id="payment-bank" className="h-11" {...form.register("bankAccount")} />
          </Field>
          <Field label="Remarks" htmlFor="payment-remarks" error={errors.remarks?.message}>
            <Textarea id="payment-remarks" rows={2} {...form.register("remarks")} />
          </Field>
        </MoreDetails>
        {banner && <p role="alert" className="rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">{banner}</p>}
        <button type="submit" className="hidden" aria-hidden tabIndex={-1} />
      </form>
    </FormSheet>
  );
}
