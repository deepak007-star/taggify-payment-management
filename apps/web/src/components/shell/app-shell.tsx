"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronsLeft, ChevronsRight, MoreHorizontal } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";
import { AddMenu } from "./add-menu";
import { BrandMark, BrandWordmark } from "./brand";
import { bottomBarItems, type NavItem } from "./nav";
import { isActive, NavList } from "./nav-list";
import { SpeedDial } from "./speed-dial";
import { Topbar } from "./topbar";
import { useSidebarCollapsed } from "./use-sidebar";

/**
 * Reference workspace: 240px white sidebar (collapses to a 72px rail) + 70px top bar + canvas.
 * The floating "+" stays bottom-right on desktop; phones get a bottom bar with the "+" in it.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { isSuperAdmin } = useAuth();
  const [collapsed, toggle] = useSidebarCollapsed();
  const bottom = bottomBarItems(isSuperAdmin);

  return (
    <div className="flex min-h-dvh">
      <aside
        className={cn(
          "sticky top-0 hidden h-dvh shrink-0 flex-col gap-4 border-r border-divider bg-sidebar pt-6 pb-4 transition-[width,padding] duration-200 ease-out lg:flex",
          collapsed ? "w-[72px] px-3" : "w-[240px] px-5",
        )}
      >
        <div className={cn("flex items-center pb-2", collapsed ? "flex-col gap-3" : "justify-between pl-1")}>
          <Link href="/" aria-label="Taggify home" className="flex items-center">
            {collapsed ? <BrandMark className="size-8" /> : <BrandWordmark className="h-[22px]" />}
          </Link>
          <button
            type="button"
            onClick={toggle}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!collapsed}
            className="grid size-8 place-items-center rounded-md border border-input bg-card text-foreground transition-colors hover:bg-muted"
          >
            {collapsed ? <ChevronsRight className="size-4" aria-hidden /> : <ChevronsLeft className="size-4" aria-hidden />}
          </button>
        </div>
        <NavList collapsed={collapsed} />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar />
        <main key={pathname} className="animate-page-enter mx-auto w-full max-w-[1560px] flex-1 px-4 pt-6 pb-28 md:px-8 lg:pb-10">
          <div className="flex min-w-0 flex-col gap-6">{children}</div>
        </main>
      </div>

      <SpeedDial />

      {/* Phone bottom bar (<1024px) */}
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 border-t border-divider bg-card pb-safe lg:hidden">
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
            className={cn("flex h-full flex-col items-center justify-center gap-0.5 text-[11px] font-medium", isActive(pathname, "/more") ? "text-primary-text" : "text-muted-foreground")}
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
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={cn("flex h-full flex-col items-center justify-center gap-0.5 text-[11px] font-medium", active ? "text-primary-text" : "text-muted-foreground")}
    >
      <item.icon className={cn("size-5", active && "text-brand")} strokeWidth={1.7} aria-hidden />
      {item.label}
    </Link>
  );
}
