import { describe, expect, it } from "vitest";
import {
  HashEmbedder,
  TransformersEmbedder,
  cosineTopK,
  dot,
  fromBlob,
  normalise,
  toBlob,
} from "../src/embed.ts";
import { tempDir } from "./helpers.ts";

describe("embed", () => {
  it("hash embedder returns unit rows", async () => {
    const rows = await new HashEmbedder(64).embed(["a b", "c"]);
    expect(rows).toHaveLength(2);
    for (const row of rows) {
      expect(row).toBeInstanceOf(Float32Array);
      expect(row).toHaveLength(64);
      expect(Math.sqrt(dot(row, row))).toBeCloseTo(1, 6);
    }
  });

  it("hash embedder ranks similar text higher", async () => {
    const [a, b, c] = await new HashEmbedder().embed([
      "family support app",
      "family support app pilot",
      "harbour shipping tariffs",
    ]);
    expect(dot(a, b)).toBeGreaterThan(dot(a, c));
  });

  it("hash embedder keeps empty text zero", async () => {
    const [row] = await new HashEmbedder(32).embed([""]);
    expect(row).toHaveLength(32);
    expect(Array.from(row)).toEqual(Array(32).fill(0));
  });

  it("blob round trip", () => {
    const v = Float32Array.from([1, -2.5, 0, 3.25, 0.125]);
    const blob = toBlob(v);
    expect(blob.length).toBe(4 * v.length);
    const back = fromBlob(blob);
    expect(back).toHaveLength(v.length);
    for (let i = 0; i < v.length; i++) expect(back[i]).toBe(v[i]);
  });

  it("cosine top k", () => {
    const query = normalise(Float32Array.from([1, 0, 0]));
    const matrix = [
      normalise(Float32Array.from([1, 0, 0])),
      normalise(Float32Array.from([0, 1, 0])),
      normalise(Float32Array.from([0.6, 0.8, 0])),
    ];
    const top = cosineTopK(query, matrix, 2);
    expect(top).toHaveLength(2);
    expect(top[0][0]).toBe(0);
    expect(top[0][1]).toBeCloseTo(1, 5);
    expect(top[1][0]).toBe(2);
    expect(top[1][1]).toBeCloseTo(0.6, 5);
    expect(top[0][1]).toBeGreaterThan(top[1][1]);
    expect(cosineTopK(query, [], 2)).toEqual([]);
  });

  it("transformers embedder skips empty input", async () => {
    const embedder = new TransformersEmbedder("x", tempDir());
    await expect(embedder.embed([])).resolves.toEqual([]);
  });
});
