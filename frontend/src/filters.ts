import { useSearchParams } from "react-router-dom";
import { KEEP_SCROLL } from "./scroll";

function words(text: string): string[] {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word !== "");
}

/** True when every word of `query` starts a word of `text`. Ignores case. An empty query matches everything. */
export function matchesWords(query: string, text: string): boolean {
  const queryWords = words(query);
  const textWords = words(text);
  return queryWords.every((queryWord) => textWords.some((textWord) => textWord.startsWith(queryWord)));
}

/** Filters kept in the page's address. `get` gives "" when a filter is not set; `set` with "" removes it. */
export function useFilters(): {
  get(name: string): string;
  set(name: string, value: string): void;
  clear(names: string[]): void;
} {
  const [params, setSearchParams] = useSearchParams();
  return {
    get(name: string): string {
      return params.get(name) ?? "";
    },
    set(name: string, value: string): void {
      const next = new URLSearchParams(params);
      if (value === "") next.delete(name);
      else next.set(name, value);
      setSearchParams(next, { replace: true, state: KEEP_SCROLL });
    },
    clear(names: string[]): void {
      const next = new URLSearchParams(params);
      for (const name of names) next.delete(name);
      setSearchParams(next, { replace: true, state: KEEP_SCROLL });
    },
  };
}
