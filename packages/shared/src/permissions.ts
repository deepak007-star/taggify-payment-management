/** Roles. Super Admin holds every permission implicitly; Admin permissions are granted per user. */
export const ROLES = ["super_admin", "admin"] as const;
export type Role = (typeof ROLES)[number];

/** Permission areas and keys from PRD section 4.3. */
export const PERMISSION_AREAS = [
  {
    key: "users",
    label: "Users and access",
    superAdminOnly: true,
    permissions: [
      { key: "user.view", label: "View" },
      { key: "user.create", label: "Create" },
      { key: "user.edit", label: "Edit" },
      { key: "user.deactivate", label: "Deactivate" },
      { key: "user.delete", label: "Delete" },
      { key: "permissions.manage", label: "Manage permissions" },
    ],
  },
  {
    key: "agencies",
    label: "Agencies",
    superAdminOnly: false,
    permissions: [
      { key: "agency.view", label: "View" },
      { key: "agency.create", label: "Create" },
      { key: "agency.edit", label: "Edit" },
      { key: "agency.delete", label: "Delete" },
    ],
  },
  {
    key: "pages",
    label: "Pages",
    superAdminOnly: false,
    permissions: [
      { key: "page.view", label: "View" },
      { key: "page.create", label: "Create" },
      { key: "page.edit", label: "Edit" },
      { key: "page.delete", label: "Delete" },
    ],
  },
  {
    key: "campaigns",
    label: "Campaigns",
    superAdminOnly: false,
    permissions: [
      { key: "campaign.view", label: "View" },
      { key: "campaign.create", label: "Create" },
      { key: "campaign.edit", label: "Edit" },
      { key: "campaign.delete", label: "Cancel" },
    ],
  },
  {
    key: "payments",
    label: "Payments",
    superAdminOnly: false,
    permissions: [
      { key: "payment.view", label: "View" },
      { key: "payment.create", label: "Create" },
      { key: "payment.edit", label: "Edit" },
      { key: "payment.delete", label: "Cancel" },
    ],
  },
  {
    key: "allocations",
    label: "Allocations",
    superAdminOnly: false,
    permissions: [
      { key: "allocation.view", label: "View" },
      { key: "allocation.create", label: "Create" },
      { key: "allocation.edit", label: "Edit" },
      { key: "allocation.reverse", label: "Reverse" },
    ],
  },
  {
    key: "reports",
    label: "Reports",
    superAdminOnly: false,
    permissions: [
      { key: "report.view", label: "View" },
      { key: "report.export", label: "Export" },
    ],
  },
  {
    key: "attachments",
    label: "Attachments",
    superAdminOnly: false,
    permissions: [
      { key: "attachment.view", label: "View" },
      { key: "attachment.upload", label: "Upload" },
      { key: "attachment.delete", label: "Delete" },
    ],
  },
] as const;

export type PermissionKey =
  (typeof PERMISSION_AREAS)[number]["permissions"][number]["key"];

export const ALL_PERMISSIONS: readonly PermissionKey[] = PERMISSION_AREAS.flatMap(
  (a) => a.permissions.map((p) => p.key),
);

/** Permissions an Admin may be granted. User/access keys are reserved for Super Admin. */
export const ADMIN_GRANTABLE_PERMISSIONS: readonly PermissionKey[] = PERMISSION_AREAS.filter(
  (a) => !a.superAdminOnly,
).flatMap((a) => a.permissions.map((p) => p.key));

export function isPermissionKey(value: string): value is PermissionKey {
  return (ALL_PERMISSIONS as readonly string[]).includes(value);
}

/** One-tap starting points for an Admin's permission set (DESIGN.md 7.5). */
export const PERMISSION_PRESETS: readonly {
  key: string;
  label: string;
  description: string;
  permissions: readonly PermissionKey[];
}[] = [
  {
    key: "full_operations",
    label: "Full operations",
    description: "Everything an Admin can do: agencies, pages, campaigns, payments, allocations, reports and attachments.",
    permissions: ADMIN_GRANTABLE_PERMISSIONS,
  },
  {
    key: "read_only",
    label: "Read only",
    description: "View every business module and reports. No creating, editing or allocating.",
    permissions: [
      "agency.view",
      "page.view",
      "campaign.view",
      "payment.view",
      "allocation.view",
      "report.view",
      "attachment.view",
    ],
  },
  {
    key: "payments_only",
    label: "Payments only",
    description: "Record payments and allocate them. Agencies, pages and campaigns are view only.",
    permissions: [
      "agency.view",
      "page.view",
      "campaign.view",
      "payment.view",
      "payment.create",
      "payment.edit",
      "allocation.view",
      "allocation.create",
      "allocation.edit",
      "allocation.reverse",
      "attachment.view",
      "attachment.upload",
    ],
  },
];
