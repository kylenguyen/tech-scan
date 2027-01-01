import type {
  Me,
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

/** Tries a failed request once more, but never one the server refused (4xx). */
export function shouldRetry(failures: number, error: unknown): boolean {
  return failures < 1 && !(error instanceof ApiError && error.status < 500);
}

let onSessionEnded: () => void = () => {};

/** Sets what happens when the server no longer accepts the session. */
export function setSessionEndedHandler(handler: () => void): void {
  onSessionEnded = handler;
}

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
    if (response.status === 401 && !path.startsWith("/auth/")) {
      onSessionEnded();
    }
    throw new ApiError(response.status, detail ?? response.statusText);
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export const api: {
  login(username: string, password: string): Promise<Me>;
  logout(): Promise<void>;
  me(): Promise<Me>;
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
