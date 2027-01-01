const MIN = -3;
const MAX = 3;

function clamp(value) {
  return Math.max(MIN, Math.min(MAX, value));
}

function id() {
  const uuid = globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  return `learn_${uuid}`;
}

export function preferencesFrom(ledger = []) {
  const result = {};
  for (const record of ledger) {
    if (!record || !record.member_id) continue;
    result[record.member_id] = clamp(Number(result[record.member_id] || 0) + Number(record.delta || 0));
  }
  return result;
}

export function adaptationFor(ledger = [], memberId = null) {
  const preference = Number(preferencesFrom(ledger)[memberId] || 0);
  return {
    schema_version: "mkweb.adaptation.v2",
    member_id: memberId,
    preference,
    compact: preference < 0,
    expanded: preference > 0,
    response_mode: preference < 0 ? "COMPACT" : preference > 0 ? "APPROVED_DIALOGUE_FIRST" : "DEFAULT",
    excerpt_strategy: preference < 0 ? "COMPACT_FALLBACK" : "RECENT_EXCERPT_AVOIDANCE",
    context_scope: "MEMBER_SPECIFIC",
    factual_authority: false,
    reason: preference < 0 ? "EXPLICIT_NEGATIVE_FEEDBACK" : preference > 0 ? "EXPLICIT_POSITIVE_FEEDBACK" : "NO_EXPLICIT_FEEDBACK",
    source: "REVERSIBLE_LOCAL_LEDGER",
    model_weight_update: false
  };
}

export function behaviorProfile(ledger = [], memberId = null, { context = null } = {}) {
  const records = ledger.filter((record) => record?.member_id === memberId && (!context || !record.context || record.context === context));
  const preference = records.reduce((sum, record) => sum + Number(record.delta || 0), 0);
  const latest = records[records.length - 1] || null;
  const mode = preference < 0 ? "COMPACT" : preference > 0 ? "APPROVED_DIALOGUE_FIRST" : "DEFAULT";
  return {
    schema_version: "mkweb.adaptation-behavior.v1",
    member_id: memberId,
    context,
    preference: clamp(preference),
    response_mode: mode,
    latest_direction: latest?.direction || null,
    latest_learning_id: latest?.learning_id || null,
    member_isolated: true,
    factual_authority: false,
    agreement_equals_success: false,
    reversible: true,
    inspectable_records: records.length
  };
}

export function compareBehavior(before = [], after = [], memberId = null) {
  const a = behaviorProfile(before, memberId);
  const b = behaviorProfile(after, memberId);
  return {
    schema_version: "mkweb.adaptation-comparison.v1",
    member_id: memberId,
    before: a,
    after: b,
    changed: a.response_mode !== b.response_mode || a.preference !== b.preference,
    improved: b.response_mode === "COMPACT" && a.response_mode !== "COMPACT" ? "REPETITION_REDUCED" : b.preference !== a.preference ? "PREFERENCE_UPDATED" : "NO_CHANGE",
    claim: "Behavioral preference change only; no fact authority and no model training."
  };
}

export function recordFeedback(ledger = [], { memberId, direction, note = "", context = null, source = "EXPLICIT_USER_FEEDBACK" } = {}) {
  if (!memberId) return { status: "HOLD", reason: "MEMBER_REQUIRED", ledger };
  if (!["up", "down"].includes(direction)) return { status: "HOLD", reason: "FEEDBACK_DIRECTION", ledger };
  const current = Number(preferencesFrom(ledger)[memberId] || 0);
  const delta = direction === "up" ? 1 : -1;
  const next = clamp(current + delta);
  const record = {
    schema_version: "mkweb.learning-record.v1",
    learning_id: id(),
    member_id: memberId,
    kind: "feedback",
    direction,
    delta: next - current,
    previous: current,
    next,
    note: String(note || "").slice(0, 240),
    context: context || null,
    factual_authority: false,
    source,
    reason: direction === "up" ? "EXPLICIT_POSITIVE_FEEDBACK" : "EXPLICIT_NEGATIVE_FEEDBACK",
    reversible: true,
    model_weight_update: false,
    created_at: new Date().toISOString()
  };
  return { status: "OK", ledger: [...ledger, record], record, preference: next };
}

export function recordCorrection(ledger = [], { memberId, factId = null, reason = "explicit correction" } = {}) {
  if (!memberId) return { status: "HOLD", reason: "MEMBER_REQUIRED", ledger };
  const current = Number(preferencesFrom(ledger)[memberId] || 0);
  const record = {
    schema_version: "mkweb.learning-record.v1",
    learning_id: id(),
    member_id: memberId,
    kind: "correction",
    direction: null,
    delta: 0,
    previous: current,
    next: current,
    fact_id: factId,
    note: String(reason || "").slice(0, 240),
    source: "EXPLICIT_USER_CORRECTION",
    reason: "CORRECTION_CHANGES_LATER_MEMORY_SELECTION",
    reversible: true,
    model_weight_update: false,
    created_at: new Date().toISOString()
  };
  return { status: "OK", ledger: [...ledger, record], record, preference: current };
}

export function resetLearning(ledger = [], { memberId = null } = {}) {
  const preferences = preferencesFrom(ledger);
  const targets = memberId ? { [memberId]: preferences[memberId] || 0 } : preferences;
  const records = Object.entries(targets)
    .filter(([, value]) => Number(value) !== 0)
    .map(([targetId, value]) => ({
      schema_version: "mkweb.learning-record.v1",
      learning_id: id(),
      member_id: targetId,
      kind: "reset",
      direction: null,
      delta: -Number(value),
      previous: Number(value),
      next: 0,
      source: "USER_RESET",
      reason: "USER_REQUESTED_REVIEW_RESET",
      reversible: true,
      model_weight_update: false,
      created_at: new Date().toISOString()
    }));
  return { status: "OK", ledger: [...ledger, ...records], reset_count: records.length, preferences: preferencesFrom([...ledger, ...records]) };
}

export function reviewLearning(ledger = [], { memberId = null } = {}) {
  const records = memberId ? ledger.filter((record) => record.member_id === memberId) : ledger;
  const preferences = preferencesFrom(ledger);
  return {
    schema_version: "mkweb.learning-review.v1",
    member_id: memberId,
    preferences: memberId ? { [memberId]: preferences[memberId] || 0 } : preferences,
    records: records.map((record) => ({ ...record })),
    record_count: records.length,
    reversible: true,
    model_weight_update: false
  };
}

export function exportLearning(ledger = [], { memberId = null } = {}) {
  const review = reviewLearning(ledger, { memberId });
  return {
    ...review,
    schema_version: "mkweb.learning-export.v1",
    export_id: id(),
    created_at: new Date().toISOString(),
    export_permissions: "LOCAL_EXPORT",
    account_required: false
  };
}

export function regressionSignal(ledger = [], { memberId = null, window = 5 } = {}) {
  const records = ledger.filter((record) => record.kind === "feedback" && (!memberId || record.member_id === memberId));
  const recent = records.slice(-window);
  const negative = recent.filter((record) => record.direction === "down").length;
  const ratio = recent.length ? negative / recent.length : 0;
  return {
    member_id: memberId,
    window: recent.length,
    negative_ratio: Number(ratio.toFixed(3)),
    regression_suspected: recent.length >= 3 && ratio >= 0.6,
    action: "REVIEW_ONLY_NO_AUTOMATIC_CHANGE"
  };
}
