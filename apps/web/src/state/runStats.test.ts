import type { OrchestrationV2ThreadProjection, RunId } from "@t3tools/contracts";
import * as DateTime from "effect/DateTime";
import { describe, expect, it } from "vite-plus/test";

import { computeRunStats } from "./runStats";

type Projection = Parameters<typeof computeRunStats>[0];
const at = (iso: string) => DateTime.makeUnsafe(iso);
const runId = "run:1" as RunId;

const projection = {
  runs: [
    {
      id: runId,
      startedAt: at("2026-03-09T10:00:00.000Z"),
      workStartedAt: at("2026-03-09T10:00:02.000Z"),
      completedAt: at("2026-03-09T10:00:50.000Z"),
    },
  ],
  attempts: [{ id: "attempt:1", runId }],
  providerTurns: [
    {
      runAttemptId: "attempt:1",
      turnTokenUsage: { inputTokens: 1200, outputTokens: 300, cachedInputTokens: 1000 },
    },
    { runAttemptId: "attempt:1", turnTokenUsage: { inputTokens: 800, outputTokens: 200 } },
    { runAttemptId: "attempt:other", turnTokenUsage: { inputTokens: 9999, outputTokens: 9999 } },
  ],
  turnItems: [
    { runId, type: "command_execution" },
    { runId, type: "file_change" },
    { runId, type: "assistant_message" },
    { runId: "run:other", type: "dynamic_tool" },
  ],
} as unknown as Projection & Pick<OrchestrationV2ThreadProjection, "runs">;

describe("computeRunStats", () => {
  it("sums this run's tokens, times its work and counts its tool calls", () => {
    expect(computeRunStats(projection, runId)).toEqual({
      inputTokens: 2000,
      outputTokens: 500,
      cachedInputTokens: 1000,
      durationMs: 48_000,
      toolCalls: 2,
    });
  });

  it("shows nothing until the run completes", () => {
    const running = {
      ...projection,
      runs: [{ ...projection.runs[0], completedAt: null }],
    } as unknown as Projection;
    expect(computeRunStats(running, runId)).toBeNull();
  });
});
