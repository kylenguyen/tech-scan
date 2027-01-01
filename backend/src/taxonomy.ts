export const ROLES = ["reviewer", "viewer"] as const;

export type Role = (typeof ROLES)[number];

export const FIELDS = {
  ai: "AI systems",
  security: "Security and privacy",
  quantum: "Quantum",
  robotics: "Robotics",
  interfaces: "Human-machine interfaces",
  sensing: "Sensing",
  hardware: "Computing hardware",
  networks: "Networks",
  trust: "Digital trust and media",
  simulation: "Simulation",
} as const;
export const STAGES = {
  lab: "Lab",
  prototype: "Prototype",
  trial: "Trial",
  early_use: "Early use",
  standard: "Standard or rule",
} as const;
/** For a later discussion. The ranking never reads it. */
export const MSF_LINKS = { direct: "Direct", possible: "Possible", none: "None seen yet" } as const;
export const PUBLISHER_TYPES = {
  government: "Government",
  research_institute: "Research institute",
  university: "University",
  journal: "Peer-reviewed journal",
  international_body: "International body",
  media: "Established media",
  state_media: "State media",
  company_research: "Company research",
  university_releases: "University releases",
} as const;
export type Field = keyof typeof FIELDS;
export type Stage = keyof typeof STAGES;

/** The codes of a code list, in order, as a non-empty tuple for z.enum. */
export function codes<T extends Record<string, string>>(list: T): [keyof T & string, ...(keyof T & string)[]] {
  return Object.keys(list) as [keyof T & string, ...(keyof T & string)[]];
}

/** The code whose name is `name`, ignoring case and outer spaces, or null. */
export function codeNamed<T extends Record<string, string>>(
  list: T,
  name: string | null | undefined,
): (keyof T & string) | null {
  if (name == null) return null;
  const wanted = name.trim().toLowerCase();
  for (const key of Object.keys(list) as (keyof T & string)[]) {
    if (list[key].trim().toLowerCase() === wanted) return key;
  }
  return null;
}
