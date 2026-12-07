"use client";

import { useCallback, useSyncExternalStore } from "react";

/** Sidebar collapsed state, remembered per browser. */
const KEY = "taggify.sidebar.collapsed";
const listeners = new Set<() => void>();

function subscribe(cb: () => void) {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => e.key === KEY && cb();
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
}

export function useSidebarCollapsed(): [boolean, () => void] {
  const collapsed = useSyncExternalStore(
    subscribe,
    () => window.localStorage.getItem(KEY) === "1",
    () => false,
  );
  const toggle = useCallback(() => {
    window.localStorage.setItem(KEY, window.localStorage.getItem(KEY) === "1" ? "0" : "1");
    listeners.forEach((l) => l());
  }, []);
  return [collapsed, toggle];
}
