import { describe, expect, it } from "vitest";
import { buildRefineComment, evaluateAction } from "./refine.js";
import type { RefinePayload } from "./types.js";

function payload(content: string): RefinePayload {
  return {
    event_id: "evt_1",
    event_type: "tabstax.next_action.mentioned_agent",
    stax: {
      id: "stax_1",
      name: "HeyStax Launch",
      goals: [{ content: "Ship onboarding by April 15" }],
      metadata: {
        links: [{ label: "Figma onboarding flow", url: "https://figma.example/onboarding" }]
      },
      people: [{ id: "p1", role: "owner", name: "Julia", handle: "@julia" }]
    },
    action: {
      id: "act_1",
      content
    }
  };
}

describe("@refine heuristics", () => {
  it("passes a concrete next action", () => {
    const verdict = evaluateAction(payload("Review Figma onboarding flow and list blockers for @julia"));
    expect(verdict.pass).toBe(true);
    expect(verdict.failedChecks).toEqual([]);
  });

  it("flags hidden decisions and weak verbs", () => {
    const verdict = evaluateAction(payload("figure out onboarding"));
    expect(verdict.pass).toBe(false);
    expect(verdict.failedChecks).toContain("verb_led");
    expect(verdict.failedChecks).toContain("no_hidden_decisions");
    expect(verdict.suggestion).toContain("Decide");
  });

  it("builds a readable comment", () => {
    const verdict = evaluateAction(payload("work on the thing"));
    const comment = buildRefineComment(payload("work on the thing"), verdict);
    expect(comment).toContain("Refine check");
    expect(comment).toContain("Suggested next action");
  });
});
