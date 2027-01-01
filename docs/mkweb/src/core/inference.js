import { LOCAL_INFERENCE_INTERFACE } from "../data/inference.js";

const ALLOWED_ACTS = new Set(LOCAL_INFERENCE_INTERFACE.inputs.speech_act_constraints.allowed_acts);

export function buildInferenceEnvelope({ member = null, intent = null, retrieval = null, workingMemory = null, prosody = null } = {}) {
  return {
    schema_version: "mkweb.local-inference-envelope.v1",
    model_downloaded: false,
    effect_authority: "NONE",
    authorization: ["LOCAL_READ", "LOCAL_SUGGEST"],
    member_context: member ? {
      member_id: member.member_id,
      canonical_name: member.canonical_name,
      approved_public_roles: [...(member.roles || [])],
      approved_public_dialogue_excerpts: (member.approved_dialogue || []).slice(0, 8).map((line) => ({ text: line.text, item_sha256: line.item_sha256 || null })),
      prosody_observation: prosody ? {
        sentence_length: prosody.sentence_length,
        punctuation_density: prosody.punctuation_density,
        formality: prosody.formality,
        emphasis: prosody.emphasis,
        expression_intensity: prosody.expression_intensity
      } : null
    } : null,
    retrieved_facts: (retrieval?.hits || []).map((hit) => ({
      fact_id: hit.fact_id,
      subject: hit.subject,
      predicate: hit.predicate,
      value: hit.value,
      citation: hit.citation,
      content_class: hit.content_class,
      provenance: hit.provenance,
      current: hit.current
    })),
    structured_intent: intent ? {
      speech_act: intent.act || intent.speech_act,
      candidates: (intent.candidates || []).slice(0, 5),
      confidence: intent.confidence,
      segments: intent.segments || [],
      entities: intent.entities || null,
      uncertainty: intent.uncertainty || null
    } : null,
    speech_act_constraints: {
      allowed_acts: [...ALLOWED_ACTS],
      forbidden_effects: [...LOCAL_INFERENCE_INTERFACE.inputs.speech_act_constraints.forbidden_effects]
    },
    working_memory: workingMemory ? {
      current_topic: workingMemory.current_topic,
      previous_topic: workingMemory.previous_topic,
      active_entities: (workingMemory.active_entities || []).slice(0, 8),
      recent_questions: (workingMemory.recent_questions || []).slice(-4),
      pending_operations: [...(workingMemory.pending_operations || [])]
    } : null,
    forbidden_fields_excluded: ["private_continuity", "private_archive", "relationship_state", "raw_deposits", "credentials"],
    claim_ceiling: "SUGGESTION_ONLY; NO EXECUTION OR IDENTITY AUTHORITY"
  };
}

export function validateSuggestion(suggestion, { envelope = null } = {}) {
  const errors = [];
  if (!suggestion || suggestion.schema_version !== "mkweb.local-inference-suggestion.v1") errors.push("SUGGESTION_SCHEMA");
  if (suggestion?.effect_authority !== "NONE") errors.push("EFFECT_AUTHORITY_NOT_NONE");
  if (!ALLOWED_ACTS.has(suggestion?.speech_act)) errors.push("SPEECH_ACT_NOT_ALLOWED");
  if (!Array.isArray(suggestion?.citations)) errors.push("CITATIONS_REQUIRED");
  const allowedCitations = new Set((envelope?.retrieved_facts || []).map((fact) => fact.citation).filter(Boolean));
  if (Array.isArray(suggestion?.citations) && suggestion.citations.some((citation) => !allowedCitations.has(citation))) errors.push("UNCITED_OR_FOREIGN_CITATION");
  if (!suggestion?.model_id || !suggestion?.license_id) errors.push("MODEL_AND_LICENSE_REQUIRED");
  return {
    schema_version: "mkweb.local-inference-validation.v1",
    accepted: errors.length === 0,
    errors,
    display_only: true,
    effect_authority: "NONE",
    note: "Acceptance is a display decision, not an execution or identity decision."
  };
}
