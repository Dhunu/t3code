import * as DateTime from "effect/DateTime";
import { describe, expect, it } from "vite-plus/test";

import { computePlanAgents } from "./planAgents";

type Projection = Parameters<typeof computePlanAgents>[0];
const at = (iso: string) => DateTime.makeUnsafe(iso);

const base = {
  runs: [{ id: "run:1", status: "running", requestedAt: at("2026-03-09T10:00:00.000Z") }],
  turnItems: [
    {
      runId: "run:1",
      type: "todo_list",
      steps: [{ id: "s1", text: "Old plan", status: "pending" }],
    },
    {
      runId: "run:1",
      type: "todo_list",
      steps: [
        { id: "s1", text: "Read the code", status: "completed" },
        { id: "s2", text: "Write the fix", status: "running" },
      ],
    },
  ],
  subagents: [
    { id: "a1", runId: "run:1", title: null, prompt: "Review the diff\nmore", status: "running" },
    { id: "a2", runId: "run:other", title: "Elsewhere", prompt: "", status: "running" },
  ],
} as unknown as Projection;

describe("computePlanAgents", () => {
  it("takes the run's newest plan and its own subagents", () => {
    expect(computePlanAgents(base)).toEqual({
      live: true,
      steps: [
        { id: "s1", text: "Read the code", status: "completed" },
        { id: "s2", text: "Write the fix", status: "running" },
      ],
      agents: [{ id: "a1", title: "Review the diff", status: "running", progress: null }],
    });
  });

  it("hides once the run and its agents are done", () => {
    const done = {
      ...base,
      runs: [{ ...base.runs[0], status: "completed" }],
      subagents: [{ ...base.subagents[0], status: "completed" }],
    } as unknown as Projection;
    expect(computePlanAgents(done)).toBeNull();
  });
});
