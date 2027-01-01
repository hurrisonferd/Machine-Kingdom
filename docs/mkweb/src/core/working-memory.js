export const WORKING_MEMORY_SCHEMA = "mkweb.working-memory.v1";
const LIMIT = 12;

function uniquePush(list, value, key = null) {
  if (value == null || value === "") return list;
  const encoded = JSON.stringify(value);
  const filtered = list.filter((item) => (key ? item?.[key] !== value?.[key] : JSON.stringify(item) !== encoded));
  return [...filtered, value].slice(-LIMIT);
}

function clone(value) {
  if (typeof structuredClone === "function") return structuredClone(value);
  return JSON.parse(JSON.stringify(value));
}

export function createWorkingMemory(initial = {}) {
  const base = {
    schema_version: WORKING_MEMORY_SCHEMA,
    current_topic: null,
    previous_topic: null,
    active_entities: [],
    recent_questions: [],
    unresolved_references: [],
    corrections: [],
    current_task: null,
    pending_operations: [],
    historical_facts: [],
    last_route: null,
    last_member: null,
    last_fact: null,
    last_choice: null,
    last_query: null,
    turn_count: 0
  };
  const merged = { ...base, ...(initial && typeof initial === "object" ? clone(initial) : {}) };
  if (merged.pending_operation && !merged.pending_operations?.length) merged.pending_operations = [merged.pending_operation];
  if (!Array.isArray(merged.pending_operations)) merged.pending_operations = [];
  return merged;
}

function topicFor(act) {
  return {
    greeting: "social", acknowledgment: "social", encouragement: "social", agreement: "social", disagreement: "social",
    who: "identity", help: "help", status: "resources", memory: "memory", artifact: "artifacts",
    navigation: "navigation", correction: "correction", explanation: "explanation", clarification: "clarification",
    question: "memory", unsupported: "unsupported", abstention: "unsupported"
  }[act] || "conversation";
}

function operationFor(act) {
  if (act === "artifact") return "artifact_export";
  if (act === "memory") return "memory_query";
  if (act === "navigation") return "navigation";
  return null;
}

export function observeTurn(workingMemory, { input = "", result = null, member = null, facts = [] } = {}) {
  const wm = createWorkingMemory(workingMemory);
  const act = result?.speech_act || "chat";
  const nextTopic = topicFor(act);
  if (wm.current_topic && wm.current_topic !== nextTopic) wm.previous_topic = wm.current_topic;
  wm.current_topic = nextTopic;
  wm.turn_count += 1;
  wm.last_query = String(input || "");
  if (member?.member_id) wm.last_member = member.member_id;
  const entities = result?.entities || {};
  if (entities.routes?.length) wm.last_route = entities.routes[0];
  for (const memberId of entities.members || []) {
    wm.active_entities = uniquePush(wm.active_entities, { type: "member", value: memberId }, "value");
  }
  for (const hit of result?.retrieval?.hits || []) {
    const entity = { type: "fact", fact_id: hit.fact_id, value: hit.value, predicate: hit.predicate, owner: hit.owner, current: hit.current };
    wm.active_entities = uniquePush(wm.active_entities, entity, "fact_id");
    wm.last_fact = hit.fact_id;
    wm.last_choice = hit.value;
    if (hit.current === false) wm.historical_facts = uniquePush(wm.historical_facts, entity, "fact_id");
  }
  if (result?.is_question || result?.normalized?.is_question) wm.recent_questions = uniquePush(wm.recent_questions, String(input || ""));
  if (result?.requires_clarification) wm.unresolved_references = uniquePush(wm.unresolved_references, String(input || ""));
  if (result?.correction?.value) wm.corrections = uniquePush(wm.corrections, { input: String(input || ""), value: result.correction.value, fact_id: result.correction.fact_id || null });
  const operation = operationFor(act);
  if (operation) wm.current_task = operation;
  if (operation) wm.pending_operations = uniquePush(wm.pending_operations, operation);
  if (result?.text) wm.last_response = result.text;
  return wm;
}

function routeAct(route) {
  return { ARTIFACTS: "artifact", MEMBERS: "navigation", KINGDOM: "navigation", RESOURCES: "status", BOOT: "navigation" }[route] || "navigation";
}

function resolveMemberMention(input, members = []) {
  const text = String(input || "").toLowerCase();
  for (const member of members) {
    const names = [member.canonical_name, member.member_id, ...(member.aliases || [])].filter(Boolean).map((name) => String(name).toLowerCase());
    if (names.some((name) => name.length > 1 && text.includes(name))) return member.member_id;
  }
  return null;
}

export function resolveReference(workingMemory, input, { members = [], facts = [], member = null } = {}) {
  const wm = createWorkingMemory(workingMemory);
  const text = String(input || "").toLowerCase();
  if (!text.trim()) return { status: "NONE", act: null, referent: null, reason: "empty_input" };
  if (/\b(show me that again|do that again)\b/.test(text) && wm.last_route) {
    return { status: "RESOLVED", act: routeAct(wm.last_route), referent: wm.last_route, reason: "last_route" };
  }
  if (/\b(continue where we stopped|where we left off|continue)\b/.test(text) && wm.pending_operations.length) {
    const operation = wm.pending_operations[wm.pending_operations.length - 1];
    return { status: "RESOLVED", act: operation.startsWith("artifact") ? "artifact" : operation.startsWith("memory") ? "memory" : "navigation", referent: operation, reason: "pending_operation" };
  }
  if (/\b(go back to the previous topic|previous topic|back to the previous)\b/.test(text) && wm.previous_topic) {
    return { status: "RESOLVED", act: "navigation", referent: wm.previous_topic, reason: "previous_topic" };
  }
  if (/\b(same as before|as before)\b/.test(text) && (wm.last_query || wm.last_fact || wm.last_choice)) {
    return { status: "RESOLVED", act: "memory", referent: wm.last_query || wm.last_fact || wm.last_choice, reason: "last_query_or_fact" };
  }
  if (/\b(why did you choose|why did you pick|why that|justify)\b/.test(text) && (wm.last_fact || wm.last_choice)) {
    return { status: "RESOLVED", act: "explanation", referent: wm.last_fact || wm.last_choice, reason: "last_choice" };
  }
  if (/\b(is that still true|still true|is it still)\b/.test(text)) {
    if (wm.last_fact) return { status: "RESOLVED", act: "memory", referent: wm.last_fact, reason: "last_fact" };
    return { status: "AMBIGUOUS", act: null, referent: null, reason: "no_bound_fact" };
  }
  if (/\b(actually|i meant|no,? use|use the previous|previous version)\b/.test(text)) {
    const mentioned = resolveMemberMention(input, members);
    return { status: "RESOLVED", act: "correction", referent: mentioned || wm.last_fact || null, reason: mentioned ? "explicit_member_correction" : "correction_marker" };
  }
  if (/\b(that file|the other file|other file)\b/.test(text)) {
    const artifacts = wm.active_entities.filter((entity) => entity.type === "artifact");
    if (artifacts.length === 1) return { status: "RESOLVED", act: "artifact", referent: artifacts[0].value, reason: "single_artifact" };
    return { status: "AMBIGUOUS", act: null, referent: null, reason: "multiple_or_missing_artifacts" };
  }
  if (/\b(other one|second one|which one|the other member|the one from before|what about it|do it again|tell me about her|tell me about him|tell me about them|use the previous version)\b/.test(text)) {
    return { status: "AMBIGUOUS", act: null, referent: null, reason: "insufficient_referent_evidence" };
  }
  return { status: "NONE", act: null, referent: null, reason: "no_reference" };
}

export function inspectWorkingMemory(workingMemory) {
  const wm = createWorkingMemory(workingMemory);
  return {
    schema_version: wm.schema_version,
    current_topic: wm.current_topic,
    previous_topic: wm.previous_topic,
    active_entity_count: wm.active_entities.length,
    recent_question_count: wm.recent_questions.length,
    unresolved_reference_count: wm.unresolved_references.length,
    correction_count: wm.corrections.length,
    pending_operations: [...wm.pending_operations],
    historical_fact_count: wm.historical_facts.length,
    last_route: wm.last_route,
    last_member: wm.last_member,
    last_fact: wm.last_fact,
    turn_count: wm.turn_count
  };
}
