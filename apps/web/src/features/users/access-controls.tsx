"use client";

import { useState } from "react";
import { Check, Copy, Eye, EyeOff, KeyRound, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import type { UserDetail } from "@taggify/shared";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, errorMessage } from "@/lib/api";
import { useAppMutation } from "@/lib/queries";

/** 14 characters, no look-alikes (0/O, 1/l/I), from the browser's secure random source. */
function generatePassword(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789@#%&";
  const bytes = new Uint32Array(14);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}

/** Super Admin sets a new password for a user. The user is signed out everywhere. */
export function ResetPasswordDialog({ open, onOpenChange, user }: { open: boolean; onOpenChange: (o: boolean) => void; user: UserDetail }) {
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const close = (next: boolean) => {
    if (!next) {
      setPassword("");
      setError(null);
      setCopied(false);
    }
    onOpenChange(next);
  };

  const save = useAppMutation(() => api.patch<UserDetail>(`/api/users/${user.id}`, { password }), {
    invalidate: [["users"]],
    success: () => `Password changed for ${user.name}. They have been signed out.`,
    onSuccess: () => close(false),
    onError: (err) => {
      setError(errorMessage(err));
      return true;
    },
  });

  const tooShort = password.length > 0 && password.length < 10;

  async function copy() {
    try {
      await navigator.clipboard.writeText(password);
      setCopied(true);
      toast.success("Password copied");
    } catch {
      toast.error("Could not copy. Select the text and copy it by hand.");
    }
  }

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Reset password for {user.name}</DialogTitle>
          <DialogDescription>
            Set a new password and share it with them yourself. They are signed out on every device and sign in again with the new one.
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            setError(null);
            if (password.length < 10) {
              setError("Use at least 10 characters");
              return;
            }
            save.mutate(undefined);
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="new-password" className="text-[13px] font-medium">New password</Label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Input
                  id="new-password"
                  type={show ? "text" : "password"}
                  autoComplete="new-password"
                  autoFocus
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setCopied(false);
                  }}
                  aria-invalid={!!error || tooShort}
                  aria-describedby="new-password-help"
                  className="pr-10 font-mono"
                />
                <button
                  type="button"
                  onClick={() => setShow((v) => !v)}
                  aria-label={show ? "Hide password" : "Show password"}
                  className="absolute top-1/2 right-1.5 grid size-7 -translate-y-1/2 place-items-center rounded-sm text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  {show ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
                </button>
              </div>
              <Button type="button" variant="outline" onClick={() => { setPassword(generatePassword()); setShow(true); setCopied(false); setError(null); }}>
                <RefreshCw aria-hidden />
                Generate
              </Button>
            </div>
            <p id="new-password-help" className={error || tooShort ? "text-small text-destructive" : "text-small text-muted-foreground"} role={error ? "alert" : undefined}>
              {error ?? (tooShort ? `${10 - password.length} more character${10 - password.length === 1 ? "" : "s"} needed` : "At least 10 characters.")}
            </p>
          </div>
          {password.length >= 10 && (
            <Button type="button" variant="outline" size="sm" onClick={copy}>
              {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
              {copied ? "Copied" : "Copy password"}
            </Button>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => close(false)} disabled={save.isPending}>
              Cancel
            </Button>
            <Button type="submit" disabled={save.isPending || password.length < 10}>
              <KeyRound aria-hidden />
              {save.isPending ? "Saving…" : "Set new password"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Confirms a role change and explains what it does. */
export function ChangeRoleDialog({ open, onOpenChange, user }: { open: boolean; onOpenChange: (o: boolean) => void; user: UserDetail }) {
  const next = user.role === "admin" ? "super_admin" : "admin";
  const [error, setError] = useState<string | null>(null);
  const save = useAppMutation(() => api.patch<UserDetail>(`/api/users/${user.id}`, { role: next }), {
    invalidate: [["users"]],
    success: (u) => `${u.name} is now ${u.role === "super_admin" ? "a Super Admin" : "an Admin"}`,
    onSuccess: () => onOpenChange(false),
    onError: (err) => {
      setError(errorMessage(err));
      return true;
    },
  });
  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) setError(null); onOpenChange(v); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{next === "super_admin" ? `Make ${user.name} a Super Admin?` : `Make ${user.name} an Admin?`}</DialogTitle>
          <DialogDescription>
            {next === "super_admin"
              ? "They will be able to manage users, passwords and permissions, and will hold every permission in the app. Their current per-area permissions are cleared."
              : "They lose access to users, permissions and audit logs. They start with no permissions, so switch on what they need right after this."}
          </DialogDescription>
        </DialogHeader>
        {error && <p role="alert" className="rounded-md border border-destructive/30 bg-destructive-subtle px-3 py-2.5 text-small text-destructive">{error}</p>}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={save.isPending}>Keep current role</Button>
          <Button onClick={() => save.mutate(undefined)} disabled={save.isPending}>
            {save.isPending ? "Saving…" : next === "super_admin" ? "Make Super Admin" : "Make Admin"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
