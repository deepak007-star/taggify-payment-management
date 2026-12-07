import type { PermissionKey, Role } from "./permissions";
import type {
  AllocationStatus,
  PaymentMode,
  PaymentStatus,
  Platform,
  RecordStatus,
  TransactionStatus,
  UserStatus,
} from "./statuses";
import type { Money } from "./money";

/** API response shapes shared with the web app. */

export type UserSummary = {
  id: string;
  name: string;
  email: string;
  role: Role;
  status: UserStatus;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
  lastLoginAt: string | null;
};

export type UserDetail = UserSummary & {
  permissions: PermissionKey[];
};

export type Me = {
  user: UserSummary;
  /** Effective permissions: every key for Super Admin, granted keys for Admin. */
  permissions: PermissionKey[];
};

export type AgencyRow = {
  id: string;
  code: string;
  name: string;
  contactPerson: string | null;
  email: string | null;
  phone: string | null;
  notes: string | null;
  status: RecordStatus;
  mergedIntoId: string | null;
  createdAt: string;
  updatedAt: string;
};

export type AgencyTotals = {
  campaignCount: number;
  totalCampaignValue: Money;
  totalAllocated: Money;
  totalOutstanding: Money;
  totalUnallocated: Money;
  unpaidCount: number;
  partiallyPaidCount: number;
  paidCount: number;
  overdueCount: number;
};

export type AgencyDetail = AgencyRow & { totals: AgencyTotals };

export type PageRow = {
  id: string;
  code: string;
  name: string;
  /** Owning agency. Null only for legacy pages created before ownership existed. */
  agencyId: string | null;
  agencyName: string | null;
  platform: Platform | null;
  handle: string | null;
  notes: string | null;
  status: RecordStatus;
  createdAt: string;
  updatedAt: string;
};

export type PageDetail = PageRow & {
  /**
   * This page's figures. A campaign on several pages gives each page an equal share of its
   * amounts; sharedCampaignCount says how many of this page's campaigns are shared that way.
   */
  totals: { campaignCount: number; sharedCampaignCount: number; totalCampaignValue: Money; totalOutstanding: Money };
};

export type CampaignPageRef = { id: string; code: string; name: string };

export type CampaignRow = {
  id: string;
  code: string;
  agencyId: string;
  agencyName: string;
  /** First page of the campaign. */
  pageId: string;
  /** Every page's name, comma-separated, for lists and labels. */
  pageName: string;
  /** Every page the campaign runs on, in the order they were chosen. One agreed amount covers them all. */
  pages: CampaignPageRef[];
  name: string | null;
  campaignDate: string;
  description: string | null;
  postUrl: string | null;
  agreedAmount: Money;
  dueDate: string | null;
  remarks: string | null;
  status: TransactionStatus;
  cancelReason: string | null;
  allocatedAmount: Money;
  outstandingAmount: Money;
  paymentStatus: PaymentStatus;
  isOverdue: boolean;
  createdAt: string;
  updatedAt: string;
};

export type AllocationRow = {
  id: string;
  code: string;
  paymentId: string;
  paymentCode: string;
  paymentDate: string;
  campaignId: string;
  campaignCode: string;
  campaignName: string | null;
  campaignDate: string;
  amount: Money;
  status: AllocationStatus;
  reason: string | null;
  createdByName: string | null;
  createdAt: string;
  reversedByName: string | null;
  reversedAt: string | null;
};

export type CampaignDetail = CampaignRow & { allocations: AllocationRow[] };

export type AgencyGroup = {
  agencyId: string;
  agencyName: string;
  campaignCount: number;
  totalCampaignValue: Money;
  totalAllocated: Money;
  totalOutstanding: Money;
  campaigns: CampaignRow[];
};

export type PaymentRow = {
  id: string;
  code: string;
  agencyId: string;
  agencyName: string;
  paymentDate: string;
  amountReceived: Money;
  paymentMode: PaymentMode | null;
  bankAccount: string | null;
  utr: string | null;
  remarks: string | null;
  status: TransactionStatus;
  cancelReason: string | null;
  allocatedAmount: Money;
  unallocatedAmount: Money;
  createdAt: string;
  updatedAt: string;
};

export type PaymentDetail = PaymentRow & { allocations: AllocationRow[] };

export type AgencyOutstandingRow = { agencyId: string; agencyName: string; totalOutstanding: Money; totalCampaignValue: Money; campaignCount: number };

/** Dashboard payload (PRD 10). Campaign figures follow campaign date, payment figures follow payment date. */
export type MonthlyTrendRow = { month: string; booked: Money; received: Money };
export type PageBreakdownRow = { pageId: string; pageName: string; totalCampaignValue: Money; totalOutstanding: Money };

export type Dashboard = {
  range: { from: string | null; to: string | null; label: string };
  totals: SummaryTotals;
  agencyOutstanding: AgencyOutstandingRow[];
  topAgenciesByValue: AgencyOutstandingRow[];
  /** Last 12 months ending at the range end (or this month): booked by campaign date, received by payment date. */
  monthlyTrend: MonthlyTrendRow[];
  /** Top 10 pages by campaign value in range. */
  pageBreakdown: PageBreakdownRow[];
};

export type SummaryTotals = {
  totalCampaignValue: Money;
  totalAllocated: Money;
  totalOutstanding: Money;
  totalUnallocated: Money;
  totalOverdue: Money;
  campaignCount: number;
  unpaidCount: number;
  partiallyPaidCount: number;
  paidCount: number;
  overdueCount: number;
  receivedThisMonth: Money;
  receivedThisFinancialYear: Money;
};

/** Standard API error body. `field` points the UI at the input to highlight. */
export type ApiErrorBody = {
  error: {
    code: string;
    message: string;
    field?: string;
    details?: Record<string, unknown>;
  };
};
