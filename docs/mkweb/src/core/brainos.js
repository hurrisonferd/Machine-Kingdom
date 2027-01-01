export const BRAINOS_CONTRACTS = {
  conversation_fabric: {
    path: "RavenOS/HOT-WARM-COLD-CONVERSATION-FABRIC.v1.md",
    status: "PUBLIC_SOURCE_PRESENT",
    use: "HOT/WARM/COLD routing law and claim ceiling"
  },
  member_presentation_weld: {
    path: "canon/Living_Codex/SystemsOS/Core/Critical/BrainOS/Protocols/BRAINOS-MEMBER-PRESENTATION-WELD.v1.json",
    status: "HOLD_OWNER_NATIVE_ROUTE_SOURCE_MISSING",
    use: "referenced by ChatOS; absent from the public checkout"
  },
  owner_native_runtime: {
    path: null,
    status: "HOLD_OWNER_NATIVE_RUNTIME_SOURCE_MISSING",
    use: "no replacement BrainOS is invented"
  }
};

const STAGES = [
  "intent_resolution", "working_memory", "retrieval", "relationship_query",
  "dialogue_composition", "member_selection", "expression", "feedback"
];

export function coordinateBrainos({
  intent = null,
  workingMemory = null,
  retrieval = null,
  reference = null,
  graph = null,
  members = [],
  member = null
} = {}) {
  const ambiguous = Boolean(reference?.status === "AMBIGUOUS" || intent?.ambiguous);
  const multi = Boolean(intent?.multi_intent);
  const graphMaterial = Boolean(graph && (graph.matches?.length || graph.missing_links?.length));
  const noSource = Boolean(intent?.act === "abstention" || intent?.act === "unsupported");
  const invoked = ambiguous || multi || graphMaterial || Boolean(reference?.status === "RESOLVED");
  const reasons = [];
  if (ambiguous) reasons.push("AMBIGUOUS_ROUTING");
  if (multi) reasons.push("MULTIPLE_MATERIAL_INTENTS");
  if (graphMaterial) reasons.push("RELATIONSHIP_QUERY_MATERIAL");
  if (reference?.status === "RESOLVED") reasons.push("DISCOURSE_REFERENCE_RESOLUTION");
  if (noSource) reasons.push("SOURCE_OR_AUTHORITY_BOUNDARY");
  return {
    schema_version: "mkweb.brainos-coordination.v1",
    mode: invoked ? "BOUNDED_COORDINATION" : "HOT_LOCAL_ONLY",
    invoked,
    reasons,
    stages: STAGES.map((stage) => ({
      stage,
      status: stage === "relationship_query" && !graphMaterial ? "SKIPPED_NO_RELATIONSHIP_QUERY" : "LOCAL_BOUNDED",
      independent_execution_claimed: false
    })),
    shared_context: {
      member: member?.member_id || null,
      cast_count: members.length,
      speech_act: intent?.act || null,
      working_topic: workingMemory?.current_topic || null,
      retrieval_hits: retrieval?.hits?.length || 0,
      reference_status: reference?.status || "NONE"
    },
    owner_native_contract: BRAINOS_CONTRACTS.owner_native_runtime.status,
    public_contract: BRAINOS_CONTRACTS.conversation_fabric,
    replacement_invented: false,
    effect_authority: "NONE",
    claim_ceiling: "LOCAL_COORDINATION_ONLY; NO INDEPENDENT MEMBER EXECUTION, PRIVATE CONTINUITY OR HOST BRAINOS ADOPTION"
  };
}
