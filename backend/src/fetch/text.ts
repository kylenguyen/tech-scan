import { createHash } from "node:crypto";
import { Readability } from "@mozilla/readability";
import { parseHTML } from "linkedom";
import { extractText, getDocumentProxy } from "unpdf";

export type PageText = { title: string | null; text: string | null; html: string | null; published_at: Date | null };

const BLOCKS = "p, li, h1, h2, h3, h4, h5, h6, blockquote, pre, tr, br, div";

export function htmlToText(html: Uint8Array | string): PageText {
  const source = typeof html === "string" ? html : new TextDecoder("utf-8").decode(html);
  // linkedom has no document element for a blank page, and throws on document.title.
  if (source.trim() === "") return { title: null, text: null, html: null, published_at: null };
  const { document } = parseHTML(source);
  const pageTitle = document.title || null;
  // linkedom's document is close enough for Readability; the DOM types are not in this project's lib.
  const reader = new Readability(document as never, { serializer: (el) => el });
  const article = reader.parse();
  if (!article) return { title: pageTitle, text: null, html: null, published_at: null };
  const root = article.content as unknown as {
    querySelectorAll(s: string): Iterable<{ append(t: string): void }>;
    textContent: string | null;
    innerHTML: string;
  };
  const articleHtml = root.innerHTML;
  for (const el of root.querySelectorAll(BLOCKS)) el.append("\n");
  const text = (root.textContent ?? "")
    .split("\n")
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join("\n");
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(article.publishedTime ?? "");
  return {
    title: article.title || pageTitle,
    text: text || null,
    html: text ? articleHtml : null,
    published_at: m ? new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))) : null,
  };
}

export async function pdfToText(data: Uint8Array): Promise<string> {
  try {
    const pdf = await getDocumentProxy(new Uint8Array(data));
    const { text } = await extractText(pdf, { mergePages: false });
    return text.slice(0, 200).join("\n\n").trim();
  } catch {
    return "";
  }
}

export function normaliseUrl(url: string): string {
  const parsed = new URL(url);
  parsed.hash = "";
  const kept = new URLSearchParams();
  for (const [key, value] of parsed.searchParams) {
    if (key.startsWith("utm_") || ["fbclid", "gclid", "mc_cid", "mc_eid"].includes(key)) continue;
    kept.append(key, value);
  }
  parsed.search = kept.toString();
  if (parsed.pathname !== "/" && parsed.pathname.endsWith("/")) {
    parsed.pathname = parsed.pathname.slice(0, -1);
  }
  return parsed.href;
}

export function contentHash(text: string): string {
  return createHash("sha256").update(text.split(/\s+/).filter(Boolean).join(" "), "utf8").digest("hex");
}
