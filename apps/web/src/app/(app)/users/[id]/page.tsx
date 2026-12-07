"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { KeyRound, MoreHorizontal, Pencil, ShieldCheck } from "lucide-react";
import { ChangeRoleDialog, ResetPasswordDialog } from "@/features/users/access-controls";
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
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [roleOpen, setRoleOpen] = useState(false);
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
        description={u.email}
        actions={
          <>
          <Button variant="outline" onClick={() => setEditOpen(true)}>
            <Pencil aria-hidden />
            Edit profile
          </Button>
          <Button onClick={() => setPasswordOpen(true)}>
            <KeyRound aria-hidden />
            Reset password
          </Button>
          {!isSelf && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button variant="outline" size="icon" aria-label="More actions"><MoreHorizontal /></Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {!isSelf && u.status !== "active" && <DropdownMenuItem onSelect={() => setStatus.mutate({ status: "active" })}>Activate</DropdownMenuItem>}
              {!isSelf && u.status === "active" && <DropdownMenuItem onSelect={() => setConfirm({ action: "suspended" })}>Suspend…</DropdownMenuItem>}
              {!isSelf && u.status !== "deactivated" && <DropdownMenuItem onSelect={() => setConfirm({ action: "deactivated" })}>Deactivate…</DropdownMenuItem>}
              <DropdownMenuItem className="text-destructive" onSelect={() => setConfirm({ action: "delete" })}>Delete user…</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          )}
          </>
        }
      />

      <Section title="Access">
        <div className="card divide-y divide-divider px-5 md:px-6">
          <AccessRow
            label="Role"
            value={u.role === "super_admin" ? "Super Admin" : "Admin"}
            help={u.role === "super_admin" ? "Manages users and access; holds every permission." : "Runs day-to-day work within the permissions below."}
            action={
              isSelf ? <span className="text-small text-muted-foreground">You cannot change your own role</span> : (
                <Button variant="outline" onClick={() => setRoleOpen(true)}>
                  <ShieldCheck aria-hidden />
                  {u.role === "admin" ? "Make Super Admin" : "Make Admin"}
                </Button>
              )
            }
          />
          <AccessRow
            label="Sign-in"
            value={<UserStatusBadge status={u.status} />}
            help={u.status === "active" ? "Can sign in." : u.status === "suspended" ? "Blocked from signing in until reactivated." : "Account switched off."}
            action={
              isSelf ? <span className="text-small text-muted-foreground">This is your account</span> : u.status === "active" ? (
                <Button variant="outline" onClick={() => setConfirm({ action: "suspended" })}>Suspend</Button>
              ) : (
                <Button variant="outline" onClick={() => setStatus.mutate({ status: "active" })} disabled={setStatus.isPending}>Activate</Button>
              )
            }
          />
          <AccessRow
            label="Password"
            value="••••••••••"
            help="Passwords are stored encrypted and cannot be viewed, only replaced."
            action={
              <Button variant="outline" onClick={() => setPasswordOpen(true)}>
                <KeyRound aria-hidden />
                Reset password
              </Button>
            }
          />
        </div>
      </Section>

      <Section title="Account">
        <Facts items={[
          { label: "Name", value: u.name },
          { label: "Email (login)", value: u.email },
          { label: "Last sign-in", value: formatDateTime(u.lastLoginAt), mono: true },
          { label: "Created", value: formatDateTime(u.createdAt), mono: true },
        ]} />
      </Section>

      {u.role === "admin" ? (
        <PermissionEditor key={u.permissions.join(",")} user={u} />
      ) : (
        <Section title="Permissions"><p className="text-small text-muted-foreground">Super Admins hold every permission. To limit someone, make them an Admin instead.</p></Section>
      )}

      <EditUserSheet open={editOpen} onOpenChange={setEditOpen} user={u} />
      <ResetPasswordDialog open={passwordOpen} onOpenChange={setPasswordOpen} user={u} />
      <ChangeRoleDialog open={roleOpen} onOpenChange={setRoleOpen} user={u} />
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

function AccessRow({ label, value, help, action }: { label: string; value: React.ReactNode; help: string; action: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 py-4">
      <div className="min-w-0 flex-1 basis-56">
        <p className="text-small text-muted-foreground">{label}</p>
        <p className="mt-0.5 text-body-strong">{value}</p>
        <p className="mt-0.5 text-small text-muted-foreground">{help}</p>
      </div>
      <div className="shrink-0">{action}</div>
    </div>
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
    <Section title="Permissions" aside={<span className="text-caption font-normal text-muted-foreground">Enforced by the server on every request</span>}>
      <div className="mb-3 flex flex-wrap gap-2">
        {PERMISSION_PRESETS.map((p) => (
          <Button key={p.key} type="button" variant="outline" size="default" onClick={() => setSelected(new Set(p.permissions))} title={p.description}>
            {p.label}
          </Button>
        ))}
        <Button type="button" variant="ghost" size="default" onClick={() => setSelected(new Set())}>Clear all</Button>
      </div>
      <ul className="card divide-y divide-divider overflow-hidden px-5">
        {PERMISSION_AREAS.filter((a) => !a.superAdminOnly).map((area) => (
          <li key={area.key} className="py-3">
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
      footer={<FormActions><SubmitButton form="edit-user-form" pending={save.isPending}>Save changes</SubmitButton><Button type="button" variant="outline" size="lg" className="w-full sm:w-auto" onClick={() => close(false)}>Cancel</Button></FormActions>}>
      <form id="edit-user-form" noValidate className="space-y-4" onSubmit={form.handleSubmit((v) => save.mutate(v))}>
        <Field label="Name" htmlFor="eu-name" required error={errors.name?.message}><Input id="eu-name" {...form.register("name")} /></Field>
        <Field label="Email (login)" htmlFor="eu-email" required error={errors.email?.message}><Input id="eu-email" type="email" {...form.register("email")} /></Field>
        {banner && <p role="alert" className="rounded-md border border-destructive/30 bg-destructive-subtle px-3 py-2.5 text-small text-destructive">{banner}</p>}
        <button type="submit" className="hidden" aria-hidden tabIndex={-1} />
      </form>
    </FormSheet>
  );
}
