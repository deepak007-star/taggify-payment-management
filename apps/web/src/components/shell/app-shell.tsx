"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogOut, MoreHorizontal } from "lucide-react";
import { useAuth, useSignOut } from "@/lib/auth";
import { cn } from "@/lib/utils";
import { AddMenu } from "./add-menu";
import { SpeedDial } from "./speed-dial";
import { bottomBarItems, NAV, type NavItem } from "./nav";

function useVisibleNav(): NavItem[] {
  const { can, isSuperAdmin } = useAuth();
  return NAV.filter((n) => {
    if (n.superAdminOnly) return isSuperAdmin;
    if (n.anyOf) return n.anyOf.some((k) => can(k));
    return true;
  });
}

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { me, isSuperAdmin } = useAuth();
  const signOut = useSignOut();
  const nav = useVisibleNav();
  const bottom = bottomBarItems(isSuperAdmin);

  return (
    <div className="relative isolate flex min-h-dvh">
      {/* Desktop sidebar (≥1024px) */}
      <aside className="glass sticky top-0 hidden h-dvh w-[240px] shrink-0 flex-col rounded-none border-y-0 border-l-0 lg:flex">
        <div className="px-4 pt-5 pb-4">
          <p className="font-mono text-xs font-semibold tracking-[0.2em] text-brand">TAGGIFY</p>
          <p className="text-sm text-muted-foreground">Payment Management</p>
        </div>
        <nav aria-label="Main" className="flex-1 px-2">
          {nav.map((n) => {
            const active = isActive(pathname, n.href);
            return (
              <Link
                key={n.href}
                href={n.soon ? "/more" : n.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "my-1 flex h-11 items-center gap-3 rounded-full px-4 text-[15px] transition-all duration-150 hover:translate-x-0.5",
                  active ? "bg-brand/15 font-semibold text-primary-text shadow-[inset_0_0_0_1px_var(--glass-border)]" : "text-sidebar-foreground hover:bg-foreground/5",
                )}
              >
                <n.icon className={cn("size-5", active ? "text-brand" : "text-muted-foreground")} aria-hidden />
                <span className="truncate">{n.label}</span>
                {n.soon && <span className="ml-auto text-xs text-muted-foreground">soon</span>}
              </Link>
            );
          })}
        </nav>
        <div className="border-t border-sidebar-border p-3">
          <Link href="/more" className="block rounded-2xl px-3 py-2 hover:bg-foreground/5">
            <p className="truncate text-sm font-medium">{me.user.name}</p>
            <p className="truncate text-xs text-muted-foreground">{isSuperAdmin ? "Super Admin" : "Admin"}</p>
          </Link>
          <button
            type="button"
            onClick={signOut}
            className="mt-1 flex h-10 w-full items-center gap-2 rounded-full px-3 text-sm text-muted-foreground hover:bg-foreground/5 hover:text-foreground"
          >
            <LogOut className="size-4" aria-hidden />
            Sign out
          </button>
        </div>
      </aside>

      {/* Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <main key={pathname} className="animate-page-enter mx-auto w-full max-w-6xl flex-1 px-4 pt-5 pb-28 md:px-8 md:pt-7 lg:pb-10">{children}</main>
      </div>

      {/* Desktop floating "New" button (≥1024px) */}
      <SpeedDial />

      {/* Mobile bottom bar (<1024px) */}
      <nav
        aria-label="Main"
        className="glass fixed inset-x-3 bottom-3 z-40 rounded-full lg:hidden"
      >
        <div className="mx-auto grid h-16 max-w-xl grid-cols-5 items-center px-2">
          {bottom.slice(0, 2).map((n) => (
            <BottomLink key={n.href} item={n} active={isActive(pathname, n.href)} />
          ))}
          <div className="flex justify-center">
            <AddMenu variant="bottom" />
          </div>
          <BottomLink item={bottom[2]!} active={isActive(pathname, bottom[2]!.href)} />
          <Link
            href="/more"
            aria-current={isActive(pathname, "/more") ? "page" : undefined}
            className={cn(
              "flex h-full flex-col items-center justify-center gap-0.5 text-[11px]",
              isActive(pathname, "/more") ? "text-primary-text" : "text-muted-foreground",
            )}
          >
            <MoreHorizontal className="size-5" aria-hidden />
            More
          </Link>
        </div>
      </nav>
    </div>
  );
}

function BottomLink({ item, active }: { item: NavItem; active: boolean }) {
  return (
    <Link
      href={item.soon ? "/more" : item.href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex h-full flex-col items-center justify-center gap-0.5 text-[11px]",
        active ? "text-primary-text" : "text-muted-foreground",
      )}
    >
      <item.icon className={cn("size-5", active && "text-brand")} aria-hidden />
      {item.label}
    </Link>
  );
}
