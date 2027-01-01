import type { JSX } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { shouldRetry } from "./api/client";
import { AuthProvider, RequireAuth } from "./auth";
import { AppShell } from "./components/AppShell";
import LoginPage from "./pages/LoginPage";
import SourcesPage from "./pages/SourcesPage";
import TechnologiesPage from "./pages/TechnologiesPage";
import TechnologyPage from "./pages/TechnologyPage";
import WeeklyListPage from "./pages/WeeklyListPage";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, retry: shouldRetry, retryDelay: 500 },
  },
});

export function AppRoutes(): JSX.Element {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route
        element={
          <RequireAuth>
            <AppShell />
          </RequireAuth>
        }
      >
        <Route path="/" element={<WeeklyListPage />} />
        <Route path="/technologies" element={<TechnologiesPage />} />
        <Route path="/technologies/:id" element={<TechnologyPage />} />
        <Route path="/sources" element={<SourcesPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App(): JSX.Element {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter useTransitions={false}>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
