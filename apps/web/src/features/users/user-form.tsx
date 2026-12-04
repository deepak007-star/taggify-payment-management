"use client";

import { useEffect, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import type { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { createUserSchema, PERMISSION_PRESETS, type CreateUserInput, type UserDetail } from "@taggify/shared";
import { Field, FormActions, FormSheet, SubmitButton } from "@/components/app/form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api } from "@/lib/api";
import { applyApiError } from "@/lib/form-errors";
import { useAppMutation } from "@/lib/queries";

const FIELDS = ["name", "email", "password", "role", "permissions"] as const;

/** Add a user in three steps: name/login, role, preset (DESIGN.md §5). Fine-tuning lives on the user's screen. */
export function UserFormSheet({ open, onOpenChange, onSaved }: { open: boolean; onOpenChange: (o: boolean) => void; onSaved?: (u: UserDetail) => void }) {
  const [banner, setBanner] = useState<string | null>(null);
  const [preset, setPreset] = useState(PERMISSION_PRESETS[0]!.key);
  const form = useForm<z.input<typeof createUserSchema>, unknown, CreateUserInput>({
    resolver: zodResolver(createUserSchema),
    defaultValues: { name: "", email: "", password: "", role: "admin", permissions: [] },
  });

  useEffect(() => {
    if (open) {
      form.reset({ name: "", email: "", password: "", role: "admin", permissions: [] });
    }
  }, [open, form]);

  const close = (next: boolean) => {
    if (!next) {
      setPreset(PERMISSION_PRESETS[0]!.key);
      setBanner(null);
    }
    onOpenChange(next);
  };

  const save = useAppMutation((values: CreateUserInput) => api.post<UserDetail>("/api/users", values), {
    invalidate: [["users"]],
    success: (u) => `${u.name} added`,
    onSuccess: (u) => { close(false); onSaved?.(u); },
    onError: (err) => { setBanner(applyApiError(err, form.setError, FIELDS)); return true; },
  });

  const { errors, isDirty } = form.formState;
  const role = useWatch({ control: form.control, name: "role" });

  return (
    <FormSheet open={open} onOpenChange={close} title="New user" dirty={isDirty}
      footer={
        <FormActions>
          <SubmitButton form="user-form" pending={save.isPending}>Save user</SubmitButton>
          <Button type="button" variant="outline" size="lg" className="h-11 sm:w-auto" onClick={() => close(false)}>Cancel</Button>
        </FormActions>
      }
    >
      <form id="user-form" noValidate className="space-y-4" onSubmit={form.handleSubmit((v) => {
        const permissions = v.role === "admin" ? [...(PERMISSION_PRESETS.find((p) => p.key === preset)?.permissions ?? [])] : [];
        save.mutate({ ...v, permissions });
      })}>
        <Field label="Name" htmlFor="user-name" required error={errors.name?.message}>
          <Input id="user-name" autoFocus className="h-11" aria-invalid={!!errors.name} {...form.register("name")} />
        </Field>
        <Field label="Email (login)" htmlFor="user-email" required error={errors.email?.message}>
          <Input id="user-email" type="email" inputMode="email" autoComplete="off" className="h-11" aria-invalid={!!errors.email} {...form.register("email")} />
        </Field>
        <Field label="Temporary password" htmlFor="user-password" required error={errors.password?.message} hint="At least 10 characters. Share it with the user; they can change it after signing in.">
          <Input id="user-password" type="text" autoComplete="new-password" className="h-11 font-mono" aria-invalid={!!errors.password} {...form.register("password")} />
        </Field>
        <Field label="Role" htmlFor="user-role" required error={errors.role?.message}>
          <Select value={role} onValueChange={(v) => form.setValue("role", v as CreateUserInput["role"], { shouldDirty: true })}>
            <SelectTrigger id="user-role" className="h-11 w-full"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="admin">Admin — business operations</SelectItem>
              <SelectItem value="super_admin">Super Admin — users and access</SelectItem>
            </SelectContent>
          </Select>
        </Field>
        {role === "admin" && (
          <Field label="Permission preset" htmlFor="user-preset" hint={PERMISSION_PRESETS.find((p) => p.key === preset)?.description}>
            <Select value={preset} onValueChange={setPreset}>
              <SelectTrigger id="user-preset" className="h-11 w-full"><SelectValue /></SelectTrigger>
              <SelectContent>{PERMISSION_PRESETS.map((p) => <SelectItem key={p.key} value={p.key}>{p.label}</SelectItem>)}</SelectContent>
            </Select>
          </Field>
        )}
        {banner && <p role="alert" className="rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">{banner}</p>}
        <button type="submit" className="hidden" aria-hidden tabIndex={-1} />
      </form>
    </FormSheet>
  );
}
