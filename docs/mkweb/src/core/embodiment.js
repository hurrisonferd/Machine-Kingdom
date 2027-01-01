import { assetProductionSpecification } from "../data/assets.js";

export const EMBODIMENT_STATES = ["idle", "greeting", "thinking", "speaking", "happy", "frustrated", "sleep"];

const ALIASES = {
  laughing: "happy",
  happy: "happy",
  frustration: "frustrated",
  frustrated: "frustrated",
  surprise: "thinking",
  attention: "thinking",
  movement: "speaking",
  rest: "sleep"
};

export function normalizeExpression(value) {
  const requested = ALIASES[String(value || "").toLowerCase()] || String(value || "").toLowerCase();
  return EMBODIMENT_STATES.includes(requested) ? requested : "idle";
}

export function transitionPlan(from = "idle", to = "idle", { reducedMotion = false } = {}) {
  const next = normalizeExpression(to);
  return {
    schema_version: "mkweb.embodiment-transition.v1",
    from: normalizeExpression(from),
    to: next,
    transition_ms: reducedMotion ? 0 : next === "sleep" ? 240 : 160,
    effects: {
      blink: next === "idle" || next === "greeting",
      breath: next !== "sleep",
      hover: next === "speaking" || next === "happy",
      expression_transition: !reducedMotion
    },
    reduced_motion: Boolean(reducedMotion),
    effect_authority: "NONE"
  };
}

export function renderPlan(member, state = "idle", { reducedMotion = false, asset = null } = {}) {
  const next = normalizeExpression(state);
  return {
    schema_version: "mkweb.embodiment-plan.v1",
    member_id: member?.member_id || null,
    state: next,
    render_mode: asset ? "AUTHORIZED_ASSET" : "SYMBOL_PLACEHOLDER",
    asset_status: asset ? "AUTHORIZED" : "NO_AUTHORIZED_ASSET",
    placeholder: member?.presentation?.symbol || "◇",
    asset: asset ? { ...asset } : null,
    transition: transitionPlan("idle", next, { reducedMotion }),
    identity_independent: true,
    dialogue_independent: true,
    expression_independent: true,
    rendering_independent: true,
    note: "Identity, dialogue events and rendering remain independently replaceable."
  };
}

export function assetSpecifications() {
  return assetProductionSpecification();
}

export function kyuAssetRequest() {
  return {
    schema_version: "mkweb.asset-request.v1",
    member_id: "KYU",
    request: "Authorized browser-safe Kyu embodiment asset set",
    required_states: [...EMBODIMENT_STATES],
    formats: ["WebP", "PNG with alpha"],
    sizes: ["512x512", "1024x1024"],
    requirements: [
      "Explicit redistribution and use permission for the public Machine Kingdom web candidate",
      "Source file and content hash recorded in MemberOS/CANONICAL-SOURCE.json",
      "No private-continuity or identity authority transferred by the asset",
      "Reduced-motion variant or static poster frame",
      "Attribution and license text supplied with the asset"
    ],
    current_status: "HOLD_NO_AUTHORIZED_KYU_ASSET",
    fallback: "SYMBOL_PLACEHOLDER",
    generated_artwork: false,
    production_specification: assetProductionSpecification()
  };
}
