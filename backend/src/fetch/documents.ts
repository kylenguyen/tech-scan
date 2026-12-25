import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { and, asc, eq, inArray, ne } from "drizzle-orm";
import type { Db } from "../db/index.ts";
import { documents } from "../db/schema.ts";
import { documentsByLane, shareByLane } from "../lanes.ts";
import { FetchError, type Fetcher, RobotsDisallowed } from "./http.ts";
import { contentHash, htmlToText, pdfToText } from "./text.ts";

export type FetchStats = { fetched: number; failed: number; blocked: number; duplicates: number };

export async function fetchPending(
  db: Db,
  fetcher: Fetcher,
  snapshotDir: string,
  limit: number,
  now: Date,
  techShare = 0,
): Promise<FetchStats> {
  const stats: FetchStats = { fetched: 0, failed: 0, blocked: 0, duplicates: 0 };
  const order = [asc(documents.discovered_at), asc(documents.id)];
  const chosen = shareByLane(documentsByLane(db, "new", order), limit, techShare).map((doc) => doc.id);
  const pending = db
    .select()
    .from(documents)
    .where(inArray(documents.id, chosen))
    .orderBy(...order)
    .all();

  for (const doc of pending) {
    let hash: string;
    let text = doc.text;
    let title = doc.title;
    let publishedAt = doc.published_at;
    let contentType: string | null = doc.content_type;
    let snapshotPath: string | null = doc.snapshot_path;

    if (text === null) {
      let result;
      try {
        result = await fetcher.get(doc.url);
      } catch (err) {
        if (err instanceof RobotsDisallowed) {
          db.update(documents)
            .set({ status: "blocked_robots", status_detail: err.message })
            .where(eq(documents.id, doc.id))
            .run();
          stats.blocked += 1;
        } else if (err instanceof FetchError) {
          db.update(documents)
            .set({ status: "failed", status_detail: err.message })
            .where(eq(documents.id, doc.id))
            .run();
          stats.failed += 1;
        } else {
          throw err;
        }
        continue;
      }

      const pdf =
        result.content_type.includes("application/pdf") ||
        new URL(result.url).pathname.endsWith(".pdf");
      const digest = createHash("sha256").update(result.content).digest("hex");
      const ext = pdf ? "pdf" : "html";
      const relPath = `${digest.slice(0, 2)}/${digest}.${ext}`;
      const fullPath = join(snapshotDir, digest.slice(0, 2), `${digest}.${ext}`);
      mkdirSync(dirname(fullPath), { recursive: true });
      writeFileSync(fullPath, result.content);
      snapshotPath = relPath;
      contentType = result.content_type;

      if (pdf) {
        const extracted = await pdfToText(result.content);
        text = extracted === "" ? null : extracted;
      } else {
        try {
          const page = htmlToText(result.content);
          if (title === null) title = page.title;
          if (publishedAt === null) publishedAt = page.published_at;
          text = page.text;
        } catch (err) {
          // One unreadable page must not stop the run: it would stay "new" and stop every later run too.
          const message = err instanceof Error ? err.message : String(err);
          db.update(documents)
            .set({
              status: "failed",
              status_detail: `Could not read page: ${message}`.slice(0, 500),
              snapshot_path: snapshotPath,
              content_type: contentType,
            })
            .where(eq(documents.id, doc.id))
            .run();
          stats.failed += 1;
          continue;
        }
      }

      if (text === null) {
        db.update(documents)
          .set({
            status: "failed",
            status_detail: "No text extracted",
            snapshot_path: snapshotPath,
            content_type: contentType,
          })
          .where(eq(documents.id, doc.id))
          .run();
        stats.failed += 1;
        continue;
      }
    }

    hash = contentHash(text);
    const other = db
      .select({ id: documents.id })
      .from(documents)
      .where(
        and(
          eq(documents.content_hash, hash),
          ne(documents.status, "new"),
          ne(documents.id, doc.id),
        ),
      )
      .orderBy(asc(documents.id))
      .limit(1)
      .get();

    if (other) {
      db.update(documents)
        .set({
          title,
          published_at: publishedAt,
          content_type: contentType,
          snapshot_path: snapshotPath,
          text,
          content_hash: hash,
          fetched_at: now,
          status: "duplicate",
          status_detail: `Same text as document ${other.id}`,
        })
        .where(eq(documents.id, doc.id))
        .run();
      stats.duplicates += 1;
    } else {
      db.update(documents)
        .set({
          title,
          published_at: publishedAt,
          content_type: contentType,
          snapshot_path: snapshotPath,
          text,
          content_hash: hash,
          fetched_at: now,
          status: "fetched",
          status_detail: null,
        })
        .where(eq(documents.id, doc.id))
        .run();
      stats.fetched += 1;
    }
  }

  return stats;
}
