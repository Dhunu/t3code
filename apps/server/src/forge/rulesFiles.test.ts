import { describe, expect, it } from "@effect/vitest";

import { memoryFolderTitle } from "./rulesFiles.ts";

describe("memoryFolderTitle", () => {
  it("names repo memory by folder", () => {
    expect(memoryFolderTitle("-Users-me-Personal-twik-backend", "/Users/me")).toBe(
      "Personal/twik-backend",
    );
    expect(memoryFolderTitle("-Users-me-Developer-reelax-brand-v2", "/Users/me")).toBe(
      "Developer/reelax-brand-v2",
    );
  });
  it("keeps other folders readable", () => {
    expect(memoryFolderTitle("-Users-me--t3-scratch-2026-11-27-idea", "/Users/me")).toBe(
      "scratch: 2026-11-27-idea",
    );
  });
});
