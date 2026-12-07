"use client";

import { useCallback } from "react";
import { useSearchParams } from "next/navigation";

/** Search, filters, sort and pagination live in the URL so lists survive back navigation and sharing. */
export function useListParams() {
  const params = useSearchParams();

  const get = useCallback((key: string) => params.get(key) ?? undefined, [params]);

  const set = useCallback(
    (patch: Record<string, string | number | boolean | undefined | null>, options: { resetPage?: boolean } = {}) => {
      // Read the live URL, not the hook value: the hook updates in a transition, so two
      // quick changes in a row would otherwise drop the first.
      const next = new URLSearchParams(window.location.search);
      for (const [k, v] of Object.entries(patch)) {
        if (v === undefined || v === null || v === "" || v === false) next.delete(k);
        else next.set(k, String(v));
      }
      if (options.resetPage !== false && !("page" in patch)) next.delete("page");
      const qs = next.toString();
      // A shallow URL update: Next.js picks it up in useSearchParams without a route
      // transition, so the list refetches at once instead of after a server round-trip.
      window.history.replaceState(null, "", qs ? `${window.location.pathname}?${qs}` : window.location.pathname);
    },
    [],
  );

  return { params, get, set };
}
