export const APP_ICON_SPECS = [
  {
    id: "app-icon-192",
    role: "application_icon",
    width: 192,
    height: 192,
    format: "PNG",
    alpha: true,
    safe_area: "none; keep critical marks inside 90%",
    filename: "icon-192.png",
    manifest_sizes: "192x192",
    purpose: "any"
  },
  {
    id: "app-icon-512",
    role: "application_icon",
    width: 512,
    height: 512,
    format: "PNG",
    alpha: true,
    safe_area: "none; keep critical marks inside 90%",
    filename: "icon-512.png",
    manifest_sizes: "512x512",
    purpose: "any"
  },
  {
    id: "app-icon-maskable-512",
    role: "maskable_application_icon",
    width: 512,
    height: 512,
    format: "PNG",
    alpha: false,
    safe_area: "central 80% circle; outer 10% may be cropped",
    filename: "icon-maskable-512.png",
    manifest_sizes: "512x512",
    purpose: "maskable"
  }
];

export const KYU_STATE_SPECS = [
  { state: "idle", file: "kyu-idle.webp", poster: "kyu-idle.png", loop_ms: 4000, frames: 1, expression_binding: "idle", reduced_motion: "static poster" },
  { state: "greeting", file: "kyu-greeting.webp", poster: "kyu-greeting.png", loop_ms: 1200, frames: 12, expression_binding: "greeting", reduced_motion: "static poster" },
  { state: "thinking", file: "kyu-thinking.webp", poster: "kyu-thinking.png", loop_ms: 2400, frames: 24, expression_binding: "thinking", reduced_motion: "static poster" },
  { state: "speaking", file: "kyu-speaking.webp", poster: "kyu-speaking.png", loop_ms: 900, frames: 9, expression_binding: "speaking", reduced_motion: "static poster" },
  { state: "happy", file: "kyu-happy.webp", poster: "kyu-happy.png", loop_ms: 1600, frames: 16, expression_binding: "happy", reduced_motion: "static poster" },
  { state: "frustrated", file: "kyu-frustrated.webp", poster: "kyu-frustrated.png", loop_ms: 1400, frames: 14, expression_binding: "frustrated", reduced_motion: "static poster" },
  { state: "sleep", file: "kyu-sleep.webp", poster: "kyu-sleep.png", loop_ms: 6000, frames: 12, expression_binding: "sleep", reduced_motion: "static poster" }
];

export function assetProductionSpecification() {
  return {
    schema_version: "mkweb.asset-production-spec.v1",
    status: "HOLD_NO_AUTHORIZED_KYU_ASSET",
    generated_artwork: false,
    app_icons: APP_ICON_SPECS,
    kyu: {
      member_id: "KYU",
      canvas: { width: 1024, height: 1024, unit: "px" },
      formats: ["WebP with alpha", "PNG with alpha poster"],
      naming: "kyu-<state>.webp plus kyu-<state>.png poster",
      safe_area: "central 80%; no critical detail in outer 10%",
      animation: { frame_rate: 24, reduced_motion: "static poster frame", max_file_bytes: 2500000 },
      states: KYU_STATE_SPECS,
      expression_bindings: KYU_STATE_SPECS.map((item) => ({ state: item.state, expression: item.expression_binding, adapter_state: item.state })),
      authorization_required: [
        "Explicit redistribution and use permission for the public Machine Kingdom web candidate",
        "Source file and content hash recorded in MemberOS/CANONICAL-SOURCE.json",
        "Attribution and license text supplied with the asset",
        "No private-continuity or identity authority transferred by the asset"
      ],
      current_fallback: "SYMBOL_PLACEHOLDER"
    },
    manifest_binding: {
      icon_files: APP_ICON_SPECS.map((item) => item.filename),
      kyu_files: KYU_STATE_SPECS.flatMap((item) => [item.file, item.poster])
    }
  };
}
