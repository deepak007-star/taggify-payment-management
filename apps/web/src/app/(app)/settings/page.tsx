"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { changePasswordSchema, type ChangePasswordInput } from "@taggify/shared";
import { Field } from "@/components/app/form";
import { PageHeader, Section } from "@/components/app/page-header";
import { ThemeToggle } from "@/components/shell/theme-toggle";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api, errorMessage } from "@/lib/api";
import { useAuth } from "@/lib/auth";

/** Business Settings (PRD 3): what a signed-in user can change about their own account. */
export default function SettingsPage() {
  const { me } = useAuth();
  const [pending, setPending] = useState(false);
  const form = useForm<ChangePasswordInput>({ resolver: zodResolver(changePasswordSchema), defaultValues: { currentPassword: "", newPassword: "" } });
  const { errors } = form.formState;

  const submit = form.handleSubmit(async (values) => {
    setPending(true);
    try {
      await api.post("/api/auth/change-password", values);
      toast.success("Password changed. Other devices have been signed out.");
      form.reset();
    } catch (err) {
      form.setError("currentPassword", { type: "server", message: errorMessage(err) });
    } finally {
      setPending(false);
    }
  });

  return (
    <>
      <PageHeader title="Business Settings" eyebrow={me.user.email} />
      <Section title="Appearance" className="mt-0">
        <ThemeToggle />
      </Section>
      <Section title="Change password">
        <form onSubmit={submit} noValidate className="max-w-sm space-y-4">
          <Field label="Current password" htmlFor="cur-pw" required error={errors.currentPassword?.message}>
            <Input id="cur-pw" type="password" autoComplete="current-password" className="h-11" aria-invalid={!!errors.currentPassword} {...form.register("currentPassword")} />
          </Field>
          <Field label="New password" htmlFor="new-pw" required error={errors.newPassword?.message} hint="At least 10 characters.">
            <Input id="new-pw" type="password" autoComplete="new-password" className="h-11" aria-invalid={!!errors.newPassword} {...form.register("newPassword")} />
          </Field>
          <Button type="submit" size="lg" className="h-11" disabled={pending}>{pending ? "Saving…" : "Change password"}</Button>
        </form>
      </Section>
      <Section title="Formats">
        <dl className="grid grid-cols-1 gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
          <div className="flex justify-between border-b border-border py-2"><dt className="text-muted-foreground">Currency</dt><dd className="font-mono">INR (₹), two decimals</dd></div>
          <div className="flex justify-between border-b border-border py-2"><dt className="text-muted-foreground">Dates</dt><dd className="font-mono">DD-MM-YYYY</dd></div>
          <div className="flex justify-between border-b border-border py-2"><dt className="text-muted-foreground">Timezone</dt><dd className="font-mono">Asia/Kolkata</dd></div>
          <div className="flex justify-between border-b border-border py-2"><dt className="text-muted-foreground">Financial year</dt><dd className="font-mono">1 April – 31 March</dd></div>
        </dl>
      </Section>
    </>
  );
}
