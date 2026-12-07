"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Check, Minus } from "lucide-react";
import { PERMISSION_AREAS, type Paginated, type UserDetail, type UserSummary } from "@taggify/shared";
import { PageHeader } from "@/components/app/page-header";
import { DeniedState, EmptyState, ErrorState, ListSkeleton } from "@/components/app/states";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";

/** Access & Permissions (PRD 3): one matrix of every Admin against every permission area. */
export default function PermissionsPage() {
  const { isSuperAdmin } = useAuth();
  const admins = useQuery({
    queryKey: ["users", "admins-with-permissions"],
    queryFn: async () => {
      const list = await api.get<Paginated<UserSummary>>("/api/users", { role: "admin", pageSize: 200, sort: "name", dir: "asc" });
      return Promise.all(list.items.map((u) => api.get<UserDetail>(`/api/users/${u.id}`)));
    },
    enabled: isSuperAdmin,
  });
  if (!isSuperAdmin) return <DeniedState />;
  const areas = PERMISSION_AREAS.filter((a) => !a.superAdminOnly);

  return (
    <>
      <PageHeader title="Access & Permissions" description="Every Admin against every permission area. Super Admins hold everything." />
      <p className="text-small text-muted-foreground">Super Admins hold every permission. Tap an Admin to change theirs.</p>
      {admins.isPending ? <ListSkeleton /> : admins.isError ? <ErrorState error={admins.error} onRetry={() => admins.refetch()} /> : admins.data.length === 0 ? (
        <EmptyState message="No Admin users yet." />
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="bg-muted/60 text-left text-th uppercase text-muted-foreground">
              <tr>
                <th scope="col" className="px-3 py-2 font-medium">Admin</th>
                {areas.map((a) => <th key={a.key} scope="col" className="px-2 py-2 text-center font-medium">{a.label}</th>)}
              </tr>
            </thead>
            <tbody>
              {admins.data.map((u) => (
                <tr key={u.id} className="border-t border-border">
                  <td className="px-3 py-2">
                    <Link href={`/users/${u.id}`} className="font-medium text-primary-text hover:underline">{u.name}</Link>
                    <span className="block text-xs text-muted-foreground">{u.status === "active" ? u.email : `${u.status}`}</span>
                  </td>
                  {areas.map((a) => {
                    const held = a.permissions.filter((p) => u.permissions.includes(p.key));
                    const label = held.length === 0 ? "none" : held.length === a.permissions.length ? "all" : held.map((p) => p.label).join(", ");
                    return (
                      <td key={a.key} className="px-2 py-2 text-center text-xs">
                        {held.length === 0 ? <Minus className="mx-auto size-4 text-muted-foreground" aria-label="none" /> : held.length === a.permissions.length ? <Check className="mx-auto size-4 text-success" aria-label="all" /> : <span>{label}</span>}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
