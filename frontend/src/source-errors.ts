const RULES: { pattern: RegExp; what: string; wait: string }[] = [
  {
    pattern: /robots\.txt/i,
    what: "The site forbids automated reading.",
    wait: "Waiting will not help.",
  },
  {
    pattern: /HTTP (401|403|451)\b/,
    what: "The site refused to let the scan in.",
    wait: "Waiting is unlikely to help.",
  },
  {
    pattern: /HTTP (404|410)\b/,
    what: "The address no longer exists on the site.",
    wait: "Waiting will not help: the address needs changing.",
  },
  {
    pattern: /HTTP (429|5\d\d)\b/,
    what: "The site was too busy or had a fault of its own.",
    wait: "It may work again at the next scan.",
  },
  {
    pattern: /time(d )?out/i,
    what: "The site did not answer in time.",
    wait: "It may work again at the next scan.",
  },
  {
    pattern: /^(TypeError|Error|AbortError): http|fetch failed/i,
    what: "The site could not be reached.",
    wait: "It may work again at the next scan.",
  },
];

export function explainError(error: string): { what: string; wait: string } {
  for (const rule of RULES) {
    if (rule.pattern.test(error)) {
      return { what: rule.what, wait: rule.wait };
    }
  }
  return {
    what: "The site answered, but the scan could not read what it sent.",
    wait: "Waiting is unlikely to help.",
  };
}
