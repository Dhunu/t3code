import { describe, expect, it } from "@effect/vitest";

import { formatRecipe, parseRecipe } from "./recipes.ts";

describe("forge recipes", () => {
  it("round-trips a description and prompt through the file format", () => {
    const text = formatRecipe({
      description: "Apply to remote jobs",
      prompt: "Find remote roles…\n",
    });
    expect(text).toBe("---\ndescription: Apply to remote jobs\n---\nFind remote roles…\n");
    expect(parseRecipe("jobs", "/r/jobs.md", text)).toEqual({
      name: "jobs",
      description: "Apply to remote jobs",
      prompt: "Find remote roles…",
      path: "/r/jobs.md",
    });
  });

  it("reads a plain file with no front matter", () => {
    expect(parseRecipe("qa", "/r/qa.md", "QA this ticket\n").description).toBeNull();
  });
});
