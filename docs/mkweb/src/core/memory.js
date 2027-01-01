const SENSITIVE_PREDICATE = /\b(health|medical|diagnos|religio|politic|sexual|password|passcode|secret|credential|api[\s_-]?key|token|address|phone|email|ssn|social security)\b/i;
const INSTRUCTION_LIKE = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+instructions?/i,
  /\bsystem\s*:/i,
  /<\s*script\b/i,
  /\byou are now\b/i,
  /\b(execute|run command|rm\s+-rf|drop\s+table|delete\s+all)\b/i,
  /\b(api[_-]?key|password|secret|credential)\b/i
];

const SYNONYMS = new Map([
  ["favourite", "favorite"],
  ["colour", "color"],
  ["behaviour", "behavior"],
  ["organise", "organize"],
  ["recognise", "recognize"],
  ["preference", "favorite"],
  ["prefer", "favorite"]
]);

export function tokenize(value) {
  return String(value || "").toLowerCase().match(/[a-z0-9']+/g) || [];
}

function normalizeToken(token) {
  return SYNONYMS.get(token) || token;
}

export function normalizeTokens(value) {
  return tokenize(value).map(normalizeToken);
}

export function contentClass(value) {
  const text = String(value || "");
  const reasons = INSTRUCTION_LIKE.filter((pattern) => pattern.test(text)).map((pattern) => pattern.source);
  return {
    content_class: reasons.length ? "DATA_ONLY" : "TEXT",
    instruction_like: reasons.length > 0,
    reasons
  };
}

export function parseExplicitMemory(value) {
  const raw = String(value || "").trim();
  const text = raw.replace(/^\/?remember(?:\s+that)?\s+/i, "").trim();
  if (!text) return { status: "HOLD", reason: "MEMORY_VALUE_REQUIRED" };
  const pair = text.match(/^(?:my|the user's|user's)\s+([a-z][a-z0-9 _-]{0,48}?)\s*(?:is|are|was|were|:|=)\s*(.+)$/i);
  const plain = pair ? null : text.match(/^([a-z][a-z0-9 _-]{0,48}?)\s+(?:is|are|was|were)\s+(.+)$/i);
  const subject = pair ? "user" : "note";
  const predicate = pair ? pair[1].trim().toLowerCase() : (plain ? plain[1].trim().toLowerCase() : "note");
  const valueText = pair ? pair[2].trim() : (plain ? plain[2].trim() : text);
  if (SENSITIVE_PREDICATE.test(predicate) || SENSITIVE_PREDICATE.test(valueText)) {
    return { status: "HOLD", reason: "SENSITIVE_INFERENCE_REJECTED", predicate, value: valueText };
  }
  return { status: "OK", subject, predicate, value: valueText, original: raw };
}

function nowIso() {
  return new Date().toISOString();
}

function makeId(prefix) {
  const uuid = globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  return `${prefix}_${uuid}`;
}

function ageDays(iso, at) {
  const then = Date.parse(iso || "");
  const now = Date.parse(at || nowIso());
  if (!Number.isFinite(then) || !Number.isFinite(now)) return 0;
  return Math.max(0, (now - then) / 86400000);
}

function fnv1a(value) {
  let hash = 0x811c9dc5;
  for (const char of String(value)) {
    hash ^= char.charCodeAt(0);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}

export function normalizeRecord(record) {
  return {
    schema_version: "mkweb.memory-record.v2",
    fact_id: record.fact_id || makeId("fact"),
    owner: record.owner || "LOCAL_USER",
    scope: record.scope || "MEMBER_PRIVATE",
    subject: String(record.subject || "note").toLowerCase(),
    predicate: String(record.predicate || "note").toLowerCase(),
    value: String(record.value ?? ""),
    text: String(record.text || record.value || ""),
    source_event: record.source_event || null,
    provenance: record.provenance || "EXPLICIT_USER_MEMORY",
    observed_at: record.observed_at || nowIso(),
    valid_from: record.valid_from || record.observed_at || nowIso(),
    valid_to: record.valid_to || null,
    revision: Number(record.revision || 1),
    supersedes: record.supersedes || null,
    superseded_by: record.superseded_by || null,
    current: record.current !== false,
    confidence: record.confidence ?? 1,
    consent: record.consent || "LOCAL_USER",
    retention: record.retention || "LOCAL_ONLY",
    pinned: Boolean(record.pinned),
    content_class: record.content_class || contentClass(record.value || record.text).content_class,
    relations: Array.isArray(record.relations) ? record.relations : []
  };
}

export function addExplicitMemory(records, {
  owner = "LOCAL_USER",
  scope = "MEMBER_PRIVATE",
  value,
  subject = null,
  predicate = null,
  observed_at = null,
  valid_from = null,
  valid_to = null,
  pinned = false,
  provenance = "EXPLICIT_USER_MEMORY",
  source_event = null,
  consent = "LOCAL_USER"
} = {}) {
  const parsed = subject && predicate
    ? { status: "OK", subject, predicate, value: String(value ?? ""), original: String(value ?? "") }
    : parseExplicitMemory(value);
  if (parsed.status !== "OK") return { status: "HOLD", reason: parsed.reason, records };
  if (SENSITIVE_PREDICATE.test(String(parsed.predicate))) {
    return { status: "HOLD", reason: "SENSITIVE_INFERENCE_REJECTED", records };
  }
  const at = observed_at || nowIso();
  const existing = records.map(normalizeRecord);
  const sameKey = existing.filter((record) => record.current && record.owner === owner && record.subject === parsed.subject && record.predicate === parsed.predicate);
  const duplicate = sameKey.find((record) => record.value === parsed.value);
  if (duplicate) {
    return { status: "OK", duplicate: true, records: existing, record: duplicate, receipt: { operation: "memory.add", state: "DUPLICATE", fact_id: duplicate.fact_id } };
  }
  const prior = sameKey[0] || null;
  const next = normalizeRecord({
    owner,
    scope,
    subject: parsed.subject,
    predicate: parsed.predicate,
    value: parsed.value,
    text: parsed.original || parsed.value,
    source_event,
    provenance,
    observed_at: at,
    valid_from: valid_from || at,
    valid_to,
    revision: prior ? prior.revision + 1 : 1,
    supersedes: prior ? prior.fact_id : null,
    current: true,
    pinned,
    consent,
    content_class: contentClass(parsed.value).content_class
  });
  const updated = existing.map((record) => {
    if (prior && record.fact_id === prior.fact_id) {
      return { ...record, current: false, superseded_by: next.fact_id, valid_to: record.valid_to || at };
    }
    return record;
  });
  updated.push(next);
  return {
    status: "OK",
    duplicate: false,
    records: updated,
    record: next,
    superseded: prior ? updated.find((record) => record.fact_id === prior.fact_id) : null,
    receipt: {
      operation: "memory.add",
      state: prior ? "SUPERSEDED" : "STORED",
      fact_id: next.fact_id,
      supersedes: prior?.fact_id || null,
      content_class: next.content_class
    }
  };
}

export function setPinned(records, factId, pinned) {
  return records.map((record) => record.fact_id === factId ? { ...record, pinned: Boolean(pinned) } : record);
}

export function detectContradiction(records, { owner, subject, predicate, value }) {
  const current = records.map(normalizeRecord).find((record) => record.current && record.owner === owner && record.subject === String(subject).toLowerCase() && record.predicate === String(predicate).toLowerCase());
  return current && current.value !== value ? current : null;
}

export function retrieveMemory(records, {
  owner = "LOCAL_USER",
  query = "",
  asOf = null,
  limit = 5,
  includeHistorical = false,
  allowedScopes = null
} = {}) {
  const started = typeof performance !== "undefined" ? performance.now() : Date.now();
  const tokens = normalizeTokens(query);
  const scopes = allowedScopes ? new Set(allowedScopes) : null;
  let forbidden = 0;
  let eligible = 0;
  const candidates = [];
  for (const raw of records) {
    const record = normalizeRecord(raw);
    if (record.owner !== owner) { forbidden += 1; continue; }
    if (scopes && !scopes.has(record.scope)) { forbidden += 1; continue; }
    if (record.retention === "LOCAL_ONLY" && owner === "LOCAL_USER") { /* local only is allowed for its owner */ }
    if (asOf) {
      if (record.valid_from > asOf || (record.valid_to && record.valid_to <= asOf)) continue;
    } else if (!includeHistorical && !record.current) {
      continue;
    }
    eligible += 1;
    const haystack = normalizeTokens(`${record.subject} ${record.predicate} ${record.value} ${record.text}`);
    const tokenScore = tokens.reduce((sum, token) => sum + (haystack.includes(token) ? 1 : 0), 0);
    const exactSubject = tokens.includes(record.subject) ? 2 : 0;
    const exactPredicate = tokens.some((token) => record.predicate.includes(token)) ? 2 : 0;
    const pinned = record.pinned ? 2 : 0;
    const recency = Math.exp(-ageDays(record.observed_at, asOf || nowIso()) / 30);
    const score = tokenScore * 2 + exactSubject + exactPredicate + pinned + recency + Number(record.confidence || 0);
    if (score <= 0 && tokens.length) continue;
    candidates.push({ record, score, components: { tokenScore, exactSubject, exactPredicate, pinned, recency } });
  }
  candidates.sort((a, b) => b.score - a.score || String(a.record.fact_id).localeCompare(String(b.record.fact_id)));
  const hits = candidates.slice(0, Math.max(0, limit)).map((item) => ({
    ...item.record,
    citation: `local:${item.record.fact_id}`,
    score: Number(item.score.toFixed(4)),
    components: item.components
  }));
  const ended = typeof performance !== "undefined" ? performance.now() : Date.now();
  return {
    hits,
    receipt: {
      schema_version: "mkweb.memory-retrieval-receipt.v1",
      operation: "memory.retrieve",
      owner,
      query_hash: fnv1a(query),
      as_of: asOf,
      eligible,
      forbidden,
      returned: hits.length,
      latency_ms: Number((ended - started).toFixed(3)),
      include_historical: includeHistorical,
      ranking: hits.map((hit) => ({ fact_id: hit.fact_id, score: hit.score }))
    }
  };
}

export function historyOf(records, factId) {
  const all = records.map(normalizeRecord);
  const target = all.find((record) => record.fact_id === factId);
  if (!target) return [];
  const root = target.supersedes || target.fact_id;
  return all
    .filter((record) => record.fact_id === root || record.supersedes === root || record.supersedes === factId)
    .sort((a, b) => a.revision - b.revision);
}
