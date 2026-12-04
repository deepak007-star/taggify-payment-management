import type { PermissionKey } from "@taggify/shared";
import {
  Building2,
  CircleUserRound,
  FileText,
  Home,
  IndianRupee,
  LayoutGrid,
  Megaphone,
  ScrollText,
  Settings,
  ShieldCheck,
  Users,
  type LucideIcon,
} from "lucide-react";

export type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Any one of these permissions shows the item. Empty = always. */
  anyOf?: PermissionKey[];
  superAdminOnly?: boolean;
  /** Not built yet; shown in More with a "soon" marker. */
  soon?: boolean;
};

export const NAV: NavItem[] = [
  { href: "/", label: "Home", icon: Home },
  { href: "/campaigns", label: "Campaigns", icon: Megaphone, anyOf: ["campaign.view"] },
  { href: "/payments", label: "Payments", icon: IndianRupee, anyOf: ["payment.view"] },
  { href: "/agencies", label: "Agencies", icon: Building2, anyOf: ["agency.view"] },
  { href: "/pages", label: "Pages", icon: LayoutGrid, anyOf: ["page.view"] },
  { href: "/reports", label: "Reports", icon: FileText, anyOf: ["report.view"] },
  { href: "/users", label: "Users", icon: Users, superAdminOnly: true },
  { href: "/permissions", label: "Access & Permissions", icon: ShieldCheck, superAdminOnly: true },
  { href: "/audit", label: "Audit Logs", icon: ScrollText, superAdminOnly: true },
  { href: "/settings", label: "Business Settings", icon: Settings },
];

export const ACCOUNT_ICON = CircleUserRound;

/** Bottom bar slots (DESIGN.md §4.2): Home, module, Add, module, More. */
export function bottomBarItems(isSuperAdmin: boolean): NavItem[] {
  return isSuperAdmin
    ? [NAV[0]!, NAV.find((n) => n.href === "/users")!, NAV.find((n) => n.href === "/audit")!]
    : [NAV[0]!, NAV.find((n) => n.href === "/campaigns")!, NAV.find((n) => n.href === "/payments")!];
}
