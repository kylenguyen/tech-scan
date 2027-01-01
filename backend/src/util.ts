/** The shape of the global fetch; every module that makes HTTP requests takes one so tests can fake it. */
export type FetchFn = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

/** A problem with input from a person (CLI argument, seed file). The CLI prints its message and exits 1. */
export class InputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InputError";
  }
}

/** Runs fn over items with at most `limit` calls in flight; results keep the input order. */
export async function mapLimit<T, R>(
  items: readonly T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results: R[] = [];
  let next = 0;
  async function worker(): Promise<void> {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i], i);
    }
  }
  await Promise.all(Array.from({ length: Math.min(Math.max(1, limit), items.length) }, worker));
  return results;
}

/** "YYYY-MM-DD" of a Date in UTC. */
export function ymd(date: Date): string {
  return date.toISOString().slice(0, 10);
}
