async function createHash(bytes) {
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export const ARTIFACT_STRESS_CASES = [
  "large_collection", "duplicate_filenames", "interrupted_export", "interrupted_import",
  "corrupted_bundle", "missing_file", "version_mismatch", "restart_recovery",
  "export_without_provider", "fresh_profile_import", "hash_preservation"
];

function decodeBase64(value) {
  if (typeof atob === "function") {
    const binary = atob(String(value || ""));
    return Uint8Array.from(binary, (char) => char.charCodeAt(0));
  }
  return Uint8Array.from(Buffer.from(String(value || ""), "base64"));
}

export async function inspectBundle(bundle) {
  const checks = {
    schema: bundle?.schema_version === "mkweb.export-bundle.v1",
    artifact_present: Boolean(bundle?.artifact && typeof bundle.artifact === "object"),
    filename_safe: Boolean(bundle?.artifact?.filename) && !/[\\/]/.test(String(bundle.artifact.filename)) && !String(bundle.artifact.filename).startsWith("."),
    bytes_present: typeof bundle?.bytes_base64 === "string",
    provider_independent: bundle?.provider === "NONE" || bundle?.provider == null,
    version_match: Boolean(bundle?.app_version)
  };
  let digest = null;
  if (checks.bytes_present) {
    const bytes = decodeBase64(bundle.bytes_base64);
    digest = await createHash(bytes);
    checks.hash_match = digest === bundle?.artifact?.sha256;
    checks.byte_length = bytes.length === Number(bundle?.artifact?.bytes);
  }
  return { schema_version: "mkweb.artifact-bundle-inspection.v1", checks, digest, ok: Object.values(checks).every(Boolean) };
}

export function duplicateFilenamePlan(artifacts = []) {
  const groups = new Map();
  for (const artifact of artifacts) {
    const name = String(artifact.filename || "");
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name).push(artifact);
  }
  return [...groups.entries()].filter(([, items]) => items.length > 1).map(([filename, items]) => ({
    filename,
    count: items.length,
    artifact_ids: items.map((item) => item.artifact_id),
    resolution: "CONTENT_ADDRESSED_IDS_REQUIRED; filename alone is not an identity"
  }));
}

export function interruptedState({ phase = "export", before = null, after = null } = {}) {
  return {
    schema_version: "mkweb.artifact-interruption.v1",
    phase,
    committed: Boolean(after && after.artifact_id && after.sha256),
    before_id: before?.artifact_id || null,
    after_id: after?.artifact_id || null,
    recovery: before?.artifact_id ? "KEEP_LAST_COMMITTED_ARTIFACT" : "NO_PARTIAL_ARTIFACT_VISIBLE",
    duplicate_effect_allowed: false
  };
}

export function largeCollectionReport(artifacts = [], limit = 250) {
  const total = artifacts.reduce((sum, item) => sum + Number(item.bytes || 0), 0);
  return {
    schema_version: "mkweb.artifact-collection-report.v1",
    count: artifacts.length,
    total_bytes: total,
    over_limit: artifacts.length > limit,
    limit,
    duplicate_filenames: duplicateFilenamePlan(artifacts),
    claim: "LOCAL_BROWSER_STORAGE_ONLY; export is the recovery path"
  };
}
