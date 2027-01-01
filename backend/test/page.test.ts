import { describe, expect, it } from "vitest";
import { findDate, outsideLinks, pageDate, readLinks } from "../src/discover/page.ts";

describe("news page reader", () => {
  it("reads dates in the ways news pages write them", () => {
    const day = "2026-12-03T00:00:00.000Z";
    for (const text of [
      "3 December 2026",
      "3rd Dec 2026",
      "Dec 3, 2026",
      "2026-12-03",
      "2026.12.03",
      "2026年12月3日",
      "03/12/2026",
    ]) {
      expect(findDate(text)?.toISOString()).toBe(day);
    }
    expect(findDate("31 February 2026")).toBeNull();
    expect(findDate("no date")).toBeNull();
  });

  it("lists the articles on a page", () => {
    const html = `<html><body>
      <div>
        <a href="/news/1"><h3>Quantum link holds for 30 days</h3></a>
        <span>3 December 2026</span>
      </div>
      <div><a href="/news/2#top">Second story with a long title</a></div>
      <div><a href="/about">About this news site</a></div>
      <div><a href="/news/3">Short</a></div>
      <div><a href="/index.php/news/20261201-third">Third story has its date in the address</a></div>
    </body></html>`;
    const links = readLinks(html, "https://q.example/news", "/news/\\d+");
    expect(links).toEqual([
      {
        url: "https://q.example/news/1",
        title: "Quantum link holds for 30 days",
        published_at: new Date("2026-12-03T00:00:00.000Z"),
      },
      { url: "https://q.example/news/2", title: "Second story with a long title", published_at: null },
      {
        url: "https://q.example/news/20261201-third",
        title: "Third story has its date in the address",
        published_at: new Date("2026-12-01T00:00:00.000Z"),
      },
    ]);
  });

  it("keeps the longer title of a repeated link", () => {
    const short = "A shorter title of 25 ch".padEnd(25, "a");
    const long = "A much longer repeated title of 40 ch".padEnd(40, "b");
    const html = `<a href="/news/1">${short}</a><a href="/news/1">${long}</a>`;
    const links = readLinks(html, "https://q.example/news", "/news/\\d+");
    expect(links).toHaveLength(1);
    expect(links[0].title).toBe(long);
  });

  it("finds the date an article states", () => {
    const day = new Date("2026-12-03T00:00:00.000Z");
    expect(pageDate(`<meta name="citation_online_date" content="2026/12/03">`)).toEqual(day);
    expect(
      pageDate(`<script type="application/ld+json">{"datePublished": "2026-12-03T08:00:00Z"}</script>`),
    ).toEqual(day);
    expect(pageDate(`<time datetime="2026-12-03">3 December 2026</time>`)).toEqual(day);
    expect(pageDate("")).toBeNull();
  });

  it("lists links to other sites only", () => {
    const html = `<p>
      <a href="https://www.a.org/x#y">External</a>
      <a href="/in">Internal</a>
      <a href="https://b.com/">Same site</a>
      <a href="mailto:x@y.z">Email</a>
    </p>`;
    expect(outsideLinks(html, "https://news.b.com/story")).toEqual([
      { text: "External", url: "https://www.a.org/x" },
    ]);
  });
});
