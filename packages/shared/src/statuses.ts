/** Payment status of a campaign (PRD 9.2). Overdue is a separate flag, never a status. */
export const PAYMENT_STATUSES = ["unpaid", "partially_paid", "paid"] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  unpaid: "Unpaid",
  partially_paid: "Partially Paid",
  paid: "Paid",
};

/** Lifecycle status of agencies, pages and users. */
export const RECORD_STATUSES = ["active", "inactive"] as const;
export type RecordStatus = (typeof RECORD_STATUSES)[number];

/** Lifecycle of campaigns and payments: financial records are cancelled, never deleted. */
export const TRANSACTION_STATUSES = ["active", "cancelled"] as const;
export type TransactionStatus = (typeof TRANSACTION_STATUSES)[number];

export const ALLOCATION_STATUSES = ["active", "reversed"] as const;
export type AllocationStatus = (typeof ALLOCATION_STATUSES)[number];

export const USER_STATUSES = ["active", "suspended", "deactivated"] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

export const USER_STATUS_LABELS: Record<UserStatus, string> = {
  active: "Active",
  suspended: "Suspended",
  deactivated: "Deactivated",
};

export const PLATFORMS = ["instagram", "youtube", "facebook", "other"] as const;
export type Platform = (typeof PLATFORMS)[number];

export const PLATFORM_LABELS: Record<Platform, string> = {
  instagram: "Instagram",
  youtube: "YouTube",
  facebook: "Facebook",
  other: "Other",
};

export const PAYMENT_MODES = [
  "neft",
  "rtgs",
  "imps",
  "upi",
  "bank_transfer",
  "cheque",
  "cash",
  "other",
] as const;
export type PaymentMode = (typeof PAYMENT_MODES)[number];

export const PAYMENT_MODE_LABELS: Record<PaymentMode, string> = {
  neft: "NEFT",
  rtgs: "RTGS",
  imps: "IMPS",
  upi: "UPI",
  bank_transfer: "Bank Transfer",
  cheque: "Cheque",
  cash: "Cash",
  other: "Other",
};
