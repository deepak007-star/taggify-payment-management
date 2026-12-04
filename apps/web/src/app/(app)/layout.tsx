"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/shell/app-shell";
import { AuthProvider, useMeQuery } from "@/lib/auth";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const me = useMeQuery();

  useEffect(() => {
    if (me.isSuccess && me.data === null) router.replace("/login");
  }, [me.isSuccess, me.data, router]);

  if (me.isPending) {
    return (
      <div className="flex min-h-dvh items-center justify-center text-sm text-muted-foreground" aria-busy>
        Loading…
      </div>
    );
  }
  if (me.isError) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 px-4 text-center">
        <p className="text-sm">Could not reach the server.</p>
        <button type="button" onClick={() => me.refetch()} className="h-10 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground">
          Retry
        </button>
      </div>
    );
  }
  if (!me.data) return null;

  return (
    <AuthProvider me={me.data}>
      <AppShell>{children}</AppShell>
    </AuthProvider>
  );
}
