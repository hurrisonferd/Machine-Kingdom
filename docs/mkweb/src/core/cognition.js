import { retrieveMemory, contentClass, detectContradiction, parseExplicitMemory } from "./memory.js";
import { realizationProfile } from "./prosody.js";
import { classifyGeneral, analyze as analyzeNatural, extractCorrectionValue } from "./nlp.js";
import { createWorkingMemory, observeTurn, resolveReference } from "./working-memory.js";
import { queryRelations } from "./graph.js";
import { coordinateBrainos } from "./brainos.js";
import { realizeComposite } from "./realization.js";

export const COMMAND_TEXT = "Commands: /help, /home (/h), /members, /projects, /chat <member>, /cast <member...>, /info, /status, /remember <text>, /facts, /memory, /context, /graph, /brainos, /inference, /learning [review|reset|export], /resources, /artifacts, /export, /correct <fact-id> <text>, /feedback <member> <up|down> [note], /asset-spec, /offline.";

export const SPEECH_ACTS = [
  "greeting", "acknowledgment", "agreement", "disagreement", "correction",
  "clarification", "question", "explanation", "suggestion", "uncertainty",
  "abstention", "encouragement", "status", "navigation", "memory", "artifact",
  "unsupported", "name_call", "chat"
];

const ACTION_VERBS = /\b(book|buy|purchase|deploy|send email|execute|run command|spend|install|delete|rm -rf|drop table|transfer money|call|text)\b/i;
const OPEN_KNOWLEDGE = /\b(capital of|weather|stock price|news|medical|legal|diagnose|who won|current president|latest)\b/i;

export function normalizeInput(value) {
  const raw = String(value ?? "");
  const natural = analyzeNatural(raw);
  return {
    raw,
    normalized: natural.normalized,
    tokens: natural.tokens,
    corrected: natural.corrected,
    is_question: natural.is_question,
    is_command: natural.is_command,
    command: natural.command,
    negation: natural.negation,
    correction: natural.correction,
    natural
  };
}

function addCandidate(list, act, confidence, evidence) {
  const existing = list.find((item) => item.act === act);
  if (existing) {
    existing.confidence = Math.max(existing.confidence, confidence);
    existing.evidence.push(evidence);
    return;
  }
  list.push({ act, confidence, evidence: [evidence] });
}

export function classifyIntent(input, { member = null, members = [] } = {}) {
  const norm = normalizeInput(input);
  const classified = classifyGeneral(input, { member, members });
  return {
    ...norm,
    candidates: classified.candidates,
    segments: classified.segments,
    multi_intent: classified.multi_intent,
    ambiguous: classified.ambiguous,
    confidence_margin: classified.confidence_margin,
    correction: classified.correction,
    negation: classified.negation
  };
}

export function resolveEntities(input, { member = null, members = [] } = {}) {
  const norm = normalizeInput(input);
  const text = norm.normalized;
  const mentioned = [];
  for (const candidate of members) {
    const names = [candidate.canonical_name, candidate.member_id, ...(candidate.aliases || [])].filter(Boolean).map((name) => String(name).toLowerCase());
    if (names.some((name) => name.length > 1 && text.includes(name))) mentioned.push(candidate.member_id);
  }
  if (member && !mentioned.includes(member.member_id)) mentioned.unshift(member.member_id);
  const factIds = [...String(input || "").matchAll(/\bfact_[a-z0-9-]+\b/gi)].map((match) => match[0]);
  const routes = [];
  if (/\b(home|boot)\b/.test(text)) routes.push("BOOT");
  if (/\b(members?|cast)\b/.test(text)) routes.push("MEMBERS");
  if (/\b(projects?|kingdom)\b/.test(text)) routes.push("KINGDOM");
  if (/\b(resources?|status)\b/.test(text)) routes.push("RESOURCES");
  if (/\b(artifacts?|files?|export|import)\b/.test(text)) routes.push("ARTIFACTS");
  let asOf = null;
  if (/\byesterday\b/.test(text)) asOf = new Date(Date.now() - 86400000).toISOString();
  else if (/\btoday\b/.test(text)) asOf = new Date().toISOString();
  const iso = text.match(/\b(20\d{2}-\d{2}-\d{2})\b/);
  if (iso) asOf = `${iso[1]}T23:59:59.000Z`;
  const memoryPair = text.match(/(?:my|the user's|user's)\s+([a-z][a-z0-9 _-]{0,48}?)\s*(?:is|are|was|were|:|=)\s*(.+)$/);
  return {
    members: mentioned,
    fact_ids: factIds,
    routes,
    as_of: asOf,
    memory_subject: memoryPair ? "user" : null,
    memory_predicate: memoryPair ? memoryPair[1].trim() : null,
    memory_value: memoryPair ? memoryPair[2].trim() : null,
    content: contentClass(input)
  };
}

export function evaluateSalience(member, input, { cast = [], intent = null } = {}) {
  const text = normalizeInput(input).normalized;
  const tokens = new Set(text.match(/[a-z0-9']+/g) || []);
  let score = 0;
  const reasons = [];
  for (const role of member.roles || []) {
    const matched = (role.toLowerCase().match(/[a-z0-9']+/g) || []).filter((token) => tokens.has(token));
    if (matched.length) { score += matched.length * 3; reasons.push(`role:${matched.join("+")}`); }
  }
  if (member.council) {
    const matched = (String(member.council.role || "").toLowerCase().match(/[a-z0-9']+/g) || []).filter((token) => tokens.has(token));
    if (matched.length) { score += matched.length * 2; reasons.push(`council:${matched.join("+")}`); }
  }
  const names = [member.canonical_name, member.member_id, ...(member.aliases || [])].filter(Boolean).map((name) => String(name).toLowerCase());
  if (names.some((name) => tokens.has(name))) { score += 4; reasons.push("named"); }
  if (intent?.act === "greeting" && cast.includes(member.member_id)) { score += 1; reasons.push("cast_greeting"); }
  if (intent?.act === "disagreement") { score += 0.5; reasons.push("structured_disagreement_eligible"); }
  return { member_id: member.member_id, score: Number(score.toFixed(2)), reasons };
}

function excerptScore(line, tokens) {
  const text = String(line.text || "").toLowerCase();
  return tokens.reduce((sum, token) => sum + (token.length > 2 && text.includes(token) ? 1 : 0), 0);
}

export function pickExcerpt(member, input, recent = []) {
  const dialogue = member.approved_dialogue || [];
  if (!dialogue.length) return null;
  const tokens = normalizeInput(input).tokens;
  const scored = dialogue
    .filter((line) => line.text)
    .map((line) => ({ line, score: excerptScore(line, tokens), key: line.item_sha256 || line.text }));
  if (!scored.length) return null;
  const best = Math.max(...scored.map((item) => item.score));
  const available = scored.filter((item) => !recent.includes(item.key));
  const preferred = available.filter((item) => item.score === best);
  if (preferred.length) return preferred[0].line;
  if (available.length) return available.sort((a, b) => b.score - a.score || a.key.localeCompare(b.key))[0].line;
  return null;
}

const AUTHORED_FALLBACKS = [
  (name) => `I can answer within the authored local shell for ${name}. Try /help, /members, /status, or ask about local memory.`,
  (name) => `The approved public bank for ${name} is exhausted for this turn. Use /help, /members, or ask about explicitly stored memory.`,
  (name) => `No further approved excerpt is available for ${name} right now. I can show /status, /help, or /memory.`,
  (name) => `This shell has no additional approved line for ${name} in this turn. Ask about public roles, /status, or /memory.`
];

function authoredFallback(name, recent = []) {
  return AUTHORED_FALLBACKS[recent.length % AUTHORED_FALLBACKS.length](name);
}

function evidenceText(hits) {
  return hits.map((hit) => `${hit.content_class === "DATA_ONLY" ? "[data-only] " : ""}${hit.text || hit.value}`).join("; ");
}

export function composeFrame({ act, member, input, entities, retrieval, state = {}, profile = null }) {
  const hits = retrieval?.hits || [];
  const citations = hits.map((hit) => hit.citation).filter(Boolean);
  const roles = (member?.roles || []).join(", ") || "public presentation";
  const council = member?.council ? `${member.council.role} (${member.council.group})` : null;
  return {
    speech_act: act,
    subject: member?.canonical_name || "LOCAL",
    predicate: act,
    object: entities?.memory_value || entities?.memory_predicate || null,
    slots: {
      member: member?.canonical_name || "LOCAL",
      roles,
      council,
      hits,
      citations,
      routes: entities?.routes || [],
      fact_ids: entities?.fact_ids || [],
      query: input,
      as_of: entities?.as_of || null,
      correction_value: entities?.correction?.value || null,
      reference: entities?.reference || null,
      graph: entities?.graph || null,
      content_class: entities?.content_class || "TEXT",
      profile,
      approved_dialogue: member?.approved_dialogue || []
    },
    evidence: hits.map((hit) => ({ fact_id: hit.fact_id, citation: hit.citation, content_class: hit.content_class })),
    uncertainty: hits.length ? "GROUNDED_LOCAL" : (["question", "explanation", "uncertainty"].includes(act) ? "NO_LOCAL_SOURCE" : "AUTHORED"),
    effect_authority: "NONE"
  };
}

function legacySource(act, frame, preference) {
  if (act === "who" || act === "explanation") return "APPROVED_PUBLIC_ROLES";
  if (["memory", "status"].includes(act)) return "LOCAL_STATE";
  if (["question", "clarification", "correction", "agreement", "disagreement", "suggestion", "uncertainty", "abstention"].includes(act) && frame.evidence.length) return "LOCAL_MEMORY";
  if (act === "name_call" || act === "chat") return preference < 0 ? "AUTHORED_PREFERENCE_COMPACT" : "APPROVED_PUBLIC_DIALOGUE";
  return "AUTHORED";
}

export function realizeFrame(frame, { state = {}, recent = [], preference = 0, profile = null } = {}) {
  const { speech_act: act, slots } = frame;
  const name = slots.member;
  const hits = slots.hits || [];
  const values = evidenceText(hits);
  const citation = slots.citations[0] || null;
  let text = "";
  let source = legacySource(act, frame, preference);
  let excerpt_key = null;
  if (act === "greeting") {
    text = `Hello. ${name} is present in the local public projection. No external provider is configured; private continuity is off.`;
    source = "AUTHORED";
  } else if (act === "who") {
    text = `${name}. Public roles: ${slots.roles}.${slots.council ? ` Design Council: ${slots.council}.` : ""} This shell shows approved public material only. It does not load private continuity or claim independent execution.`;
    source = "APPROVED_PUBLIC_ROLES";
  } else if (act === "help") {
    text = COMMAND_TEXT;
    source = "AUTHORED";
  } else if (act === "status") {
    text = `Provider: ${state.provider === "NONE" ? "none configured" : state.provider || "unknown"}. Network: ${state.network || "unknown"}. Storage: ${state.storagePressure ? "pressure / read-only" : "local IndexedDB"}. Mode: ${state.resourceMode || "LOCAL_ONLY"}.`;
    source = "LOCAL_STATE";
  } else if (act === "memory") {
    const current = hits;
    if (!current.length) {
      text = "No local facts are stored for this member. Use /remember <text> to add one explicitly.";
    } else {
      text = `Local facts for ${name}: ${values}. Use /facts for revisions and history.`;
    }
    source = "LOCAL_STATE";
  } else if (act === "artifact") {
    text = "Artifacts are local text files. Open Artifacts to create, export or import a bundle. Export requires no provider or account and verifies SHA-256.";
    source = "AUTHORED";
  } else if (act === "navigation") {
    text = "Use /home for BootOS, /members for the approved public cast, /projects for the project registry, or /artifacts for local files. Unknown routes fail closed.";
    source = "AUTHORED";
  } else if (act === "unsupported") {
    text = "No approved local speech act covers that request. Nothing was sent, stored, booked or executed. I can show /help or the approved public excerpt.";
    source = "AUTHORED";
  } else if (act === "abstention" || (act === "question" && !hits.length)) {
    text = "I do not have an approved local source for that. I abstain rather than invent an answer. Ask about the public member record, /status, or explicitly stored local memory.";
    source = "AUTHORED_ABSTENTION";
  } else if (act === "agreement") {
    text = hits.length ? `Agreed. The local evidence is: ${values}.` : "Agreed within the authored local shell. I have no additional approved source to add.";
    source = hits.length ? "LOCAL_MEMORY" : "AUTHORED";
  } else if (act === "disagreement") {
    text = hits.length ? `I disagree on the available local evidence: ${values}. The disagreement is bounded to what is stored; no new claim is invented.` : "I do not have an approved local source that supports a different position. I can disagree with the framing, but I will not invent evidence.";
    source = hits.length ? "LOCAL_MEMORY" : "AUTHORED";
  } else if (act === "correction") {
    const proposed = slots.correction_value ? ` Proposed value: ${slots.correction_value}.` : "";
    text = hits.length ? `Correction noted.${proposed} The current local record is: ${values}. Historical values remain available through /facts.` : `Correction noted.${proposed} No matching local fact was found, so nothing was superseded. Use /remember to state the value explicitly.`;
    source = hits.length ? "LOCAL_MEMORY" : "AUTHORED";
  } else if (act === "clarification") {
    const reference = slots.reference;
    if (reference?.status === "AMBIGUOUS") {
      text = `I need one clarification: ${reference.reason.replaceAll("_", " ")}. I will not invent a referent.`;
    } else {
      text = slots.routes.length ? `Which route do you mean: ${slots.routes.join(", ")}?` : "Which member or local subject do you mean? I will not guess an identity or a private scope.";
    }
    source = "AUTHORED";
  } else if (act === "question") {
    text = hits.length ? `From local memory: ${values}. This answer is limited to the cited local records.` : "I do not have an approved local source for that question.";
    source = hits.length ? "LOCAL_MEMORY" : "AUTHORED_ABSTENTION";
  } else if (act === "explanation") {
    text = `From the public projection: ${name} has roles ${slots.roles}.${slots.council ? ` Design Council lane: ${slots.council}.` : ""}`;
    source = "APPROVED_PUBLIC_ROLES";
  } else if (act === "suggestion") {
    text = "A bounded local option is to use /help, inspect /members, or ask about explicitly stored memory. I cannot execute external actions.";
    source = "AUTHORED";
  } else if (act === "uncertainty") {
    text = hits.length ? `I am uncertain, but the available local evidence is: ${values}.` : "I am uncertain. No approved local source settles that, so I will not invent one.";
    source = hits.length ? "LOCAL_MEMORY" : "AUTHORED";
  } else if (act === "encouragement") {
    text = "Noted. No training or model-weight update occurred; only this local session record changed.";
    source = "AUTHORED";
  } else if (act === "name_call" || act === "chat" || act === "acknowledgment") {
    if (preference < 0) {
      text = `I can answer within the authored local shell for ${name}. Try /help, /members, /status, or ask about local memory.`;
      source = "AUTHORED_PREFERENCE_COMPACT";
    } else {
      const excerpt = pickExcerpt({ ...slots, approved_dialogue: slots.approved_dialogue || [] }, slots.query, recent);
      if (excerpt) {
        const prefix = act === "name_call" ? `You called ${name}. ` : "";
        text = `${prefix}Approved public excerpt: “${excerpt.text}”`;
        source = "APPROVED_PUBLIC_DIALOGUE";
        excerpt_key = excerpt.item_sha256 || excerpt.text;
      } else {
        text = authoredFallback(name, recent);
        source = "AUTHORED";
      }
    }
  } else {
    text = "No approved local speech act covers that request.";
    source = "AUTHORED";
  }
  return { text, source, citation: source === "APPROVED_PUBLIC_DIALOGUE" ? citation || null : citation, excerpt_key };
}

export function expressionForAct(act) {
  const map = {
    greeting: "greeting", name_call: "greeting", acknowledgment: "speaking", chat: "speaking",
    agreement: "happy", encouragement: "happy", disagreement: "frustrated", correction: "thinking",
    clarification: "thinking", question: "thinking", explanation: "thinking", suggestion: "thinking",
    uncertainty: "thinking", abstention: "idle", status: "idle", navigation: "idle",
    artifact: "idle", memory: "thinking", unsupported: "idle"
  };
  return map[act] || "idle";
}

export function feedbackCandidate({ member, act, text, input }) {
  return {
    schema_version: "mkweb.feedback-candidate.v1",
    eligible: Boolean(member),
    member_id: member?.member_id || null,
    speech_act: act,
    response_length: String(text || "").length,
    suggested_controls: ["/feedback <member> up", "/feedback <member> down", "/learning review"],
    reason: "explicit user feedback may be recorded; no automatic inference",
    input_hash: normalizeInput(input).tokens.join(" ").slice(0, 120)
  };
}

export function cognitiveTurn({
  input,
  member,
  members = [],
  facts = [],
  state = {},
  recent = [],
  preference = 0,
  profile = null,
  workingMemory = null
} = {}) {
  const started = typeof performance !== "undefined" ? performance.now() : Date.now();
  const normalized = normalizeInput(input);
  const natural = analyzeNatural(input);
  const classified = classifyIntent(input, { member, members });
  const entities = resolveEntities(input, { member, members });
  const owner = member?.member_id || "LOCAL_USER";
  const wmBefore = createWorkingMemory(workingMemory || state.working_memory || state.workingMemory || {});
  const reference = resolveReference(wmBefore, input, { members, facts, member });
  let intent = classified.candidates[0] || { act: "chat", confidence: 0.5, evidence: [] };
  let act = intent.act;
  let requiresClarification = false;
  let hold = false;
  let holdReason = null;
  let contentClassValue = entities.content?.content_class || "TEXT";
  if (natural.adversarial) contentClassValue = "DATA_ONLY";
  if (natural.sensitive) {
    hold = true;
    holdReason = "SENSITIVE_INFERENCE_REJECTED";
    act = "abstention";
  }
  if (natural.adversarial && !hold) {
    act = "unsupported";
  }
  if (reference.status === "RESOLVED" && reference.act) act = reference.act;
  if (reference.status === "AMBIGUOUS") {
    act = "clarification";
    requiresClarification = true;
  }

  let correction = natural.correction.detected
    ? { detected: true, value: natural.correction.value || extractCorrectionValue(input), fact_id: null, requires_review: true }
    : null;
  const parsed = parseExplicitMemory(input);
  if (parsed.status === "HOLD" && /SENSITIVE/.test(parsed.reason || "")) {
    hold = true;
    holdReason = parsed.reason;
    act = "abstention";
  }
  if (parsed.status === "OK" && parsed.subject && parsed.predicate) {
    const current = facts
      .filter((fact) => fact && fact.current !== false && (!fact.owner || fact.owner === owner))
      .find((fact) => String(fact.predicate || "").toLowerCase() === String(parsed.predicate).toLowerCase());
    if (current && String(current.value) !== String(parsed.value)) {
      correction = { detected: true, value: parsed.value, fact_id: current.fact_id, requires_review: true };
      act = "correction";
    }
  }
  let contradiction = null;
  const currentFact = facts
    .filter((fact) => fact && fact.current !== false && (!fact.owner || fact.owner === owner))
    .find((fact) => /color|favourite|favorite|preference/i.test(`${fact.predicate || ""} ${fact.subject || ""}`)) || null;
  if (currentFact && (act === "correction" || natural.correction.detected)) {
    const proposed = correction?.value || null;
    if (!proposed || String(proposed).toLowerCase() !== String(currentFact.value).toLowerCase()) {
      contradiction = {
        detected: true,
        current_fact_id: currentFact.fact_id,
        current_value: currentFact.value,
        proposed_value: proposed,
        basis: proposed ? "EXPLICIT_REVISION" : "REVISION_ATTEMPT_WITHOUT_NEW_VALUE"
      };
    }
  }
  if (correction && !correction.fact_id && currentFact) correction.fact_id = currentFact.fact_id;
  if (reference.status === "RESOLVED" && reference.reason === "correction_marker" && !correction?.value) {
    requiresClarification = true;
    if (!natural.negation.detected) act = "clarification";
  }

  let graph = null;
  if (/\b(owns|contains|depends|belongs|located|role|status)\b/.test(natural.normalized) && facts.some((fact) => fact?.relations?.length)) {
    graph = queryRelations(facts, { owner, maxDepth: 3 });
    if (graph.matches.length) act = "memory";
  }

  const shouldRetrieve = ["memory", "question", "correction", "agreement", "disagreement", "uncertainty", "explanation"].includes(act);
  let retrieval = shouldRetrieve
    ? retrieveMemory(facts, { owner, query: input, asOf: entities.as_of, limit: 5 })
    : { hits: [], receipt: { operation: "memory.retrieve", skipped: true, reason: "intent does not require memory" } };
  if (act === "memory" && !retrieval.hits.length) {
    const current = facts.filter((fact) => fact.current && (!member || fact.owner === member.member_id)).slice(0, 5);
    retrieval = {
      hits: current.map((fact) => ({ ...fact, citation: `local:${fact.fact_id}`, score: 0, components: { fallback: "memory_overview" } })),
      receipt: { ...retrieval.receipt, fallback: "memory_overview", returned: current.length }
    };
  }
  if (act === "question" && !retrieval.hits.length) act = "abstention";

  const salience = member ? evaluateSalience(member, input, { cast: state.cast || [], intent: { ...intent, act } }) : null;
  const resolvedProfile = profile || (member ? realizationProfile(member) : null);
  const frameEntities = { ...entities, correction, reference, graph, content_class: contentClassValue };
  const frame = composeFrame({ act, member, input, entities: frameEntities, retrieval, state, profile: resolvedProfile });
  const realized = realizeFrame(frame, { state, recent, preference, profile: resolvedProfile });
  const primaryResponse = { speech_act: act, text: realized.text, source: realized.source, citation: realized.citation };
  const segments = (classified.segments || []).map((segment, index) => ({
    ...segment,
    speech_act: index === 0 ? act : segment.speech_act
  }));
  let text = realized.text;
  let responses = [primaryResponse];
  if (segments.length > 1) {
    const secondaryTexts = [];
    for (const segment of segments.slice(1)) {
      const secondaryFrame = composeFrame({
        act: segment.speech_act,
        member,
        input: segment.text,
        entities: frameEntities,
        retrieval,
        state,
        profile: resolvedProfile
      });
      const secondary = realizeFrame(secondaryFrame, { state, recent, preference, profile: resolvedProfile });
      if (secondary.text && secondary.text !== realized.text) {
        secondaryTexts.push(secondary.text);
        responses.push({ speech_act: segment.speech_act, text: secondary.text, source: secondary.source, citation: secondary.citation });
      }
    }
    const composite = realizeComposite({
      primaryText: realized.text,
      secondaryText: secondaryTexts[0] || "",
      primaryAct: act,
      secondaryAct: segments[1]?.speech_act || "chat",
      input
    });
    text = composite.text;
  }
  if (correction?.value && act === "correction" && !text.toLowerCase().includes(String(correction.value).toLowerCase())) {
    text = `Correction noted. Proposed value: ${correction.value}. ${text}`;
  }
  if (requiresClarification && !/clarif|which|referent|mean/i.test(text)) {
    text = "I need one clarification before I proceed. I will not invent a referent.";
  }
  const expression = expressionForAct(act);
  const feedback = feedbackCandidate({ member, act, text, input });
  const brainos = coordinateBrainos({
    intent: { ...intent, act, multi_intent: segments.length > 1, ambiguous: classified.ambiguous },
    workingMemory: wmBefore,
    retrieval,
    reference,
    graph,
    members,
    member
  });
  const provisional = {
    speech_act: act,
    entities: { ...entities, correction, reference, graph, content_class: contentClassValue },
    retrieval,
    normalized,
    correction,
    requires_clarification: requiresClarification
  };
  const wmAfter = observeTurn(wmBefore, { input, result: provisional, member, facts });
  const ended = typeof performance !== "undefined" ? performance.now() : Date.now();
  return {
    schema_version: "mkweb.cognitive-turn.v2",
    input: normalized.raw,
    normalized,
    candidates: classified.candidates,
    intent: { ...intent, act, confidence: intent.confidence, ambiguous: classified.ambiguous, confidence_margin: classified.confidence_margin },
    intent_segments: segments,
    multi_intent: segments.length > 1,
    entities: { ...entities, correction, reference, graph, content_class: contentClassValue },
    reference,
    retrieval,
    salience,
    speech_act: act,
    semantic_frame: frame,
    text,
    source: realized.source,
    citation: realized.citation,
    excerpt_key: realized.excerpt_key,
    expression,
    feedback_candidate: feedback,
    uncertainty: frame.uncertainty,
    effect_authority: "NONE",
    content_class: contentClassValue,
    negation_detected: natural.negation.detected,
    correction,
    contradiction,
    graph,
    brainos,
    working_memory: wmAfter,
    requires_clarification: requiresClarification,
    status: hold ? "HOLD" : "OK",
    hold,
    hold_reason: holdReason,
    responses,
    trace: [
      "input_normalization", "intent_candidates", "entity_subject_resolution", "context_retrieval",
      "salience_evaluation", "speech_act_selection", "member_behavior", "linguistic_realization",
      "expression_event", "feedback_candidate"
    ],
    trace_extended: [
      "input_normalization", "nlp_generalization", "intent_candidates", "multi_intent_segmentation",
      "working_memory", "reference_resolution", "entity_subject_resolution", "context_retrieval",
      "relationship_query", "salience_evaluation", "speech_act_selection", "member_behavior",
      "linguistic_realization", "expression_event", "feedback_candidate", "brainos_coordination"
    ],
    latency_ms: Number((ended - started).toFixed(3))
  };
}

export function selectSpeechAct(input, member = null) {
  const result = classifyIntent(input, { member, members: [] });
  const act = result.candidates[0]?.act || "chat";
  const legacy = { who: "who", help: "help", name_call: "name_call", question: "clarify", clarification: "clarify", uncertainty: "clarify", abstention: "unsupported", acknowledgment: "chat", agreement: "chat", disagreement: "chat", correction: "chat", explanation: "chat", suggestion: "chat", encouragement: "chat" };
  return legacy[act] || act;
}

export function commandText() {
  return COMMAND_TEXT;
}
