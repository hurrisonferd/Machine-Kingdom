export const COUNCIL_BUDGET = 3;
export const SILENCE_THRESHOLD = 1.5;

function reasonFor(member, item, intent, input) {
  if (intent.act === "greeting") return "cast_greeting";
  if (item.reasons.includes("named")) return "named_member";
  if (item.reasons.some((reason) => reason.startsWith("role:"))) return "role_relevance";
  if (item.reasons.some((reason) => reason.startsWith("council:"))) return "council_relevance";
  if (intent.act === "disagreement") return "disagreement_eligible";
  return "primary_member";
}

export function coordinate({ members = [], input = "", intent = null, salience = [], budget = COUNCIL_BUDGET } = {}) {
  const primary = members[0] || null;
  const ordered = members
    .map((member) => {
      const item = salience.find((entry) => entry.member_id === member.member_id) || { member_id: member.member_id, score: 0, reasons: [] };
      return { member, item };
    })
    .sort((a, b) => b.item.score - a.item.score || members.indexOf(a.member) - members.indexOf(b.member));
  const act = intent?.act || "chat";
  let selected;
  if (act === "greeting" || act === "acknowledgment" || act === "disagreement") {
    selected = ordered.slice(0, Math.max(1, Math.min(budget, members.length)));
  } else if (ordered.some((entry) => entry.item.reasons.includes("named"))) {
    selected = ordered.filter((entry) => entry.item.reasons.includes("named")).slice(0, budget);
  } else if (ordered[0]?.item.score > 0) {
    selected = ordered.filter((entry) => entry.item.score >= Math.max(SILENCE_THRESHOLD, ordered[0].item.score * 0.5)).slice(0, budget);
  } else {
    selected = primary ? [ordered.find((entry) => entry.member.member_id === primary.member_id)] : [];
  }
  if (!selected.length && primary) selected = [{ member: primary, item: { member_id: primary.member_id, score: 0, reasons: [] } }];
  const selectedIds = new Set(selected.map((entry) => entry.member.member_id));
  const contributions = selected.map((entry) => {
    const role = entry.member.council?.role || (entry.member.roles || [])[0] || "public presentation";
    return {
      member_id: entry.member.member_id,
      role,
      contribution_kind: "AUTHORED_PERSPECTIVE",
      claim: `Bounded ${role} perspective from approved public projection`,
      support: entry.item.score > 0 ? "LOCAL_ROLE_OR_NAME_EVIDENCE" : "PRIMARY_ONLY",
      execution_receipt: false,
      independent_execution_claimed: false
    };
  });
  const duplicateSuppression = contributions.filter((item, index) => contributions.findIndex((other) => other.role === item.role && other.contribution_kind === item.contribution_kind) === index);
  return {
    schema_version: "mkweb.council-coordination.v2",
    mode: "BOUNDED_COUNCIL_DRIVE",
    budget,
    turn_limit: budget,
    considered: members.map((member) => member.member_id),
    participants: selected.map((entry) => ({
      member_id: entry.member.member_id,
      score: entry.item.score,
      reason: reasonFor(entry.member, entry.item, intent || { act }, input),
      evidence_status: entry.item.score > 0 ? "LOCAL_ROLE_OR_NAME_EVIDENCE" : "PRIMARY_ONLY"
    })),
    contributions: duplicateSuppression,
    duplicate_contributions_suppressed: contributions.length - duplicateSuppression.length,
    shared_context: {
      input_hash: String(input || "").slice(0, 120),
      speech_act: act,
      selected_count: selected.length,
      silent_count: members.length - selected.length,
      mandatory_roll_call: false,
      independent_execution_claimed: false
    },
    silent: members.filter((member) => !selectedIds.has(member.member_id)).map((member) => member.member_id),
    voluntary_silence: members.filter((member) => !selectedIds.has(member.member_id)).map((member) => ({
      member_id: member.member_id,
      reason: "NO_MATERIAL_ROLE_OR_NAME_EVIDENCE"
    })),
    shared_task: {
      input_hash: String(input || "").slice(0, 120),
      speech_act: act,
      mandatory_roll_call: false,
      independent_execution_claimed: false
    },
    structured_disagreement: act === "disagreement" && selected.length > 1 ? {
      enabled: true,
      positions: selected.map((entry) => ({ member_id: entry.member.member_id, position: "BOUNDED_LOCAL_EVIDENCE_ONLY" }))
    } : { enabled: false, reason: "act_does_not_require_structured_disagreement" }
  };
}
