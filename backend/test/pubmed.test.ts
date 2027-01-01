import { describe, expect, it } from "vitest";
import { parsePapers, searchPapers } from "../src/discover/pubmed.ts";
import { Fetcher } from "../src/fetch/http.ts";
import { fakeFetch } from "./helpers.ts";

function article(opts: {
  title?: string;
  abstract?: string[];
  doi?: string;
  affiliation?: string;
  journal?: string;
  articleDate?: { year: number; month: number; day: number };
  pubDate: { year: number; month: string; day?: number };
}): string {
  const abstract = opts.abstract
    ? `<Abstract>${opts.abstract.map((part) => `<AbstractText>${part}</AbstractText>`).join("")}</Abstract>`
    : "";
  const articleDate = opts.articleDate
    ? `<ArticleDate><Year>${opts.articleDate.year}</Year><Month>${opts.articleDate.month}</Month><Day>${opts.articleDate.day}</Day></ArticleDate>`
    : "";
  const doi = opts.doi
    ? `<PubmedData><ArticleIdList><ArticleId IdType="doi">${opts.doi}</ArticleId></ArticleIdList></PubmedData>`
    : "";
  return `<PubmedArticle><MedlineCitation><Article>
    <ArticleTitle>${opts.title ?? "Quantum devices work."}</ArticleTitle>
    ${abstract}
    <Affiliation>${opts.affiliation ?? "RIKEN, Wako, Japan."}</Affiliation>
    <Journal>
      <Title>${opts.journal ?? "Science (New York, N.Y.)"}</Title>
      <JournalIssue><PubDate><Year>${opts.pubDate.year}</Year><Month>${opts.pubDate.month}</Month>${
        opts.pubDate.day ? `<Day>${opts.pubDate.day}</Day>` : ""
      }</PubDate></JournalIssue>
    </Journal>
    ${articleDate}
  </Article></MedlineCitation>${doi}</PubmedArticle>`;
}

function xml(...articles: string[]): string {
  return `<PubmedArticleSet>${articles.join("")}</PubmedArticleSet>`;
}

describe("PubMed reader", () => {
  it("reads papers with an abstract and a DOI", () => {
    const papers = parsePapers(
      xml(
        article({ abstract: ["First part.", "Second part."], doi: "10.1/abc", pubDate: { year: 2026, month: "Dec" } }),
        article({ doi: "10.1/no-abstract", pubDate: { year: 2026, month: "Dec" } }),
        article({ abstract: ["Has abstract"], doi: "", pubDate: { year: 2026, month: "Dec" } }),
      ),
      "US",
    );
    expect(papers).toEqual([
      {
        url: "https://doi.org/10.1/abc",
        title: "Quantum devices work",
        journal: "Science",
        abstract: "First part. Second part.",
        country: "JP",
        published_at: new Date("2026-12-01T00:00:00.000Z"),
      },
    ]);
  });

  it("prefers the online date", () => {
    const withOnline = article({
      abstract: ["Abstract"],
      doi: "10.1/abc",
      articleDate: { year: 2026, month: 12, day: 9 },
      pubDate: { year: 2026, month: "Dec" },
    });
    const onlineOnly = parsePapers(xml(withOnline), "US");
    expect(onlineOnly[0].published_at).toEqual(new Date("2026-12-09T00:00:00.000Z"));
    const printOnly = parsePapers(
      xml(article({ abstract: ["Abstract"], doi: "10.1/abc", pubDate: { year: 2026, month: "Dec" } })),
      "US",
    );
    expect(printOnly[0].published_at).toEqual(new Date("2026-12-01T00:00:00.000Z"));
  });

  it("searches by country and dates", async () => {
    const fetch = fakeFetch((req) => {
      if (req.url.includes("esearch.fcgi")) {
        return new Response(JSON.stringify({ esearchresult: { idlist: [] } }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response("<PubmedArticleSet></PubmedArticleSet>", {
        status: 200,
        headers: { "Content-Type": "application/xml" },
      });
    });
    const fetcher = new Fetcher({ userAgent: "test", fetch, sleep: async () => {} });
    const papers = await searchPapers(
      fetcher,
      "KR",
      new Date("2026-12-02T00:00:00.000Z"),
      new Date("2027-01-01T00:00:00.000Z"),
    );
    expect(papers).toEqual([]);
    expect(fetch.requests).toHaveLength(1);
    expect(fetch.requests.some((req) => req.url.endsWith("/robots.txt"))).toBe(false);
    const search = fetch.requests[0];
    expect(search.url).toContain("https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi");
    const params = new URL(search.url).searchParams;
    expect(params.get("mindate")).toBe("2026/12/02");
    expect(params.get("maxdate")).toBe("2027/01/01");
    expect(params.get("tool")).toBe("techscan");
    expect(params.get("term")).toMatch(/"Korea"\[ad\]$/);
    expect(params.has("email")).toBe(false);
  });
});
