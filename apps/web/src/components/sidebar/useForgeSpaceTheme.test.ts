import { describe, expect, it } from "vite-plus/test";

import { spaceThemeOnEnter } from "./useForgeSpaceTheme";

describe("spaceThemeOnEnter", () => {
  const saved = { work: "forge-ink", personal: null };

  it("switches to the space's saved theme", () => {
    expect(spaceThemeOnEnter(saved, "work", "forge-paper")).toBe("forge-ink");
  });

  it("keeps the current theme when nothing is saved or it already matches", () => {
    expect(spaceThemeOnEnter(saved, "personal", "forge-paper")).toBeNull();
    expect(spaceThemeOnEnter(saved, "work", "forge-ink")).toBeNull();
  });
});
