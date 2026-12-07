"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";
import { NAV, type NavItem } from "./nav";

export function useVisibleNav(): NavItem[] {
  const { can, isSuperAdmin } = useAuth();
  return NAV.filter((n) => {
    if (n.superAdminOnly) return isSuperAdmin;
    if (n.anyOf) return n.anyOf.some((k) => can(k));
    return true;
  });
}

export function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * Reference nav: 44px rows, radius 10, icon + label, the current row tinted with brand text
 * and a hairline ring. Collapsed: icons only with a tooltip on the right.
 */
export function NavList({ collapsed = false, onNavigate }: { collapsed?: boolean; onNavigate?: () => void }) {
  const pathname = usePathname();
  const items = useVisibleNav();
  return (
    <nav aria-label="Main" className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto">
      {items.map((n) => {
        const active = isActive(pathname, n.href);
        const row = (
          <Link
            key={n.href}
            href={n.href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            aria-label={collapsed ? n.label : undefined}
            className={cn(
              "relative flex h-11 items-center rounded-md text-[14px] font-medium transition-colors duration-150 ease-out",
              collapsed ? "justify-center px-0" : "gap-4 px-3",
              active ? "bg-brand-soft font-semibold text-primary-text shadow-1 ring-1 ring-brand-line ring-inset" : "text-sidebar-foreground hover:bg-muted",
            )}
          >
            <n.icon className={cn("size-5 shrink-0", active ? "text-primary-text" : "")} strokeWidth={1.7} aria-hidden />
            <span className={cn(collapsed && "sr-only")}>{n.label}</span>
          </Link>
        );
        if (!collapsed) return row;
        return (
          <Tooltip key={n.href}>
            <TooltipTrigger asChild>{row}</TooltipTrigger>
            <TooltipContent side="right">{n.label}</TooltipContent>
          </Tooltip>
        );
      })}
    </nav>
  );
}
