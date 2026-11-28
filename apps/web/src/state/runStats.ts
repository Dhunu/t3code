// Forge: per-run stats (tokens, time, tool calls) for the line under each finished reply.
import { useAtomValue } from "@effect/atom-react";
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import type {
  EnvironmentId,
  OrchestrationV2ThreadProjection,
  RunId,
  ThreadId,
} from "@t3tools/contracts";
import * as DateTime from "effect/DateTime";
import { Atom } from "effect/reactivity";

import { environmentThreadDetails } from "./threads";

export interface RunStats {
  readonly inputTokens: number | null;
  readonly outputTokens: number | null;
  readonly cachedInputTokens: number | null;
  readonly durationMs: number | null;
  readonly toolCalls: number;
}

const TOOL_ITEM_TYPES: ReadonlySet<string> = new Set([
  "dynamic_tool",
  "command_execution",
  "file_change",
  "web_search",
  "file_search",
  "mcp_tool_call",
]);

const add = (total: number | null, value: number | undefined) =>
  value === undefined ? total : (total ?? 0) + value;

export function computeRunStats(
  projection: Pick<
    OrchestrationV2ThreadProjection,
    "runs" | "attempts" | "providerTurns" | "turnItems"
  >,
  runId: RunId,
): RunStats | null {
  const run = projection.runs.find((candidate) => candidate.id === runId);
  if (run === undefined || run.completedAt === null) return null;
  const attemptIds = new Set(
    projection.attempts.filter((attempt) => attempt.runId === runId).map((attempt) => attempt.id),
  );
  let inputTokens: number | null = null;
  let outputTokens: number | null = null;
  let cachedInputTokens: number | null = null;
  for (const turn of projection.providerTurns) {
    if (turn.runAttemptId === null || !attemptIds.has(turn.runAttemptId)) continue;
    const usage = turn.turnTokenUsage;
    if (usage === undefined || usage.localCommand === true) continue;
    inputTokens = add(inputTokens, usage.inputTokens);
    outputTokens = add(outputTokens, usage.outputTokens);
    cachedInputTokens = add(cachedInputTokens, usage.cachedInputTokens);
  }
  const started = run.workStartedAt ?? run.startedAt;
  const durationMs =
    started === null
      ? null
      : Math.max(0, DateTime.toEpochMillis(run.completedAt) - DateTime.toEpochMillis(started));
  const toolCalls = projection.turnItems.filter(
    (item) => item.runId === runId && TOOL_ITEM_TYPES.has(item.type),
  ).length;
  return { inputTokens, outputTokens, cachedInputTokens, durationMs, toolCalls };
}

const runStatsAtomFamily = Atom.family((key: string) => {
  const target = JSON.parse(key) as {
    readonly environmentId: EnvironmentId;
    readonly threadId: ThreadId;
    readonly runId: RunId;
  };
  const ref = scopeThreadRef(target.environmentId, target.threadId);
  let previous: RunStats | null = null;
  return Atom.make((get): RunStats | null => {
    const scoped = get(environmentThreadDetails.threadAtom(ref));
    const next = scoped === null ? null : computeRunStats(scoped.projection, target.runId);
    // Streaming updates rebuild the projection; keep the old object while the numbers hold.
    if (JSON.stringify(previous) === JSON.stringify(next)) return previous;
    previous = next;
    return next;
  }).pipe(Atom.withLabel(`web-run-stats:${key}`));
});

const EMPTY_RUN_STATS = Atom.make<RunStats | null>(null);

export function useRunStats(input: {
  readonly environmentId: EnvironmentId;
  readonly threadId: ThreadId;
  readonly runId: RunId | null;
}): RunStats | null {
  return useAtomValue(
    input.runId === null
      ? EMPTY_RUN_STATS
      : runStatsAtomFamily(
          JSON.stringify({
            environmentId: input.environmentId,
            threadId: input.threadId,
            runId: input.runId,
          }),
        ),
  );
}
