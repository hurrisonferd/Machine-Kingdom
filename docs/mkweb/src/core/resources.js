export const CAPABILITIES = {
  local_dialogue: "ENABLED",
  explicit_memory: "ENABLED",
  corrections_and_history: "ENABLED",
  local_artifacts: "ENABLED",
  offline_cache: "ENABLED_AFTER_INITIAL_LOAD",
  pwa_install: "CONFIGURED_BROWSER_DEPENDENT",
  privileged_federation: "HOLD",
  external_inference: "DISABLED",
  member_native_prosody_content: "HOLD_ROUTE_CONTENT_MISSING",
  kyu_embodiment_asset: "HOLD_NO_AUTHORIZED_KYU_ASSET",
  local_model_inference: "HOLD_AUTHORIZATION_AND_LICENSE_REVIEW"
};

export function measureResources({
  factCount = 0,
  artifactCount = 0,
  artifactBytes = 0,
  storageEstimate = null,
  storagePersisted = false,
  cacheKeys = [],
  retrievalReceipt = null,
  provider = "NONE",
  network = "ONLINE",
  resourceMode = "LOCAL_ONLY",
  storagePressure = false,
  pendingOperations = [],
  recovery = null,
  externalNetworkCalls = 0
} = {}) {
  const quota = Number(storageEstimate?.quota || 0);
  const usage = Number(storageEstimate?.usage || 0);
  const ratio = quota > 0 ? usage / quota : null;
  const pressure = storagePressure || (ratio != null && ratio >= 0.9);
  const retrievalLatency = retrievalReceipt?.latency_ms ?? null;
  return {
    schema_version: "mkweb.resource-inspector.v1",
    measured_at: new Date().toISOString(),
    measurements: {
      memory_records: Number(factCount),
      artifact_count: Number(artifactCount),
      artifact_bytes: Number(artifactBytes),
      storage_usage_bytes: quota ? usage : null,
      storage_quota_bytes: quota || null,
      storage_usage_ratio: ratio == null ? null : Number(ratio.toFixed(4)),
      storage_persisted: Boolean(storagePersisted),
      cache_keys: [...cacheKeys],
      cache_present: cacheKeys.length > 0,
      retrieval_latency_ms: retrievalLatency,
      provider,
      network,
      external_network_calls: Number(externalNetworkCalls)
    },
    capabilities: { ...CAPABILITIES },
    pending_operations: [...pendingOperations],
    recovery_state: recovery || "NONE_OBSERVED",
    resource_mode: pressure ? "PRESSURE_READ_ONLY_RECOMMENDED" : resourceMode,
    degradation: {
      active: pressure,
      actions: pressure
        ? ["BLOCK_NEW_ARTIFACT_WRITES", "KEEP_EXISTING_ARTIFACTS_READABLE", "EXPORT_REQUIRED"]
        : [],
      note: "Browser storage is evictable. Persistence is not a durability guarantee."
    },
    claims: {
      invented_estimates: false,
      browser_storage_permanent: false,
      quota_supported: quota > 0
    }
  };
}

export function capabilityMatrix() {
  return Object.entries(CAPABILITIES).map(([id, status]) => ({ id, status, enabled: status.startsWith("ENABLED") }));
}
