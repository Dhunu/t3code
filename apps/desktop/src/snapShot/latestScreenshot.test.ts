import { describe, expect, it } from "@effect/vitest";

import { pickLatest } from "./latestScreenshot.ts";

describe("pickLatest", () => {
  const now = Date.parse("2026-11-28T10:00:00Z");
  const minutesAgo = (minutes: number) => now - minutes * 60_000;

  it("takes the newest recent screenshot", () => {
    expect(
      pickLatest(
        [
          { name: "Screenshot 2026-11-28 at 9.00.png", mtimeMs: minutesAgo(60), size: 10 },
          { name: "Screenshot 2026-11-28 at 9.50.png", mtimeMs: minutesAgo(10), size: 10 },
          { name: "notes.png", mtimeMs: minutesAgo(1), size: 10 },
          { name: "Screen Recording 2026-11-28.mov", mtimeMs: minutesAgo(1), size: 10 },
        ],
        now,
      )?.name,
    ).toBe("Screenshot 2026-11-28 at 9.50.png");
  });

  it("ignores screenshots older than two hours", () => {
    expect(
      pickLatest([{ name: "Screenshot old.png", mtimeMs: minutesAgo(180), size: 10 }], now),
    ).toBeNull();
  });
});
