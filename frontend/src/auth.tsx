import { createContext, useContext, useState, type JSX, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Navigate, useLocation } from "react-router-dom";
import { SgdsSpinner } from "@govtechsg/sgds-web-component/react";
import { api, ApiError } from "./api/client";
import type { Me } from "./api/types";

type AuthValue = {
  user: Me | null;
  loading: boolean;
  isReviewer: boolean;
  signIn(username: string, password: string): Promise<void>;
  signOut(): Promise<void>;
};

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider(props: { children: ReactNode }): JSX.Element {
  const queryClient = useQueryClient();
  const [signedOut, setSignedOut] = useState(false);
  const query = useQuery({ queryKey: ["me"], queryFn: api.me, retry: false });
  const user = signedOut
    ? null
    : query.error instanceof ApiError && query.error.status === 401
      ? null
      : (query.data ?? null);
  const loading = query.isPending;

  async function signIn(username: string, password: string): Promise<void> {
    const me = await api.login(username, password);
    queryClient.setQueryData(["me"], me);
    setSignedOut(false);
  }

  async function signOut(): Promise<void> {
    await api.logout();
    queryClient.clear();
    queryClient.setQueryData(["me"], null);
    setSignedOut(true);
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isReviewer: user?.role === "reviewer",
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
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <SgdsSpinner label="Loading" />;
  if (!user) {
    return (
      <Navigate
        to={"/login?next=" + encodeURIComponent(location.pathname + location.search)}
        replace
      />
    );
  }
  return <>{props.children}</>;
}
