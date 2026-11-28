import { describe, expect, it } from "@effect/vitest";

import { twikLogNote, twikRepoOf, twikTaskSlug } from "./twikAutoLog.ts";

describe("twik auto-log", () => {
  it("recognises Twik repositories by folder name, any case", () => {
    expect(twikRepoOf("/Users/me/Personal/Twik-iOS")).toBe("Twik-iOS");
    expect(twikRepoOf("/Users/me/Personal/twik-backend/")).toBe("twik-backend");
    expect(twikRepoOf("/Users/me/Developer/reelax-brand-v2")).toBeNull();
  });

  it("makes a tracker-safe slug from a thread id", () => {
    expect(twikTaskSlug("thread:ABC_123")).toBe("forge-thread-abc-123");
  });

  it("summarises the thread", () => {
    expect(
      twikLogNote({
        title: "Fix login",
        branch: "26-11-28-fix",
        pullRequests: [{ url: "https://github.com/x/y/pull/3" }],
      }),
    ).toBe(
      "Forge thread settled: Fix login · branch 26-11-28-fix · PR https://github.com/x/y/pull/3",
    );
  });
});
