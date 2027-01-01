/** Some feeds list articles years old; what they describe is no longer new. */
export const MAX_AGE_DAYS = 365;

export const SUPPORTED_LANGUAGES: ReadonlySet<string> = new Set(["en", "zh", "ja", "ko"]);

const EXCLUDED_TITLE_PATTERNS = [
  /\bjobs?\b/i,
  /\bvacanc(y|ies)\b/i,
  /\bcareers?\b/i,
  /\bwe'?re hiring\b/i,
  /\bwebinar\b/i,
  /\bregister now\b/i,
];

export function prescreen(title: string | null, text: string, language: string | null): string | null {
  if (language !== null && !SUPPORTED_LANGUAGES.has(language)) {
    return `Unsupported language: ${language}`;
  }
  const n = [...text.trim()].length;
  const min = language === "zh" || language === "ja" || language === "ko" ? 150 : 400;
  if (n < min) return `Too short (${n} characters)`;
  if (title !== null && EXCLUDED_TITLE_PATTERNS.some((re) => re.test(title))) {
    return `Excluded title: ${title}`;
  }
  return null;
}
