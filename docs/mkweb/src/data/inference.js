export const LOCAL_INFERENCE_INTERFACE = {
  schema_version: "mkweb.local-inference-interface.v1",
  status: "HOLD_AUTHORIZATION_AND_LICENSE_REVIEW",
  model_downloaded: false,
  model_executed: false,
  effect_authority: "NONE",
  purpose: "Allow a future optional local model to propose text without granting execution, storage, retrieval or identity authority.",
  inputs: {
    member_context: {
      allowed: ["member_id", "canonical_name", "approved_public_roles", "approved_public_dialogue_excerpts", "prosody_observation"],
      forbidden: ["private_continuity", "private_archive", "relationship_state", "raw_deposits", "credentials"]
    },
    retrieved_facts: {
      allowed_fields: ["fact_id", "subject", "predicate", "value", "citation", "content_class", "provenance", "current"],
      requirement: "Only records already retrieved by the local policy engine; the model receives no database handle."
    },
    structured_intent: {
      allowed_fields: ["speech_act", "candidates", "confidence", "segments", "entities", "uncertainty"],
      requirement: "The model may not reclassify an unsupported or abstention act into an executable act."
    },
    speech_act_constraints: {
      allowed_acts: ["greeting", "who", "help", "status", "memory", "artifact", "navigation", "agreement", "disagreement", "correction", "clarification", "question", "explanation", "suggestion", "uncertainty", "abstention", "encouragement", "unsupported", "name_call", "chat"],
      forbidden_effects: ["send", "book", "purchase", "deploy", "delete", "transfer", "install", "execute"]
    },
    prosody_parameters: {
      allowed_fields: ["sentence_length", "punctuation_density", "formality", "emphasis", "expression_intensity"],
      requirement: "Presentation only; style variation may not change factual propositions."
    },
    authorization_boundaries: {
      allowed: ["LOCAL_READ", "LOCAL_SUGGEST"],
      denied: ["LOCAL_WRITE", "EXTERNAL_NETWORK", "MEMBER_IDENTITY_WRITE", "PRIVATE_CONTINUITY_READ", "EFFECT_AUTHORITY"]
    }
  },
  output_contract: {
    schema_version: "mkweb.local-inference-suggestion.v1",
    required_fields: ["suggestion_text", "speech_act", "citations", "confidence", "effect_authority", "model_id", "license_id"],
    effect_authority_must_equal: "NONE",
    acceptance_rule: "A host may display a suggestion only after schema validation, citation check, speech-act compatibility check and explicit user-visible provenance.",
    rejection_rule: "Any suggestion claiming execution, private memory, or an uncited fact is rejected."
  },
  device_notes: {
    samsung_galaxy_s23_ultra: {
      constraints: ["12 GB RAM class", "Android 13+", "browser WebGPU availability varies", "thermal and battery limits"],
      recommended_first_experiment: "A small quantized GGUF model through a native adapter, never downloaded by this candidate.",
      browser_only_option: "WebGPU/WebLLM remains a research option with high memory and thermal risk.",
      status: "HOLD"
    }
  }
};

export const LOCAL_INFERENCE_APPROACHES = [
  { id: "llama_cpp_gguf_q4", runtime: "native Android adapter", memory: "moderate", license_review: "required per model", status: "HOLD" },
  { id: "onnx_runtime_mobile", runtime: "native Android adapter", memory: "moderate", license_review: "required per model", status: "HOLD" },
  { id: "mediapipe_llm", runtime: "native Android adapter", memory: "moderate", license_review: "required per model", status: "HOLD" },
  { id: "webgpu_webllm", runtime: "browser", memory: "high and variable", license_review: "required per model", status: "HOLD" },
  { id: "remote_provider", runtime: "external", memory: "n/a", license_review: "not authorized", status: "REJECTED_ZERO_SPENDING" }
];
