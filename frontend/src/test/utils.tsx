import type { ReactElement } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, type RenderResult } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { vi } from "vitest";
import { AuthProvider } from "../auth";
import type {
  CodeLabel,
  InitiativeDetail,
  InitiativeSummary,
  Me,
  Meta,
  ReviewQueue,
} from "../api/types";

const TECH_AREAS = {
  ai_assistants: "AI assistants and agents",
  home_sensing_robots: "Smart homes, sensors and care robots",
} as const;

const PROBLEMS = {
  admin_time: "Staff time lost to administration",
  isolated_seniors: "Isolated seniors",
} as const;

const READINESS = {
  prototype: "Working prototype",
  tested: "Tested with users",
  on_market: "On the market",
  in_use: "In use elsewhere",
} as const;

const EVIDENCE_LEVELS = {
  none: "None",
  anecdote: "Anecdote",
  descriptive: "Descriptive",
  quasi_experimental: "Quasi-experimental",
  rct: "RCT",
  systematic_review: "Systematic review",
} as const;

const RISKS = {
  privacy: "Privacy",
  bias: "Bias",
  exclusion: "Exclusion",
  over_automation: "Over-automation",
  deskilling: "Deskilling",
  security: "Security",
  public_trust: "Public trust",
  other: "Other",
} as const;

const LABELS = {
  not_relevant: "Not relevant",
  file: "File",
  known_in_sg: "Known / in SG",
  shortlist: "Shortlist",
  trial_candidate: "Trial candidate",
} as const;

const LABEL_KEYS = {
  not_relevant: "1",
  file: "2",
  known_in_sg: "3",
  shortlist: "4",
  trial_candidate: "5",
} as const;

const REASON_CODES = {
  off_topic: "Off topic",
  not_initiative: "Not a real technology",
  already_in_sg: "Already in Singapore",
  weak_evidence: "Weak evidence",
  poor_fit_sg: "Poor fit for Singapore",
  duplicate: "Duplicate",
  too_early: "Too early",
  other: "Other",
} as const;

const CHECKLIST_ITEMS = {
  population_scale: "Population and scale fit",
  legal_data: "Legal and data-governance fit",
  cultural_language: "Cultural and language fit",
  cost_vendor: "Cost and vendor availability",
  practical_use: "Can be run in practice",
} as const;

function codeLabels(list: Record<string, string>): CodeLabel[] {
  return Object.entries(list).map(([code, name]) => ({ code, name }));
}

function labelEntries(): (CodeLabel & { key: string })[] {
  return Object.entries(LABELS).map(([code, name]) => ({
    code,
    name,
    key: LABEL_KEYS[code as keyof typeof LABEL_KEYS],
  }));
}

const meta: Meta = {
  tech_areas: codeLabels(TECH_AREAS),
  problems: codeLabels(PROBLEMS),
  readiness: codeLabels(READINESS),
  evidence_levels: codeLabels(EVIDENCE_LEVELS),
  risks: codeLabels(RISKS),
  labels: labelEntries(),
  reason_codes: codeLabels(REASON_CODES),
  checklist_items: codeLabels(CHECKLIST_ITEMS),
  countries: ["GB", "KR", "NL"],
};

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

function summary(o: Partial<InitiativeSummary> = {}): InitiativeSummary {
  return {
    id: 7,
    tech_areas: [],
    readiness: "tested",
    problems: [],
    use_idea: null,
    name: "AI case-note assistant",
    country: "GB",
    implementing_org: "Leeds City Council",
    summary: "Drafts case notes and action points for social workers.",
    priority: 4.3,
    scores: { relevance: 5, novelty: 4, evidence: 3, maturity: 3, transferability: 4 },
    risk_level: null,
    suggested_label: "shortlist",
    suggested_confidence: 0.72,
    suggested_reason: "Strong fit for case management priorities.",
    label: null,
    first_seen_at: "2026-12-21T03:00:00Z",
    evidence_count: 1,
    ...o,
  };
}

/** A technology matched to a problem, with an idea for using it. */
const technology: Partial<InitiativeDetail> = {
  name: "HomeSense",
  readiness: "tested",
  tech_areas: ["home_sensing_robots"],
  problems: ["isolated_seniors"],
  use_idea: "Befriending services could offer it to seniors who live alone.",
};

function detail(o: Partial<InitiativeDetail> = {}): InitiativeDetail {
  return {
    ...summary(),
    partners: [],
    vendors: [],
    funders: [],
    risks: [],
    problem_addressed: null,
    target_population: null,
    evidence_level: null,
    start_date: null,
    scale: null,
    funding: null,
    outcomes_claimed: null,
    score_reasons: {},
    checklist: [],
    risk_reasons: [],
    evidence: [
      {
        document_id: 11,
        url: "https://example.org/leeds-case-notes",
        title: "AI case-note assistant pilot",
        source_name: "Leeds City Council",
        published_at: "2026-12-01",
        fetched_at: "2026-12-21T03:00:00Z",
        language: "en",
        quotes: { readiness: "The pilot started in March" },
        has_snapshot: true,
      },
    ],
    timeline: [
      {
        kind: "first_seen",
        from_readiness: null,
        to_readiness: null,
        occurred_at: "2026-12-21T03:00:00Z",
        document_id: null,
      },
    ],
    labels: [],
    ...o,
  };
}

function queue(o: Partial<ReviewQueue> = {}): ReviewQueue {
  return {
    week_start: "2026-12-21",
    total: 3,
    done: 0,
    minutes_left: 5,
    items: [
      {
        queue_item_id: 1,
        position: 1,
        status: "pending",
        initiative: summary({ id: 7 }),
      },
      {
        queue_item_id: 2,
        position: 2,
        status: "pending",
        initiative: summary({ id: 8 }),
      },
      {
        queue_item_id: 3,
        position: 3,
        status: "pending",
        initiative: summary({ id: 9 }),
      },
    ],
    ...o,
  };
}

export const fixtures: {
  me: Me;
  viewer: Me;
  meta: Meta;
  technology: Partial<InitiativeDetail>;
  summary(o?: Partial<InitiativeSummary>): InitiativeSummary;
  detail(o?: Partial<InitiativeDetail>): InitiativeDetail;
  queue(o?: Partial<ReviewQueue>): ReviewQueue;
} = {
  me: { id: 1, username: "kyle", role: "reviewer" },
  viewer: { id: 2, username: "ana", role: "viewer" },
  meta,
  technology,
  summary,
  detail,
  queue,
};
