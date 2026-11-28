import { describe, expect, it } from "vite-plus/test";

import { pickLeftOffThread } from "./DraftHeroLeftOff";

const thread = (id: string, at: string | null, archivedAt: string | null = null) => ({
  id,
  archivedAt,
  latestUserMessageAt: at,
  updatedAt: "2026-01-01T00:00:00.000Z",
});

describe("pickLeftOffThread", () => {
  it("picks the thread you last wrote in, skipping archived ones", () => {
    const picked = pickLeftOffThread([
      thread("old", "2026-03-01T10:00:00.000Z"),
      thread("archived", "2026-03-09T10:00:00.000Z", "2026-03-09T11:00:00.000Z"),
      thread("latest", "2026-03-05T10:00:00.000Z"),
      thread("never-written", null),
    ]);
    expect(picked?.id).toBe("latest");
  });

  it("returns null for a project with no threads", () => {
    expect(pickLeftOffThread([])).toBeNull();
  });
});
