"use client";
import { createContext, useCallback, useState, type ReactNode } from "react";
import { ConvexReactClient, ConvexProviderWithAuth } from "convex/react";
import {
  AuthKitProvider,
  useAuth,
  useAccessToken,
} from "@workos-inc/authkit-nextjs/components";
export const BackendEnabled = createContext(false);
function useWorkOS() {
  const { user, loading } = useAuth();
  const { getAccessToken, refresh } = useAccessToken();
  const fetchAccessToken = useCallback(
    async ({ forceRefreshToken }: { forceRefreshToken: boolean }) => {
      if (!user) return null;
      try {
        return (
          (forceRefreshToken ? await refresh() : await getAccessToken()) ?? null
        );
      } catch {
        return null;
      }
    },
    [user, getAccessToken, refresh],
  );
  return { isLoading: loading, isAuthenticated: !!user, fetchAccessToken };
}
export function Providers({
  children,
  enabled,
}: {
  children: ReactNode;
  enabled: boolean;
}) {
  if (!enabled || !process.env.NEXT_PUBLIC_CONVEX_URL) return children;
  return <Connected>{children}</Connected>;
}
function Connected({ children }: { children: ReactNode }) {
  const [client] = useState(
    () => new ConvexReactClient(process.env.NEXT_PUBLIC_CONVEX_URL!),
  );
  return (
    <AuthKitProvider>
      <ConvexProviderWithAuth client={client} useAuth={useWorkOS}>
        <BackendEnabled.Provider value={true}>
          {children}
        </BackendEnabled.Provider>
      </ConvexProviderWithAuth>
    </AuthKitProvider>
  );
}
