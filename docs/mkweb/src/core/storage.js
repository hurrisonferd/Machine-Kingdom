// Public Pages release: isolate local records by application path on shared origins.
export const DB_NAME = "mkweb-m1:" + encodeURIComponent(new URL("../../", import.meta.url).pathname);
export const DB_VERSION = 2;
export const STORES = {
  events: "events",
  facts: "facts",
  corrections: "corrections",
  artifacts: "artifacts",
  blobs: "blobs",
  manifests: "manifests",
  settings: "settings",
  diagnostics: "diagnostics",
  meta: "meta"
};

function requestToPromise(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("IndexedDB request failed"));
  });
}

export function openDB(version = DB_VERSION) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, version);
    request.onupgradeneeded = (event) => {
      const db = request.result;
      const oldVersion = event.oldVersion;
      if (oldVersion < 1) {
        if (!db.objectStoreNames.contains(STORES.events)) db.createObjectStore(STORES.events, { keyPath: "event_id" });
        if (!db.objectStoreNames.contains(STORES.facts)) db.createObjectStore(STORES.facts, { keyPath: "fact_id" });
        if (!db.objectStoreNames.contains(STORES.artifacts)) db.createObjectStore(STORES.artifacts, { keyPath: "artifact_id" });
        if (!db.objectStoreNames.contains(STORES.blobs)) db.createObjectStore(STORES.blobs, { keyPath: "sha256" });
        if (!db.objectStoreNames.contains(STORES.settings)) db.createObjectStore(STORES.settings, { keyPath: "key" });
        if (!db.objectStoreNames.contains(STORES.diagnostics)) db.createObjectStore(STORES.diagnostics, { keyPath: "diagnostic_id" });
      }
      if (oldVersion < 2) {
        if (!db.objectStoreNames.contains(STORES.corrections)) db.createObjectStore(STORES.corrections, { keyPath: "correction_id" });
        if (!db.objectStoreNames.contains(STORES.manifests)) db.createObjectStore(STORES.manifests, { keyPath: "manifest_id" });
        if (!db.objectStoreNames.contains(STORES.meta)) db.createObjectStore(STORES.meta, { keyPath: "key" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("IndexedDB open failed"));
    request.onblocked = () => reject(new Error("IndexedDB upgrade blocked"));
  });
}

export function tx(db, storeNames, mode, fn) {
  return new Promise((resolve, reject) => {
    let transaction;
    try {
      transaction = db.transaction(storeNames, mode);
    } catch (error) {
      reject(error);
      return;
    }
    let result;
    transaction.oncomplete = () => resolve(result);
    transaction.onerror = () => reject(transaction.error || new Error("IndexedDB transaction failed"));
    transaction.onabort = () => reject(transaction.error || new Error("IndexedDB transaction aborted"));
    try {
      result = fn(transaction);
      if (result && typeof result.then === "function") {
        result.catch((error) => {
          try { transaction.abort(); } catch (_) { /* already aborted */ }
          reject(error);
        });
      }
    } catch (error) {
      try { transaction.abort(); } catch (_) { /* already aborted */ }
      reject(error);
    }
  });
}

export async function getAll(db, storeName) {
  const transaction = db.transaction(storeName, "readonly");
  return requestToPromise(transaction.objectStore(storeName).getAll());
}

export async function getOne(db, storeName, key) {
  const transaction = db.transaction(storeName, "readonly");
  return requestToPromise(transaction.objectStore(storeName).get(key));
}

export function stableId(prefix = "id") {
  const uuid = crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  return `${prefix}_${uuid}`;
}

export async function sha256Hex(bytes) {
  const data = bytes instanceof Uint8Array ? bytes : new TextEncoder().encode(String(bytes));
  const digest = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function toBase64(bytes) {
  const data = bytes instanceof Uint8Array ? bytes : new TextEncoder().encode(String(bytes));
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < data.length; i += chunk) {
    binary += String.fromCharCode(...data.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export function fromBase64(value) {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export function assertSafeFilename(filename) {
  if (typeof filename !== "string" || !filename.trim()) throw new Error("ARTIFACT_FILENAME_REQUIRED");
  if (filename.includes("/") || filename.includes("\\") || filename.includes("..")) throw new Error("ARTIFACT_PATH_REJECTED");
  if (!/^[A-Za-z0-9][A-Za-z0-9._ -]{0,120}$/.test(filename)) throw new Error("ARTIFACT_FILENAME_REJECTED");
  return filename;
}

export function assertExportSafe(value, path = "root") {
  if (value == null) return;
  if (typeof value === "string") return;
  if (typeof value !== "object") return;
  for (const [key, child] of Object.entries(value)) {
    if (/private|secret|journal|api[_-]?key|password|credential/i.test(key)) {
      throw new Error(`EXPORT_PRIVATE_FIELD_REJECTED:${path}.${key}`);
    }
    assertExportSafe(child, `${path}.${key}`);
  }
}

export async function appendEvent(db, event) {
  const record = {
    schema_version: "mkweb.dialogue-event.v1",
    event_id: event.event_id || stableId("evt"),
    conversation_id: event.conversation_id || "local",
    sequence: event.sequence || Date.now(),
    speaker: event.speaker || "SYSTEM",
    role: event.role || "system",
    member_id: event.member_id || null,
    source: event.source || null,
    citation: event.citation || null,
    content: String(event.content ?? ""),
    speech_act: event.speech_act || null,
    continuity_class: event.continuity_class || "UNKNOWN",
    source_refs: event.source_refs || [],
    created_at: new Date().toISOString(),
    effect_authority: "NONE",
    kind: event.kind || "dialogue"
  };
  await tx(db, [STORES.events], "readwrite", (transaction) => {
    transaction.objectStore(STORES.events).put(record);
  });
  return record;
}

export async function putFact(db, fact) {
  const record = {
    schema_version: "mkweb.memory-fact.v1",
    fact_id: fact.fact_id || stableId("fact"),
    owner: fact.owner,
    scope: fact.scope || "MEMBER_PRIVATE",
    subject: fact.subject,
    predicate: fact.predicate,
    value: fact.value,
    text: fact.text || String(fact.value ?? ""),
    source_event: fact.source_event || null,
    provenance: fact.provenance || "AUTHORED",
    observed_at: fact.observed_at || new Date().toISOString(),
    valid_from: fact.valid_from || new Date().toISOString(),
    valid_to: fact.valid_to || null,
    revision: fact.revision || 1,
    supersedes: fact.supersedes || null,
    superseded_by: fact.superseded_by || null,
    current: fact.current !== false,
    confidence: fact.confidence ?? 1,
    consent: fact.consent || "LOCAL_USER",
    retention: fact.retention || "LOCAL_ONLY",
    pinned: Boolean(fact.pinned),
    content_class: fact.content_class || "TEXT",
    relations: Array.isArray(fact.relations) ? fact.relations : []
  };
  await tx(db, [STORES.facts], "readwrite", (transaction) => {
    transaction.objectStore(STORES.facts).put(record);
  });
  return record;
}

export function applyCorrection(db, { targetFactId, correctedValue, author = "USER", sourceTurn = null, reason = "explicit correction" }) {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction([STORES.corrections, STORES.facts, STORES.events], "readwrite");
    const facts = transaction.objectStore(STORES.facts);
    const corrections = transaction.objectStore(STORES.corrections);
    const events = transaction.objectStore(STORES.events);
    let result;
    transaction.oncomplete = () => resolve(result);
    transaction.onerror = () => reject(transaction.error || new Error("CORRECTION_TRANSACTION_FAILED"));
    transaction.onabort = () => reject(transaction.error || new Error("CORRECTION_TRANSACTION_ABORTED"));
    const getRequest = facts.get(targetFactId);
    getRequest.onerror = () => {
      try { transaction.abort(); } catch (_) { /* already aborted */ }
      reject(getRequest.error || new Error("CORRECTION_READ_FAILED"));
    };
    getRequest.onsuccess = () => {
      const target = getRequest.result;
      if (!target) {
        try { transaction.abort(); } catch (_) { /* already aborted */ }
        reject(new Error("CORRECTION_TARGET_MISSING"));
        return;
      }
      if (!target.current) {
        try { transaction.abort(); } catch (_) { /* already aborted */ }
        reject(new Error("CORRECTION_TARGET_NOT_CURRENT"));
        return;
      }
      const correctionId = stableId("corr");
      const nextId = stableId("fact");
      const timestamp = new Date().toISOString();
      const correction = {
        schema_version: "mkweb.correction.v1",
        correction_id: correctionId,
        target_fact_id: targetFactId,
        prior_value: target.value,
        corrected_value: correctedValue,
        author,
        source_turn: sourceTurn,
        reason,
        created_at: timestamp,
        supersedes: targetFactId,
        status: "ACTIVE",
        receipt_id: stableId("receipt")
      };
      const next = {
        ...target,
        fact_id: nextId,
        value: correctedValue,
        revision: target.revision + 1,
        supersedes: targetFactId,
        superseded_by: null,
        current: true,
        observed_at: timestamp,
        source_event: sourceTurn || target.source_event,
        provenance: "AUTHORED"
      };
      const superseded = { ...target, current: false, superseded_by: correctionId };
      corrections.put(correction);
      facts.put(superseded);
      facts.put(next);
      events.put({
        schema_version: "mkweb.dialogue-event.v1",
        event_id: correction.receipt_id,
        conversation_id: "local",
        sequence: Date.now(),
        speaker: "SYSTEM",
        role: "system",
        content: `Correction ${correctionId} applied to ${targetFactId}`,
        speech_act: "correct",
        continuity_class: "USER_ASSERTED_CURRENT_TURN",
        source_refs: [targetFactId],
        created_at: timestamp,
        effect_authority: "NONE",
        kind: "operation-receipt",
        receipt: { operation: "correct", state: "SETTLED", action_id: correctionId, idempotency_key: correctionId }
      });
      result = { correction, fact: next };
    };
  });
}

export async function getFacts(db, owner = null) {
  const facts = await getAll(db, STORES.facts);
  return owner ? facts.filter((fact) => fact.owner === owner) : facts;
}

export async function getCurrentFacts(db, owner = null) {
  return (await getFacts(db, owner)).filter((fact) => fact.current);
}

export async function getHistory(db, factId) {
  const facts = await getAll(db, STORES.facts);
  const target = facts.find((fact) => fact.fact_id === factId);
  if (!target) return [];
  const root = target.supersedes || target.fact_id;
  return facts
    .filter((fact) => fact.fact_id === root || fact.supersedes === root || fact.supersedes === factId)
    .sort((a, b) => a.revision - b.revision);
}

export async function createArtifact(db, { filename, mediaType = "text/plain", bytes, owner = "LOCAL_USER", provenance = "AUTHORED", classification = "STANDARD", license = "UNKNOWN", exportPermissions = "LOCAL_EXPORT" }) {
  assertSafeFilename(filename);
  const data = bytes instanceof Uint8Array ? bytes : new TextEncoder().encode(String(bytes ?? ""));
  if (data.length > 10 * 1024 * 1024) throw new Error("ARTIFACT_TOO_LARGE");
  if (!/^[A-Za-z0-9.+-]+\/[A-Za-z0-9.+-]+$/.test(mediaType)) throw new Error("ARTIFACT_MEDIA_TYPE_REJECTED");
  const sha256 = await sha256Hex(data);
  const artifact = {
    schema_version: "mkweb.artifact-record.v1",
    artifact_id: stableId("art"),
    filename,
    media_type: mediaType,
    bytes: data.length,
    sha256,
    revision: 1,
    parent_revision: null,
    owner,
    provenance,
    classification,
    license,
    export_permissions: exportPermissions,
    retention: "LOCAL_ONLY",
    conversation_id: "local",
    created_at: new Date().toISOString()
  };
  const manifest = {
    schema_version: "mkweb.export-manifest.v1",
    manifest_id: stableId("manifest"),
    artifact_id: artifact.artifact_id,
    created_at: artifact.created_at,
    records: [artifact.artifact_id],
    artifacts: [{ path: filename, bytes: data.length, sha256 }],
    omissions: [],
    licenses: [{ artifact_id: artifact.artifact_id, license }],
    export_permissions: exportPermissions,
    checksum_algorithm: "sha256",
    account_required: false
  };
  await tx(db, [STORES.artifacts, STORES.blobs, STORES.manifests], "readwrite", (transaction) => {
    transaction.objectStore(STORES.artifacts).put(artifact);
    transaction.objectStore(STORES.blobs).put({ sha256, bytes: data });
    transaction.objectStore(STORES.manifests).put(manifest);
  });
  return artifact;
}

export async function interruptArtifactWrite(db, { filename = "interrupted.txt", bytes = "partial" } = {}) {
  const data = new TextEncoder().encode(bytes);
  const sha256 = await sha256Hex(data);
  const artifact = {
    schema_version: "mkweb.artifact-record.v1",
    artifact_id: stableId("art"),
    filename,
    media_type: "text/plain",
    bytes: data.length,
    sha256,
    revision: 1,
    owner: "LOCAL_USER",
    provenance: "AUTHORED",
    classification: "STANDARD",
    license: "UNKNOWN",
    export_permissions: "LOCAL_EXPORT",
    created_at: new Date().toISOString()
  };
  await new Promise((resolve) => {
    const transaction = db.transaction([STORES.artifacts, STORES.blobs], "readwrite");
    transaction.onabort = () => resolve({ aborted: true });
    transaction.onerror = () => { /* abort is the expected outcome */ };
    transaction.objectStore(STORES.artifacts).put(artifact);
    transaction.abort();
  });
  return { aborted: true };
}

export async function getArtifact(db, artifactId) {
  return getOne(db, STORES.artifacts, artifactId);
}

export async function getArtifacts(db) {
  return getAll(db, STORES.artifacts);
}

export async function exportBundle(db, artifactId) {
  const artifact = await getArtifact(db, artifactId);
  if (!artifact) throw new Error("ARTIFACT_NOT_FOUND");
  assertExportSafe(artifact);
  const blob = await getOne(db, STORES.blobs, artifact.sha256);
  if (!blob) throw new Error("ARTIFACT_BYTES_MISSING");
  const manifests = await getAll(db, STORES.manifests);
  const manifest = manifests.find((m) => m.artifact_id === artifactId) || null;
  const bundle = {
    schema_version: "mkweb.export-bundle.v1",
    export_id: stableId("export"),
    created_at: new Date().toISOString(),
    app_version: "m1.0-local",
    artifact,
    manifest,
    bytes_base64: toBase64(blob.bytes),
    checksum_algorithm: "sha256",
    account_required: false,
    provider: "NONE"
  };
  assertExportSafe(bundle);
  return bundle;
}

export async function importBundle(db, bundle) {
  if (!bundle || bundle.schema_version !== "mkweb.export-bundle.v1") throw new Error("EXPORT_SCHEMA_REJECTED");
  assertExportSafe(bundle);
  const artifact = bundle.artifact;
  if (!artifact || typeof artifact !== "object") throw new Error("EXPORT_ARTIFACT_MISSING");
  assertSafeFilename(artifact.filename);
  const bytes = fromBase64(String(bundle.bytes_base64 || ""));
  if (bytes.length > 10 * 1024 * 1024) throw new Error("ARTIFACT_TOO_LARGE");
  const digest = await sha256Hex(bytes);
  if (digest !== artifact.sha256) throw new Error("ARTIFACT_HASH_MISMATCH");
  const imported = { ...artifact, provenance: "IMPORTED", created_at: new Date().toISOString() };
  const manifest = {
    schema_version: "mkweb.export-manifest.v1",
    manifest_id: stableId("manifest"),
    artifact_id: imported.artifact_id,
    created_at: imported.created_at,
    records: [imported.artifact_id],
    artifacts: [{ path: imported.filename, bytes: bytes.length, sha256: digest }],
    omissions: [],
    licenses: [{ artifact_id: imported.artifact_id, license: imported.license || "UNKNOWN" }],
    export_permissions: imported.export_permissions || "LOCAL_EXPORT",
    checksum_algorithm: "sha256",
    account_required: false
  };
  await tx(db, [STORES.artifacts, STORES.blobs, STORES.manifests], "readwrite", (transaction) => {
    transaction.objectStore(STORES.artifacts).put(imported);
    transaction.objectStore(STORES.blobs).put({ sha256: digest, bytes });
    transaction.objectStore(STORES.manifests).put(manifest);
  });
  return { artifact: imported, manifest };
}

export async function setMeta(db, key, value) {
  await tx(db, [STORES.meta], "readwrite", (transaction) => {
    transaction.objectStore(STORES.meta).put({ key, value });
  });
}

export async function getMeta(db, key) {
  const record = await getOne(db, STORES.meta, key);
  return record ? record.value : null;
}

export async function addDiagnostic(db, message, detail = {}) {
  const record = {
    diagnostic_id: stableId("diag"),
    message: String(message),
    detail,
    created_at: new Date().toISOString()
  };
  await tx(db, [STORES.diagnostics], "readwrite", (transaction) => {
    transaction.objectStore(STORES.diagnostics).put(record);
  });
  return record;
}

export async function seedV1(dbName = DB_NAME) {
  // Used only by the migration fixture. It creates a v1 store without v2 stores.
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(dbName, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      db.createObjectStore(STORES.events, { keyPath: "event_id" });
      db.createObjectStore(STORES.facts, { keyPath: "fact_id" });
      db.createObjectStore(STORES.artifacts, { keyPath: "artifact_id" });
      db.createObjectStore(STORES.blobs, { keyPath: "sha256" });
      db.createObjectStore(STORES.settings, { keyPath: "key" });
      db.createObjectStore(STORES.diagnostics, { keyPath: "diagnostic_id" });
    };
    request.onsuccess = () => {
      const db = request.result;
      const transaction = db.transaction([STORES.facts], "readwrite");
      transaction.objectStore(STORES.facts).put({
        schema_version: "mkweb.memory-fact.v0",
        fact_id: "migration-fixture",
        owner: "KYU",
        subject: "fixture",
        predicate: "migration",
        value: "v1",
        current: true,
        revision: 1,
        provenance: "AUTHORED",
        observed_at: new Date().toISOString(),
        valid_from: new Date().toISOString(),
        consent: "LOCAL_USER",
        retention: "LOCAL_ONLY"
      });
      transaction.oncomplete = () => { db.close(); resolve(true); };
      transaction.onerror = () => reject(transaction.error);
    };
    request.onerror = () => reject(request.error);
  });
}
