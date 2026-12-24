import { createHash } from "node:crypto";
import { env, pipeline, type FeatureExtractionPipeline } from "@huggingface/transformers";

export interface Embedder {
  readonly dim: number;
  /** One vector per text, each L2-normalised (a zero vector stays zero). */
  embed(texts: string[]): Promise<Float32Array[]>;
}

/** The multilingual model through Transformers.js; loads lazily on the first non-empty embed(). */
export class TransformersEmbedder implements Embedder {
  readonly dim = 768;
  private extractor: Promise<FeatureExtractionPipeline> | null = null;
  private modelName: string;
  private cacheDir: string;
  private dtype: "q8" | "fp32";

  constructor(modelName: string, cacheDir: string, dtype: "q8" | "fp32" = "q8") {
    this.modelName = modelName;
    this.cacheDir = cacheDir;
    this.dtype = dtype;
  }

  async embed(texts: string[]): Promise<Float32Array[]> {
    if (texts.length === 0) return [];
    if (!this.extractor) {
      env.cacheDir = this.cacheDir;
      this.extractor = pipeline("feature-extraction", this.modelName, { dtype: this.dtype });
    }
    const out = await (await this.extractor)(texts, { pooling: "mean", normalize: true });
    return (out.tolist() as number[][]).map((row) => normalise(Float32Array.from(row)));
  }
}

/** Deterministic and offline: used in tests and the offline end-to-end test. */
export class HashEmbedder implements Embedder {
  readonly dim: number;

  constructor(dim = 256) {
    this.dim = dim;
  }

  async embed(texts: string[]): Promise<Float32Array[]> {
    return texts.map((text) => {
      const row = new Float32Array(this.dim);
      const tokens = text.toLowerCase().match(/[\p{L}\p{N}_]+/gu) ?? [];
      for (const token of tokens) {
        const hash = createHash("sha1").update(token).digest("hex");
        const index = Number(BigInt("0x" + hash) % BigInt(this.dim));
        row[index] += 1;
      }
      return normalise(row);
    });
  }
}

export function normalise(v: Float32Array): Float32Array {
  let sum = 0;
  for (const x of v) sum += x * x;
  const norm = Math.sqrt(sum);
  if (norm === 0) return new Float32Array(v);
  return Float32Array.from(v, (x) => x / norm);
}

export function dot(a: Float32Array, b: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += a[i] * b[i];
  return sum;
}

export function toBlob(v: Float32Array): Buffer {
  return Buffer.from(new Uint8Array(v.buffer, v.byteOffset, v.byteLength));
}

export function fromBlob(blob: Uint8Array): Float32Array {
  return new Float32Array(Uint8Array.from(blob).buffer);
}

/** Rows and query are already normalised. Returns [row index, similarity] pairs, best first; [] for no rows. */
export function cosineTopK(query: Float32Array, matrix: Float32Array[], k: number): [number, number][] {
  return matrix
    .map((row, index) => [index, dot(query, row)] as [number, number])
    .sort((a, b) => b[1] - a[1] || a[0] - b[0])
    .slice(0, k);
}
