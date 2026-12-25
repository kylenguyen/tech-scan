import { existsSync } from "node:fs";
import { join } from "node:path";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { documents } from "../src/db/schema.ts";
import { fetchPending } from "../src/fetch/documents.ts";
import { Fetcher } from "../src/fetch/http.ts";
import { contentHash } from "../src/fetch/text.ts";
import { fakeFetch, tempDir, testDb, type Handler } from "./helpers.ts";

const SAMPLE_HTML =
  "<html><head><title>Pilot</title>" +
  "<meta property='article:published_time' content='2026-11-02'></head><body><article>" +
  "<p>The ministry launched a proactive family benefit pilot that pays parents automatically after birth registration, without an application form.</p>".repeat(
    4,
  ) +
  "</article></body></html>";

function minimalPdf(text: string): Uint8Array {
  const stream = `BT /F1 12 Tf 72 720 Td (${text}) Tj ET`;
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let out = "%PDF-1.4\n";
  const offsets: number[] = [];
  objs.forEach((body, i) => {
    offsets.push(out.length);
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = out.length;
  out +=
    `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` +
    offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("");
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new TextEncoder().encode(out);
}

function makeFetcher(handler: Handler): Fetcher {
  const fetchFn = fakeFetch((req) => {
    if (new URL(req.url).pathname === "/robots.txt") return new Response("missing", { status: 404 });
    return handler(req);
  });
  return new Fetcher({
    userAgent: "TechScan/0.1 (test)",
    fetch: fetchFn,
    sleep: async () => {},
    clock: () => 100,
  });
}

function insertDoc(db: ReturnType<typeof testDb>, url: string, extra: Record<string, unknown> = {}): number {
  const row = db
    .insert(documents)
    .values({ url, discovered_at: new Date(Date.UTC(2026, 10, 1)), ...extra })
    .returning({ id: documents.id })
    .get();
  return row.id;
}

function getDoc(db: ReturnType<typeof testDb>, id: number) {
  return db.select().from(documents).where(eq(documents.id, id)).get()!;
}

const NOW = new Date(Date.UTC(2026, 10, 5, 12, 0, 0));

describe("fetch pending documents", () => {
  it("fetches an HTML page", async () => {
    const db = testDb();
    const dir = tempDir();
    const id = insertDoc(db, "https://ex.org/story");
    const fetcher = makeFetcher(() => new Response(SAMPLE_HTML, { status: 200, headers: { "Content-Type": "text/html" } }));

    const stats = await fetchPending(db, fetcher, dir, 10, NOW);

    const doc = getDoc(db, id);
    expect(doc.status).toBe("fetched");
    expect(doc.title).toBe("Pilot");
    expect(doc.published_at).toEqual(new Date(Date.UTC(2026, 10, 2)));
    expect(doc.content_hash).toBe(contentHash(doc.text!));
    expect(doc.content_hash).not.toBeNull();
    expect(doc.snapshot_path).toMatch(/\.html$/);
    expect(existsSync(join(dir, doc.snapshot_path!))).toBe(true);
    expect(stats.fetched).toBe(1);
  });

  it("fetches a PDF", async () => {
    const db = testDb();
    const dir = tempDir();
    const id = insertDoc(db, "https://ex.org/report");
    const bytes = minimalPdf("Hello family support pilot");
    const fetcher = makeFetcher(
      () => new Response(bytes, { status: 200, headers: { "Content-Type": "application/pdf" } }),
    );

    const stats = await fetchPending(db, fetcher, dir, 10, NOW);

    const doc = getDoc(db, id);
    expect(doc.status).toBe("fetched");
    expect(doc.text).toBe("Hello family support pilot");
    expect(doc.snapshot_path).toMatch(/\.pdf$/);
    expect(existsSync(join(dir, doc.snapshot_path!))).toBe(true);
    expect(stats.fetched).toBe(1);
  });

  it("keeps existing text", async () => {
    const db = testDb();
    const dir = tempDir();
    const id = insertDoc(db, "https://ex.org/abstract", {
      text: "An existing OpenAlex abstract about a family pilot.",
      title: "Abstract",
    });
    const fetcher = makeFetcher(() => {
      throw new Error("fetch should not be called");
    });

    const stats = await fetchPending(db, fetcher, dir, 10, NOW);

    const doc = getDoc(db, id);
    expect(doc.status).toBe("fetched");
    expect(doc.snapshot_path).toBeNull();
    expect(doc.content_hash).toBe(contentHash(doc.text!));
    expect(doc.fetched_at).toEqual(NOW);
    expect(stats.fetched).toBe(1);
  });

  it("marks failures", async () => {
    const db = testDb();
    const dir = tempDir();
    const url = "https://ex.org/missing";
    const id = insertDoc(db, url);
    const fetcher = makeFetcher(() => new Response("not found", { status: 404 }));

    const stats = await fetchPending(db, fetcher, dir, 10, NOW);

    const doc = getDoc(db, id);
    expect(doc.status).toBe("failed");
    expect(doc.status_detail).toBe(`HTTP 404 for ${url}`);
    expect(stats.failed).toBe(1);
  });

  it("marks robots blocks", async () => {
    const db = testDb();
    const dir = tempDir();
    const id = insertDoc(db, "https://ex.org/private/story");
    const fetchFn = fakeFetch((req) => {
      if (new URL(req.url).pathname === "/robots.txt") {
        return new Response("User-agent: *\nDisallow: /private", { status: 200 });
      }
      return new Response(SAMPLE_HTML, { status: 200, headers: { "Content-Type": "text/html" } });
    });
    const fetcher = new Fetcher({
      userAgent: "TechScan/0.1 (test)",
      fetch: fetchFn,
      sleep: async () => {},
      clock: () => 100,
    });

    const stats = await fetchPending(db, fetcher, dir, 10, NOW);

    const doc = getDoc(db, id);
    expect(doc.status).toBe("blocked_robots");
    expect(stats.blocked).toBe(1);
  });

  it("marks pages without text", async () => {
    const db = testDb();
    const dir = tempDir();
    const id = insertDoc(db, "https://ex.org/empty");
    const fetcher = makeFetcher(
      () => new Response("<html><body></body></html>", { status: 200, headers: { "Content-Type": "text/html" } }),
    );

    const stats = await fetchPending(db, fetcher, dir, 10, NOW);

    const doc = getDoc(db, id);
    expect(doc.status).toBe("failed");
    expect(doc.status_detail).toBe("No text extracted");
    expect(doc.snapshot_path).toMatch(/\.html$/);
    expect(existsSync(join(dir, doc.snapshot_path!))).toBe(true);
    expect(stats.failed).toBe(1);
  });

  it("survives a blank page and pages without a document", async () => {
    const db = testDb();
    const dir = tempDir();
    const bodies = ["", "  \n ", "plain words", "<!-- only a comment -->"];
    const ids = bodies.map((_, i) => insertDoc(db, `https://ex.org/blank-${i}`));
    const good = insertDoc(db, "https://ex.org/good");
    const fetcher = makeFetcher((req) => {
      const match = /blank-(\d)$/.exec(req.url);
      return new Response(match ? bodies[Number(match[1])] : SAMPLE_HTML, {
        status: match ? 202 : 200,
        headers: { "Content-Type": "text/html" },
      });
    });

    await fetchPending(db, fetcher, dir, 10, NOW);

    expect(getDoc(db, ids[0]).status).toBe("failed");
    expect(getDoc(db, ids[0]).status_detail).toBe("No text extracted");
    expect(ids.map((id) => getDoc(db, id).status)).not.toContain("new");
    expect(getDoc(db, good).status).toBe("fetched");
  });

  it("marks duplicates", async () => {
    const db = testDb();
    const dir = tempDir();
    const firstId = insertDoc(db, "https://ex.org/a", { discovered_at: new Date(Date.UTC(2026, 10, 1, 0, 0)) });
    const secondId = insertDoc(db, "https://ex.org/b", { discovered_at: new Date(Date.UTC(2026, 10, 1, 1, 0)) });
    const fetcher = makeFetcher(
      () => new Response(SAMPLE_HTML, { status: 200, headers: { "Content-Type": "text/html" } }),
    );

    const stats = await fetchPending(db, fetcher, dir, 10, NOW);

    expect(getDoc(db, firstId).status).toBe("fetched");
    const second = getDoc(db, secondId);
    expect(second.status).toBe("duplicate");
    expect(second.status_detail).toBe(`Same text as document ${firstId}`);
    expect(stats.fetched).toBe(1);
    expect(stats.duplicates).toBe(1);
  });

  it("respects the limit", async () => {
    const db = testDb();
    const dir = tempDir();
    for (let i = 0; i < 3; i++) {
      insertDoc(db, `https://ex.org/page-${i}`, { discovered_at: new Date(Date.UTC(2026, 10, 1, i)) });
    }
    const fetcher = makeFetcher(
      () => new Response(SAMPLE_HTML, { status: 200, headers: { "Content-Type": "text/html" } }),
    );

    await fetchPending(db, fetcher, dir, 2, NOW);

    const newDocs = db.select().from(documents).where(eq(documents.status, "new")).all();
    expect(newDocs).toHaveLength(1);
    const processed = db.select().from(documents).all().filter((d) => d.status !== "new");
    expect(processed).toHaveLength(2);
  });
});
