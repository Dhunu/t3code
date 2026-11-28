// Forge: the latest run's plan (todo list) and its subagents, for the plan & agents strip.
import { useAtomValue } from "@effect/atom-react";
import { scopeThreadRef, scopedThreadKey } from "@t3tools/client-runtime/environment";
import type { OrchestrationV2ThreadProjection, ScopedThreadRef } from "@t3tools/contracts";
import * as DateTime from "effect/DateTime";
import { Atom } from "effect/reactivity";

import { environmentThreadDetails } from "./threads";

export interface PlanAgents {
  readonly live: boolean;
  readonly steps: ReadonlyArray<{
    readonly id: string;
    readonly text: string;
    readonly status: "pending" | "running" | "completed";
  }>;
  readonly agents: ReadonlyArray<{
    readonly id: string;
    readonly title: string;
    readonly status: string;
    readonly progress: string | null;
  }>;
}

const LIVE_RUN = new Set(["preparing", "queued", "starting", "running", "waiting"]);
const LIVE_AGENT = new Set(["pending", "running", "waiting"]);

export function computePlanAgents(
  projection: Pick<OrchestrationV2ThreadProjection, "runs" | "turnItems" | "subagents">,
): PlanAgents | null {
  let latest: OrchestrationV2ThreadProjection["runs"][number] | null = null;
  for (const run of projection.runs) {
    if (
      latest === null ||
      DateTime.toEpochMillis(run.requestedAt) > DateTime.toEpochMillis(latest.requestedAt)
    ) {
      latest = run;
    }
  }
  if (latest === null) return null;
  const runId = latest.id;
  let steps: PlanAgents["steps"] = [];
  for (const item of projection.turnItems) {
    if (item.runId === runId && item.type === "todo_list") steps = item.steps;
  }
  const agents = projection.subagents
    .filter((agent) => agent.runId === runId)
    .map((agent) => ({
      id: agent.id,
      title: agent.title ?? agent.prompt.split("\n")[0]?.slice(0, 80) ?? "",
      status: agent.status,
      progress: agent.progress ?? null,
    }));
  const live = LIVE_RUN.has(latest.status) || agents.some((agent) => LIVE_AGENT.has(agent.status));
  // Shown while work is live; a finished plan stays in the timeline instead.
  if (!live || (steps.length === 0 && agents.length === 0)) return null;
  return { live, steps, agents };
}

const EMPTY_ATOM = Atom.make<PlanAgents | null>(null);

const planAgentsAtomFamily = Atom.family((key: string) => {
  const ref = JSON.parse(key) as ScopedThreadRef;
  let previous: PlanAgents | null = null;
  let previousKey = "null";
  return Atom.make((get): PlanAgents | null => {
    const scoped = get(
      environmentThreadDetails.threadAtom(scopeThreadRef(ref.environmentId, ref.threadId)),
    );
    const next = scoped === null ? null : computePlanAgents(scoped.projection);
    const nextKey = JSON.stringify(next);
    if (nextKey === previousKey) return previous;
    previous = next;
    previousKey = nextKey;
    return next;
  }).pipe(Atom.withLabel(`web-plan-agents:${scopedThreadKey(ref)}`));
});

export function usePlanAgents(ref: ScopedThreadRef | null): PlanAgents | null {
  return useAtomValue(
    ref === null
      ? EMPTY_ATOM
      : planAgentsAtomFamily(
          JSON.stringify({ environmentId: ref.environmentId, threadId: ref.threadId }),
        ),
  );
}
