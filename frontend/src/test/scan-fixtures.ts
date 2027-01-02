import type {
  ListEntryView,
  SourceView,
  TechnologyDetail,
  TechnologyRow,
  WeeklyList,
} from "../api/types";

export function technologyRow(o: Partial<TechnologyRow> = {}): TechnologyRow {
  return {
    id: 3,
    name: "Quantum networking",
    is_new: false,
    msf_link: "Direct",
    field: "Networks",
    stage: "Prototype",
    description: "Secure links between quantum computers.",
    publications: 4,
    latest_at: "2027-01-03T09:00:00Z",
    ...o,
  };
}

export function technologyDetail(o: Partial<TechnologyDetail> = {}): TechnologyDetail {
  return {
    ...technologyRow(),
    items: [
      {
        id: 42,
        title: "Quantum link trial in the city",
        title_english: null,
        url: "https://example.org/quantum-link",
        publisher: "Example Journal",
        country: "GB",
        published_at: "2027-01-03T09:00:00Z",
        date_kind: "published",
        stage: "Trial",
        score: 72,
        summary: "A trial of a short quantum link.",
        main_limit: "Needs a direct line of sight.",
        notes: [],
        checked: true,
        listed_week: "2027-01-04",
      },
    ],
    ...o,
  };
}

export function source(o: Partial<SourceView> = {}): SourceView {
  return {
    id: 5,
    name: "Example University",
    homepage: "https://example.edu",
    type: "University",
    country: "GB",
    note: null,
    status: "working",
    errors: [],
    last_read_at: "2027-01-06T08:00:00Z",
    last_new_at: "2027-01-03T09:00:00Z",
    ...o,
  };
}

export function listEntry(o: Partial<ListEntryView> = {}): ListEntryView {
  return {
    position: 1,
    id: 42,
    title: "Quantum link trial in the city",
    title_english: null,
    url: "https://example.org/quantum-link",
    publisher: "Example Journal",
    publisher_type: "Peer-reviewed journal",
    country: "GB",
    published_at: "2027-01-03T09:00:00Z",
    date_kind: "published",
    via: null,
    technology: { id: 3, name: "Quantum networking", is_new: false, msf_link: "Direct" },
    field: "Networks",
    stage: "Prototype",
    technology_stage: "Prototype",
    whats_new: "It links two quantum computers across the city.",
    application: "Secure data links",
    main_limit: "Needs a direct line of sight.",
    points: { advance: 32, movement: 18, reach: 12, source: 10 },
    score: 72,
    cautions: [],
    notes: [],
    ...o,
  };
}

export function weeklyList(o: Partial<WeeklyList> = {}): WeeklyList {
  return {
    week_start: "2027-01-04",
    weeks: ["2027-01-04"],
    this_week: { week_start: "2027-01-04", status: "listed" },
    sources: { total: 6, failed: 0, countries_out: [] },
    entries: [listEntry()],
    last_scan: {
      status: "success",
      started_at: "2027-01-06T02:00:00Z",
      finished_at: "2027-01-06T03:00:00Z",
      new_publications: 7,
    },
    ...o,
  };
}
