// Forge: the files the agent read or edited in a thread's latest run, for the live file tree.
import { useAtomValue } from "@effect/atom-react";
import { scopeThreadRef, scopedThreadKey } from "@t3tools/client-runtime/environment";
import type { OrchestrationV2ThreadProjection, ScopedThreadRef } from "@t3tools/contracts";
import * as DateTime from "effect/DateTime";
import { Atom } from "effect/reactivity";

import { environmentThreadDetails } from "./threads";

export type AgentFileTouch = "read" | "edit";

const READ_TOOLS = new Set(["read", "notebookread", "view", "read_file", "readfile"]);
const EDIT_TOOLS = new Set([
  "edit",
  "multiedit",
  "write",
  "notebookedit",
  "edit_file",
  "write_file",
  "str_replace_editor",
]);

function toolInputPath(input: unknown): string | null {
  if (typeof input !== "object" || input === null) return null;
  const record = input as Record<string, unknown>;
  for (const key of ["file_path", "path", "notebook_path", "filePath"]) {
    const value = record[key];
    if (typeof value === "string" && value.trim() !== "") return value;
  }
  return null;
}

/** Absolute or workspace paths the latest run touched; an edit wins over a read. */
export function collectAgentTouchedFiles(
  projection: Pick<OrchestrationV2ThreadProjection, "runs" | "turnItems">,
): ReadonlyMap<string, AgentFileTouch> {
  let latest: OrchestrationV2ThreadProjection["runs"][number] | null = null;
  for (const run of projection.runs) {
    if (
      latest === null ||
      DateTime.toEpochMillis(run.requestedAt) > DateTime.toEpochMillis(latest.requestedAt)
    ) {
      latest = run;
    }
  }
  const touched = new Map<string, AgentFileTouch>();
  if (latest === null) return touched;
  const mark = (path: string, kind: AgentFileTouch) => {
    if (kind === "edit" || !touched.has(path)) touched.set(path, kind);
  };
  for (const item of projection.turnItems) {
    if (item.runId !== latest.id) continue;
    if (item.type === "file_change") {
      if (item.changes && item.changes.length > 0) {
        for (const change of item.changes) mark(change.path, "edit");
      } else {
        mark(item.fileName, "edit");
      }
    } else if (item.type === "dynamic_tool" && item.toolName !== null) {
      const tool = item.toolName.toLowerCase();
      const path = toolInputPath(item.input);
      if (path === null) continue;
      if (EDIT_TOOLS.has(tool)) mark(path, "edit");
      else if (READ_TOOLS.has(tool)) mark(path, "read");
    }
  }
  return touched;
}

/** Re-keys absolute paths under `cwd` to workspace-relative ones; others pass through. */
export function relativeToWorkspace(
  touched: ReadonlyMap<string, AgentFileTouch>,
  cwd: string,
): ReadonlyMap<string, AgentFileTouch> {
  const root = cwd.endsWith("/") ? cwd : `${cwd}/`;
  return new Map(
    [...touched].map(([path, kind]) => [
      path.startsWith(root) ? path.slice(root.length) : path,
      kind,
    ]),
  );
}

const EMPTY: ReadonlyMap<string, AgentFileTouch> = new Map();
const EMPTY_ATOM = Atom.make(EMPTY);

const touchedAtomFamily = Atom.family((key: string) => {
  const ref = JSON.parse(key) as ScopedThreadRef;
  let previous = EMPTY;
  let previousKey = "";
  return Atom.make((get): ReadonlyMap<string, AgentFileTouch> => {
    const scoped = get(
      environmentThreadDetails.threadAtom(scopeThreadRef(ref.environmentId, ref.threadId)),
    );
    if (scoped === null) return EMPTY;
    const next = collectAgentTouchedFiles(scoped.projection);
    const nextKey = JSON.stringify([...next]);
    // Streaming rebuilds the projection; keep the same map while the touched set holds.
    if (nextKey === previousKey) return previous;
    previous = next;
    previousKey = nextKey;
    return next;
  }).pipe(Atom.withLabel(`web-agent-touched-files:${scopedThreadKey(ref)}`));
});

export function useAgentTouchedFiles(
  ref: ScopedThreadRef | null,
): ReadonlyMap<string, AgentFileTouch> {
  return useAtomValue(
    ref === null
      ? EMPTY_ATOM
      : touchedAtomFamily(
          JSON.stringify({ environmentId: ref.environmentId, threadId: ref.threadId }),
        ),
  );
}
