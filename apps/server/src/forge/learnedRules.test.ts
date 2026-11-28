import { describe, expect, it } from "@effect/vitest";

import { appendLearnedRule } from "./learnedRules.ts";

describe("appendLearnedRule", () => {
  it("adds the section to a file without one", () => {
    expect(appendLearnedRule("# Repo\n\nIntro.\n", "Use pnpm")).toBe(
      "# Repo\n\nIntro.\n\n## Learned rules\n- Use pnpm\n",
    );
    expect(appendLearnedRule("", "Use pnpm")).toBe("## Learned rules\n- Use pnpm\n");
  });

  it("appends to the end of an existing section, before the next heading", () => {
    const content = "## Learned rules\n- One\n\n## Other\ntext\n";
    expect(appendLearnedRule(content, "Two\nlines")).toBe(
      "## Learned rules\n- One\n- Two lines\n\n## Other\ntext\n",
    );
  });

  it("keeps a nested ### heading inside the section", () => {
    const content = "## Learned rules\n- One\n### Twik\n- Two\n";
    expect(appendLearnedRule(content, "Three")).toBe(
      "## Learned rules\n- One\n### Twik\n- Two\n- Three\n",
    );
  });
});
