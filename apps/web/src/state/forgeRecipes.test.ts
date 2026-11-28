import { describe, expect, it } from "vite-plus/test";

import { matchForgeRecipes } from "./forgeRecipes";

const recipe = (name: string, description: string | null) => ({
  name,
  description,
  prompt: "…",
  path: `/r/${name}.md`,
});

describe("matchForgeRecipes", () => {
  const recipes = [recipe("remote-jobs", "Apply to remote roles"), recipe("qa-ticket", null)];

  it("matches names and descriptions, ignoring the leading slash", () => {
    expect(matchForgeRecipes(recipes, "/remote").map((r) => r.name)).toEqual(["remote-jobs"]);
    expect(matchForgeRecipes(recipes, "roles").map((r) => r.name)).toEqual(["remote-jobs"]);
    expect(matchForgeRecipes(recipes, "recipe").map((r) => r.name)).toEqual([
      "remote-jobs",
      "qa-ticket",
    ]);
  });
});
