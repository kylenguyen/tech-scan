export const PILLARS = { A: "Families and society", B: "Social service professionals", C: "Ecosystem" } as const;
export const AREAS = {
  marriage_parenting: "Marriage and parenting",
  early_childhood: "Early childhood",
  child_protection: "Child protection and family violence",
  financial_assistance: "Financial assistance and resilience",
  youth_at_risk: "Youth at risk and rehabilitation",
  disability_inclusion: "Disability and inclusion",
  seniors_caregivers: "Seniors and caregivers",
  community_volunteering: "Community and volunteering",
} as const;
/** What an entry is: a programme running somewhere, or a technology matched against our problems. */
export const KINDS = { initiative: "Initiative", technology: "New technology" } as const;
export const TECH_AREAS = {
  ai_assistants: "AI assistants and agents",
  speech_translation: "Speech and translation AI",
  health_mental: "Healthtech and mental health",
  home_sensing_robots: "Smart homes, sensors and care robots",
  assistive: "Assistive technology",
  child_learning: "Child development and learning",
  money_fintech: "Money and fintech",
  safety: "Safety technology",
  vr_simulation: "Virtual reality and simulation",
  data_privacy: "Data sharing and privacy",
} as const;
/** Examples for the prompts. */
export const TECH_AREA_NOTES: Record<keyof typeof TECH_AREAS, string> = {
  ai_assistants: "drafting, summarising, form filling, finding the right scheme",
  speech_translation: "live translation, voice interfaces, transcription",
  health_mental: "digital therapy, postnatal and youth mental health, wearables",
  home_sensing_robots: "fall detection, activity sensing, companion and care robots",
  assistive: "smart glasses, sign language AI, communication aids, mobility aids",
  child_learning: "early delay screening, speech therapy, learning tools",
  money_fintech: "budgeting, savings, fair credit, scam protection",
  safety: "detecting abuse, online harm and grooming, safety apps",
  vr_simulation: "training simulations, practising conversations and skills",
  data_privacy: "linking data safely, early warning, consent, synthetic data",
};
/** The problems new technologies are matched against, confirmed by the reviewer on 25 Dec 2026. */
export const PROBLEMS = {
  admin_time: "Staff time lost to administration",
  early_needs: "Spotting needs early",
  family_conflict: "Family conflict and divorce",
  child_development: "Early childhood development",
  low_income_progress: "Low-income families' progress",
  disability_living: "Daily living with a disability",
  disability_caregivers: "Support for caregivers of persons with disabilities",
  staff_wellbeing: "Staff wellbeing",
  family_violence: "Family violence",
  isolated_seniors: "Isolated seniors",
  scams: "Scams",
  language_barriers: "Language barriers",
  youth_mental_health: "Youth mental health",
} as const;
/** What each problem means, for the prompts. */
export const PROBLEM_NOTES: Record<keyof typeof PROBLEMS, string> = {
  admin_time: "social service staff spend hours on case notes, forms, reports and searching for information",
  early_needs: "families reach help only after a crisis; agencies want to notice risk and reach out sooner",
  family_conflict: "couples and co-parents need help to resolve conflict, and children need support through divorce",
  child_development: "delays in speech, learning or behaviour found late; parents and preschools need help to support young children",
  low_income_progress: "families in rental housing or with unstable income need help with money, jobs, housing and children's schooling",
  disability_living: "persons with disabilities want to communicate, move about, work and live independently",
  disability_caregivers: "family caregivers are worn out and need respite, skills and coordination",
  staff_wellbeing: "social workers, protection officers and care staff face stress, burnout and vicarious trauma",
  family_violence: "abuse of partners, children or vulnerable adults is hidden; victims need safe ways to get help",
  isolated_seniors: "older people living alone lack company and someone to notice when things go wrong",
  scams: "seniors and low-income people lose money to scams",
  language_barriers: "clients and staff do not share a language or dialect, or clients cannot read official material",
  youth_mental_health: "children and young people face anxiety, depression or self-harm and wait too long, or are unwilling, to ask for help",
};
/** How far a technology has come. Anything earlier than a working prototype is not kept. */
export const READINESS = {
  prototype: "Working prototype",
  tested: "Tested with users",
  on_market: "On the market",
  in_use: "In use elsewhere",
} as const;
export const PROFESSIONAL_TASKS = {
  case_management: "Case management",
  assessment_triage: "Assessment and triage",
  documentation: "Documentation and note-taking",
  decision_support: "Knowledge and decision support",
  referral_coordination: "Referral and coordination",
  training_simulation: "Training and simulation",
  supervision_wellbeing: "Supervision and wellbeing",
  workforce_planning: "Workforce planning",
} as const;
export const ECOSYSTEM_MECHANISMS = {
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
export const TECH_TYPES = {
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
export const STAGES = {
  idea: "Idea",
  announced: "Announced",
  pilot: "Pilot",
  scaled: "Scaled",
  evaluated: "Evaluated",
  discontinued: "Discontinued",
} as const;
export const EVIDENCE_LEVELS = {
  none: "None",
  anecdote: "Anecdote",
  descriptive: "Descriptive",
  quasi_experimental: "Quasi-experimental",
  rct: "RCT",
  systematic_review: "Systematic review",
} as const;
export const RISKS = {
  privacy: "Privacy",
  bias: "Bias",
  exclusion: "Exclusion",
  over_automation: "Over-automation",
  deskilling: "Deskilling",
  security: "Security",
  public_trust: "Public trust",
  other: "Other",
} as const;
export const LABELS = {
  not_relevant: "Not relevant",
  file: "File",
  known_in_sg: "Known / in SG",
  shortlist: "Shortlist",
  trial_candidate: "Trial candidate",
} as const;
export const LABEL_KEYS = { not_relevant: "1", file: "2", known_in_sg: "3", shortlist: "4", trial_candidate: "5" } as const;
export const REASON_CODES = {
  off_topic: "Off topic",
  not_initiative: "Not a real initiative",
  already_in_sg: "Already in Singapore",
  weak_evidence: "Weak evidence",
  poor_fit_sg: "Poor fit for Singapore",
  duplicate: "Duplicate",
  too_early: "Too early",
  other: "Other",
} as const;
export const RISK_LEVELS = { low: "Low", medium: "Medium", high: "High" } as const;
export const CHECKLIST_ITEMS = {
  population_scale: "Population and scale fit",
  legal_data: "Legal and data-governance fit",
  cultural_language: "Cultural and language fit",
  cost_vendor: "Cost and vendor availability",
  pillar_fit: "Pillar-specific fit",
} as const;
export const CHECKLIST_ANSWERS = ["yes", "partly", "no", "unknown"] as const;
export const ROLES = ["reviewer", "viewer"] as const;
export const QUEUE_REASONS = ["top", "uncertain", "explore"] as const;
export const DOC_STATUSES = [
  "new",
  "fetched",
  "failed",
  "blocked_robots",
  "duplicate",
  "rejected",
  "extracted",
  "not_initiative",
  "extract_failed",
] as const;

export type Kind = keyof typeof KINDS;
export type TechArea = keyof typeof TECH_AREAS;
export type Problem = keyof typeof PROBLEMS;
export type Readiness = keyof typeof READINESS;
export type Pillar = keyof typeof PILLARS;
export type Area = keyof typeof AREAS;
export type ProfessionalTask = keyof typeof PROFESSIONAL_TASKS;
export type EcosystemMechanism = keyof typeof ECOSYSTEM_MECHANISMS;
export type TechType = keyof typeof TECH_TYPES;
export type Stage = keyof typeof STAGES;
export type EvidenceLevel = keyof typeof EVIDENCE_LEVELS;
export type Risk = keyof typeof RISKS;
export type LabelCode = keyof typeof LABELS;
export type ReasonCode = keyof typeof REASON_CODES;
export type RiskLevel = keyof typeof RISK_LEVELS;
export type ChecklistItem = keyof typeof CHECKLIST_ITEMS;
export type ChecklistAnswer = (typeof CHECKLIST_ANSWERS)[number];
export type Role = (typeof ROLES)[number];
export type QueueReason = (typeof QUEUE_REASONS)[number];
export type DocStatus = (typeof DOC_STATUSES)[number];

/** The codes of a code list, in order, as a non-empty tuple for z.enum. */
export function codes<T extends Record<string, string>>(list: T): [keyof T & string, ...(keyof T & string)[]] {
  return Object.keys(list) as [keyof T & string, ...(keyof T & string)[]];
}
