"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { AuthUser, UserRole } from "@sparepulse/shared";
import {
  getMe,
  getStoredToken,
  logoutAccount,
  setStoredToken,
  type AuthSessionResponse,
} from "@/lib/api";

interface AuthContextValue {
  user: AuthUser | null;
  organization: Record<string, unknown> | null;
  isLoading: boolean;
  setSession: (session: AuthSessionResponse) => void;
  signOut: () => Promise<void>;
}

const AuthContext = React.createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const [hasToken, setHasToken] = React.useState(false);

  React.useEffect(() => {
    setHasToken(Boolean(getStoredToken()));
  }, []);

  const meQuery = useQuery({
    queryKey: ["auth-me", hasToken],
    queryFn: getMe,
    enabled: hasToken,
    retry: false,
  });

  React.useEffect(() => {
    if (meQuery.isError) {
      setStoredToken(null);
      setHasToken(false);
    }
  }, [meQuery.isError]);

  const setSession = React.useCallback(
    (session: AuthSessionResponse) => {
      setStoredToken(session.token);
      setHasToken(true);
      queryClient.setQueryData(["auth-me", true], {
        user: session.user,
        organization: session.organization,
      });
    },
    [queryClient],
  );

  const signOut = React.useCallback(async () => {
    try {
      await logoutAccount();
    } catch {
      // Clear local session regardless of network errors
    }
    setStoredToken(null);
    setHasToken(false);
    queryClient.clear();
    router.push("/login");
  }, [queryClient, router]);

  const value: AuthContextValue = {
    user: meQuery.data?.user ?? null,
    organization: meQuery.data?.organization ?? null,
    isLoading: hasToken && meQuery.isLoading,
    setSession,
    signOut,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = React.useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}

export function useRequireRole(allowedRoles: UserRole[]) {
  const { user, isLoading } = useAuth();
  const router = useRouter();

  React.useEffect(() => {
    if (isLoading) return;
    if (!user) {
      router.replace("/login");
      return;
    }
    if (!allowedRoles.includes(user.role)) {
      const target =
        user.role === "factory"
          ? "/factory"
          : user.role === "supplier"
            ? "/supplier"
            : "/admin";
      router.replace(target);
    }
  }, [user, isLoading, allowedRoles, router]);

  return {
    user,
    isAuthorized: Boolean(user && allowedRoles.includes(user.role)),
    isLoading,
  };
}
