"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { ChevronDown, LogOut, Menu, Moon, Search, Settings, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { useAuth, useSignOut } from "@/lib/auth";
import { BrandWordmark } from "./brand";
import { NavList } from "./nav-list";

/**
 * Reference top bar: 70px, soft grey search with a ⌘K hint, the theme switch and the account
 * chip (initial circle, name, role). Below lg it also carries the menu button and the wordmark.
 */
export function Topbar() {
  const { me, isSuperAdmin } = useAuth();
  const router = useRouter();
  const signOut = useSignOut();
  const [menuOpen, setMenuOpen] = useState(false);
  const [q, setQ] = useState("");
  const name = me.user.name;
  const role = isSuperAdmin ? "Super Admin" : "Admin";

  return (
    <header className="sticky top-0 z-30 flex h-[70px] shrink-0 items-center gap-3 border-b border-divider bg-card/80 px-4 backdrop-blur md:gap-5 md:px-8">
      <button type="button" className="grid size-10 place-items-center rounded-md text-foreground hover:bg-muted lg:hidden" aria-label="Open menu" onClick={() => setMenuOpen(true)}>
        <Menu className="size-6" />
      </button>
      <Link href="/" aria-label="Taggify home" className="lg:hidden">
        <BrandWordmark className="h-[22px]" />
      </Link>

      <form
        role="search"
        className="hidden max-w-[740px] flex-1 md:block"
        onSubmit={(e) => {
          e.preventDefault();
          router.push(`/campaigns${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ""}`);
        }}
      >
        <label className="flex h-[38px] min-w-0 items-center gap-3 rounded-md bg-muted pr-2 pl-4 text-muted-foreground transition-[box-shadow] duration-150 focus-within:shadow-focus">
          <Search className="size-[18px] shrink-0" strokeWidth={1.8} aria-hidden />
          <input
            type="search"
            aria-label="Search campaigns by ID, agency, name or page"
            placeholder="Search campaign, agency or page..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && setQ("")}
            className="min-w-0 flex-1 bg-transparent text-[14px] text-foreground outline-none placeholder:text-faint [&::-webkit-search-cancel-button]:hidden"
          />
          <kbd className="rounded-xs bg-kbd px-2 py-1 font-sans text-caption text-foreground">⌘ K</kbd>
        </label>
      </form>

      <div className="ml-auto flex items-center gap-2 md:gap-5">
        <ThemeSwitch />
        <DropdownMenu>
          <DropdownMenuTrigger className="flex items-center gap-3 rounded-full pr-1 outline-none focus-visible:shadow-focus" aria-label="Account menu">
            <span className="grid size-10 place-items-center rounded-full bg-cta text-[14px] font-bold text-white">{name.trim().charAt(0).toUpperCase()}</span>
            <span className="hidden text-left md:block">
              <span className="block text-[14px] leading-5 font-semibold">{name}</span>
              <span className="block text-small leading-4 text-muted-foreground">{role}</span>
            </span>
            <ChevronDown className="hidden size-3.5 md:block" aria-hidden />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel className="font-normal">
              <span className="block truncate font-semibold">{name}</span>
              <span className="block truncate text-caption text-muted-foreground">{me.user.email}</span>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => router.push("/settings")}>
              <Settings className="size-4" aria-hidden />
              Business Settings
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={signOut}>
              <LogOut className="size-4" aria-hidden />
              Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
        <SheetContent side="left" className="flex w-[280px] flex-col gap-5 p-5">
          <SheetTitle asChild>
            <div>
              <BrandWordmark className="h-[22px]" />
            </div>
          </SheetTitle>
          <SheetDescription className="sr-only">Main navigation</SheetDescription>
          <NavList onNavigate={() => setMenuOpen(false)} />
          <Button variant="outline" className="mt-auto justify-start" onClick={signOut}>
            <LogOut aria-hidden />
            Sign out
          </Button>
        </SheetContent>
      </Sheet>
    </header>
  );
}

/** Sun/moon switch between light and dark; the choice sticks per browser (next-themes). */
function ThemeSwitch() {
  const { resolvedTheme, setTheme } = useTheme();
  const dark = resolvedTheme === "dark";
  return (
    <button
      type="button"
      onClick={() => setTheme(dark ? "light" : "dark")}
      aria-label={dark ? "Switch to light theme" : "Switch to dark theme"}
      className="grid size-10 place-items-center rounded-md text-foreground outline-none transition-colors duration-150 hover:bg-muted focus-visible:shadow-focus"
    >
      <Moon className="size-6 dark:hidden" strokeWidth={1.7} aria-hidden />
      <Sun className="hidden size-6 dark:block" strokeWidth={1.7} aria-hidden />
    </button>
  );
}
