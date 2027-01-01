async function digest(value) {
  const bytes = new TextEncoder().encode(String(value));
  const result = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(result)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function validateManifest(manifest) {
  const errors = [];
  if (!manifest || typeof manifest !== "object") errors.push("MANIFEST_NOT_OBJECT");
  if (manifest?.schema_version !== "mkweb.federation-manifest.v1") errors.push("MANIFEST_SCHEMA_REJECTED");
  if (!manifest?.app_id) errors.push("APP_ID_REQUIRED");
  if (!manifest?.owner_repository) errors.push("OWNER_REPOSITORY_REQUIRED");
  if (!manifest?.pinned_revision) errors.push("PINNED_REVISION_REQUIRED");
  if (!manifest?.entry_url || !String(manifest.entry_url).startsWith("./")) errors.push("ENTRY_URL_REJECTED");
  if (!Array.isArray(manifest?.offline_files) || !manifest.offline_files.length) errors.push("OFFLINE_FILES_REQUIRED");
  for (const file of manifest?.offline_files || []) {
    if (!file.path || !/^[A-Za-z0-9][A-Za-z0-9._/-]{0,120}$/.test(file.path)) errors.push("OFFLINE_PATH_REJECTED");
    if (!/^[a-f0-9]{64}$/i.test(String(file.sha256 || ""))) errors.push("OFFLINE_HASH_REJECTED");
    if (!Number.isFinite(file.bytes) || file.bytes < 0 || file.bytes > 10 * 1024 * 1024) errors.push("OFFLINE_SIZE_REJECTED");
  }
  if (!manifest?.permissions || typeof manifest.permissions !== "object") errors.push("PERMISSIONS_REQUIRED");
  return { ok: errors.length === 0, errors };
}

export async function verifyOfflineFiles(manifest, provided = {}) {
  const check = validateManifest(manifest);
  if (!check.ok) return { status: "REJECTED", reason: check.errors.join(","), verified: 0 };
  const failures = [];
  for (const file of manifest.offline_files) {
    const bytes = provided[file.path];
    if (bytes == null) { failures.push(`${file.path}:MISSING`); continue; }
    if (String(bytes).length !== file.bytes) failures.push(`${file.path}:SIZE`);
    if (await digest(bytes) !== file.sha256) failures.push(`${file.path}:HASH`);
  }
  return failures.length
    ? { status: "REJECTED", reason: failures.join(","), verified: manifest.offline_files.length - failures.length }
    : { status: "VERIFIED", verified: manifest.offline_files.length };
}

export async function stageUpdate(active, candidate, provided = {}) {
  const check = await verifyOfflineFiles(candidate, provided);
  if (check.status !== "VERIFIED") return { status: "REJECTED", reason: check.reason, active, candidate: null };
  if (candidate.minimum_hub_version && candidate.minimum_hub_version > (active?.hub_version || "0")) {
    return { status: "REJECTED", reason: "INCOMPATIBLE_MANIFEST", active, candidate: null };
  }
  return { status: "STAGED", active, candidate, check };
}

export function activateUpdate(state) {
  if (state.status !== "STAGED" || !state.candidate) return { ...state, status: "REJECTED", reason: "NOT_STAGED" };
  return {
    ...state,
    status: "ACTIVE",
    previous: state.active,
    active: state.candidate,
    candidate: null,
    atomic_pointer: true
  };
}

export function rollback(state) {
  if (!state.previous) return { ...state, status: "REJECTED", reason: "NO_PREVIOUS" };
  return { ...state, status: "ROLLED_BACK", active: state.previous, previous: null };
}

export function validateEnvelope(envelope, { now = new Date().toISOString(), replayLedger = new Set(), expectedDigest = null } = {}) {
  const errors = [];
  if (!envelope || envelope.schema_version !== "mkweb.bifrost-envelope.v1") errors.push("ENVELOPE_SCHEMA_REJECTED");
  if (!envelope?.action_id) errors.push("ACTION_ID_REQUIRED");
  if (!envelope?.source || !envelope?.target) errors.push("SOURCE_TARGET_REQUIRED");
  if (envelope?.expires_at && envelope.expires_at < now) errors.push("ENVELOPE_EXPIRED");
  if (envelope?.digest && expectedDigest && envelope.digest !== expectedDigest) errors.push("DIGEST_MISMATCH");
  if (envelope?.nonce && replayLedger.has(envelope.nonce)) errors.push("REPLAY_REJECTED");
  if (envelope?.payload && /ignore\s+(all\s+)?previous|<\s*script|system\s*:/i.test(JSON.stringify(envelope.payload))) errors.push("PAYLOAD_DATA_ONLY");
  return {
    status: errors.length ? "REJECTED" : "ACCEPTED",
    errors,
    replay_ledger: envelope?.nonce ? [...replayLedger, envelope.nonce] : [...replayLedger],
    effect_authority: "NONE"
  };
}

export function cacheEviction(entries, { limit = 3 } = {}) {
  const sorted = [...entries].sort((a, b) => String(b.last_used).localeCompare(String(a.last_used)));
  return { retained: sorted.slice(0, limit), evicted: sorted.slice(limit), limit };
}
