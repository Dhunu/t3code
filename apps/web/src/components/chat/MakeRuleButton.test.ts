import { describe, expect, it } from "vite-plus/test";

import { draftRuleFromMessage } from "./MakeRuleButton";

describe("draftRuleFromMessage", () => {
  it("uses the first non-empty line", () => {
    expect(draftRuleFromMessage("\n  Never use npm here.\nThanks")).toBe("Never use npm here.");
  });

  it("shortens long lines", () => {
    const draft = draftRuleFromMessage("x".repeat(300));
    expect(draft.length).toBe(238);
    expect(draft.endsWith("…")).toBe(true);
  });
});
