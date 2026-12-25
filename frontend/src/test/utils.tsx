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

const PILLARS = {
  A: "Families and society",
  B: "Social service professionals",
  C: "Ecosystem",
} as const;

const AREAS = {
  marriage_parenting: "Marriage and parenting",
  early_childhood: "Early childhood",
  child_protection: "Child protection and family violence",
  financial_assistance: "Financial assistance and resilience",
  youth_at_risk: "Youth at risk and rehabilitation",
  disability_inclusion: "Disability and inclusion",
  seniors_caregivers: "Seniors and caregivers",
  community_volunteering: "Community and volunteering",
} as const;

const PROFESSIONAL_TASKS = {
  case_management: "Case management",
  assessment_triage: "Assessment and triage",
  documentation: "Documentation and note-taking",
  decision_support: "Knowledge and decision support",
  referral_coordination: "Referral and coordination",
  training_simulation: "Training and simulation",
  supervision_wellbeing: "Supervision and wellbeing",
  workforce_planning: "Workforce planning",
} as const;

const ECOSYSTEM_MECHANISMS = {
  grants_funds: "Grants and innovation funds",
  challenge_prizes: "Challenge prizes",
  accelerators: "Accelerators and incubators",
  impact_investment: "Impact and venture investment",
  outcomes_contracts: "Outcomes-based contracts",
  innovation_procurement: "Innovation procurement",
  regulatory_sandboxes: "Regulatory sandboxes",
  data_standards: "Data sharing and standards",
  partnerships: "Public-private and philanthropic partnerships",
  talent_skills: "Talent and skills",
  awareness_events: "Awareness, events and campaigns",
} as const;

const TECH_TYPES = {
  genai: "GenAI / LLM assistants",
  ai_agents: "AI agents",
  predictive_analytics: "Predictive analytics",
  eligibility_automation: "Eligibility and payment automation",
  data_platforms: "Data sharing platforms",
  digital_identity: "Digital identity and consent",
  chatbots: "Chatbots",
  mobile_apps: "Mobile apps",
  iot_wearables: "IoT, sensors and wearables",
  robotics: "Robotics",
  ar_vr: "AR/VR",
  geospatial: "Geospatial",
  behavioural_nudges: "Behavioural nudges",
  non_tech_enabler: "Non-tech enabler",
  other: "Other",
} as const;

const KINDS = { initiative: "Initiative", technology: "New technology" } as const;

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

const STAGES = {
  idea: "Idea",
  announced: "Announced",
  pilot: "Pilot",
  scaled: "Scaled",
  evaluated: "Evaluated",
  discontinued: "Discontinued",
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
  not_initiative: "Not a real initiative",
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
  pillar_fit: "Pillar-specific fit",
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
  kinds: codeLabels(KINDS),
  tech_areas: codeLabels(TECH_AREAS),
  problems: codeLabels(PROBLEMS),
  readiness: codeLabels(READINESS),
  pillars: codeLabels(PILLARS),
  areas: codeLabels(AREAS),
  professional_tasks: codeLabels(PROFESSIONAL_TASKS),
  ecosystem_mechanisms: codeLabels(ECOSYSTEM_MECHANISMS),
  tech_types: codeLabels(TECH_TYPES),
  stages: codeLabels(STAGES),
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
    kind: "initiative",
    tech_areas: [],
    readiness: null,
    problems: [],
    use_idea: null,
    name: "AI case-note assistant",
    country: "GB",
    implementing_org: "Leeds City Council",
    pillars: ["B"],
    areas: [],
    tech_types: [],
    stage: "pilot",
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

/** The fields that make a summary or detail a new technology. */
const technology: Partial<InitiativeDetail> = {
  kind: "technology",
  name: "HomeSense",
  stage: null,
  readiness: "tested",
  tech_areas: ["home_sensing_robots"],
  problems: ["isolated_seniors"],
  use_idea: "Befriending services could offer it to seniors who live alone.",
};

function detail(o: Partial<InitiativeDetail> = {}): InitiativeDetail {
  return {
    ...summary(),
    professional_tasks: [],
    ecosystem_mechanisms: [],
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
        quotes: { stage: "The pilot started in March" },
        has_snapshot: true,
      },
    ],
    timeline: [
      {
        kind: "first_seen",
        from_stage: null,
        to_stage: null,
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
        reason: "top",
        status: "pending",
        initiative: summary({ id: 7 }),
      },
      {
        queue_item_id: 2,
        position: 2,
        reason: "uncertain",
        status: "pending",
        initiative: summary({ id: 8 }),
      },
      {
        queue_item_id: 3,
        position: 3,
        reason: "explore",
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
