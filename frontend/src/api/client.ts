import type {
  InitiativeDetail,
  InitiativePage,
  InitiativeSummary,
  Me,
  Meta,
  Overview,
  ReviewQueue,
  SourceView,
  TechnologyDetail,
  TechnologyRow,
  WeeklyList,
} from "./types";

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export type LibraryParams = {
  q?: string;
  country?: string;
  readiness?: string;
  tech_area?: string;
  problem?: string;
  label?: string;
  sort?: "priority" | "recent" | "name";
  page?: number;
  page_size?: number;
};

async function request<T>(
  path: string,
  options: { method?: string; body?: unknown } = {},
): Promise<T> {
  const headers: Record<string, string> = {};
  let body: string | undefined;
  if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(options.body);
  }
  const response = await fetch("/api" + path, {
    method: options.method ?? "GET",
    credentials: "same-origin",
    headers,
    body,
  });
  if (!response.ok) {
    let detail: string | undefined;
    try {
      const data = (await response.json()) as { detail?: unknown } | null;
      if (typeof data?.detail === "string") detail = data.detail;
    } catch {
      detail = undefined;
    }
    throw new ApiError(response.status, detail ?? response.statusText);
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

function queryString(params: LibraryParams): string {
  const keys: (keyof LibraryParams)[] = [
    "q",
    "country",
    "readiness",
    "tech_area",
    "problem",
    "label",
    "sort",
    "page",
    "page_size",
  ];
  const parts: string[] = [];
  for (const key of keys) {
    const value = params[key];
    if (value === undefined || value === "") continue;
    parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
  }
  return parts.length > 0 ? "?" + parts.join("&") : "";
}

export const api: {
  login(username: string, password: string): Promise<Me>;
  logout(): Promise<void>;
  me(): Promise<Me>;
  meta(): Promise<Meta>;
  overview(): Promise<Overview>;
  initiatives(params: LibraryParams): Promise<InitiativePage>;
  initiative(id: number): Promise<InitiativeDetail>;
  queue(): Promise<ReviewQueue>;
  label(
    id: number,
    body: { label: string; reason_code?: string | null; note?: string | null },
  ): Promise<InitiativeSummary>;
  undoLabel(id: number): Promise<InitiativeSummary>;
  weeklyList(week: string | null): Promise<WeeklyList>;
  technologies(): Promise<{ technologies: TechnologyRow[] }>;
  technology(id: number): Promise<TechnologyDetail>;
  sources(): Promise<{ sources: SourceView[] }>;
} = {
  login(username, password) {
    return request<Me>("/auth/login", { method: "POST", body: { username, password } });
  },
  logout() {
    return request<void>("/auth/logout", { method: "POST" });
  },
  me() {
    return request<Me>("/auth/me");
  },
  meta() {
    return request<Meta>("/meta");
  },
  overview() {
    return request<Overview>("/overview");
  },
  initiatives(params) {
    return request<InitiativePage>("/initiatives" + queryString(params));
  },
  initiative(id) {
    return request<InitiativeDetail>(`/initiatives/${id}`);
  },
  queue() {
    return request<ReviewQueue>("/review/queue");
  },
  label(id, body) {
    return request<InitiativeSummary>(`/initiatives/${id}/label`, { method: "POST", body });
  },
  undoLabel(id) {
    return request<InitiativeSummary>(`/initiatives/${id}/label`, { method: "DELETE" });
  },
  weeklyList(week) {
    return request<WeeklyList>(
      week === null ? "/list" : `/list?week=${encodeURIComponent(week)}`,
    );
  },
  technologies() {
    return request<{ technologies: TechnologyRow[] }>("/technologies");
  },
  technology(id) {
    return request<TechnologyDetail>(`/technologies/${id}`);
  },
  sources() {
    return request<{ sources: SourceView[] }>("/sources");
  },
};
