import { PAYMENT_STATUS_LABELS, USER_STATUS_LABELS, type PaymentStatus, type UserStatus } from "@taggify/shared";
import { cn } from "@/lib/utils";

/** Reference status pill: 24px, radius 7, 12px semibold, soft tint, a dot in front. Text first; colour never alone. */
const base = "inline-flex h-6 items-center gap-1.5 rounded-sm px-2.5 text-[12px] font-semibold whitespace-nowrap";
const Dot = ({ className }: { className: string }) => <span className={cn("size-1.5 shrink-0 rounded-full", className)} aria-hidden />;

export function PaymentStatusBadge({ status, className }: { status: PaymentStatus; className?: string }) {
  const styles: Record<PaymentStatus, [string, string]> = {
    unpaid: ["bg-neutral-subtle text-foreground", "bg-faint"],
    partially_paid: ["bg-warning-subtle text-warning", "bg-warning"],
    paid: ["bg-success-subtle text-success", "bg-success"],
  };
  const [pill, dot] = styles[status];
  return (
    <span className={cn(base, pill, className)}>
      <Dot className={dot} />
      {PAYMENT_STATUS_LABELS[status]}
    </span>
  );
}

/** Shown beside the payment status, never instead of it. */
export function OverdueBadge({ className }: { className?: string }) {
  return (
    <span className={cn(base, "bg-destructive-subtle text-destructive", className)}>
      <Dot className="bg-destructive" />
      Overdue
    </span>
  );
}

export function RecordStatusBadge({ status, className }: { status: "active" | "inactive" | "cancelled"; className?: string }) {
  if (status === "active") return null;
  return (
    <span className={cn(base, "bg-neutral-subtle text-muted-foreground", className)}>
      <Dot className="bg-faint" />
      {status === "inactive" ? "Inactive" : "Cancelled"}
    </span>
  );
}

export function UserStatusBadge({ status, className }: { status: UserStatus; className?: string }) {
  const styles: Record<UserStatus, [string, string]> = {
    active: ["bg-success-subtle text-success", "bg-success"],
    suspended: ["bg-warning-subtle text-warning", "bg-warning"],
    deactivated: ["bg-neutral-subtle text-muted-foreground", "bg-faint"],
  };
  const [pill, dot] = styles[status];
  return (
    <span className={cn(base, pill, className)}>
      <Dot className={dot} />
      {USER_STATUS_LABELS[status]}
    </span>
  );
}
