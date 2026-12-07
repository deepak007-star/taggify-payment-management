"use client";

import { Suspense, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown } from "lucide-react";
import { AUDIT_ENTITIES, formatDateTime, type AuditRow, type Paginated } from "@taggify/shared";
import { PageHeader } from "@/components/app/page-header";
import { DateRangeFilter, FilterSelect, Pagination, RegisterToolbar } from "@/components/app/register-toolbar";
import { DeniedState, EmptyState, ErrorState, ListSkeleton } from "@/components/app/states";
import { useListParams } from "@/hooks/use-list-params";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";

export default function AuditPage() {
  return (
    <Suspense>
      <AuditScreen />
    </Suspense>
  );
}

const ENTITY_LABELS: Record<string, string> = {
  user: "User", permissions: "Permissions", agency: "Agency", page: "Page", campaign: "Campaign", payment: "Payment", allocation: "Allocation", attachment: "Attachment", session: "Sign-in / export",
};

/** Audit log (PRD 12, DESIGN.md §7.6): read-only register; a row expands to before/after values. */
function AuditScreen() {
  const { isSuperAdmin } = useAuth();
  const { get, set } = useListParams();
  const entity = get("entity");
  const recordId = get("recordId");
  const dateFrom = get("dateFrom");
  const dateTo = get("dateTo");
  const page = Number(get("page") ?? 1);

  const list = useQuery({
    queryKey: ["audit", { entity, recordId, dateFrom, dateTo, page }],
    queryFn: () => api.get<Paginated<AuditRow>>("/api/audit", { entity, recordId, dateFrom, dateTo, page, pageSize: 50 }),
    enabled: isSuperAdmin,
    placeholderData: (prev) => prev,
  });
  if (!isSuperAdmin) return <DeniedState />;

  const chips = [
    entity ? { key: "entity", label: ENTITY_LABELS[entity] ?? entity, onRemove: () => set({ entity: undefined }) } : null,
    recordId ? { key: "recordId", label: `Record ${recordId}`, onRemove: () => set({ recordId: undefined }) } : null,
    dateFrom || dateTo ? { key: "date", label: "Date range", onRemove: () => set({ dateFrom: undefined, dateTo: undefined }) } : null,
  ].filter(Boolean) as { key: string; label: string; onRemove: () => void }[];

  return (
    <>
      <PageHeader title="Audit Logs" description="Who changed what, when, and why." />
      <RegisterToolbar
        search={recordId}
        onSearch={(v) => set({ recordId: v.trim().toUpperCase() || undefined })}
        searchPlaceholder="Record ID, e.g. PAY-0031"
        filterCount={chips.length}
        chips={chips}
        filters={
          <>
            <FilterSelect id="f-entity" label="Record type" value={entity} onChange={(v) => set({ entity: v })} options={AUDIT_ENTITIES.map((e) => ({ value: e, label: ENTITY_LABELS[e] ?? e }))} />
            <DateRangeFilter from={dateFrom} to={dateTo} onChange={(f, t) => set({ dateFrom: f, dateTo: t })} />
          </>
        }
      />
      {list.isPending ? <ListSkeleton /> : list.isError ? <ErrorState error={list.error} onRetry={() => list.refetch()} /> : list.data.items.length === 0 ? <EmptyState message="No audit entries match." /> : (
        <>
          <ul className="card divide-y divide-divider overflow-hidden px-5">
            {list.data.items.map((e) => <AuditEntry key={e.id} e={e} />)}
          </ul>
          <Pagination page={page} pageSize={50} total={list.data.total} onPage={(p) => set({ page: p }, { resetPage: false })} />
        </>
      )}
    </>
  );
}

function AuditEntry({ e }: { e: AuditRow }) {
  const [open, setOpen] = useState(false);
  const hasDetail = (e.before && Object.keys(e.before as object).length > 0) || (e.after && Object.keys(e.after as object).length > 0) || e.reason;
  return (
    <li className="border-b border-border">
      <button type="button" onClick={() => hasDetail && setOpen((v) => !v)} className={cn("flex w-full items-start gap-3 py-3 text-left", hasDetail && "hover:bg-accent")} aria-expanded={open}>
        <div className="min-w-0 flex-1">
          <p className="truncate">
            <span className="font-medium">{e.actorName ?? "System"}</span>
            <span className="text-muted-foreground"> · {e.action.replace(/_/g, " ")} · {ENTITY_LABELS[e.entity] ?? e.entity}</span>
            {e.recordCode && <span className="ml-1 font-mono text-sm">{e.recordCode}</span>}
          </p>
          <p className="mt-0.5 font-mono text-xs text-muted-foreground">{formatDateTime(e.createdAt)}{e.ip && ` · ${e.ip}`}</p>
        </div>
        {hasDetail && <ChevronDown className={cn("mt-1 size-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")} aria-hidden />}
      </button>
      {open && (
        <div className="grid grid-cols-1 gap-3 pb-3 sm:grid-cols-2">
          {e.reason && <p className="text-sm sm:col-span-2"><span className="text-muted-foreground">Reason: </span>{e.reason}</p>}
          <Values title="Before" value={e.before} other={e.after} />
          <Values title="After" value={e.after} other={e.before} />
        </div>
      )}
    </li>
  );
}

function Values({ title, value, other }: { title: string; value: unknown; other: unknown }) {
  if (!value || typeof value !== "object" || Object.keys(value as object).length === 0) return <div><p className="text-caption font-normal text-muted-foreground">{title}</p><p className="text-small text-muted-foreground">—</p></div>;
  const o = (other && typeof other === "object" ? other : {}) as Record<string, unknown>;
  return (
    <div>
      <p className="text-caption font-normal text-muted-foreground">{title}</p>
      <dl className="mt-1 rounded-md border border-border text-sm">
        {Object.entries(value as Record<string, unknown>).map(([k, v]) => {
          const changed = JSON.stringify(o[k]) !== JSON.stringify(v);
          return (
            <div key={k} className={cn("flex justify-between gap-3 border-b border-border px-2 py-1 last:border-0", changed && "bg-warning-subtle/60")}>
              <dt className="text-muted-foreground">{k}</dt>
              <dd className="max-w-[60%] truncate text-right font-mono text-xs">{typeof v === "object" ? JSON.stringify(v) : String(v)}</dd>
            </div>
          );
        })}
      </dl>
    </div>
  );
}
