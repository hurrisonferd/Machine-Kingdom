import { createRouter } from "./core/router.js";
import { approvedMembers, resolveMember, validateCapsule, memberPresentation } from "./core/members.js";
import { installNetworkProbe } from "./core/security.js";
import * as store from "./core/storage.js";
import { createUI } from "./ui.js";
import { makeDownload } from "./core/artifacts.js";
import { cognitiveTurn, classifyIntent, evaluateSalience } from "./core/cognition.js";
import { commandText } from "./core/dialogue.js";
import { addExplicitMemory, retrieveMemory, historyOf, setPinned as setPinnedRecord } from "./core/memory.js";
import { coordinate } from "./core/council.js";
import * as learning from "./core/learning.js";
import { normalizeExpression, renderPlan, kyuAssetRequest, assetSpecifications } from "./core/embodiment.js";
import { createWorkingMemory, inspectWorkingMemory } from "./core/working-memory.js";
import { queryRelations, derive, detectCycles, detectGraphContradictions } from "./core/graph.js";
import { coordinateBrainos, BRAINOS_CONTRACTS } from "./core/brainos.js";
import { measureResources, capabilityMatrix } from "./core/resources.js";
import { buildInferenceEnvelope, validateSuggestion } from "./core/inference.js";
import { LOCAL_INFERENCE_INTERFACE, LOCAL_INFERENCE_APPROACHES } from "./data/inference.js";
import { inspectBundle, duplicateFilenamePlan, largeCollectionReport, interruptedState, ARTIFACT_STRESS_CASES } from "./core/artifact-stress.js";
import { PROSODY_ROUTES } from "./data/prosody-routes.js";
import { realizationProfile, observeMemberStyle, validateProsodyBoundary } from "./core/prosody.js";
import { validateManifest, verifyOfflineFiles, stageUpdate, activateUpdate, rollback, validateEnvelope, cacheEviction } from "./core/federation.js";
import { CANONICAL_MEMBERS } from "./data/canonical.js";
import { MANIFEST } from "./data/manifest.js";

const router = createRouter();
const networkProbe = installNetworkProbe();

const state = {
  route: "BOOT",
  member: null,
  cast: [],
  unavailableMember: null,
  messages: [],
  provider: "NONE",
  network: navigator.onLine ? "ONLINE" : "OFFLINE",
  resourceMode: "LOCAL_ONLY",
  storagePressure: false,
  reducedMotion: window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches || false,
  factCount: 0,
  lastFacts: [],
  artifactCount: 0,
  feedbackCount: 0,
  canonicalMemberCount: CANONICAL_MEMBERS.length,
  canonicalRevision: CANONICAL_MEMBERS[0]?.source_bindings?.public_revision || null,
  lastReceipt: null,
  lastSalience: [],
  preferences: {},
  recentResponses: {},
  learningLedger: [],
  lastCognitive: null,
  lastCoordination: null,
  workingMemory: createWorkingMemory(),
  lastBrainos: null,
  lastResources: null,
  lastInference: null,
  retrievalReceipt: null,
  lastEmbodiment: null,
  assetRequest: kyuAssetRequest(),
  manifest: MANIFEST,
  storagePersisted: false,
  serviceWorker: false,
  db: null,
  artifacts: []
};

let ui;

function now() { return new Date().toISOString(); }

async function refreshCounts() {
  if (!state.db) return;
  const facts = await store.getAll(state.db, store.STORES.facts);
  const artifacts = await store.getAll(state.db, store.STORES.artifacts);
  const events = await store.getAll(state.db, store.STORES.events);
  state.factCount = facts.length;
  state.lastFacts = facts;
  state.artifactCount = artifacts.length;
  state.feedbackCount = events.filter((event) => event.kind === "feedback").length;
  state.artifacts = artifacts;
}

async function loadMessages() {
  if (!state.db) return;
  const events = await store.getAll(state.db, store.STORES.events);
  state.messages = events
    .filter((event) => event.kind === "dialogue" && (event.role === "user" || event.role === "member"))
    .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)))
    .slice(-80)
    .map((event) => ({
      role: event.role,
      speaker: event.speaker,
      member_id: event.member_id || null,
      content: event.content,
      source: event.source || "AUTHORED",
      citation: event.citation || null
    }));
  const receipts = events.filter((event) => event.kind === "operation-receipt");
  state.lastReceipt = receipts.length ? receipts[receipts.length - 1].content : null;
}

async function persistSetting(key, value) {
  if (state.db) await store.setMeta(state.db, key, value);
}

async function addMessage(role, content, speaker = null, kind = "dialogue", memberId = null, meta = {}) {
  const message = {
    role,
    content: String(content),
    speaker,
    member_id: memberId,
    source: meta.source || (role === "member" ? "AUTHORED" : "USER_ASSERTED"),
    citation: meta.citation || null
  };
  state.messages.push(message);
  state.messages = state.messages.slice(-80);
  if (state.db) {
    await store.appendEvent(state.db, {
      speaker: speaker || (role === "user" ? "USER" : "SYSTEM"),
      role,
      member_id: memberId,
      content,
      kind,
      source: message.source,
      citation: message.citation,
      continuity_class: role === "member" ? "AUTHORED" : "USER_ASSERTED_CURRENT_TURN"
    });
  }
  if (ui) ui.appendMessage(message);
  return message;
}

function memberById(memberId) {
  if (!memberId) return null;
  const result = resolveMember(memberId);
  return result.status === "OK" ? result.member : null;
}

function activeCast() {
  const ids = state.cast.length ? state.cast : (state.member ? [state.member.member_id] : []);
  return ids.map(memberById).filter(Boolean);
}

async function respondAs(member, text) {
  const facts = await store.getFacts(state.db, member.member_id);
  const result = cognitiveTurn({
    input: text,
    member,
    members: activeCast(),
    facts,
    state,
    recent: state.recentResponses[member.member_id] || [],
    preference: Number(state.preferences[member.member_id] || 0),
    workingMemory: state.workingMemory
  });
  state.lastCognitive = result;
  state.workingMemory = result.working_memory || state.workingMemory;
  state.lastBrainos = result.brainos || null;
  state.retrievalReceipt = result.retrieval?.receipt || null;
  if (result.excerpt_key) {
    const prior = state.recentResponses[member.member_id] || [];
    state.recentResponses[member.member_id] = [...prior, result.excerpt_key].slice(-16);
    await persistSetting("recent_responses", state.recentResponses);
  }
  await addMessage("member", result.text, member.member_id, "dialogue", member.member_id, {
    source: result.source,
    citation: result.citation
  });
  await emitExpression(result.expression, member.member_id);
  return { member: member.member_id, response: result.text, ...result };
}

async function init() {
  ui = createUI(app);
  try {
    state.db = await store.openDB();
  } catch (error) {
    state.resourceMode = "UNAVAILABLE";
    ui.showHold("LOCAL_STORE_UNAVAILABLE", error.message);
    return;
  }
  const corrupt = await store.getMeta(state.db, "corrupt");
  if (corrupt) {
    state.resourceMode = "HOLD";
    ui.showHold("LOCAL_STATE_CORRUPT", "Export or repair is required. No silent reset was performed.");
    return;
  }
  const future = await store.getMeta(state.db, "future_schema");
  if (future) {
    state.resourceMode = "HOLD";
    ui.showHold("FUTURE_SCHEMA_HOLD", "This local store declares a newer schema. Downgrade is refused.");
    return;
  }
  const recovery = await store.getMeta(state.db, "recovery");
  if (recovery) {
    await store.setMeta(state.db, "recovery", null);
    state.lastReceipt = "Recovered interrupted local operation without duplicate effect.";
  }
  await loadMessages();
  await refreshCounts();
  const savedRoute = await store.getMeta(state.db, "route");
  const savedMember = await store.getMeta(state.db, "member_id");
  if (savedMember) {
    const result = resolveMember(savedMember);
    if (result.status === "OK") state.member = result.member;
  }
  const savedCast = await store.getMeta(state.db, "cast");
  if (Array.isArray(savedCast) && savedCast.length) {
    state.cast = savedCast.map((id) => memberById(id)).filter(Boolean).map((member) => member.member_id);
  }
  if (!state.cast.length && state.member) state.cast = [state.member.member_id];
  state.preferences = (await store.getMeta(state.db, "preferences")) || {};
  state.recentResponses = (await store.getMeta(state.db, "recent_responses")) || {};
  state.learningLedger = (await store.getMeta(state.db, "learning_ledger")) || [];
  if (state.learningLedger.length) state.preferences = learning.preferencesFrom(state.learningLedger);
  if (navigator.storage?.persist) {
    try { state.storagePersisted = await navigator.storage.persist(); } catch (_) { state.storagePersisted = false; }
  }
  if (savedRoute && router.resolve(savedRoute).status === "OK") state.route = savedRoute;
  state.network = navigator.onLine ? "ONLINE" : "OFFLINE";
  state.resourceMode = state.storagePressure ? "READ_ONLY" : "LOCAL_ONLY";
  if ("serviceWorker" in navigator) {
    const refreshWorkerControl = () => {
      state.serviceWorker = Boolean(navigator.serviceWorker.controller);
      if (ui) ui.render();
      void inspectResources().catch(() => {});
    };
    // Registration is not evidence of an activated, controlling worker.
    state.serviceWorker = Boolean(navigator.serviceWorker.controller);
    navigator.serviceWorker.addEventListener("controllerchange", refreshWorkerControl);
    try {
      await navigator.serviceWorker.register("./sw.js");
      refreshWorkerControl();
    } catch (_) {
      refreshWorkerControl();
    }
  }
  await inspectResources();
  ui.render();
}

async function navigate(target) {
  const result = router.navigate(target);
  if (result.status === "HOLD") {
    app.hold("UNKNOWN_ROUTE", result.reason);
    return result;
  }
  state.route = result.route_id;
  state.unavailableMember = null;
  if (ui) { ui.clearHold(); ui.render(); }
  await persistSetting("route", state.route);
  return result;
}

async function back() {
  const result = router.back();
  state.route = result.route_id;
  if (ui) { ui.clearHold(); ui.render(); }
  await persistSetting("route", state.route);
  return result;
}

async function selectMember(idOrAlias) {
  const result = resolveMember(idOrAlias);
  if (result.status === "OK") {
    state.member = result.member;
    state.cast = [result.member.member_id];
    state.unavailableMember = null;
    state.route = "CHAT";
    if (ui) { ui.clearHold(); ui.render(); }
    await persistSetting("member_id", state.member.member_id);
    await persistSetting("cast", state.cast);
    await persistSetting("route", "CHAT");
    return { status: "OK", member: result.member };
  }
  if (result.status === "UNAVAILABLE") {
    state.unavailableMember = idOrAlias;
    state.route = "MEMBERS";
    if (ui) { ui.clearHold(); ui.render(); }
    return { status: "UNAVAILABLE", reason: result.reason };
  }
  app.hold("MEMBER_CAPSULE_HOLD", result.reason);
  return { status: "HOLD", reason: result.reason };
}

async function setCast(ids) {
  const resolved = [];
  for (const id of ids) {
    const result = resolveMember(id);
    if (result.status === "OK" && !resolved.includes(result.member.member_id)) resolved.push(result.member.member_id);
  }
  if (!resolved.length) {
    app.hold("CAST_REQUIRED", "Select at least one approved member.");
    return { status: "HOLD", reason: "CAST_REQUIRED" };
  }
  state.cast = resolved.slice(0, 4);
  state.member = memberById(state.cast[0]);
  state.route = "CHAT";
  if (ui) { ui.clearHold(); ui.render(); }
  await persistSetting("cast", state.cast);
  await persistSetting("member_id", state.member.member_id);
  await persistSetting("route", "CHAT");
  return { status: "OK", cast: state.cast };
}

async function addToCast(idOrAlias) {
  const result = resolveMember(idOrAlias);
  if (result.status !== "OK") return { status: "UNAVAILABLE", reason: result.reason };
  if (!state.cast.includes(result.member.member_id)) state.cast.push(result.member.member_id);
  state.cast = state.cast.slice(0, 4);
  if (!state.member) state.member = result.member;
  if (ui) ui.render();
  await persistSetting("cast", state.cast);
  return { status: "OK", cast: state.cast };
}

async function removeFromCast(memberId) {
  state.cast = state.cast.filter((id) => id !== memberId);
  if (!state.cast.length) state.cast = state.member ? [state.member.member_id] : [];
  if (ui) ui.render();
  await persistSetting("cast", state.cast);
  return { status: "OK", cast: state.cast };
}

async function send(input) {
  const text = String(input ?? "").trim();
  if (!text) return { status: "EMPTY" };
  if (!state.member && !text.startsWith("/")) {
    app.hold("MEMBER_REQUIRED", "Select an approved member before dialogue.");
    return { status: "HOLD" };
  }
  await addMessage("user", text, "USER");
  if (text.startsWith("/")) return command(text);

  const cast = activeCast();
  if (!cast.length) {
    app.hold("MEMBER_REQUIRED", "Select an approved member before dialogue.");
    return { status: "HOLD" };
  }
  const classified = classifyIntent(text, { member: state.member, members: cast });
  const intent = classified.candidates[0] || { act: "chat", confidence: 0, evidence: [] };
  const salience = cast.map((member) => evaluateSalience(member, text, { cast: state.cast, intent }));
  salience.sort((a, b) => b.score - a.score || state.cast.indexOf(a.member_id) - state.cast.indexOf(b.member_id));
  state.lastSalience = salience.map((item) => ({ member_id: item.member_id, score: item.score, reasons: item.reasons }));
  const coordination = coordinate({ members: cast, input: text, intent, salience });
  state.lastCoordination = coordination;
  const participants = coordination.participants
    .map((item) => cast.find((member) => member.member_id === item.member_id))
    .filter(Boolean);
  const responses = [];
  for (const member of (participants.length ? participants : cast.slice(0, 1))) {
    responses.push(await respondAs(member, text));
  }
  const first = responses[0];
  if (first.speech_act === "unsupported") {
    await addMessage("system", "No approved local speech act covers that request. Nothing was sent, stored, booked or executed.", "SYSTEM");
    return { status: "UNSUPPORTED", speech_act: first.speech_act, response: first.text, responses };
  }
  if (state.provider !== "NONE") {
    await addMessage("system", "Provider is unavailable. The response above is authored local fallback; no paid or remote fallback was attempted.", "SYSTEM");
  }
  return {
    status: "OK",
    speech_act: first.speech_act,
    response: first.text,
    source: first.source,
    citation: first.citation || null,
    responses,
    cast: (participants.length ? participants : cast.slice(0, 1)).map((member) => member.member_id),
    coordination,
    cognitive: first.cognitive || null
  };
}

async function command(input) {
  const raw = String(input || "").trim();
  const [commandName, ...args] = raw.split(/\s+/);
  const cmd = commandName.toLowerCase();
  if (cmd === "/help") {
    const text = commandText();
    await addMessage("system", text, "SYSTEM");
    return { status: "OK", command: cmd, text };
  }
  if (cmd === "/home" || cmd === "/h") {
    await navigate("BOOT");
    return { status: "OK", command: cmd, route: "BOOT" };
  }
  if (cmd === "/members") { await navigate("MEMBERS"); return { status: "OK", command: cmd }; }
  if (cmd === "/projects") { await navigate("KINGDOM"); return { status: "OK", command: cmd, route: "KINGDOM" }; }
  if (cmd === "/resources") {
    const resources = await inspectResources();
    await addMessage("system", `RESOURCES ${JSON.stringify(resources.measurements)}`, "SYSTEM");
    return { status: "OK", command: cmd, resources };
  }
  if (cmd === "/artifacts") { await navigate("ARTIFACTS"); return { status: "OK", command: cmd }; }
  if (cmd === "/export") { await navigate("ARTIFACTS"); return { status: "OK", command: cmd }; }
  if (cmd === "/chat") {
    if (!args[0]) { app.hold("MEMBER_REQUIRED", "Use /chat <member>."); return { status: "HOLD" }; }
    if (args.length > 1) return setCast(args);
    return selectMember(args[0]);
  }
  if (cmd === "/cast") {
    if (!args.length) {
      const text = `Active cast: ${activeCast().map((member) => member.member_id).join(", ") || "none"}. Use /cast <member...> to set up to four.`;
      await addMessage("system", text, "SYSTEM");
      return { status: "OK", command: cmd, cast: state.cast };
    }
    return setCast(args);
  }
  if (cmd === "/info") {
    const member = state.member;
    if (!member) { app.hold("MEMBER_REQUIRED", "Select a member first."); return { status: "HOLD" }; }
    const bindings = member.source_bindings || {};
    const text = `${member.canonical_name}: ${member.roles.join(", ")}. Design Council: ${member.council ? `${member.council.role} (${member.council.group})` : "not listed"}. Approved history events: ${member.approved_history?.length || 0}; approved dialogue lines: ${member.approved_dialogue?.length || 0}. Public source: ${bindings.public_repository}@${bindings.public_revision}. Private continuity: OFF.`;
    await addMessage("system", text, "SYSTEM");
    return { status: "OK", command: cmd, text, member: member.member_id };
  }
  if (cmd === "/feedback") {
    return feedback(args);
  }
  if (cmd === "/status") {
    const text = `Provider: ${state.provider}. Network: ${state.network}. Storage: ${state.storagePressure ? "pressure" : "OK"}. Mode: ${state.resourceMode}.`;
    await addMessage("system", text, "SYSTEM");
    return { status: "OK", command: cmd, text };
  }
  if (cmd === "/remember") {
    if (!args.length) { app.hold("MEMORY_VALUE_REQUIRED", "Use /remember <text>."); return { status: "HOLD" }; }
    const value = args.join(" ");
    const stored = await addFact(value);
    if (stored.status === "HOLD") return { status: "HOLD", command: cmd, reason: stored.reason };
    await addMessage("system", `Fact stored: ${stored.fact_id} = ${stored.value}`, "SYSTEM");
    return { status: "OK", command: cmd, fact: stored };
  }
  if (cmd === "/facts") {
    const facts = await getFacts(state.member?.member_id || null);
    const lines = facts.length
      ? facts.map((fact) => `${fact.current ? "CURRENT" : "HISTORICAL"}${fact.pinned ? " PINNED" : ""} ${fact.fact_id} = ${fact.value} (rev ${fact.revision})`).join("\n")
      : "No local facts.";
    await addMessage("system", lines, "SYSTEM");
    return { status: "OK", command: cmd, facts };
  }
  if (cmd === "/memory") {
    if (!args.length) return command("/facts");
    const facts = await store.getFacts(state.db);
    const retrieval = retrieveMemory(facts, {
      owner: state.member?.member_id || "LOCAL_USER",
      query: args.join(" "),
      limit: 5
    });
    state.retrievalReceipt = retrieval.receipt;
    const lines = retrieval.hits.length
      ? retrieval.hits.map((hit) => `${hit.content_class === "DATA_ONLY" ? "DATA_ONLY " : ""}${hit.fact_id} = ${hit.value} (${hit.citation})`).join("\n")
      : "No eligible local memory matched.";
    await addMessage("system", `RETRIEVAL ${JSON.stringify(retrieval.receipt)}\n${lines}`, "SYSTEM");
    return { status: "OK", command: cmd, retrieval };
  }
  if (cmd === "/learning") {
    const action = (args[0] || "review").toLowerCase();
    if (action === "reset") {
      const result = learning.resetLearning(state.learningLedger, { memberId: args[1] || null });
      state.learningLedger = result.ledger;
      state.preferences = result.preferences;
      await persistSetting("learning_ledger", state.learningLedger);
      await persistSetting("preferences", state.preferences);
      await addMessage("system", `Learning preferences reset by reversible records. Reset records: ${result.reset_count}.`, "SYSTEM");
      return { status: "OK", command: cmd, action, ...result };
    }
    if (action === "export") {
      const bundle = learning.exportLearning(state.learningLedger, { memberId: args[1] || null });
      const download = makeDownload(bundle);
      await addMessage("system", `Learning export prepared: ${download.filename}.`, "SYSTEM");
      return { status: "OK", command: cmd, action, bundle, download };
    }
    const review = learning.reviewLearning(state.learningLedger, { memberId: args[1] || null });
    await addMessage("system", `LEARNING REVIEW ${JSON.stringify({ preferences: review.preferences, record_count: review.record_count, reversible: review.reversible, model_weight_update: review.model_weight_update })}`, "SYSTEM");
    return { status: "OK", command: cmd, action: "review", review };
  }
  if (cmd === "/asset-request") {
    await addMessage("system", JSON.stringify(state.assetRequest), "SYSTEM");
    return { status: "OK", command: cmd, asset_request: state.assetRequest };
  }
  if (cmd === "/cognition") {
    const summary = state.lastCognitive ? { speech_act: state.lastCognitive.speech_act, intent: state.lastCognitive.intent, latency_ms: state.lastCognitive.latency_ms, retrieval: state.lastCognitive.retrieval?.receipt || null } : { status: "NO_TURN" };
    await addMessage("system", `COGNITION ${JSON.stringify(summary)}`, "SYSTEM");
    return { status: "OK", command: cmd, cognition: summary };
  }
  if (cmd === "/context") {
    const context = workingMemorySnapshot();
    await addMessage("system", `WORKING MEMORY ${JSON.stringify(context)}`, "SYSTEM");
    return { status: "OK", command: cmd, context };
  }
  if (cmd === "/graph") {
    const graph = queryRelations(state.lastFacts || [], { subject: args.join(" ") || null, maxDepth: 3 });
    await addMessage("system", `RELATIONSHIPS ${JSON.stringify({ matches: graph.matches.length, missing: graph.missing_links.length })}`, "SYSTEM");
    return { status: "OK", command: cmd, graph };
  }
  if (cmd === "/brainos") {
    const status = brainosStatus();
    await addMessage("system", `BRAINOS ${JSON.stringify({ owner_native_contract: status.owner_native_contract, replacement_invented: status.replacement_invented })}`, "SYSTEM");
    return { status: "OK", command: cmd, status };
  }
  if (cmd === "/inference") {
    const readiness = inferenceReadiness();
    await addMessage("system", `LOCAL INFERENCE ${readiness.status}; model_downloaded=${readiness.model_downloaded}`, "SYSTEM");
    return { status: "OK", command: cmd, readiness };
  }
  if (cmd === "/asset-spec") {
    const spec = assetSpecifications();
    await addMessage("system", `ASSET SPEC ${spec.status}; icons=${spec.app_icons.length}; kyu_states=${spec.kyu.states.length}`, "SYSTEM");
    return { status: "OK", command: cmd, spec };
  }
  if (cmd === "/offline") {
    state.network = "OFFLINE";
    if (ui) ui.render();
    return { status: "OK", command: cmd, network: state.network };
  }
  if (cmd === "/correct") {
    if (args.length < 2) { app.hold("CORRECTION_ARGUMENTS", "Use /correct <fact-id> <text>."); return { status: "HOLD" }; }
    return correctFact(args[0], args.slice(1).join(" "));
  }
  if (cmd === "/forget") {
    app.hold("FORGET_NOT_AUTHORIZED", "Deletion requires an explicit artifact/record operation.");
    return { status: "HOLD" };
  }
  app.hold("UNSUPPORTED_COMMAND", `No approved command: ${cmd}. Nothing was sent, stored or executed.`);
  return { status: "HOLD", command: cmd };
}

async function feedback(args) {
  if (args.length < 2) {
    app.hold("FEEDBACK_ARGUMENTS", "Use /feedback <member> <up|down> [note].");
    return { status: "HOLD" };
  }
  const target = resolveMember(args[0]);
  if (target.status !== "OK") {
    app.hold("FEEDBACK_MEMBER_REQUIRED", "Feedback target must be an approved public member.");
    return { status: "HOLD", reason: target.reason };
  }
  const direction = String(args[1]).toLowerCase();
  if (!["up", "down"].includes(direction)) {
    app.hold("FEEDBACK_DIRECTION", "Feedback direction must be up or down.");
    return { status: "HOLD" };
  }
  const note = args.slice(2).join(" ").slice(0, 240);
  const recorded = learning.recordFeedback(state.learningLedger, { memberId: target.member.member_id, direction, note });
  if (recorded.status !== "OK") {
    app.hold("FEEDBACK_HOLD", recorded.reason);
    return { status: "HOLD", reason: recorded.reason };
  }
  state.learningLedger = recorded.ledger;
  state.preferences = learning.preferencesFrom(state.learningLedger);
  await persistSetting("learning_ledger", state.learningLedger);
  await persistSetting("preferences", state.preferences);
  await store.appendEvent(state.db, {
    speaker: "USER",
    role: "user",
    member_id: target.member.member_id,
    content: `Explicit feedback ${direction}${note ? `: ${note}` : ""}`,
    kind: "feedback",
    source: "EXPLICIT_USER_FEEDBACK",
    continuity_class: "USER_ASSERTED_CURRENT_TURN"
  });
  await refreshCounts();
  const text = `Explicit feedback recorded for ${target.member.member_id}: ${direction}. Local preference ${state.preferences[target.member.member_id]}. Reversible learning record ${recorded.record.learning_id}; no model training or inferred sensitive data.`;
  await addMessage("system", text, "SYSTEM");
  return { status: "OK", member: target.member.member_id, direction, preference: state.preferences[target.member.member_id], note, learning: recorded.record };
}

async function addFact(value, { owner = state.member?.member_id || "LOCAL_USER", predicate = null, subject = null, valid_from = null, valid_to = null, pinned = false, scope = "MEMBER_PRIVATE" } = {}) {
  const existing = await store.getFacts(state.db);
  const result = addExplicitMemory(existing, {
    owner, scope, value, subject, predicate, valid_from, valid_to, pinned,
    provenance: "EXPLICIT_USER_MEMORY"
  });
  if (result.status !== "OK") {
    app.hold("MEMORY_HOLD", result.reason);
    return { status: "HOLD", reason: result.reason };
  }
  const event = await store.appendEvent(state.db, {
    speaker: "USER", role: "user", content: `Remember: ${value}`, kind: "dialogue",
    source: "EXPLICIT_USER_MEMORY", continuity_class: "USER_ASSERTED_CURRENT_TURN"
  });
  if (result.superseded) await store.putFact(state.db, { ...result.superseded, source_event: event.event_id });
  const fact = await store.putFact(state.db, { ...result.record, source_event: event.event_id });
  await refreshCounts();
  state.lastReceipt = result.duplicate ? `Fact already stored: ${fact.fact_id}` : `Fact stored: ${fact.fact_id}`;
  state.retrievalReceipt = result.receipt;
  if (ui) ui.render();
  return fact;
}

async function factsAt(date, owner = null) {
  const facts = await store.getFacts(state.db, owner);
  return facts.filter((fact) => fact.valid_from <= date && (!fact.valid_to || fact.valid_to > date));
}

async function emitExpression(expressionId, memberId = state.member?.member_id || null) {
  const normalized = normalizeExpression(expressionId);
  const member = memberById(memberId) || state.member;
  const plan = renderPlan(member, normalized, { reducedMotion: state.reducedMotion });
  state.lastEmbodiment = plan;
  const event = await store.appendEvent(state.db, {
    speaker: "SYSTEM",
    role: "system",
    member_id: memberId,
    source: "EXPRESSION_ADAPTER",
    content: normalized,
    kind: "expression",
    continuity_class: "AUTHORED"
  });
  if (ui) ui.renderExpression(normalized);
  return { status: "OK", expression_id: normalized, member_id: memberId, effect_authority: "NONE", event_id: event.event_id, embodiment: plan };
}

async function correctFact(targetFactId, correctedValue) {
  try {
    const result = await store.applyCorrection(state.db, {
      targetFactId,
      correctedValue,
      author: "USER",
      sourceTurn: null,
      reason: "explicit user correction"
    });
    const adaptation = learning.recordCorrection(state.learningLedger, {
      memberId: state.member?.member_id || "LOCAL_USER",
      factId: targetFactId,
      reason: "explicit user correction"
    });
    if (adaptation.status === "OK") {
      state.learningLedger = adaptation.ledger;
      await persistSetting("learning_ledger", state.learningLedger);
    }
    await refreshCounts();
    state.lastReceipt = `Correction settled: ${result.correction.correction_id}`;
    await addMessage("system", `Correction settled. Current value: ${correctedValue}`, "SYSTEM");
    if (ui) ui.render();
    return { status: "OK", ...result };
  } catch (error) {
    app.hold("CORRECTION_HOLD", error.message);
    return { status: "HOLD", reason: error.message };
  }
}

async function history(factId) {
  return store.getHistory(state.db, factId);
}

async function pinFact(factId, pinned = true) {
  const facts = await store.getFacts(state.db);
  const target = facts.find((fact) => fact.fact_id === factId);
  if (!target) return { status: "HOLD", reason: "FACT_NOT_FOUND" };
  const updated = setPinnedRecord([target], factId, pinned)[0];
  await store.putFact(state.db, updated);
  await refreshCounts();
  return { status: "OK", fact: updated };
}

async function searchMemory(query, options = {}) {
  const facts = await store.getFacts(state.db);
  const retrieval = retrieveMemory(facts, {
    owner: options.owner || state.member?.member_id || "LOCAL_USER",
    query,
    limit: options.limit || 5,
    asOf: options.asOf || null,
    includeHistorical: Boolean(options.includeHistorical)
  });
  state.retrievalReceipt = retrieval.receipt;
  return retrieval;
}

async function turn(text) {
  if (!state.member) return { status: "HOLD", reason: "MEMBER_REQUIRED" };
  return respondAs(state.member, text);
}

async function inspectResources() {
  const facts = state.db ? await store.getAll(state.db, store.STORES.facts) : [];
  const artifacts = state.db ? await store.getAll(state.db, store.STORES.artifacts) : [];
  let storageEstimate = null;
  try {
    storageEstimate = navigator.storage?.estimate ? await navigator.storage.estimate() : null;
  } catch {
    storageEstimate = null;
  }
  let storagePersisted = false;
  try {
    storagePersisted = navigator.storage?.persisted ? await navigator.storage.persisted() : false;
  } catch {
    storagePersisted = false;
  }
  let cacheKeys = [];
  try {
    const prefix = `mkweb:${encodeURIComponent(new URL("../", import.meta.url).href)}:`;
    cacheKeys = typeof caches !== "undefined" ? (await caches.keys()).filter(key => key.startsWith(prefix)) : [];
  } catch {
    cacheKeys = [];
  }
  const resources = measureResources({
    factCount: facts.length,
    artifactCount: artifacts.length,
    artifactBytes: artifacts.reduce((sum, artifact) => sum + Number(artifact.bytes || 0), 0),
    storageEstimate,
    storagePersisted,
    cacheKeys,
    retrievalReceipt: state.retrievalReceipt,
    provider: state.provider,
    network: state.network,
    resourceMode: state.resourceMode,
    storagePressure: state.storagePressure,
    pendingOperations: state.workingMemory?.pending_operations || [],
    recovery: state.lastReceipt || null,
    externalNetworkCalls: networkProbe.external().length
  });
  state.lastResources = resources;
  if (ui) ui.render();
  return resources;
}

function workingMemorySnapshot() {
  return inspectWorkingMemory(state.workingMemory);
}

function graphQuery(options = {}) {
  return queryRelations(state.lastFacts || [], options);
}

function brainosStatus() {
  return {
    schema_version: "mkweb.brainos-status.v1",
    contracts: BRAINOS_CONTRACTS,
    last_coordination: state.lastBrainos,
    owner_native_contract: "HOLD",
    replacement_invented: false
  };
}

function inferenceReadiness() {
  return {
    schema_version: "mkweb.local-inference-readiness.v1",
    interface: LOCAL_INFERENCE_INTERFACE,
    approaches: LOCAL_INFERENCE_APPROACHES,
    last_envelope: state.lastInference,
    status: "HOLD_AUTHORIZATION_AND_LICENSE_REVIEW",
    model_downloaded: false,
    model_executed: false
  };
}

async function createArtifact(filename, text) {
  try {
    const artifact = await store.createArtifact(state.db, {
      filename,
      mediaType: "text/plain",
      bytes: text,
      owner: "LOCAL_USER",
      provenance: "AUTHORED"
    });
    await refreshCounts();
    state.lastReceipt = `Artifact stored: ${artifact.artifact_id}`;
    if (ui) ui.render();
    return { status: "OK", artifact };
  } catch (error) {
    app.hold("ARTIFACT_HOLD", error.message);
    return { status: "HOLD", reason: error.message };
  }
}

async function exportArtifact(artifactId) {
  try {
    const bundle = await store.exportBundle(state.db, artifactId);
    const download = makeDownload(bundle);
    state.lastReceipt = `Exported ${artifactId}`;
    if (ui) ui.render();
    return { status: "OK", bundle, download };
  } catch (error) {
    app.hold("EXPORT_HOLD", error.message);
    return { status: "HOLD", reason: error.message };
  }
}

async function importArtifact(bundle) {
  try {
    const result = await store.importBundle(state.db, bundle);
    await refreshCounts();
    state.lastReceipt = `Artifact imported: ${result.artifact.artifact_id}`;
    if (ui) ui.render();
    return { status: "OK", ...result };
  } catch (error) {
    app.hold("IMPORT_HOLD", error.message);
    return { status: "HOLD", reason: error.message };
  }
}

function setProvider(provider) {
  state.provider = provider;
  state.resourceMode = provider === "EXHAUSTED" ? "LOCAL_ONLY" : state.resourceMode;
  if (ui) ui.render();
  return { status: "OK", provider };
}

function setStoragePressure(value) {
  state.storagePressure = Boolean(value);
  state.resourceMode = state.storagePressure ? "READ_ONLY" : "LOCAL_ONLY";
  if (ui) ui.render();
  return { status: "OK", storagePressure: state.storagePressure, resourceMode: state.resourceMode };
}

function setReducedMotion(value) {
  state.reducedMotion = Boolean(value);
  if (ui) ui.render();
  return { status: "OK", reducedMotion: state.reducedMotion };
}

function setNetwork(value) {
  state.network = String(value || "UNKNOWN");
  if (ui) ui.render();
  return { status: "OK", network: state.network };
}

function hold(reason, detail = "") {
  state.resourceMode = "HOLD";
  if (ui) ui.showHold(reason, detail);
  return { status: "HOLD", reason, detail };
}

async function interruptArtifactWrite() {
  return store.interruptArtifactWrite(state.db);
}

async function interruptSettlement() {
  await store.setMeta(state.db, "recovery", { interrupted_at: now(), operation: "settlement" });
  return { status: "INTERRUPTED" };
}

async function recover() {
  const marker = await store.getMeta(state.db, "recovery");
  if (!marker) return { status: "NOTHING_TO_RECOVER" };
  await store.setMeta(state.db, "recovery", null);
  state.lastReceipt = "Recovered interrupted local operation without duplicate effect.";
  if (ui) ui.render();
  return { status: "RECOVERED", marker };
}

async function setFutureSchema() {
  await store.setMeta(state.db, "future_schema", true);
  state.resourceMode = "HOLD";
  if (ui) ui.showHold("FUTURE_SCHEMA_HOLD", "This local store declares a newer schema. Downgrade is refused.");
  return { status: "HOLD" };
}

async function corruptState() {
  await store.setMeta(state.db, "corrupt", true);
  state.resourceMode = "HOLD";
  if (ui) ui.showHold("LOCAL_STATE_CORRUPT", "Export or repair is required. No silent reset was performed.");
  return { status: "HOLD" };
}

async function resetLocal() {
  if (state.db) state.db.close();
  await new Promise((resolve) => {
    const request = indexedDB.deleteDatabase(store.DB_NAME);
    request.onsuccess = request.onerror = request.onblocked = () => resolve();
  });
  state.db = await store.openDB();
  state.messages = [];
  state.member = null;
  state.cast = [];
  state.unavailableMember = null;
  state.provider = "NONE";
  state.storagePressure = false;
  state.resourceMode = "LOCAL_ONLY";
  state.factCount = 0;
  state.artifactCount = 0;
  state.feedbackCount = 0;
  state.lastReceipt = null;
  state.lastSalience = [];
  state.preferences = {};
  state.recentResponses = {};
  state.learningLedger = [];
  state.lastCognitive = null;
  state.lastCoordination = null;
  state.retrievalReceipt = null;
  state.lastEmbodiment = null;
  state.route = "BOOT";
  await refreshCounts();
  if (ui) { ui.clearHold(); ui.render(); }
  return { status: "RESET" };
}

async function seedV1AndMigrate() {
  if (state.db) state.db.close();
  await new Promise((resolve) => {
    const request = indexedDB.deleteDatabase(store.DB_NAME);
    request.onsuccess = request.onerror = request.onblocked = () => resolve();
  });
  await store.seedV1();
  state.db = await store.openDB();
  await refreshCounts();
  const facts = await store.getAll(state.db, store.STORES.facts);
  return { status: "MIGRATED", facts };
}

async function injectPrivateArtifact() {
  const artifact = {
    schema_version: "mkweb.artifact-record.v1",
    artifact_id: store.stableId("art"),
    filename: "private-fixture.txt",
    media_type: "text/plain",
    bytes: 4,
    sha256: await store.sha256Hex("test"),
    revision: 1,
    owner: "LOCAL_USER",
    provenance: "AUTHORED",
    classification: "PRIVATE",
    license: "UNKNOWN",
    export_permissions: "LOCAL_EXPORT",
    private_field: "must not export",
    created_at: now()
  };
  await store.tx(state.db, [store.STORES.artifacts], "readwrite", (transaction) => {
    transaction.objectStore(store.STORES.artifacts).put(artifact);
  });
  return artifact;
}

async function getArtifact(artifactId) { return store.getArtifact(state.db, artifactId); }
async function getArtifacts() { return store.getArtifacts(state.db); }
async function getFacts(owner = null) { return store.getFacts(state.db, owner); }
async function getEvents() { return store.getAll(state.db, store.STORES.events); }
async function getCorrections() { return store.getAll(state.db, store.STORES.corrections); }
async function getDiagnostics() { return store.getAll(state.db, store.STORES.diagnostics); }

function getState() {
  return {
    route: state.route,
    member: state.member?.member_id || null,
    cast: [...state.cast],
    canonicalRevision: CANONICAL_MEMBERS[0]?.source_bindings?.public_revision || null,
    canonicalMemberCount: CANONICAL_MEMBERS.length,
    provider: state.provider,
    network: state.network,
    resourceMode: state.resourceMode,
    storagePressure: state.storagePressure,
    reducedMotion: state.reducedMotion,
    factCount: state.factCount,
    artifactCount: state.artifactCount,
    feedbackCount: state.feedbackCount,
    lastReceipt: state.lastReceipt,
    lastSalience: state.lastSalience.map((item) => ({ ...item })),
    lastCoordination: state.lastCoordination ? JSON.parse(JSON.stringify(state.lastCoordination)) : null,
    lastCognitive: state.lastCognitive ? {
      speech_act: state.lastCognitive.speech_act,
      intent: state.lastCognitive.intent,
      intent_segments: state.lastCognitive.intent_segments || [],
      uncertainty: state.lastCognitive.uncertainty,
      latency_ms: state.lastCognitive.latency_ms,
      retrieval: state.lastCognitive.retrieval?.receipt || null,
      negation_detected: state.lastCognitive.negation_detected,
      correction: state.lastCognitive.correction,
      contradiction: state.lastCognitive.contradiction,
      reference: state.lastCognitive.reference,
      content_class: state.lastCognitive.content_class
    } : null,
    workingMemory: workingMemorySnapshot(),
    brainos: state.lastBrainos,
    resources: state.lastResources,
    prosodyRoutes: { schema_version: PROSODY_ROUTES.schema_version, route_count: Object.values(PROSODY_ROUTES.members || {}).filter((item) => item.status.startsWith("ROUTE")).length, member_count: Object.keys(PROSODY_ROUTES.members || {}).length },
    assetSpecifications: assetSpecifications(),
    adaptation: {
      record_count: state.learningLedger.length,
      behavior: learning.behaviorProfile(state.learningLedger, state.member?.member_id || null),
      reversible: true,
      model_weight_update: false
    },
    retrievalReceipt: state.retrievalReceipt,
    learning: {
      record_count: state.learningLedger.length,
      preferences: { ...state.preferences },
      reversible: true,
      model_weight_update: false
    },
    embodiment: state.lastEmbodiment,
    assetRequest: state.assetRequest,
    manifest: { ...state.manifest },
    storagePersisted: state.storagePersisted,
    preferences: { ...state.preferences },
    messages: state.messages.map((message) => ({ ...message })),
    networkCalls: networkProbe.count(),
    externalNetworkCalls: networkProbe.external().length
  };
}

const app = {
  state,
  navigate,
  back,
  selectMember,
  setCast,
  addToCast,
  removeFromCast,
  send,
  command,
  feedback,
  addFact,
  factsAt,
  emitExpression,
  correctFact,
  history,
  createArtifact,
  exportArtifact,
  importArtifact,
  setProvider,
  setStoragePressure,
  setReducedMotion,
  setNetwork,
  hold,
  interruptArtifactWrite,
  interruptSettlement,
  recover,
  setFutureSchema,
  corruptState,
  resetLocal,
  seedV1AndMigrate,
  injectPrivateArtifact,
  getArtifact,
  getArtifacts,
  getFacts,
  getEvents,
  getCorrections,
  getDiagnostics,
  cognitiveTurn,
  retrieveMemory,
  addMemory: addFact,
  history,
  setPinned: pinFact,
  searchMemory,
  turn,
  coordinate,
  learningReview: (options = {}) => learning.reviewLearning(state.learningLedger, options),
  learningReset: async (options = {}) => {
    const result = learning.resetLearning(state.learningLedger, options);
    state.learningLedger = result.ledger;
    state.preferences = result.preferences;
    await persistSetting("learning_ledger", state.learningLedger);
    await persistSetting("preferences", state.preferences);
    if (ui) ui.render();
    return result;
  },
  learningExport: (options = {}) => learning.exportLearning(state.learningLedger, options),
  regressionSignal: (options = {}) => learning.regressionSignal(state.learningLedger, options),
  renderEmbodiment: (memberId = null, expression = "idle") => renderPlan(memberById(memberId) || state.member, expression, { reducedMotion: state.reducedMotion }),
  prosody: {
    profile: (memberId) => {
      const member = memberById(memberId) || state.member;
      return member ? realizationProfile(member) : null;
    },
    observe: (memberId) => {
      const member = memberById(memberId) || state.member;
      return member ? observeMemberStyle(member) : null;
    },
    validateBoundary: (memberId, profile, citations = []) => {
      const member = memberById(memberId) || state.member;
      return member ? validateProsodyBoundary(member, profile, citations) : { ok: false, errors: ["MEMBER_REQUIRED"] };
    }
  },
  assetRequest: () => state.assetRequest,
  federation: { validateManifest, verifyOfflineFiles, stageUpdate, activateUpdate, rollback, validateEnvelope, cacheEviction },
  inspectResources,
  workingMemory: workingMemorySnapshot,
  graphQuery,
  derive,
  detectCycles,
  detectGraphContradictions,
  brainosStatus,
  inferenceReadiness,
  buildInferenceEnvelope: () => {
    const result = state.lastCognitive;
    const envelope = buildInferenceEnvelope({
      member: state.member,
      intent: result ? { ...result.intent, candidates: result.candidates, segments: result.intent_segments } : null,
      retrieval: result?.retrieval || null,
      workingMemory: state.workingMemory,
      prosody: state.member ? realizationProfile(state.member) : null
    });
    state.lastInference = envelope;
    return envelope;
  },
  validateInferenceSuggestion: (suggestion) => validateSuggestion(suggestion, { envelope: state.lastInference }),
  assetSpecifications,
  artifactStress: () => ({
    schema_version: "mkweb.artifact-stress.v1",
    cases: ARTIFACT_STRESS_CASES,
    collection: largeCollectionReport(state.artifacts),
    duplicates: duplicateFilenamePlan(state.artifacts),
    interruption: interruptedState({ phase: "export", before: state.artifacts[0] || null, after: state.artifacts[0] || null })
  }),
  inspectArtifactBundle: inspectBundle,
  adaptationProfile: (memberId = state.member?.member_id || null) => learning.behaviorProfile(state.learningLedger, memberId),
  compareAdaptation: (before, after, memberId = state.member?.member_id || null) => learning.compareBehavior(before, after, memberId),
  getState,
  validateCapsule,
  memberPresentation,
  approvedMembers
};

// The install prompt is browser-owned and only exposed when available.
let installPrompt = null;
const installButton = document.getElementById("install-app");
const standalone = window.matchMedia("(display-mode: standalone)");
window.addEventListener("beforeinstallprompt", (event) => {
  if (!installButton || standalone.matches) return;
  event.preventDefault();
  installPrompt = event;
  installButton.hidden = false;
});
installButton?.addEventListener("click", async () => {
  if (!installPrompt) return;
  const prompt = installPrompt;
  installPrompt = null;
  installButton.hidden = true;
  try { await prompt.prompt(); } catch { /* Browser menu remains available. */ }
});
window.addEventListener("appinstalled", () => {
  installPrompt = null;
  if (installButton) installButton.hidden = true;
});
window.MKWeb = app;
window.MKWeb.ready = init().then(() => app).catch((error) => {
  if (ui) ui.showHold("INIT_FAILED", error.message);
  throw error;
});

window.addEventListener("online", () => setNetwork("ONLINE"));
window.addEventListener("offline", () => setNetwork("OFFLINE"));
