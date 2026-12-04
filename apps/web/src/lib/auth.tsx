"use client";

import { createContext, useContext, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { Me, PermissionKey } from "@taggify/shared";
import { api, isApiError } from "./api";

export const ME_QUERY_KEY = ["auth", "me"] as const;

export function useMeQuery() {
  return useQuery({
    queryKey: ME_QUERY_KEY,
    queryFn: async () => {
      try {
        return await api.get<Me>("/api/auth/me");
      } catch (err) {
        if (isApiError(err) && err.status === 401) return null;
        throw err;
      }
    },
    staleTime: 60_000,
    retry: false,
  });
}

type AuthContextValue = {
  me: Me;
  can: (...keys: PermissionKey[]) => boolean;
  isSuperAdmin: boolean;
};

const AuthContext = createContext<AuthContextValue | null>(null);

/** Wraps signed-in screens; the (app) layout guarantees `me` is present. */
export function AuthProvider({ me, children }: { me: Me; children: ReactNode }) {
  const set = new Set(me.permissions);
  const value: AuthContextValue = {
    me,
    can: (...keys) => keys.every((k) => set.has(k)),
    isSuperAdmin: me.user.role === "super_admin",
  };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}

/** Renders children only when the user holds every listed permission. */
export function Can({ keys, children, fallback = null }: { keys: PermissionKey[]; children: ReactNode; fallback?: ReactNode }) {
  const { can } = useAuth();
  return <>{can(...keys) ? children : fallback}</>;
}

export function useSignOut() {
  const queryClient = useQueryClient();
  const router = useRouter();
  return async () => {
    await api.post("/api/auth/logout");
    queryClient.clear();
    router.replace("/login");
  };
}
