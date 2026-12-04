"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { useAddEntries } from "./add-menu";
import { cn } from "@/lib/utils";

/**
 * Floating "New" button (desktop). Tap fans out one pill per thing the user may create;
 * choosing one opens that feature's form. Colours stay on-brand: one accent, no rainbow.
 */
export function SpeedDial() {
  const router = useRouter();
  const entries = useAddEntries();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (entries.length === 0) return null;

  return (
    <div className="hidden lg:block">
      {open && <button type="button" aria-label="Close menu" onClick={() => setOpen(false)} className="fixed inset-0 z-40 cursor-default bg-black/10 supports-backdrop-filter:backdrop-blur-xs" />}
      <div className="fixed right-6 bottom-6 z-50 flex flex-col items-end gap-3">
        <ul id="speed-dial-menu" role="menu" aria-label="Create" className={cn("flex flex-col items-end gap-2", !open && "pointer-events-none")}>
          {entries.map((e, i) => (
            <li
              key={e.href}
              role="none"
              style={{ transitionDelay: open ? `${(entries.length - 1 - i) * 30}ms` : `${i * 20}ms` }}
              className={cn("transition-all duration-200 ease-out", open ? "animate-pop-in translate-y-0 opacity-100" : "translate-y-3 scale-90 opacity-0")}
            >
              <button
                type="button"
                role="menuitem"
                tabIndex={open ? 0 : -1}
                onClick={() => {
                  setOpen(false);
                  router.push(e.href);
                }}
                className="group hover-lift glass flex h-12 items-center gap-3 rounded-full py-1 pr-1 pl-5 text-[15px] font-semibold text-foreground hover:bg-brand/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <span className="whitespace-nowrap">{e.label}</span>
                <span className="flex size-10 items-center justify-center rounded-full bg-cta text-white">
                  <e.icon className="size-5" aria-hidden />
                </span>
              </button>
            </li>
          ))}
        </ul>
        <button
          type="button"
          aria-label={open ? "Close" : "New"}
          aria-haspopup="menu"
          aria-expanded={open}
          aria-controls="speed-dial-menu"
          onClick={() => setOpen((v) => !v)}
          className={cn(
            "flex size-14 items-center justify-center rounded-full shadow-lg transition-all duration-300 ease-[cubic-bezier(0.2,0.8,0.2,1)] hover:scale-105 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
            open ? "rotate-[135deg] bg-foreground text-background" : "bg-cta text-white shadow-[0_12px_30px_-8px_var(--brand)] hover:brightness-110",
          )}
        >
          <Plus className="size-7" aria-hidden />
        </button>
      </div>
    </div>
  );
}
