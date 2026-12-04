"use client";

import Link from "next/link";
import { ChevronRight, LogOut } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { NAV } from "@/components/shell/nav";
import { ThemeToggle } from "@/components/shell/theme-toggle";
import { Button } from "@/components/ui/button";
import { useAuth, useSignOut } from "@/lib/auth";

export default function MorePage() {
  const { me, can, isSuperAdmin } = useAuth();
  const signOut = useSignOut();
  const items = NAV.filter((n) => n.href !== "/").filter((n) => (n.superAdminOnly ? isSuperAdmin : n.anyOf ? n.anyOf.some((k) => can(k)) : true));

  return (
    <>
      <PageHeader title={me.user.name} eyebrow={isSuperAdmin ? "Super Admin" : "Admin"} />
      <p className="text-sm text-muted-foreground">{me.user.email}</p>

      <ul className="glass mt-4 rounded-3xl px-4 py-1">
        {items.map((n) =>
          n.soon ? (
            <li key={n.href} className="flex min-h-12 items-center gap-3 border-b border-glass-border py-2 text-muted-foreground last:border-0">
              <n.icon className="size-5" aria-hidden />
              <span className="flex-1">{n.label}</span>
              <span className="text-xs">coming in a later phase</span>
            </li>
          ) : (
            <li key={n.href} className="border-b border-glass-border last:border-0">
              <Link href={n.href} className="flex min-h-12 items-center gap-3 py-2 hover:bg-muted/60">
                <n.icon className="size-5 text-brand" aria-hidden />
                <span className="flex-1">{n.label}</span>
                <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
              </Link>
            </li>
          ),
        )}
      </ul>

      <section className="mt-6">
        <h2 className="mb-2 text-base font-semibold">Appearance</h2>
        <ThemeToggle />
      </section>

      <Button variant="outline" size="lg" className="mt-8 h-11 w-full sm:w-auto" onClick={signOut}>
        <LogOut className="size-4" aria-hidden />
        Sign out
      </Button>
    </>
  );
}
