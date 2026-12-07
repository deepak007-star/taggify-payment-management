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
      <PageHeader title="Reports" description="Filtered views of campaigns and payments, exportable to Excel, PDF and CSV." />
      <ul className="card divide-y divide-divider overflow-hidden">
        {REPORT_TYPES.map((t) => (
          <li key={t}>
            <Link href={`/reports/${t}`} className="flex min-h-16 items-center gap-3 px-5 py-4 hover:bg-accent">
              <span className="min-w-0 flex-1">
                <span className="block text-body-strong">{REPORT_META[t].title}</span>
                <span className="block text-small text-muted-foreground">{REPORT_META[t].description}</span>
              </span>
              <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
