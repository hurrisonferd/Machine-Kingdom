const IRREGULAR_PLURALS = new Map([
  ["person", "people"], ["child", "children"], ["man", "men"], ["woman", "women"],
  ["fact", "facts"], ["artifact", "artifacts"], ["member", "members"], ["memory", "memories"]
]);

export function pluralize(word, count = 2) {
  const value = String(word || "");
  if (Number(count) === 1) return value;
  if (IRREGULAR_PLURALS.has(value.toLowerCase())) return IRREGULAR_PLURALS.get(value.toLowerCase());
  if (/[^aeiou]y$/i.test(value)) return `${value.slice(0, -1)}ies`;
  if (/(s|x|z|ch|sh)$/i.test(value)) return `${value}es`;
  return `${value}s`;
}

export function pronounFor(member) {
  const value = String(member?.pronouns || member?.presentation?.pronouns || "").toLowerCase();
  if (value.includes("she")) return "she";
  if (value.includes("he")) return "he";
  if (value.includes("they")) return "they";
  return "they";
}

export function tenseFor(iso, now = new Date().toISOString()) {
  const then = Date.parse(iso || "");
  const current = Date.parse(now || "");
  if (!Number.isFinite(then) || !Number.isFinite(current)) return "UNKNOWN";
  return then <= current ? "PAST_OR_CURRENT" : "FUTURE";
}

export function combineClauses(clauses = [], { connector = " Also, " } = {}) {
  const parts = clauses.map((clause) => String(clause || "").trim()).filter(Boolean);
  return parts.join(connector);
}

export function questionForm(statement) {
  const text = String(statement || "").trim().replace(/[.!?]+$/, "");
  if (!text) return "What would you like to inspect?";
  if (/^(is|are|was|were|do|does|did|can|could|would|should|has|have)\b/i.test(text)) return `${text}?`;
  return `Is it true that ${text.charAt(0).toLowerCase()}${text.slice(1)}?`;
}

export function explanation({ claim, support = [], limitation = null } = {}) {
  const evidence = support.filter(Boolean).join("; ");
  return `${claim}${evidence ? ` The supporting local records are: ${evidence}.` : " No supporting local record is available."}${limitation ? ` ${limitation}` : ""}`;
}

export function controlledTransition(input, options = []) {
  const values = options.length ? options : ["Also,", "In addition,", "For the second part,", "Relatedly,"];
  let hash = 0;
  for (const char of String(input || "")) hash = (Math.imul(hash, 31) + char.charCodeAt(0)) >>> 0;
  return values[hash % values.length];
}

export function realizeComposite({ primaryText, secondaryText, primaryAct, secondaryAct, input = "" } = {}) {
  const first = String(primaryText || "").trim();
  const second = String(secondaryText || "").trim();
  if (!second || second === first) return { text: first, combined: false, transition: null };
  const direct = ["greeting", "who", "navigation", "disagreement", "correction"].includes(primaryAct)
    && ["who", "help", "artifact", "memory", "explanation"].includes(secondaryAct);
  const transition = direct ? " " : ` ${controlledTransition(input)} `;
  return {
    text: `${first}${transition}${second}`.replace(/\s+/g, " ").trim(),
    combined: true,
    transition: transition.trim() || null
  };
}

export function semanticFingerprint(text) {
  const value = String(text || "").toLowerCase();
  return {
    numbers: [...value.matchAll(/\b\d+(?:\.\d+)?\b/g)].map((match) => match[0]).sort(),
    negations: (value.match(/\b(not|no|never|neither|nor|cannot)\b/g) || []).length,
    citations: [...value.matchAll(/local:[a-z0-9-]+/g)].map((match) => match[0]).sort(),
    proper_tokens: [...value.matchAll(/\b[A-Z][A-Z0-9_-]{2,}\b/g)].map((match) => match[0]).sort()
  };
}

export function preservesMeaning(before, after) {
  const a = semanticFingerprint(before);
  const b = semanticFingerprint(after);
  return {
    preserved: JSON.stringify(a.numbers) === JSON.stringify(b.numbers)
      && a.negations === b.negations
      && JSON.stringify(a.citations) === JSON.stringify(b.citations),
    before: a,
    after: b
  };
}
