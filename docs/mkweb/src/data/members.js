import { CANONICAL_MEMBERS } from "./canonical.js";

export { CANONICAL_MEMBERS };

// Frozen synthetic capsules remain available only for negative validation tests.
// Production navigation uses the pinned public MemberOS projection.
export const SYNTHETIC_MEMBERS = [
  {
    schema_version: "mkweb.member-capsule.v1",
    member_id: "KYU",
    canonical_name: "KYU",
    aliases: ["Kyu"],
    source_revision: "SYNTHETIC_PUBLIC_FIXTURE@local",
    approval_reference: "SYNTHETIC_PUBLIC_FIXTURE",
    classification: "PUBLIC",
    synthetic: true,
    private_continuity: "OFF",
    presentation: {
      symbol: "✦",
      color_family: "amber",
      color: "#d7a94b",
      panel_border: "#8f6c2e"
    },
    roles: ["synthetic presentation fixture"],
    voice_excerpt: "Synthetic fixture cadence: bright, clipped, attentive.",
    expression_mappings: { greeting: "greeting", thinking: "thinking", idle: "idle" },
    boundaries: ["Synthetic fixture only; not canonical characterization."]
  },
  {
    schema_version: "mkweb.member-capsule.v1",
    member_id: "LILITH",
    canonical_name: "LILITH",
    aliases: ["Lili"],
    source_revision: "SYNTHETIC_PUBLIC_FIXTURE@local",
    approval_reference: "SYNTHETIC_PUBLIC_FIXTURE",
    classification: "PUBLIC",
    synthetic: true,
    private_continuity: "OFF",
    presentation: {
      symbol: "☾",
      color_family: "violet",
      color: "#b79ae0",
      panel_border: "#6f568f"
    },
    roles: ["synthetic presentation fixture"],
    voice_excerpt: "Synthetic fixture cadence: measured, low, deliberate.",
    expression_mappings: { greeting: "greeting", thinking: "thinking", idle: "idle" },
    boundaries: ["Synthetic fixture only; not canonical characterization."]
  },
  {
    schema_version: "mkweb.member-capsule.v1",
    member_id: "YORK",
    canonical_name: "YORK",
    aliases: ["Yori"],
    source_revision: "SYNTHETIC_PUBLIC_FIXTURE@local",
    approval_reference: "SYNTHETIC_PUBLIC_FIXTURE",
    classification: "PUBLIC",
    synthetic: true,
    private_continuity: "OFF",
    presentation: {
      symbol: "⌁",
      color_family: "blue",
      color: "#8eb8d9",
      panel_border: "#4f7894"
    },
    roles: ["synthetic presentation fixture"],
    voice_excerpt: "Synthetic fixture cadence: dry, precise, lightly amused.",
    expression_mappings: { greeting: "greeting", thinking: "thinking", idle: "idle" },
    boundaries: ["Synthetic fixture only; not canonical characterization."]
  }
];

export const MEMBERS = CANONICAL_MEMBERS;

export function findMember(idOrAlias) {
  const needle = String(idOrAlias || "").toLowerCase();
  return MEMBERS.find((member) =>
    member.member_id.toLowerCase() === needle ||
    member.canonical_name.toLowerCase() === needle ||
    member.aliases.some((alias) => alias.toLowerCase() === needle)
  ) || null;
}

export function findSyntheticMember(idOrAlias) {
  const needle = String(idOrAlias || "").toLowerCase();
  return SYNTHETIC_MEMBERS.find((member) =>
    member.member_id.toLowerCase() === needle ||
    member.canonical_name.toLowerCase() === needle ||
    member.aliases.some((alias) => alias.toLowerCase() === needle)
  ) || null;
}
