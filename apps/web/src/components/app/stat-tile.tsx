import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

const TONES = {
  teal: { card: "bg-tile-teal", icon: "bg-tile-teal-icon text-primary-text" },
  amber: { card: "bg-tile-amber", icon: "bg-tile-amber-icon text-warning" },
  mint: { card: "bg-tile-mint", icon: "bg-tile-mint-icon text-success" },
  coral: { card: "bg-tile-coral", icon: "bg-tile-coral-icon text-destructive" },
  plain: { card: "bg-card", icon: "bg-muted text-foreground" },
} as const;

/**
 * Reference metric tile: tinted card, tinted 40px icon square, label, 32px number, hint.
 * Links to the register that explains the number.
 */
export function StatTile({
  icon: Icon,
  label,
  value,
  hint,
  tone = "plain",
  href,
  className,
}: {
  icon: LucideIcon;
  label: string;
  value: React.ReactNode;
  hint?: string;
  tone?: keyof typeof TONES;
  href?: string;
  className?: string;
}) {
  const t = TONES[tone];
  const body = (
    <>
      <span className={cn("grid size-10 shrink-0 place-items-center rounded-md", t.icon)}>
        <Icon className="size-5" strokeWidth={1.8} aria-hidden />
      </span>
      <span className="mt-4 block text-body text-foreground">{label}</span>
      <span className="mt-1 block text-display tabular">{value}</span>
      {hint && <span className="mt-1 block text-small text-muted-foreground">{hint}</span>}
    </>
  );
  const cls = cn("block rounded-xl border border-border p-6 shadow-1 transition-colors duration-150", t.card, href && "hover:border-brand-line", className);
  return href ? <Link href={href} className={cls}>{body}</Link> : <div className={cls}>{body}</div>;
}
