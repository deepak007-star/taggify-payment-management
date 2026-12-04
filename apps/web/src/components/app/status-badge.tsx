import { CheckIcon, ClockIcon } from "lucide-react";
import { PAYMENT_STATUS_LABELS, USER_STATUS_LABELS, type PaymentStatus, type UserStatus } from "@taggify/shared";
import { cn } from "@/lib/utils";

/** DESIGN.md §6.3. Badges are text first; colour never carries the meaning alone. */
const base = "inline-flex h-6 items-center gap-1 rounded-full px-2 text-xs font-medium whitespace-nowrap";

export function PaymentStatusBadge({ status, className }: { status: PaymentStatus; className?: string }) {
  const styles: Record<PaymentStatus, string> = {
    unpaid: "bg-neutral-subtle text-foreground",
    partially_paid: "bg-warning-subtle text-warning",
    paid: "bg-success-subtle text-success",
  };
  return (
    <span className={cn(base, styles[status], className)}>
      {status === "paid" && <CheckIcon className="size-3.5" aria-hidden />}
      {PAYMENT_STATUS_LABELS[status]}
    </span>
  );
}

/** Shown beside the payment status, never instead of it. */
export function OverdueBadge({ className }: { className?: string }) {
  return (
    <span className={cn(base, "bg-destructive-subtle text-destructive", className)}>
      <ClockIcon className="size-3.5" aria-hidden />
      Overdue
    </span>
  );
}

export function RecordStatusBadge({ status, className }: { status: "active" | "inactive" | "cancelled"; className?: string }) {
  if (status === "active") return null;
  return (
    <span className={cn(base, "bg-neutral-subtle text-muted-foreground", className)}>
      {status === "inactive" ? "Inactive" : "Cancelled"}
    </span>
  );
}

export function UserStatusBadge({ status, className }: { status: UserStatus; className?: string }) {
  const styles: Record<UserStatus, string> = {
    active: "bg-success-subtle text-success",
    suspended: "bg-warning-subtle text-warning",
    deactivated: "bg-neutral-subtle text-muted-foreground",
  };
  return <span className={cn(base, styles[status], className)}>{USER_STATUS_LABELS[status]}</span>;
}
