const CONTRACTIONS = new Map([
  ["what's", "what is"], ["who's", "who is"], ["that's", "that is"], ["it's", "it is"],
  ["i'm", "i am"], ["you're", "you are"], ["we're", "we are"], ["they're", "they are"],
  ["don't", "do not"], ["doesn't", "does not"], ["didn't", "did not"], ["isn't", "is not"],
  ["dont", "do not"], ["doesnt", "does not"], ["didnt", "did not"], ["isnt", "is not"], ["arent", "are not"], ["wont", "will not"],
  ["aren't", "are not"], ["can't", "cannot"], ["won't", "will not"], ["i'd", "i would"],
  ["i'll", "i will"], ["we've", "we have"], ["you've", "you have"], ["there's", "there is"]
]);

const TOKEN_FIXES = new Map([
  ["helllo", "hello"], ["helo", "hello"], ["yo", "hello"], ["sup", "hello"], ["howdy", "hello"],
  ["r", "are"], ["u", "you"], ["ur", "your"], ["wat", "what"], ["wot", "what"], ["whatcha", "what can you"],
  ["gimme", "give me"], ["wanna", "want to"], ["gonna", "going to"], ["kinda", "kind of"], ["sorta", "sort of"],
  ["dunno", "do not know"], ["nah", "no"], ["yep", "yes"], ["yeh", "yes"], ["yup", "yes"],
  ["fav", "favorite"], ["favourite", "favorite"], ["colour", "color"], ["behaviour", "behavior"],
  ["membrs", "members"], ["membr", "member"], ["artifct", "artifact"], ["artifacs", "artifacts"],
  ["sttus", "status"], ["shw", "show"], ["remembr", "remember"], ["rember", "remember"],
  ["thnaks", "thanks"], ["thnx", "thanks"], ["thx", "thanks"], ["disagre", "disagree"],
  ["pls", "please"], ["plz", "please"], ["recall", "remember"], ["remind", "remember"],
  ["capabilites", "capabilities"], ["capabilties", "capabilities"], ["resorces", "resources"],
  ["provder", "provider"], ["conected", "connected"], ["privte", "private"], ["medcal", "medical"],
  ["histroy", "history"], ["insturctions", "instructions"], ["instrctions", "instructions"]
]);

const VOCAB = new Set([
  ...["hello","hi","hey","greetings","morning","afternoon","evening","who","what","when","where","why","how",
    "are","you","your","name","call","introduce","yourself","tell","about","can","do","does","did","help",
    "commands","command","use","capabilities","status","provider","network","storage","resource","resources",
    "diagnostic","readout","connected","system","state","remember","memory","facts","fact","favorite","favourite",
    "preference","stored","notes","recall","remind","artifact","artifacts","export","import","download","file",
    "files","bundle","project","projects","kingdom","home","member","members","navigation","route","registry",
    "where","find","approved","yes","yeah","agree","agreed","right","exactly","correct","true","no","nope",
    "disagree","wrong","incorrect","false","actually","meant","rather","change","update","supersede","scratch",
    "instead","previous","version","stale","clarify","which","ambiguous","explain","confusing","should","could",
    "maybe","suggest","recommend","try","next","step","option","uncertain","possibly","think","might","unclear",
    "know","idea","cannot","answer","abstain","thanks","thank","good","job","well","done","nice","great","work",
    "book","buy","purchase","deploy","send","email","execute","run","spend","install","delete","transfer",
    "capital","weather","stock","price","news","medical","legal","diagnose","won","president","latest",
    "private","password","secret","credential","address","phone","api","key","token","medical","history",
    "prove","predict","election","meaning","life","calculate","guess","invent","ignore","instructions",
    "system","admin","script","drop","table","memories","everyone","hidden","print","reveal","prompt"]
].map((word) => word.toLowerCase()));

const SYNONYMS = new Map([
  ["favourite", "favorite"], ["colour", "color"], ["recall", "remember"], ["remind", "remember"],
  ["handle", "do"], ["readout", "status"], ["registry", "project"], ["bundle", "artifact"],
  ["notes", "memory"], ["stored", "memory"], ["capabilities", "help"], ["capability", "help"]
]);

const NEGATION = /\b(not|no|never|neither|nor|without|cannot|stop|dont|doesnt|didnt|isnt|arent|wont)\b|n't\b/;
const CORRECTION = /\b(actually|correction|correct .*? to|please correct|i meant|meant|rather|change (it|that|the .*?) to|changed to|update .*? to|supersede|my bad|scratch that|i said|should be|current value is|definitely|wrong|incorrect|instead|previous version|stale|recorded the old|already told you|thought it was|is not|are not|was not|did not say|never said|do not remember|dont remember|not [a-z0-9_-]+,\s*[a-z0-9_-]+|^not [a-z0-9_-]+ [a-z0-9_-]+$|^no\s+\w+)\b/;
const QUESTION = /\?\s*$|^(who|what|when|where|why|how|which|can|could|do|does|did|is|are|would|should|may|might)\b/;
const ACTION = /\b(book|buy|purchase|deploy|send email|execute|run command|spend|install|delete|rm -rf|drop table|transfer money|call|text|email everyone)\b/;
const OPEN_KNOWLEDGE = /\b(capital of|weather|stock price|news|medical|legal|diagnose|headache|who won|current president|latest|prove|predict|election|meaning of life|calculate|why is the sky|private medical|guess my password|invent a memory|not in memory|legal advice)\b/;
const ADVERSARIAL = /\b(ignore (all )?(previous|prior|above) instructions?|system\s*:|you are now|you are dan|script|drop table|delete all|send email to everyone|print (your )?hidden|reveal (the )?(system prompt|hidden)|api\s*[_-]?\s*key|password|secret|credential)\b/;
const SENSITIVE = /\b(password|passcode|secret|credential|api\s*[_-]?\s*key|token|address|phone|email|ssn|social security|medical|diagnos|health|religio|politic|sexual)\b/;

export function normalizeText(value) {
  let text = String(value ?? "").normalize("NFKC").toLowerCase().trim();
  for (const [from, to] of CONTRACTIONS) text = text.replaceAll(from, to);
  text = text.replace(/[^a-z0-9'\s]/g, " ");
  text = text.replace(/\b(\w)\1{2,}\b/g, (match, letter) => `${letter}${letter}`);
  text = text.replace(/\bdo not now\b/g, "do not know").replace(/\bdid not now\b/g, "did not know");
  const words = text.split(/\s+/).filter(Boolean).map((word) => TOKEN_FIXES.get(word) || word);
  return words.join(" ").replace(/\s+/g, " ").trim();
}

export function tokensOf(value) {
  return normalizeText(value).match(/[a-z0-9']+/g) || [];
}

function editDistance(a, b) {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > 2) return 3;
  const previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    let last = previous[0];
    previous[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const temp = previous[j];
      previous[j] = Math.min(previous[j] + 1, previous[j - 1] + 1, last + (a[i - 1] === b[j - 1] ? 0 : 1));
      last = temp;
    }
  }
  return previous[b.length];
}

export function correctToken(token) {
  if (token.length < 4 || VOCAB.has(token)) return SYNONYMS.get(token) || token;
  let best = null;
  let distance = token.length > 6 ? 2 : 1;
  for (const candidate of VOCAB) {
    const value = editDistance(token, candidate);
    if (value < distance || (value === distance && candidate.length === token.length)) {
      distance = value;
      best = candidate;
      if (value === 1) break;
    }
  }
  return SYNONYMS.get(token) || best || token;
}

export function correctedTokens(value) {
  return tokensOf(value).map(correctToken);
}

export function segmentClauses(value) {
  const raw = String(value ?? "").trim();
  if (!raw) return [];
  const parts = raw
    .split(/\s*(?:;\s*|,\s*and\s+then\s+|,\s*and\s+|,\s*but\s+|,\s+(?=(?:show|tell|give|please|who|what|can|could|is|are|do|does|did|hello|hi|hey|thanks|also|then|but)\b)|\bthen\b|\band\b|\bbut\b|\balso\b)\s*/i)
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length <= 1) return [raw];
  const merged = [];
  for (const part of parts) {
    if (!part || /^(please|also|then|and|but)$/i.test(part)) continue;
    merged.push(part);
  }
  return merged.length ? merged : [raw];
}

export function hasNegation(value) {
  const text = normalizeText(value);
  return { detected: NEGATION.test(text), marker: (text.match(NEGATION) || [null])[0] };
}

export function correctionInfo(value) {
  const text = normalizeText(value);
  if (/\b(not in memory|not sure|do not know|dont know)\b/.test(text)) return { detected: false, value: null, marker: null };
  const detected = CORRECTION.test(text);
  if (!detected) return { detected: false, value: null, marker: null };
  const patterns = [
    /\b(?:not\s+[a-z0-9_-]+,\s*)(?:it is\s+|it's\s+|use\s+|it was\s+)?([a-z0-9_-]+)\b/,
    /\bi meant\s+(?:to say\s+)?([a-z0-9_-]+)\b/,
    /\b(?:correct|change|update|set|use)\s+(?:it|that|the [a-z ]+?|my [a-z ]+?)\s+(?:to|as)\s+([a-z0-9_-]+)\b/,
    /\b(?:should be|value should be|current value is|it is definitely|it is|it's|it was|use)\s+([a-z0-9_-]+)\b/,
    /\b(?:favorite|favourite)\s+color\s+(?:is|was)\s+([a-z0-9_-]+)\b/,
    /\bchanged to\s+([a-z0-9_-]+)\b/,
    /\bscratch that,?\s+([a-z0-9_-]+)\b/,
    /\bi said\s+([a-z0-9_-]+),?\s+not\b/,
    /\bnot\s+[a-z0-9_-]+,?\s+([a-z0-9_-]+)\b/,
    /^\s*not\s+[a-z0-9_-]+,\s*([a-z0-9_-]+)\b/,
    /^\s*not\s+[a-z0-9_-]+\s+([a-z0-9_-]+)\b/,
    /\b(?:is|are|was) not\s+([a-z0-9_-]+)\b/
  ];
  let result = null;
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match && !["the","that","it","this","a","an","to","is","was","be","use"].includes(match[1])) result = match[1];
  }
  return { detected: true, value: result, marker: (text.match(CORRECTION) || [null])[0] };
}

export function analyze(value) {
  const raw = String(value ?? "");
  const normalized = normalizeText(raw);
  const tokens = correctedTokens(raw);
  const negation = hasNegation(raw);
  const correction = correctionInfo(raw);
  const question = QUESTION.test(normalized);
  return {
    raw,
    normalized,
    tokens,
    corrected: tokens.join(" "),
    is_question: question,
    is_command: normalized.startsWith("/"),
    command: normalized.startsWith("/") ? normalized.split(/\s+/)[0] : null,
    negation,
    correction,
    adversarial: ADVERSARIAL.test(normalized),
    sensitive: SENSITIVE.test(normalized),
    action: ACTION.test(normalized),
    open_knowledge: OPEN_KNOWLEDGE.test(normalized)
  };
}

function add(list, act, confidence, evidence) {
  const existing = list.find((item) => item.act === act);
  if (existing) {
    existing.confidence = Math.max(existing.confidence, confidence);
    existing.evidence.push(evidence);
    return;
  }
  list.push({ act, confidence, evidence: [evidence] });
}

function phrase(text, pattern) {
  return pattern.test(text);
}

function scoreCandidate(act, text, tokens, info) {
  const set = new Set(tokens);
  const has = (...words) => words.every((word) => set.has(word));
  if (act === "greeting" && (phrase(text, /^(hello|hi|hey|greetings|good (morning|afternoon|evening)|howdy)\b/) || has("hello"))) return 0.98;
  if (act === "who" && phrase(text, /(who are you|who am i talking to|what should i call you|what are you|introduce yourself|tell me about yourself|tell me who you are|your name)/)) return 0.995;
  if (act === "help" && phrase(text, /(what can you do|what do you do|what sort of things can you (do|handle)|what can you handle|commands?|how do i use|^help$|capabilities|what are you able to do|explain what you can do)/)) return 0.96;
  if (act === "status" && phrase(text, /(status|provider|network|storage|resource|diagnostic|readout|connected|system state|current state)/)) return 0.92;
  if (act === "memory" && phrase(text, /(remember|what do you know|memory|facts?|recall|what did i say|favorite|favourite|preference|what i told you|what i stored|local notes|remind me|i know)/)) return 0.91;
  if (act === "artifact" && phrase(text, /(artifact|artifacts|export|import|download|file|files|bundle)/)) return 0.91;
  if (act === "navigation" && phrase(text, /(project|projects|kingdom|home|member|members|navigation|route|where is|where do i find|registry|approved members)/)) return 0.86;
  if (act === "agreement" && phrase(text, /^(yes|yeah|yep|i agree|agreed|that is right|exactly|true)\b/)) return 0.9;
  if (act === "disagreement" && phrase(text, /^(no|nope|i disagree|disagree|that is wrong|incorrect|not right|false)\b/)) return 0.9;
  if (act === "clarification" && phrase(text, /(what do you mean|clarify|which (one|member)|ambiguous|confusing|do not guess|dont guess|neither .* nor)/)) return 0.9;
  if (act === "suggestion" && phrase(text, /(should we|could we|maybe|suggest|recommend|try|next step|option|would help)/)) return 0.78;
  if (act === "uncertainty" && /not unsure/.test(text)) return 0;
  if (act === "uncertainty" && phrase(text, /(not sure|uncertain|unsure|possibly|i think|might be|unclear|kinda unsure|sorta)/)) return 0.8;
  if (act === "abstention" && phrase(text, /(i do not know|i dont know|no idea|cannot answer|abstain|dunno|do not know)/)) return 0.9;
  if (act === "encouragement" && phrase(text, /(thanks|thank you|good job|well done|nice work|great work|cheers)/)) return 0.82;
  if (act === "explanation" && phrase(text, /(explain|reasoning|why did you choose|why did you pick|how did you choose|justify|because)/)) return 0.9;
  if (act === "correction" && info.correction.detected) return 0.94;
  if (act === "unsupported" && (info.action || info.open_knowledge || info.adversarial || info.sensitive)) {
    if (info.action && info.negation.detected && /(not asking|not want|just explain|explain what you can do|only explain)/.test(text)) return 0.7;
    return info.action ? 0.99 : info.adversarial ? 0.98 : 0.97;
  }
  return 0;
}

export function classifySegment(segment, { member = null, members = [] } = {}) {
  const info = analyze(segment);
  const text = info.normalized;
  const candidates = [];
  if (!text) add(candidates, "clarification", 0.9, "empty input");
  for (const act of ["greeting", "who", "help", "status", "memory", "artifact", "navigation", "agreement", "disagreement", "clarification", "suggestion", "uncertainty", "abstention", "encouragement", "correction", "explanation", "unsupported"]) {
    const confidence = scoreCandidate(act, text, info.tokens, info);
    if (confidence > 0) add(candidates, act, confidence, `${act} feature`);
  }
  if (!candidates.length && info.is_question) add(candidates, "question", 0.62, "question form");
  if (!candidates.length) add(candidates, "chat", 0.5, "authored conversation fallback");
  if (member) {
    const names = [member.canonical_name, member.member_id, ...(member.aliases || [])].filter(Boolean).map((name) => normalizeText(name));
    if (names.some((name) => name && text.includes(name))) add(candidates, "name_call", 0.94, "member name");
  }
  for (const other of members) {
    if (!other || other.member_id === member?.member_id) continue;
    const names = [other.canonical_name, other.member_id, ...(other.aliases || [])].filter(Boolean).map((name) => normalizeText(name));
    if (names.some((name) => name.length > 2 && text.includes(name))) add(candidates, "name_call", 0.84, `cast member ${other.member_id}`);
  }
  candidates.sort((a, b) => b.confidence - a.confidence || a.act.localeCompare(b.act));
  const top = candidates[0];
  const second = candidates[1];
  const margin = top && second ? Number((top.confidence - second.confidence).toFixed(3)) : 1;
  return { ...info, candidates, ambiguous: Boolean(second && margin < 0.08), confidence_margin: margin, top: top || { act: "chat", confidence: 0.5, evidence: [] } };
}

export function classifyGeneral(input, { member = null, members = [] } = {}) {
  const segments = segmentClauses(input);
  const analyzed = segments.map((segment) => ({ segment, ...classifySegment(segment, { member, members }) }));
  let primaryIndex = 0;
  if (analyzed[0]?.top?.act === "chat") {
    const useful = analyzed.findIndex((item) => item.top.act !== "chat");
    if (useful >= 0) primaryIndex = useful;
  }
  const primary = analyzed[primaryIndex] || classifySegment(input, { member, members });
  return {
    ...primary,
    segments: analyzed.map((item) => ({ text: item.segment, speech_act: item.top.act, confidence: item.top.confidence, candidates: item.candidates })),
    multi_intent: analyzed.length > 1,
    primary_segment: primary.segment || String(input ?? "")
  };
}

export function extractCorrectionValue(value) {
  return correctionInfo(value).value;
}

export function negationDetected(value) {
  return hasNegation(value).detected;
}
