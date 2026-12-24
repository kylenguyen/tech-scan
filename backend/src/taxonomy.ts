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
