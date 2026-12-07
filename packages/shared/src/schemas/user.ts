import { z } from "zod";
import { ADMIN_GRANTABLE_PERMISSIONS, type PermissionKey } from "../permissions";
import { USER_STATUSES } from "../statuses";
import { listQuerySchema, requiredText } from "./common";

const grantablePermission = z
  .string()
  .refine(
    (k): k is PermissionKey => (ADMIN_GRANTABLE_PERMISSIONS as readonly string[]).includes(k),
    "Unknown or non-grantable permission",
  );

export const createUserSchema = z.object({
  name: requiredText(120, "Enter the user's name"),
  email: z.string().trim().toLowerCase().email("Enter a valid email address"),
  password: z.string().min(10, "Use at least 10 characters"),
  role: z.enum(["super_admin", "admin"]),
  permissions: z.array(grantablePermission).default([]),
});
export type CreateUserInput = z.infer<typeof createUserSchema>;

export const updateUserSchema = z.object({
  name: requiredText(120, "Enter the user's name").optional(),
  email: z.string().trim().toLowerCase().email("Enter a valid email address").optional(),
  password: z.string().min(10, "Use at least 10 characters").optional(),
  /** Super Admin only. Promoting to Super Admin clears the per-area permissions (they hold all). */
  role: z.enum(["super_admin", "admin"]).optional(),
});
export type UpdateUserInput = z.infer<typeof updateUserSchema>;

export const setUserStatusSchema = z.object({
  status: z.enum(USER_STATUSES),
  reason: z.string().trim().max(500).optional(),
});
export type SetUserStatusInput = z.infer<typeof setUserStatusSchema>;

export const setPermissionsSchema = z.object({
  permissions: z.array(grantablePermission),
});
export type SetPermissionsInput = z.infer<typeof setPermissionsSchema>;

export const userListQuerySchema = listQuerySchema.extend({
  status: z.enum(USER_STATUSES).optional(),
  role: z.enum(["super_admin", "admin"]).optional(),
});
export type UserListQuery = z.infer<typeof userListQuerySchema>;
