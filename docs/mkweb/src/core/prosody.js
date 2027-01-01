import { PROSODY_ROUTES } from "../data/prosody-routes.js";

const KAOMOJI = /(?:\(|\^|｡|ω|‿|◕|•|ʖ|ᵕ|ಠ|益|°|✧|♡|❤|💕|✨|🌸|🎀)/u;

function lines(member) {
  return (member.approved_dialogue || []).map((line) => String(line.text || "")).filter(Boolean);
}

function average(values) {
  if (!values.length) return null;
  return Number((values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(2));
}

export function observeMemberStyle(member) {
  const texts = lines(member);
  if (!texts.length) {
    return {
      source: "UNKNOWN",
      sample_size: 0,
      sentence_length: null,
      punctuation_density: null,
      kaomoji_observed: false,
      emoji_observed: false,
      note: "No approved public dialogue is present; no prosody is inferred."
    };
  }
  const sentenceLengths = texts.map((text) => (text.match(/[.!?]+/g) || []).length ? text.split(/[.!?]+/).filter(Boolean).length : 1);
  const punctuation = texts.map((text) => ((text.match(/[.,!?;:—-]/g) || []).length / Math.max(1, text.length)) * 100);
  return {
    source: "PUBLIC_DIALOGUE_OBSERVED",
    sample_size: texts.length,
    sentence_length: average(sentenceLengths),
    punctuation_density: average(punctuation),
    kaomoji_observed: texts.some((text) => KAOMOJI.test(text)),
    emoji_observed: texts.some((text) => /\p{Extended_Pictographic}/u.test(text)),
    note: "Observed from approved public dialogue. This is presentation evidence, not an identity or personality claim."
  };
}

export function realizationProfile(member) {
  const observed = observeMemberStyle(member);
  const hasEvidence = observed.source === "PUBLIC_DIALOGUE_OBSERVED";
  const route = PROSODY_ROUTES.members?.[member.member_id] || { status: "HOLD_PROSODYOS_ROUTE_SOURCE_MISSING", sources: [] };
  return {
    schema_version: "mkweb.prosody-profile.v2",
    member_id: member.member_id,
    source: hasEvidence ? "PUBLIC_DIALOGUE_OBSERVED" : "UNKNOWN",
    owner_native_source: route.status,
    owner_native_route: route,
    owner_native_content_available: false,
    sentence_length: observed.sentence_length,
    punctuation_density: observed.punctuation_density,
    vocabulary: "PUBLIC_ROLE_VOCABULARY_ONLY",
    formality: "NEUTRAL_AUTHORED",
    humor: "UNKNOWN",
    emphasis: "BOUNDED",
    kaomoji: observed.kaomoji_observed ? "OBSERVED_PUBLIC_DIALOGUE" : "UNKNOWN",
    expression_intensity: "STANDARD",
    initiative: "RESPONSIVE_ONLY",
    uncertainty_presentation: "EXPLICIT_WHEN_UNGROUNDED",
    observed,
    approved_dialogue: member.approved_dialogue || [],
    anti_contamination: {
      cross_member_import: "FORBIDDEN",
      personality_from_style_only: "REJECTED",
      canonical_adoption: "NOT_CLAIMED"
    }
  };
}

export function applyProsody(text, profile) {
  if (!profile || !profile.sentence_length) return String(text || "");
  return String(text || "");
}

export function validateProsodyBoundary(member, profile, citations = []) {
  const errors = [];
  if (!profile) errors.push("PROFILE_MISSING");
  if (profile && profile.member_id !== member.member_id) errors.push("CROSS_MEMBER_PROFILE");
  if (citations.some((citation) => !String(citation).startsWith("local:") && !String(citation).startsWith("approved:"))) {
    errors.push("UNCITED_SOURCE");
  }
  return { ok: errors.length === 0, errors };
}
