import { readFileSync } from "node:fs";
import { DOMParser } from "linkedom";
import YAML from "yaml";
import { z } from "zod";
import type { Fetcher } from "../fetch/http.ts";
import { ymd } from "../util.ts";

export type Paper = {
  url: string;
  title: string;
  journal: string;
  abstract: string;
  country: string;
  published_at: Date | null;
};

const API = "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/";
/** The best matches read for one country in one search. */
export const PAPERS_PER_COUNTRY = 25;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const JournalSearch = z.strictObject({
  countries: z.record(z.string(), z.string()),
  journals: z.array(z.string()),
  terms: z.array(z.string()),
});
export const JOURNAL_SEARCH = JournalSearch.parse(
  YAML.parse(readFileSync(new URL("../seed/journals.yaml", import.meta.url), "utf8")),
);

/** linkedom's elements; the DOM types are not in this project's lib. */
type El = {
  textContent: string | null;
  getAttribute(name: string): string | null;
  querySelector(selector: string): El | null;
  querySelectorAll(selector: string): Iterable<El>;
};

export function searchTerm(country: string): string {
  const { countries, journals, terms } = JOURNAL_SEARCH;
  const inJournals = journals.map((name) => `"${name}"[jour]`).join(" OR ");
  const aboutTerms = terms.map((term) => `${term}[tiab]`).join(" OR ");
  return `(${inJournals}) AND (${aboutTerms}) AND "${countries[country]}"[ad]`;
}

function text(el: El | null): string {
  return (el?.textContent ?? "").replace(/\s+/g, " ").trim();
}

function dateOf(el: El | null): Date | null {
  const year = Number(text(el?.querySelector("Year") ?? null));
  const monthText = text(el?.querySelector("Month") ?? null);
  const month = MONTHS.indexOf(monthText) + 1 || Number(monthText);
  const day = Number(text(el?.querySelector("Day") ?? null)) || 1;
  return year > 0 && month > 0 ? new Date(Date.UTC(year, month - 1, day)) : null;
}

/** Papers with an abstract and a DOI from an efetch reply. The country is the first author's, or else the one searched. */
export function parsePapers(xml: string, searchedCountry: string): Paper[] {
  const document = new DOMParser().parseFromString(xml, "text/xml") as unknown as El;
  const papers: Paper[] = [];
  for (const article of document.querySelectorAll("PubmedArticle")) {
    const abstract = [...article.querySelectorAll("Abstract > AbstractText")].map(text).join(" ");
    const ids = [...article.querySelectorAll("PubmedData > ArticleIdList > ArticleId")];
    const doi = text(ids.find((id) => id.getAttribute("IdType") === "doi") ?? null);
    if (abstract === "" || doi === "") continue;
    const affiliation = text(article.querySelector("Affiliation"));
    const named = Object.entries(JOURNAL_SEARCH.countries).find(([, name]) => affiliation.includes(name));
    papers.push({
      url: `https://doi.org/${doi}`,
      title: text(article.querySelector("ArticleTitle")).replace(/\.$/, ""),
      // PubMed adds a place to some names: "Science (New York, N.Y.)".
      journal: text(article.querySelector("Journal > Title")).replace(/\s*\([^)]*\)$/, ""),
      abstract,
      country: named?.[0] ?? searchedCountry,
      published_at: dateOf(article.querySelector("ArticleDate")) ?? dateOf(article.querySelector("JournalIssue > PubDate")),
    });
  }
  return papers;
}

/** Recent papers by authors in `country` (a code from seed/journals.yaml) published between the two dates. */
export async function searchPapers(fetcher: Fetcher, country: string, from: Date, to: Date): Promise<Paper[]> {
  const get = async (path: string, params: Record<string, string>): Promise<string> => {
    const result = await fetcher.get(API + path, {
      checkRobots: false,
      retryWaitsS: [5, 15],
      params: { db: "pubmed", tool: "techscan", ...params },
    });
    return new TextDecoder().decode(result.content);
  };
  const found = JSON.parse(
    await get("esearch.fcgi", {
      term: searchTerm(country),
      datetype: "pdat",
      mindate: ymd(from).replaceAll("-", "/"),
      maxdate: ymd(to).replaceAll("-", "/"),
      retmax: String(PAPERS_PER_COUNTRY),
      sort: "relevance",
      retmode: "json",
    }),
  ) as { esearchresult?: { idlist?: string[] } };
  const ids = found.esearchresult?.idlist ?? [];
  if (ids.length === 0) return [];
  return parsePapers(await get("efetch.fcgi", { id: ids.join(","), retmode: "xml" }), country);
}
