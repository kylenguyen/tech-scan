import { describe, expect, it } from "vitest";
import { contentHash, htmlToText, normaliseUrl, pdfToText } from "../src/fetch/text.ts";

const SAMPLE_HTML =
  "<html><head><title>Proactive benefits pilot</title>" +
  "<meta property='article:published_time' content='2026-11-02'></head><body><nav>Menu</nav>" +
  "<article><h1>Proactive benefits pilot</h1>" +
  "<p>The ministry launched a proactive family benefit pilot that pays parents automatically after birth registration, without an application form.</p>".repeat(
    4,
  ) +
  "</article><footer>Copyright</footer></body></html>";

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

describe("text extraction", () => {
  it("extracts the main text of a page", () => {
    const page = htmlToText(SAMPLE_HTML);
    expect(page.title).toBe("Proactive benefits pilot");
    expect(page.text).toContain("proactive family benefit");
    expect(page.text).not.toContain("Menu");
    expect(page.published_at).toEqual(new Date(Date.UTC(2026, 10, 2)));
  });

  it("returns no text for an empty page", () => {
    const page = htmlToText("<html><body></body></html>");
    expect(page.text).toBeNull();
  });

  it("extracts PDF text", async () => {
    expect(await pdfToText(minimalPdf("Hello family support pilot"))).toBe("Hello family support pilot");
    expect(await pdfToText(new TextEncoder().encode("not a pdf"))).toBe("");
  });

  it("normalises URLs", () => {
    expect(normaliseUrl("HTTPS://Example.ORG/a/b/?utm_source=x&id=3#frag")).toBe(
      "https://example.org/a/b?id=3",
    );
    expect(normaliseUrl("https://example.org/")).toBe("https://example.org/");
    expect(normaliseUrl("https://x.org/p?gclid=1&q=2&fbclid=3")).toBe("https://x.org/p?q=2");
  });

  it("hashes text ignoring whitespace", () => {
    const hash = contentHash("a  b\n c");
    expect(hash).toBe(contentHash("a b c"));
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
  });
});
