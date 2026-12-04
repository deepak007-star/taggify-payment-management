"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { MoreHorizontal } from "lucide-react";
import { formatDateTime, PERMISSION_AREAS, PERMISSION_PRESETS, type PermissionKey, type UserDetail, type UserStatus } from "@taggify/shared";
import { ConfirmReasonDialog } from "@/components/app/confirm-reason-dialog";
import { Facts, PageHeader, Section } from "@/components/app/page-header";
import { UserStatusBadge } from "@/components/app/status-badge";
import { DetailSkeleton, DeniedState, ErrorState } from "@/components/app/states";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAppMutation } from "@/lib/queries";
import { Field, FormActions, FormSheet, SubmitButton } from "@/components/app/form";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { updateUserSchema, type UpdateUserInput } from "@taggify/shared";
import { applyApiError } from "@/lib/form-errors";

export default function UserPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { isSuperAdmin, me } = useAuth();
  const router = useRouter();
  const [editOpen, setEditOpen] = useState(false);
  const [confirm, setConfirm] = useState<{ action: "suspended" | "deactivated" | "delete" } | null>(null);

  const user = useQuery({ queryKey: ["users", id], queryFn: () => api.get<UserDetail>(`/api/users/${id}`), enabled: isSuperAdmin });
  const setStatus = useAppMutation(({ status, reason }: { status: UserStatus; reason?: string }) => api.post<UserDetail>(`/api/users/${id}/status`, { status, reason }), {
    invalidate: [["users"]],
    success: (u) => `${u.name} is now ${u.status}`,
  });
  const remove = useAppMutation((reason: string) => api.delete(`/api/users/${id}`, { reason }), {
    invalidate: [["users"]],
    success: () => "User deleted. Their history is kept.",
    onSuccess: () => router.replace("/users"),
  });

  if (!isSuperAdmin) return <DeniedState />;
  if (user.isPending) return <DetailSkeleton />;
  if (user.isError) return <ErrorState error={user.error} onRetry={() => user.refetch()} />;
  const u = user.data;
  const isSelf = u.id === me.user.id;

  return (
    <>
      <PageHeader
        eyebrow={<Link href="/users" className="hover:underline">Users</Link>}
        title={<span className="flex items-center gap-2">{u.name} <UserStatusBadge status={u.status} /></span>}
        actions={
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button variant="outline" size="icon-lg" className="size-10" aria-label="More actions"><MoreHorizontal className="size-5" /></Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem className="h-10" onSelect={() => setEditOpen(true)}>Edit profile / password</DropdownMenuItem>
              {!isSelf && u.status !== "active" && <DropdownMenuItem className="h-10" onSelect={() => setStatus.mutate({ status: "active" })}>Activate</DropdownMenuItem>}
              {!isSelf && u.status === "active" && <DropdownMenuItem className="h-10" onSelect={() => setConfirm({ action: "suspended" })}>Suspend…</DropdownMenuItem>}
              {!isSelf && u.status !== "deactivated" && <DropdownMenuItem className="h-10" onSelect={() => setConfirm({ action: "deactivated" })}>Deactivate…</DropdownMenuItem>}
              {!isSelf && <DropdownMenuItem className="h-10 text-destructive" onSelect={() => setConfirm({ action: "delete" })}>Delete user…</DropdownMenuItem>}
            </DropdownMenuContent>
          </DropdownMenu>
        }
      />

      <Section title="Account" className="mt-0">
        <Facts items={[
          { label: "Email", value: u.email },
          { label: "Role", value: u.role === "super_admin" ? "Super Admin" : "Admin" },
          { label: "Last sign-in", value: formatDateTime(u.lastLoginAt), mono: true },
          { label: "Created", value: formatDateTime(u.createdAt), mono: true },
        ]} />
      </Section>

      {u.role === "admin" ? (
        <PermissionEditor key={u.permissions.join(",")} user={u} />
      ) : (
        <Section title="Permissions"><p className="text-sm text-muted-foreground">Super Admins hold every permission. To limit someone, make them an Admin instead.</p></Section>
      )}

      <EditUserSheet open={editOpen} onOpenChange={setEditOpen} user={u} />
      <ConfirmReasonDialog
        open={!!confirm}
        onOpenChange={(v) => !v && setConfirm(null)}
        title={confirm?.action === "delete" ? `Delete ${u.name}?` : confirm?.action === "suspended" ? `Suspend ${u.name}?` : `Deactivate ${u.name}?`}
        description={confirm?.action === "delete" ? "Their login is removed. Their past entries and audit history are kept." : "They are signed out everywhere and cannot sign in until reactivated."}
        confirmLabel={confirm?.action === "delete" ? "Delete user" : confirm?.action === "suspended" ? "Suspend" : "Deactivate"}
        reasonRequired={false}
        onConfirm={async (reason) => {
          if (!confirm) return;
          if (confirm.action === "delete") await remove.mutateAsync(reason);
          else await setStatus.mutateAsync({ status: confirm.action, reason: reason || undefined });
        }}
      />
    </>
  );
}

/** DESIGN.md §7.5: one row per permission area with switches, presets set them in one tap. */
function PermissionEditor({ user }: { user: UserDetail }) {
  // Keyed by the saved permissions, so a fresh save remounts with the new baseline.
  const [selected, setSelected] = useState<Set<PermissionKey>>(() => new Set(user.permissions));
  const dirty = JSON.stringify([...selected].sort()) !== JSON.stringify([...user.permissions].sort());

  const save = useAppMutation((permissions: PermissionKey[]) => api.put<UserDetail>(`/api/users/${user.id}/permissions`, { permissions }), {
    invalidate: [["users"]],
    success: () => "Permissions saved",
  });

  const toggle = (key: PermissionKey, on: boolean) => setSelected((prev) => { const next = new Set(prev); if (on) next.add(key); else next.delete(key); return next; });

  return (
    <Section title="Permissions" aside={<span className="text-xs text-muted-foreground">Enforced by the server on every request</span>}>
      <div className="mb-3 flex flex-wrap gap-2">
        {PERMISSION_PRESETS.map((p) => (
          <Button key={p.key} type="button" variant="outline" size="lg" className="h-10" onClick={() => setSelected(new Set(p.permissions))} title={p.description}>
            {p.label}
          </Button>
        ))}
        <Button type="button" variant="ghost" size="lg" className="h-10" onClick={() => setSelected(new Set())}>Clear all</Button>
      </div>
      <ul className="glass rounded-3xl px-4 py-1">
        {PERMISSION_AREAS.filter((a) => !a.superAdminOnly).map((area) => (
          <li key={area.key} className="border-b border-glass-border py-3 last:border-0">
            <p className="font-medium">{area.label}</p>
            <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4">
              {area.permissions.map((p) => (
                <div key={p.key} className="flex min-h-9 items-center justify-between gap-2">
                  <Label htmlFor={`perm-${p.key}`} className="font-normal">{p.label}</Label>
                  <Switch id={`perm-${p.key}`} checked={selected.has(p.key)} onCheckedChange={(v) => toggle(p.key, v)} />
                </div>
              ))}
            </div>
          </li>
        ))}
      </ul>
      <div className="mt-3 flex gap-2">
        <Button size="lg" className="h-11 sm:h-10" disabled={!dirty || save.isPending} onClick={() => save.mutate([...selected])}>{save.isPending ? "Saving…" : "Save permissions"}</Button>
        {dirty && <Button variant="outline" size="lg" className="h-11 sm:h-10" onClick={() => setSelected(new Set(user.permissions))}>Discard</Button>}
      </div>
    </Section>
  );
}

function EditUserSheet({ open, onOpenChange, user }: { open: boolean; onOpenChange: (o: boolean) => void; user: UserDetail }) {
  const [banner, setBanner] = useState<string | null>(null);
  const form = useForm<UpdateUserInput>({ resolver: zodResolver(updateUserSchema), defaultValues: { name: user.name, email: user.email, password: undefined } });
  useEffect(() => { if (open) form.reset({ name: user.name, email: user.email, password: undefined }); }, [open, user, form]);
  const close = (next: boolean) => { if (!next) setBanner(null); onOpenChange(next); };
  const save = useAppMutation((values: UpdateUserInput) => api.patch<UserDetail>(`/api/users/${user.id}`, { ...values, password: values.password || undefined }), {
    invalidate: [["users"]],
    success: () => "Profile saved",
    onSuccess: () => close(false),
    onError: (err) => { setBanner(applyApiError(err, form.setError, ["name", "email", "password"])); return true; },
  });
  const { errors, isDirty } = form.formState;
  return (
    <FormSheet open={open} onOpenChange={close} title={`Edit ${user.name}`} dirty={isDirty}
      footer={<FormActions><SubmitButton form="edit-user-form" pending={save.isPending}>Save changes</SubmitButton><Button type="button" variant="outline" size="lg" className="h-11 sm:w-auto" onClick={() => close(false)}>Cancel</Button></FormActions>}>
      <form id="edit-user-form" noValidate className="space-y-4" onSubmit={form.handleSubmit((v) => save.mutate(v))}>
        <Field label="Name" htmlFor="eu-name" required error={errors.name?.message}><Input id="eu-name" className="h-11" {...form.register("name")} /></Field>
        <Field label="Email (login)" htmlFor="eu-email" required error={errors.email?.message}><Input id="eu-email" type="email" className="h-11" {...form.register("email")} /></Field>
        <Field label="New password" htmlFor="eu-password" error={errors.password?.message} hint="Leave empty to keep the current password. Setting one signs the user out everywhere.">
          <Input id="eu-password" type="text" autoComplete="new-password" className="h-11 font-mono" {...form.register("password", { setValueAs: (v: string) => (v === "" ? undefined : v) })} />
        </Field>
        {banner && <p role="alert" className="rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">{banner}</p>}
        <button type="submit" className="hidden" aria-hidden tabIndex={-1} />
      </form>
    </FormSheet>
  );
}
