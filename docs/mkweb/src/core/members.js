import { MEMBERS, findMember } from "../data/members.js";

export function validateCapsule(capsule) {
  const errors = [];
  if (!capsule || typeof capsule !== "object") return { ok: false, errors: ["CAPSULE_NOT_OBJECT"] };
  if (capsule.schema_version !== "mkweb.member-capsule.v1") errors.push("SCHEMA_VERSION_REJECTED");
  if (!capsule.member_id) errors.push("MEMBER_ID_REQUIRED");
  if (!capsule.canonical_name) errors.push("CANONICAL_NAME_REQUIRED");
  if (!Array.isArray(capsule.aliases)) errors.push("ALIASES_REQUIRED");
  if (!capsule.approval_reference) errors.push("APPROVAL_REQUIRED");
  if (capsule.classification !== "PUBLIC") errors.push("CLASSIFICATION_REJECTED");
  if (capsule.private_continuity !== "OFF") errors.push("PRIVATE_CONTINUITY_MUST_BE_OFF");
  if (!capsule.presentation || !capsule.presentation.symbol || !capsule.presentation.color || !capsule.presentation.panel_border) {
    errors.push("PRESENTATION_REQUIRED");
  }
  if (Object.keys(capsule).some((key) => key !== "private_continuity" && /private|secret|journal|api[_-]?key|password|credential/i.test(key))) {
    errors.push("PRIVATE_FIELD_REJECTED");
  }
  return { ok: errors.length === 0, errors };
}

export function approvedMembers() {
  return MEMBERS.filter((member) => validateCapsule(member).ok);
}

export function resolveMember(idOrAlias) {
  const member = findMember(idOrAlias);
  if (!member) return { status: "UNAVAILABLE", reason: "MEMBER_NOT_FOUND" };
  const check = validateCapsule(member);
  if (!check.ok) return { status: "HOLD", reason: check.errors.join(",") };
  return { status: "OK", member };
}

export function memberPresentation(member) {
  return {
    name: member.canonical_name,
    symbol: member.presentation.symbol,
    color: member.presentation.color,
    border: member.presentation.panel_border,
    role: member.roles?.[0] || "public presentation",
    council: member.council || null,
    source_revision: member.source_revision || null,
    synthetic: Boolean(member.synthetic),
    voice: member.voice_excerpt || null
  };
}
