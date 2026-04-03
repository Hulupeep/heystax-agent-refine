import type { RefinePayload, RefineScores, RefineVerdict } from "./types.js";

const STRONG_VERBS = new Set([
  "draft",
  "send",
  "review",
  "deploy",
  "list",
  "test",
  "open",
  "merge",
  "schedule",
  "write",
  "add",
  "check",
  "create",
  "move",
  "push",
  "read",
  "run",
  "set",
  "wire",
  "ask",
  "decide",
  "audit",
  "clone",
  "post",
  "update",
  "confirm"
]);

const HIDDEN_DECISION_PATTERNS = [
  /\bfigure out\b/i,
  /\bsort out\b/i,
  /\bthink about\b/i,
  /\blook into\b/i,
  /\bdeal with\b/i,
  /\bhandle\b/i
];

const VAGUE_DONE_PATTERNS = [
  /\bstuff\b/i,
  /\bthings\b/i,
  /\bimprove\b/i,
  /\bwork on\b/i,
  /\bcontinue\b/i,
  /\bhelp with\b/i
];

const AMBIGUOUS_CONTEXT_PATTERNS = [
  /\bthe thing\b/i,
  /\bthat issue\b/i,
  /\bit\b/i,
  /\bthis\b/i
];

function firstWord(content: string): string {
  return content.trim().split(/\s+/)[0]?.toLowerCase() ?? "";
}

function hasSpecificAnchor(payload: RefinePayload, content: string): boolean {
  if (/@[a-z0-9_]+/i.test(content)) return true;
  if (/https?:\/\//i.test(content)) return true;
  if (payload.stax?.people?.some((person) => person.handle && content.includes(person.handle))) return true;
  const links = payload.stax?.metadata?.links;
  if (Array.isArray(links) && links.length > 0) return true;
  if (payload.stax?.name && content.toLowerCase().includes(payload.stax.name.toLowerCase())) return true;
  return false;
}

function isSingleSession(content: string): boolean {
  if (/\band\b/i.test(content) && content.split(/\band\b/i).length > 2) return false;
  if (content.length > 140) return false;
  if (/\bbuild the\b|\bship\b|\bmigrate\b|\bfix all\b/i.test(content)) return false;
  return true;
}

function chooseArtifact(payload: RefinePayload): string | null {
  const links = payload.stax?.metadata?.links;
  if (Array.isArray(links) && links.length > 0) {
    const first = links[0];
    if (typeof first === "string" && first.trim()) return first.trim();
    if (first && typeof first === "object" && "label" in first && typeof first.label === "string") {
      return first.label.trim();
    }
  }
  const goal = payload.stax?.goals?.find((entry) => entry.content?.trim());
  if (goal?.content) return goal.content.trim();
  return payload.stax?.name?.trim() ?? null;
}

function choosePerson(payload: RefinePayload): string | null {
  const person = payload.stax?.people?.find((entry) => entry.handle?.trim());
  return person?.handle?.trim() ?? null;
}

export function evaluateAction(payload: RefinePayload): RefineVerdict {
  const content = payload.action?.content?.trim() ?? "";
  const scores: RefineScores = {
    verb_led: STRONG_VERBS.has(firstWord(content)),
    single_session: isSingleSession(content),
    observable_done: !VAGUE_DONE_PATTERNS.some((pattern) => pattern.test(content)),
    context_sufficient: hasSpecificAnchor(payload, content) && !AMBIGUOUS_CONTEXT_PATTERNS.some((pattern) => pattern.test(content)),
    no_hidden_decisions: !HIDDEN_DECISION_PATTERNS.some((pattern) => pattern.test(content))
  };

  const failedChecks = (Object.entries(scores) as Array<[keyof RefineScores, boolean]>)
    .filter(([, passed]) => !passed)
    .map(([key]) => key);

  if (failedChecks.length === 0) {
    return {
      pass: true,
      scores,
      failedChecks,
      suggestion: null,
      reasoning: "Action passes all five next-action quality checks."
    };
  }

  const artifact = chooseArtifact(payload);
  const person = choosePerson(payload);
  let suggestion = `Review ${artifact ?? "the relevant artifact"}`;

  if (!scores.verb_led || !scores.observable_done) {
    suggestion = `Review ${artifact ?? "the relevant artifact"} and list 3 blockers`;
  }
  if (!scores.no_hidden_decisions) {
    suggestion = `Decide next step for ${artifact ?? "this work"} by comparing 2 options`;
  }
  if (!scores.single_session) {
    suggestion = `Create first concrete step for ${artifact ?? "this work"} and post it`;
  }
  if (!scores.context_sufficient && artifact) {
    suggestion = `Review ${artifact} and list 3 blockers`;
  }
  if (person) {
    suggestion = `${suggestion} for ${person}`;
  }
  suggestion = suggestion.replace(/\s+/g, " ").trim();

  const reasoningBits: string[] = [];
  if (!scores.verb_led) reasoningBits.push("it does not start with a strong doing verb");
  if (!scores.single_session) reasoningBits.push("it looks bigger than one sitting");
  if (!scores.observable_done) reasoningBits.push("the done state is vague");
  if (!scores.context_sufficient) reasoningBits.push("someone else on the stax could not pick it up cold");
  if (!scores.no_hidden_decisions) reasoningBits.push("it hides a decision instead of naming it");

  return {
    pass: false,
    scores,
    failedChecks,
    suggestion,
    reasoning: `Needs refinement because ${reasoningBits.join(", ")}.`
  };
}

export function buildRefineComment(payload: RefinePayload, verdict: RefineVerdict): string {
  if (verdict.pass) {
    return "Refine check: passes the five next-action quality tests.";
  }
  const failed = verdict.failedChecks.join(", ");
  return [
    "Refine check: this action needs input.",
    `Failed checks: ${failed}.`,
    verdict.suggestion ? `Suggested next action: "${verdict.suggestion}".` : null,
    verdict.reasoning
  ].filter(Boolean).join(" ");
}

