import { parseHTML } from "linkedom";

export type PageLink = { url: string; title: string; published_at: Date | null };

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MONTH = `(${MONTHS.join("|")})[a-z]*\\.?`;
/** linkedom's elements; the DOM types are not in this project's lib. */
type El = {
  textContent: string | null;
  parentElement: El | null;
  getAttribute(name: string): string | null;
  querySelector(selector: string): El | null;
  querySelectorAll(selector: string): Iterable<El>;
  remove(): void;
};

function utcDay(year: number, month: number, day: number): Date | null {
  const date = new Date(Date.UTC(year, month - 1, day));
  return year >= 2000 && date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? date : null;
}

/** The first date written in `text`, as midnight UTC; day before month in 03/12/2026. */
export function findDate(text: string): Date | null {
  const iso = /(20\d{2})\s*[-./年]\s*(\d{1,2})\s*[-./月]\s*(\d{1,2})/.exec(text);
  const isoDate = iso ? utcDay(Number(iso[1]), Number(iso[2]), Number(iso[3])) : null;
  if (isoDate) return isoDate;
  const dayFirst = new RegExp(`(\\d{1,2})(?:st|nd|rd|th)?\\s+${MONTH},?\\s+(20\\d{2})`, "i").exec(text);
  const dayFirstDate = dayFirst
    ? utcDay(Number(dayFirst[3]), MONTHS.indexOf(dayFirst[2].toLowerCase()) + 1, Number(dayFirst[1]))
    : null;
  if (dayFirstDate) return dayFirstDate;
  const monthFirst = new RegExp(`${MONTH}\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(20\\d{2})`, "i").exec(text);
  const monthFirstDate = monthFirst
    ? utcDay(Number(monthFirst[3]), MONTHS.indexOf(monthFirst[1].toLowerCase()) + 1, Number(monthFirst[2]))
    : null;
  if (monthFirstDate) return monthFirstDate;
  const numeric = /(\d{1,2})[./](\d{1,2})[./](20\d{2})/.exec(text);
  return numeric ? utcDay(Number(numeric[3]), Number(numeric[2]), Number(numeric[1])) : null;
}

function dateInPath(url: string): Date | null {
  const m = /(?<!\d)(20\d{2})[-/]?(\d{2})[-/]?(\d{2})(?!\d)/.exec(new URL(url).pathname);
  return m ? utcDay(Number(m[1]), Number(m[2]), Number(m[3])) : null;
}

function clean(text: string | null | undefined): string {
  return (text ?? "").replace(/\s+/g, " ").trim();
}

/** The article links on a news page: absolute addresses matching `links`, each once, with any date shown beside them. */
export function readLinks(html: string, baseUrl: string, links: string): PageLink[] {
  const document = parseHTML(html).document as unknown as El;
  for (const el of document.querySelectorAll("script, style")) el.remove();
  const pattern = new RegExp(links);
  const target = (anchor: El): string | null => {
    const href = anchor.getAttribute("href");
    if (!href || href.startsWith("#") || !URL.canParse(href, baseUrl)) return null;
    const url = new URL(href, baseUrl);
    url.hash = "";
    // MIT and Harvard link some articles through index.php as well as directly.
    url.pathname = url.pathname.replace(/^\/index(?:\.|%2e)php\//i, "/");
    return url.protocol.startsWith("http") && pattern.test(url.href) ? url.href : null;
  };

  const found = new Map<string, PageLink>();
  for (const anchor of document.querySelectorAll("a[href]")) {
    const url = target(anchor);
    if (url === null) continue;
    const title = clean(anchor.querySelector("h1, h2, h3, h4, h5, h6")?.textContent) || clean(anchor.textContent);
    if (title.length < 20) continue;
    let published = dateInPath(url) ?? findDate(clean(anchor.textContent));
    // Look for a date in the blocks around the link, while they hold no other article.
    for (let box = anchor.parentElement, up = 0; box && up < 5 && published === null; box = box.parentElement, up++) {
      const articles = new Set([...box.querySelectorAll("a[href]")].map(target).filter((u) => u !== null));
      if (articles.size > 1) break;
      published = findDate(box.querySelector("time[datetime]")?.getAttribute("datetime") ?? "") ?? findDate(clean(box.textContent));
    }
    const earlier = found.get(url);
    if (!earlier || title.length > earlier.title.length) {
      found.set(url, { url, title: title.slice(0, 300), published_at: published ?? earlier?.published_at ?? null });
    }
  }
  return [...found.values()];
}

const DATE_TAGS = [
  "article:published_time",
  "citation_online_date",
  "citation_publication_date",
  "citation_date",
  "datepublished",
  "dcterms.date",
  "dc.date",
  "date",
  "pubdate",
  "publishdate",
  "publish-date",
];

/** The publication date an article page states about itself, or null. */
export function pageDate(html: string): Date | null {
  if (html.trim() === "") return null;
  const document = parseHTML(html).document as unknown as El;
  const metas = [...document.querySelectorAll("meta")];
  for (const tag of DATE_TAGS) {
    for (const meta of metas) {
      const name = meta.getAttribute("property") ?? meta.getAttribute("name") ?? meta.getAttribute("itemprop") ?? "";
      const date = name.toLowerCase() === tag ? findDate(meta.getAttribute("content") ?? "") : null;
      if (date) return date;
    }
  }
  const json = /"datePublished"\s*:\s*"([^"]+)"/.exec(html);
  const jsonDate = json ? findDate(json[1]) : null;
  return jsonDate ?? findDate(document.querySelector("time[datetime]")?.getAttribute("datetime") ?? "");
}

/** Links in an article that lead to another site, at most 40, in page order. */
export function outsideLinks(articleHtml: string, baseUrl: string): { text: string; url: string }[] {
  const site = (host: string) => host.split(".").slice(-2).join(".");
  const document = parseHTML(articleHtml).document as unknown as El;
  const out = new Map<string, string>();
  for (const anchor of document.querySelectorAll("a[href]")) {
    const href = anchor.getAttribute("href") ?? "";
    if (!URL.canParse(href, baseUrl)) continue;
    const url = new URL(href, baseUrl);
    url.hash = "";
    if (!url.protocol.startsWith("http") || site(url.hostname) === site(new URL(baseUrl).hostname)) continue;
    if (!out.has(url.href)) out.set(url.href, clean(anchor.textContent).slice(0, 120));
  }
  return [...out].slice(0, 40).map(([url, text]) => ({ text, url }));
}
