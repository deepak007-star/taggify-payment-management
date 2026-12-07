import { sql } from "drizzle-orm";
import {
  check,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

export const roleEnum = pgEnum("role", ["super_admin", "admin"]);
export const userStatusEnum = pgEnum("user_status", ["active", "suspended", "deactivated"]);
export const recordStatusEnum = pgEnum("record_status", ["active", "inactive"]);
export const transactionStatusEnum = pgEnum("transaction_status", ["active", "cancelled"]);
export const allocationStatusEnum = pgEnum("allocation_status", ["active", "reversed"]);
export const platformEnum = pgEnum("platform", ["instagram", "youtube", "facebook", "other"]);
export const paymentModeEnum = pgEnum("payment_mode", [
  "neft",
  "rtgs",
  "imps",
  "upi",
  "bank_transfer",
  "cheque",
  "cash",
  "other",
]);

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
};

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    email: text("email").notNull(),
    passwordHash: text("password_hash").notNull(),
    role: roleEnum("role").notNull(),
    status: userStatusEnum("status").notNull().default("active"),
    /** Soft delete: the login is released but the identity stays for history and audit. */
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
    createdById: uuid("created_by_id"),
    ...timestamps,
  },
  (t) => [
    // Only one live account per email; deleted accounts release the address.
    uniqueIndex("users_email_live_idx").on(t.email).where(sql`${t.deletedAt} IS NULL`),
  ],
);

export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** SHA-256 of the cookie token; the raw token is never stored. */
    tokenHash: text("token_hash").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
    userAgent: text("user_agent"),
    ip: text("ip"),
  },
  (t) => [uniqueIndex("sessions_token_hash_idx").on(t.tokenHash), index("sessions_user_idx").on(t.userId)],
);

export const userPermissions = pgTable(
  "user_permissions",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    permissionKey: text("permission_key").notNull(),
    grantedById: uuid("granted_by_id").references(() => users.id),
    grantedAt: timestamp("granted_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.permissionKey] })],
);

export const agencies = pgTable(
  "agencies",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Human ID such as AGY-0001, assigned from a sequence and never changed. */
    code: text("code").notNull().unique(),
    name: text("name").notNull(),
    normalisedName: text("normalised_name").notNull(),
    contactPerson: text("contact_person"),
    email: text("email"),
    phone: text("phone"),
    notes: text("notes"),
    status: recordStatusEnum("status").notNull().default("active"),
    /** Set when this agency was merged into another; its records now live there. */
    mergedIntoId: uuid("merged_into_id"),
    createdById: uuid("created_by_id").references(() => users.id),
    ...timestamps,
  },
  (t) => [index("agencies_normalised_name_idx").on(t.normalisedName), index("agencies_name_idx").on(t.name)],
);

export const pages = pgTable(
  "pages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    code: text("code").notNull().unique(),
    /** Owning agency: a page belongs to exactly one agency. Nullable only for pre-ownership rows. */
    agencyId: uuid("agency_id").references(() => agencies.id),
    name: text("name").notNull(),
    platform: platformEnum("platform"),
    handle: text("handle"),
    notes: text("notes"),
    status: recordStatusEnum("status").notNull().default("active"),
    createdById: uuid("created_by_id").references(() => users.id),
    ...timestamps,
  },
  (t) => [index("pages_name_idx").on(t.name), index("pages_agency_idx").on(t.agencyId)],
);

export const campaigns = pgTable(
  "campaigns",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    code: text("code").notNull().unique(),
    agencyId: uuid("agency_id")
      .notNull()
      .references(() => agencies.id),
    pageId: uuid("page_id")
      .notNull()
      .references(() => pages.id),
    name: text("name"),
    campaignDate: date("campaign_date").notNull(),
    description: text("description"),
    postUrl: text("post_url"),
    agreedAmount: numeric("agreed_amount", { precision: 14, scale: 2 }).notNull(),
    dueDate: date("due_date"),
    remarks: text("remarks"),
    status: transactionStatusEnum("status").notNull().default("active"),
    cancelReason: text("cancel_reason"),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    cancelledById: uuid("cancelled_by_id").references(() => users.id),
    createdById: uuid("created_by_id").references(() => users.id),
    ...timestamps,
  },
  (t) => [
    index("campaigns_agency_idx").on(t.agencyId),
    index("campaigns_page_idx").on(t.pageId),
    index("campaigns_date_idx").on(t.campaignDate),
    index("campaigns_due_date_idx").on(t.dueDate),
    check("campaigns_agreed_amount_positive", sql`${t.agreedAmount} > 0`),
  ],
);

/**
 * Every page a campaign runs on. A campaign has one agreed amount however many pages it
 * uses; campaigns.page_id keeps the first page so single-page queries stay simple.
 */
export const campaignPages = pgTable(
  "campaign_pages",
  {
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "cascade" }),
    pageId: uuid("page_id")
      .notNull()
      .references(() => pages.id),
    position: integer("position").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.campaignId, t.pageId] }), index("campaign_pages_page_idx").on(t.pageId)],
);

export const payments = pgTable(
  "payments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    code: text("code").notNull().unique(),
    agencyId: uuid("agency_id")
      .notNull()
      .references(() => agencies.id),
    paymentDate: date("payment_date").notNull(),
    amountReceived: numeric("amount_received", { precision: 14, scale: 2 }).notNull(),
    paymentMode: paymentModeEnum("payment_mode"),
    bankAccount: text("bank_account"),
    utr: text("utr"),
    remarks: text("remarks"),
    status: transactionStatusEnum("status").notNull().default("active"),
    cancelReason: text("cancel_reason"),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    cancelledById: uuid("cancelled_by_id").references(() => users.id),
    createdById: uuid("created_by_id").references(() => users.id),
    ...timestamps,
  },
  (t) => [
    index("payments_agency_idx").on(t.agencyId),
    index("payments_date_idx").on(t.paymentDate),
    index("payments_utr_idx").on(t.utr),
    check("payments_amount_positive", sql`${t.amountReceived} > 0`),
  ],
);

export const paymentAllocations = pgTable(
  "payment_allocations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    code: text("code").notNull().unique(),
    paymentId: uuid("payment_id")
      .notNull()
      .references(() => payments.id),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id),
    amount: numeric("amount", { precision: 14, scale: 2 }).notNull(),
    status: allocationStatusEnum("status").notNull().default("active"),
    reason: text("reason"),
    createdById: uuid("created_by_id").references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    reversedById: uuid("reversed_by_id").references(() => users.id),
    reversedAt: timestamp("reversed_at", { withTimezone: true }),
  },
  (t) => [
    index("allocations_payment_idx").on(t.paymentId),
    index("allocations_campaign_idx").on(t.campaignId),
    check("allocations_amount_positive", sql`${t.amount} > 0`),
  ],
);

export const attachments = pgTable(
  "attachments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    paymentId: uuid("payment_id")
      .notNull()
      .references(() => payments.id),
    fileName: text("file_name").notNull(),
    mimeType: text("mime_type").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    /** Path relative to the uploads root; never the original file name. */
    storageKey: text("storage_key").notNull(),
    uploadedById: uuid("uploaded_by_id").references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    deletedById: uuid("deleted_by_id").references(() => users.id),
  },
  (t) => [index("attachments_payment_idx").on(t.paymentId)],
);

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    actorId: uuid("actor_id").references(() => users.id),
    actorName: text("actor_name"),
    entity: text("entity").notNull(),
    recordId: text("record_id").notNull(),
    recordCode: text("record_code"),
    action: text("action").notNull(),
    before: jsonb("before"),
    after: jsonb("after"),
    reason: text("reason"),
    ip: text("ip"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("audit_entity_record_idx").on(t.entity, t.recordId),
    index("audit_created_idx").on(t.createdAt),
    index("audit_actor_idx").on(t.actorId),
  ],
);
