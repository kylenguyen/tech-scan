import { createContext, useContext, useEffect, useState, type JSX, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Navigate, useLocation } from "react-router-dom";
import { SgdsSpinner } from "@govtechsg/sgds-web-component/react";
import { api, ApiError, setSessionEndedHandler } from "./api/client";
import type { Me } from "./api/types";
import { ErrorState } from "./components/common";

type AuthValue = {
  user: Me | null;
  loading: boolean;
  error: unknown;
  retry(): void;
  sessionEnded: boolean;
  signIn(username: string, password: string): Promise<void>;
  signOut(): Promise<void>;
};

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider(props: { children: ReactNode }): JSX.Element {
  const queryClient = useQueryClient();
  const [signedOut, setSignedOut] = useState(false);
  const [sessionEnded, setSessionEnded] = useState(false);
  const query = useQuery({ queryKey: ["me"], queryFn: api.me, retry: false });
  const refused = query.error instanceof ApiError && query.error.status === 401;
  const user = signedOut || refused ? null : (query.data ?? null);
  const loading = query.isPending || (query.data === undefined && query.isFetching);
  const error = query.data === undefined && !signedOut && !refused ? query.error : null;

  useEffect(() => {
    setSessionEndedHandler(() => {
      queryClient.setQueryData(["me"], null);
      setSessionEnded(true);
    });
    return () => setSessionEndedHandler(() => {});
  }, [queryClient]);

  function retry(): void {
    void query.refetch();
  }

  async function signIn(username: string, password: string): Promise<void> {
    const me = await api.login(username, password);
    queryClient.setQueryData(["me"], me);
    setSignedOut(false);
    setSessionEnded(false);
  }

  async function signOut(): Promise<void> {
    await api.logout();
    queryClient.clear();
    queryClient.setQueryData(["me"], null);
    setSignedOut(true);
    setSessionEnded(false);
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        error,
        retry,
        sessionEnded,
        signIn,
        signOut,
      }}
    >
      {props.children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthValue {
  const value = useContext(AuthContext);
  if (value === null) throw new Error("useAuth must be used within AuthProvider");
  return value;
}

export function RequireAuth(props: { children: ReactNode }): JSX.Element {
  const { user, loading, error, retry } = useAuth();
  const location = useLocation();
  if (loading) return <SgdsSpinner label="Loading" />;
  if (error !== null) {
    return (
      <main className="ts-container">
        <ErrorState error={error} onRetry={retry} />
      </main>
    );
  }
  if (!user) {
    return (
      <Navigate
        to={
          "/login?next=" +
          encodeURIComponent(location.pathname + location.search + location.hash)
        }
        replace
      />
    );
  }
  return <>{props.children}</>;
}
