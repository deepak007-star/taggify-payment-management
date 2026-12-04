"use client";

import { useRouter } from "next/navigation";
import { Building2, IndianRupee, LayoutGrid, Megaphone, Plus, UserPlus } from "lucide-react";
import type { PermissionKey } from "@taggify/shared";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";

type Entry = { label: string; href: string; icon: typeof Plus; needs?: PermissionKey; superAdminOnly?: boolean };

const ENTRIES: Entry[] = [
  { label: "New payment", href: "/payments?new=1", icon: IndianRupee, needs: "payment.create" },
  { label: "New campaign", href: "/campaigns?new=1", icon: Megaphone, needs: "campaign.create" },
  { label: "New agency", href: "/agencies?new=1", icon: Building2, needs: "agency.create" },
  { label: "New page", href: "/pages?new=1", icon: LayoutGrid, needs: "page.create" },
  { label: "New user", href: "/users?new=1", icon: UserPlus, superAdminOnly: true },
];

export function useAddEntries() {
  const { can, isSuperAdmin } = useAuth();
  return ENTRIES.filter((e) => (e.superAdminOnly ? isSuperAdmin : e.needs ? can(e.needs) : true));
}

export function AddMenu({ variant }: { variant: "sidebar" | "bottom" }) {
  const router = useRouter();
  const entries = useAddEntries();
  if (entries.length === 0) return null;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Add"
        className={cn(
          "inline-flex items-center justify-center gap-2 bg-cta text-white shadow-[0_10px_24px_-8px_var(--brand)] transition-colors hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
          variant === "sidebar" ? "h-10 w-full rounded-full px-3 text-sm font-medium" : "pressable size-12 rounded-full shadow-md hover:scale-105",
        )}
      >
        <Plus className="size-5" aria-hidden />
        {variant === "sidebar" && <span>New</span>}
      </DropdownMenuTrigger>
      <DropdownMenuContent align={variant === "sidebar" ? "start" : "center"} side={variant === "sidebar" ? "bottom" : "top"} className="min-w-48">
        {entries.map((e) => (
          <DropdownMenuItem key={e.href} onSelect={() => router.push(e.href)} className="h-10 rounded-lg">
            <e.icon className="size-4" aria-hidden />
            {e.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
