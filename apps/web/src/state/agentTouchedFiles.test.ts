import * as DateTime from "effect/DateTime";
import { describe, expect, it } from "vite-plus/test";

import { collectAgentTouchedFiles, relativeToWorkspace } from "./agentTouchedFiles";

type Projection = Parameters<typeof collectAgentTouchedFiles>[0];
const at = (iso: string) => DateTime.makeUnsafe(iso);

const projection = {
  runs: [
    { id: "run:old", requestedAt: at("2026-03-09T09:00:00.000Z") },
    { id: "run:new", requestedAt: at("2026-03-09T10:00:00.000Z") },
  ],
  turnItems: [
    { runId: "run:old", type: "file_change", fileName: "/repo/old.ts" },
    {
      runId: "run:new",
      type: "dynamic_tool",
      toolName: "Read",
      input: { file_path: "/repo/a.ts" },
    },
    {
      runId: "run:new",
      type: "dynamic_tool",
      toolName: "Edit",
      input: { file_path: "/repo/b.ts" },
    },
    {
      runId: "run:new",
      type: "dynamic_tool",
      toolName: "Read",
      input: { file_path: "/repo/b.ts" },
    },
    {
      runId: "run:new",
      type: "file_change",
      fileName: "x",
      changes: [{ operation: "update", path: "/repo/c.ts" }],
    },
    { runId: "run:new", type: "dynamic_tool", toolName: "Bash", input: { command: "ls" } },
  ],
} as unknown as Projection;

describe("collectAgentTouchedFiles", () => {
  it("lists the latest run's reads and edits, an edit winning over a read", () => {
    expect([...collectAgentTouchedFiles(projection)]).toEqual([
      ["/repo/a.ts", "read"],
      ["/repo/b.ts", "edit"],
      ["/repo/c.ts", "edit"],
    ]);
  });

  it("re-keys paths under the workspace to relative ones", () => {
    const relative = relativeToWorkspace(collectAgentTouchedFiles(projection), "/repo");
    expect([...relative.keys()]).toEqual(["a.ts", "b.ts", "c.ts"]);
  });
});
