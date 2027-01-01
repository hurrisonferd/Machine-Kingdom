import { cognitiveTurn, selectSpeechAct as classifySpeechAct, evaluateSalience, commandText as getCommandText, pickExcerpt } from "./cognition.js";

export const COMMAND_TEXT = getCommandText();

export function selectSpeechAct(input, member = null) {
  return classifySpeechAct(input, member);
}

export function salienceScore(member, input) {
  return evaluateSalience(member, input).score;
}

export function pickApprovedExcerpt(member, input, recent = []) {
  return pickExcerpt(member, input, recent);
}

export function composeResponse({ member, act, text, state, facts = [] }) {
  const result = cognitiveTurn({
    input: text,
    member,
    members: state?.cast_members || [],
    facts,
    state,
    recent: state?.recentResponses?.[member.member_id] || [],
    preference: Number(state?.preferences?.[member.member_id] || 0)
  });
  return {
    speech_act: result.speech_act || act,
    expression: result.expression,
    text: result.text,
    source: result.source,
    citation: result.citation,
    excerpt_key: result.excerpt_key,
    cognitive: result
  };
}

export function commandText() {
  return COMMAND_TEXT;
}
