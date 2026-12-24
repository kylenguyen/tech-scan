# Backend library calls

Versions resolved on 2026-12-24 with Node 26.14 and npm 11.21: drizzle-orm 0.45.4, drizzle-kit 0.31.11,
better-sqlite3 13.2.0, fastify 5.12.10, @fastify/cookie 11.1.6, @fastify/static 11.0.0, zod 4.6.7,
openai 7.82.1, @huggingface/transformers 4.3.2, fuzzball 2.2.6, yaml 2.9.1, commander 15.1.0,
robots-parser 3.1.2, rss-parser 3.13.0, @mozilla/readability 0.6.0, linkedom 0.18.15, unpdf 3.1.0,
typescript 7.1.2, vitest 5.1.2, oxlint 1.99.0, @types/node 26.6.12, @types/better-sqlite3 9.6.0.

Each call below was run against these versions with `node file.ts` (Node strips the types itself).

## Node and TypeScript

- Node 26 runs `.ts` files directly. Only erasable syntax works: no `enum`, no `namespace`, no constructor
  parameter properties (`constructor(public x: number)`). `tsconfig.json` sets `erasableSyntaxOnly`, so `tsc`
  reports them.
- Relative imports name the `.ts` file: `import { openDb } from "./db/index.ts"`. Type-only imports use
  `import type` (`verbatimModuleSyntax`).
- `Temporal` is a global (types come from `"lib": ["ESNext"]`):
  ```ts
  const local = Temporal.Instant.fromEpochMilliseconds(now.getTime()).toZonedDateTimeISO("Asia/Singapore").toPlainDate();
  local.dayOfWeek;                                  // 1 = Monday … 7 = Sunday
  local.subtract({ days: local.dayOfWeek - 1 }).toString();   // "2026-12-21"
  new Date(Temporal.PlainDate.from("2026-12-21").toZonedDateTime({ timeZone: "Asia/Singapore" }).epochMilliseconds);
  //   2026-12-20T16:00:00.000Z
  ```
- `import.meta.main` is `true` only in the file Node was started with.
- `crypto.argon2Sync("argon2id", { message, nonce, memory, passes, parallelism, tagLength })` returns a
  `Buffer` (36 ms with memory 19456 KiB, 2 passes).

## drizzle-orm with better-sqlite3

better-sqlite3 13 ships prebuilt binaries in its package, so it works although npm 11 skips install scripts.
Every query is synchronous.

```ts
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { and, asc, count, desc, eq, gt, gte, inArray, isNull, like, lt, lte, ne, or, sql } from "drizzle-orm";

const client = new Database(path);            // ":memory:" for tests
client.pragma("journal_mode = WAL");
client.pragma("journal_mode", { simple: true });   // "wal"
const db = drizzle({ client, schema });       // schema = import * as schema from "./schema.ts"
migrate(db, { migrationsFolder });            // applies src/db/migrations; safe to call again

const row = db.insert(initiatives).values({ name: "X" }).returning().get();     // full row, defaults filled
db.insert(documents).values([{ url: "a" }, { url: "b" }]).run();
db.select().from(initiatives).where(eq(initiatives.id, 1)).get();               // row | undefined
db.select({ id: initiatives.id }).from(initiatives).where(like(initiatives.pillars, '%"B"%')).all();
db.select().from(initiatives).orderBy(sql`${initiatives.priority} is null`, desc(initiatives.priority), desc(initiatives.id)).limit(25).offset(0).all();
db.select({ n: count() }).from(initiatives).get()!.n;                         // number
db.select({ id: extractions.initiative_id, n: count() }).from(extractions).where(inArray(extractions.initiative_id, ids)).groupBy(extractions.initiative_id).all();
db.update(initiatives).set({ priority: 4 }).where(eq(initiatives.id, 1)).run();
db.delete(queueItems).where(and(eq(queueItems.week_start, ws), eq(queueItems.status, "pending"))).run();
db.transaction((tx) => { tx.insert(labels).values({ ... }).run(); tx.update(initiatives).set({ ... }).where(...).run(); });
db.all<{ name: string }>(sql`select name from sqlite_master where type = 'table'`);
```

- A unique-constraint violation throws an error whose `code` is `"SQLITE_CONSTRAINT_UNIQUE"`.
- JSON columns (`text({ mode: "json" })`) store JSON text, so `like(column, '%"B"%')` finds a code in a list.
- `timestamp_ms` columns read and write `Date` objects.
- Don't use `db.$count(...)`: it returns a builder that must be awaited. Use `select({ n: count() })`.
- `lower` has no helper: `sql<string>\`lower(${initiatives.name})\``.

Migrations: `npx drizzle-kit generate --name init` reads `drizzle.config.ts` and writes
`src/db/migrations/0000_init.sql` plus `src/db/migrations/meta/`. Commit all of them.

## Fastify

```ts
import Fastify, { type FastifyInstance, type FastifyReply, type FastifyRequest } from "fastify";
import cookie from "@fastify/cookie";
import fastifyStatic from "@fastify/static";

const app = Fastify({ logger: false });
await app.register(cookie);
app.setErrorHandler((err, req, reply) => { ... reply.code(status).send({ detail: message }); });
app.post("/api/auth/login", async (req, reply) => { req.body; return { id: 1 }; });       // returned object → 200 JSON
app.get("/api/initiatives/:id", async (req) => Number((req.params as { id: string }).id));
app.delete("/api/x", async (_req, reply) => reply.code(204).send());
reply.setCookie("ts_session", token, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 2592000, secure: false });
//   Set-Cookie: ts_session=tok; Max-Age=2592000; Path=/; HttpOnly; SameSite=Lax
reply.clearCookie("ts_session", { path: "/" });
req.cookies.ts_session;                                   // string | undefined

await app.register(fastifyStatic, { root: staticDir, wildcard: false });   // serves files under root
app.setNotFoundHandler((req, reply) => reply.sendFile("index.html"));      // sendFile exists only after fastifyStatic
```

- With `wildcard: false`, `/assets/app.js` is served from disk and `/..%2f..%2fetc%2fpasswd` reaches the
  not-found handler, never a file outside `root`.
- A body that is not valid JSON never reaches the handler: Fastify raises an error with `statusCode` 400
  (`Body is not valid JSON but content-type is set to 'application/json'`).
- Tests use `app.inject` (no network):
  ```ts
  const res = await app.inject({ method: "POST", url: "/api/auth/login", payload: { username: "kyle", password: "pw" } });
  res.statusCode; res.json(); res.body; res.headers["set-cookie"]; res.cookies;   // [{ name, value, ... }]
  await app.inject({ method: "GET", url: "/api/auth/me", cookies: { ts_session: token } });
  ```
- `await app.listen({ host, port })` starts the server; `await app.close()` stops it.

## zod 4

```ts
import { z } from "zod";
z.coerce.number().int().min(1).default(8);   // "8" → 8
z.stringbool().default(false);               // "true" | "false" | "1" | "0" | "yes" | "no" …
z.preprocess((v) => ..., z.string().nullable());
const r = Schema.safeParse(value); r.success; r.data; r.error.issues;   // [{ path, message }]
Schema.parse(value);                          // throws ZodError
```

`z.enum(["a", "b"])` needs a non-empty tuple; `codes(LIST)` in `taxonomy.ts` gives one.

## DeepSeek through the openai SDK

```ts
import OpenAI from "openai";
const client = new OpenAI({ apiKey, baseURL: "https://api.deepseek.com", timeout: 120_000, maxRetries: 2, fetch: fetchFn });
const resp = await client.chat.completions.create({
  model: "deepseek-flash",                       // lists as "DeepSeek-V4.1-Flash" in GET /models
  messages: [{ role: "system", content: system }, { role: "user", content: user }],
  temperature: 0,
  response_format: { type: "json_object" },
  reasoning_effort: "low",                       // accepted: low | high | max
  max_tokens: 8000,
});
resp.choices[0].message.content;   // string | null
resp.choices[0].finish_reason;     // "stop"; "length" when max_tokens was hit
resp.usage?.prompt_tokens; resp.usage?.completion_tokens; resp.model;
```

- `fetch` is optional; tests pass a function `(url, init) => Promise<Response>`. The request goes to
  `https://api.deepseek.com/chat/completions` and `init.body` is the JSON request.
- Every SDK error (4xx, 5xx, timeout, connection) is an `OpenAI.APIError`; a 400 with
  `{"error": {"message": "bad"}}` has message `400 bad`.
- JSON mode needs the word "JSON" in the prompt; all three prompts contain it.

A chat-completion body for a fake `fetch`:

```json
{"id": "x", "object": "chat.completion", "created": 0, "model": "deepseek-flash",
 "choices": [{"index": 0, "message": {"role": "assistant", "content": "{\"ok\": true}"}, "finish_reason": "stop"}],
 "usage": {"prompt_tokens": 12, "completion_tokens": 5, "total_tokens": 17}}
```

## fetch (built into Node)

```ts
const res = await fetchFn(url, { headers: { "User-Agent": ua, "If-None-Match": etag }, redirect: "follow", signal: AbortSignal.timeout(30_000) });
res.status; res.url; res.headers.get("content-type"); res.headers.get("etag");
new Uint8Array(await res.arrayBuffer());
```

- A network failure rejects with `TypeError` ("fetch failed"); a timeout with a `DOMException` named
  `TimeoutError`.
- `Response.url` is `""` for a `Response` built in a test, so use `res.url || url`.
- `new Response(body, { status: 304 })` throws unless `body` is `null` (304 is a null-body status).
- A fake fetch for tests: `async (input, init) => handler(new Request(input, init))`, where the handler
  reads `req.url`, `req.method`, `req.headers.get(...)` and returns a `Response`.

## robots-parser

```ts
import robotsParser from "robots-parser";
const robots = robotsParser("https://ex.org/robots.txt", robotsText);
robots.isAllowed("https://ex.org/private/a", userAgent);   // false; true when allowed; undefined for another host
```

## rss-parser

```ts
import Parser from "rss-parser";
const feed = await new Parser().parseString(xmlText);
feed.items;   // [{ link, title, isoDate }] for RSS 2.0 and Atom; isoDate "2026-12-24T05:30:00.000Z" or undefined
```

- Atom `<link href>` arrives as `link`.
- HTML input rejects with `Feed not recognized as RSS 1 or 2.`; plain text rejects with
  `Non-whitespace before first tag. …`.

## Readability and linkedom

```ts
import { Readability } from "@mozilla/readability";
import { parseHTML } from "linkedom";
const { document } = parseHTML(htmlString);
const article = new Readability(document as unknown as Document, { serializer: (el: Node) => el }).parse();
article?.title;           // "Proactive benefits pilot"
article?.publishedTime;   // "2026-11-02" from <meta property="article:published_time">, or null
article?.content;         // with the serializer above: the main-content element (linkedom Element)
```

- `parse()` returns `null` for a page without main content (`<html><body></body></html>`).
- `textContent` runs paragraphs together ("form.The"). To keep line breaks, append `"\n"` to every
  `p, li, h1, h2, h3, h4, h5, h6, blockquote, pre, tr, br, div` element inside `article.content`, then read
  its `textContent`, collapse whitespace within each line, and drop empty lines. Entities come out decoded
  (`&amp;` → `&`). Navigation and footer text are left out.
- Decode bytes with `new TextDecoder("utf-8").decode(bytes)` (invalid bytes become U+FFFD).

## unpdf

```ts
import { extractText, getDocumentProxy } from "unpdf";
const pdf = await getDocumentProxy(new Uint8Array(data));     // pass a copy: unpdf detaches the buffer it gets
const { totalPages, text } = await extractText(pdf, { mergePages: false });   // text: string[] per page
```

An invalid PDF rejects (`InvalidPDFException: Invalid PDF structure.`). unpdf prints
`Warning: Indexing all PDF objects` for broken files; ignore it.

A minimal one-page PDF for tests, verified to extract as `["Hello family support pilot"]`:

```ts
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
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("");
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new TextEncoder().encode(out);
}
```

## Transformers.js embeddings

```ts
import { env, pipeline } from "@huggingface/transformers";
env.cacheDir = cacheDir;
const extractor = await pipeline("feature-extraction", "Xenova/paraphrase-multilingual-mpnet-base-v2", { dtype: "q8" });
const out = await extractor(texts, { pooling: "mean", normalize: true });
out.dims;      // [texts.length, 768]
out.tolist();  // number[][], rows L2-normalised
```

The first use downloads the quantised model (283 MB) into `cacheDir`; loading takes about 20 s. It is
multilingual: "automatic payment of child benefit" and "自动发放育儿津贴" have cosine 0.78. Tests never load
it; they use `HashEmbedder`.

## fuzzball

```ts
import * as fuzz from "fuzzball";
fuzz.partial_ratio(short, long, { full_process: false });   // 0..100: best match of short against any substring of long
```

One changed character in a 60-character quote scores 98. A 60-character quote against 28,000 characters
takes about 5 ms.

## yaml

```ts
import YAML from "yaml";
YAML.parse(readFileSync(path, "utf8"));   // plain objects and arrays
```

## commander

```ts
import { Command, CommanderError, Option } from "commander";
const program = new Command("techscan")
  .exitOverride()                                   // throw CommanderError instead of calling process.exit
  .configureOutput({ writeOut: (s) => io.out(s.trimEnd()), writeErr: (s) => io.err(s.trimEnd()) });
program.command("create-user").argument("<username>")
  .addOption(new Option("--role <role>").makeOptionMandatory()).option("--password <password>")
  .action(async (username: string, opts: { role: string; password?: string }) => { ... });
program.command("serve").option("--host <host>", "", "127.0.0.1").option("--port <port>", "", "8000").option("--no-scheduler");
//   serve with no flags → opts { host: "127.0.0.1", port: "8000", scheduler: true }
await program.parseAsync(argv, { from: "user" });    // argv without "node" and the script path
```

`--help` throws a `CommanderError` with `exitCode` 0; a missing mandatory option or no command throws one
with `exitCode` 1, after writing the message through `writeErr`.

A hidden password prompt, verified under a terminal (the typed text is not echoed):

```ts
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
async function promptHidden(question: string): Promise<string> {
  process.stdout.write(question);
  const muted = new Writable({ write: (_chunk, _enc, done) => done() });
  const rl = createInterface({ input: process.stdin, output: muted, terminal: true });
  try {
    return await rl.question("");
  } finally {
    rl.close();
    process.stdout.write("\n");
  }
}
```

## GDELT DOC 2.0 API

```
GET https://api.gdeltproject.org/api/v2/doc/doc
    ?query=<query> sourcelang:<english|japanese|korean|chinese>
    &mode=artlist&format=json&maxrecords=50&timespan=7d&sort=datedesc
```

- Results: `{"articles": [{"url": "...", "url_mobile": "", "title": "...", "seendate": "20261224T053000Z",
  "socialimage": "...", "domain": "example.com", "language": "English", "sourcecountry": "United States"}]}`.
- No results: the body is `{}`.
- Too fast (more than one request per 5 s): HTTP 429, body text starting `Please limit requests to one every 5
  seconds`. The same text can also come with status 200.
- A keyword under 3 characters: status 200, body text `Your search contained a keyword that was too short.`
- Map language codes: `{ en: "english", ja: "japanese", ko: "korean", zh: "chinese" }`.

## OpenAlex works API

```
GET https://api.openalex.org/works
    ?search=<query>&filter=from_publication_date:<YYYY-MM-DD>&per-page=25
    &select=id,doi,title,publication_date,language,primary_location,abstract_inverted_index
```

Response (trimmed, real):

```json
{"meta": {"count": 49906, "page": 1, "per_page": 2},
 "results": [{"id": "https://openalex.org/W7225814415",
              "doi": "https://doi.org/10.3262/978-3-6965-0083-2_014",
              "title": "Case note creation in social work using artificial intelligence – Findings from a mixed-method research project",
              "publication_date": "2026-11-11", "language": "en",
              "primary_location": {"landing_page_url": "https://doi.org/10.3262/978-3-6965-0083-2_014", "pdf_url": null},
              "abstract_inverted_index": {"This": [0], "study": [1, 128], "examines": [2]}}]}
```

- `abstract_inverted_index` maps each word to its positions; it can be `null`.
- Without an API key every request costs from a shared free budget of $0.10 a day per IP ($0.001 a request).
  Do not send an email address or `mailto` parameter.
