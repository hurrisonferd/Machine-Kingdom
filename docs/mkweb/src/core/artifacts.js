import { assertExportSafe, assertSafeFilename, sha256Hex, fromBase64 } from "./storage.js";

export function summarizeArtifact(artifact) {
  return {
    id: artifact.artifact_id,
    filename: artifact.filename,
    bytes: artifact.bytes,
    sha256: artifact.sha256,
    license: artifact.license,
    provenance: artifact.provenance
  };
}

export function makeDownload(bundle) {
  assertExportSafe(bundle);
  const text = JSON.stringify(bundle, null, 2);
  const blob = new Blob([text], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `mkweb-export-${bundle.export_id}.json`;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return { filename: anchor.download, bytes: blob.size };
}

export async function validateImportBundle(bundle) {
  if (!bundle || bundle.schema_version !== "mkweb.export-bundle.v1") throw new Error("EXPORT_SCHEMA_REJECTED");
  assertExportSafe(bundle);
  if (!bundle.artifact) throw new Error("EXPORT_ARTIFACT_MISSING");
  assertSafeFilename(bundle.artifact.filename);
  const bytes = fromBase64(String(bundle.bytes_base64 || ""));
  if (bytes.length > 10 * 1024 * 1024) throw new Error("ARTIFACT_TOO_LARGE");
  const digest = await sha256Hex(bytes);
  if (digest !== bundle.artifact.sha256) throw new Error("ARTIFACT_HASH_MISMATCH");
  return { ok: true, bytes, digest };
}
