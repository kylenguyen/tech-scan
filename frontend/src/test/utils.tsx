import type { ReactElement } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, type RenderResult } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { vi } from "vitest";
import { AuthProvider } from "../auth";
import type { Me } from "../api/types";

export type MockResponse = { status: number; body?: unknown };

export function json(body: unknown, status = 200): MockResponse {
  return { status, body };
}

export type MockCall = { method: string; url: string; body: unknown };

function requestPath(input: RequestInfo | URL): string {
  if (typeof input === "string") return input;
  if (input instanceof URL) return input.pathname + input.search;
  const url = new URL(input.url);
  return url.pathname + url.search;
}

export function mockApi(routes: Record<string, MockResponse | ((call: MockCall) => MockResponse)>): {
  calls: MockCall[];
} {
  const calls: MockCall[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      const url = requestPath(input);
      const method = (init?.method ?? "GET").toUpperCase();
      let body: unknown = null;
      if (typeof init?.body === "string") {
        try {
          body = JSON.parse(init.body);
        } catch {
          body = null;
        }
      }
      const call: MockCall = { method, url, body };
      calls.push(call);
      const path = url.split("?")[0];
      const route = routes[`${method} ${url}`] ?? routes[`${method} ${path}`];
      if (route === undefined) {
        return new Response(JSON.stringify({ detail: `Not mocked: ${method} ${url}` }), {
          status: 404,
          headers: { "Content-Type": "application/json" },
        });
      }
      const response = typeof route === "function" ? route(call) : route;
      if (response.status === 204) return new Response(null, { status: 204 });
      return new Response(JSON.stringify(response.body ?? null), {
        status: response.status,
        headers: { "Content-Type": "application/json" },
      });
    }),
  );
  return { calls };
}

export function renderWithProviders(
  ui: ReactElement,
  opts: { route?: string; path?: string } = {},
): RenderResult {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const content = opts.path ? (
    <Routes>
      <Route path={opts.path} element={ui} />
    </Routes>
  ) : (
    ui
  );
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[opts.route ?? "/"]}>
        <AuthProvider>{content}</AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

export const fixtures: {
  me: Me;
  viewer: Me;
} = {
  me: { id: 1, username: "kyle", role: "reviewer" },
  viewer: { id: 2, username: "ana", role: "viewer" },
};
