"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { REPORT_META, REPORT_TYPES } from "@taggify/shared";
import { PageHeader } from "@/components/app/page-header";
import { DeniedState } from "@/components/app/states";
import { useAuth } from "@/lib/auth";

/** Reports (PRD 11): a plain list of the seven reports. Tapping one opens its filters and preview. */
export default function ReportsPage() {
  const { can } = useAuth();
  if (!can("report.view")) return <DeniedState />;
  return (
    <>
      <PageHeader title="Reports" />
      <ul className="glass rounded-3xl px-4 py-1">
        {REPORT_TYPES.map((t) => (
          <li key={t} className="border-b border-border">
            <Link href={`/reports/${t}`} className="flex min-h-16 items-center gap-3 py-3 hover:bg-muted/60">
              <span className="min-w-0 flex-1">
                <span className="block font-medium">{REPORT_META[t].title}</span>
                <span className="block text-sm text-muted-foreground">{REPORT_META[t].description}</span>
              </span>
              <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
