// Forge "Make this a rule": appends a one-line rule under `## Learned rules` in a CLAUDE.md or
// AGENTS.md, globally (~/.claude, ~/.codex) or in the thread's repository root.
import * as NodeOS from "node:os";

import type { ForgeRuleAppendInput } from "@t3tools/contracts";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";

const HEADING = "## Learned rules";

/** Adds `- rule` at the end of the Learned rules section, creating the section if missing. */
export function appendLearnedRule(content: string, rule: string): string {
  const bullet = `- ${rule.replace(/\s+/g, " ").trim()}`;
  const lines = content.split("\n");
  const start = lines.findIndex((line) => line.trim() === HEADING);
  if (start === -1) {
    const body = content.replace(/\s*$/, "");
    return `${body === "" ? "" : `${body}\n\n`}${HEADING}\n${bullet}\n`;
  }
  let end = lines.findIndex((line, index) => index > start && /^#{1,2} /.test(line));
  if (end === -1) end = lines.length;
  // Skip blank lines at the section's end so the new bullet joins the list.
  let insertAt = end;
  while (insertAt > start + 1 && lines[insertAt - 1]?.trim() === "") insertAt -= 1;
  lines.splice(insertAt, 0, bullet);
  return lines.join("\n");
}

export const appendForgeRule = Effect.fn("appendForgeRule")(function* (
  input: ForgeRuleAppendInput,
) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const home = NodeOS.homedir();
  let file: string;
  if (input.scope === "global") {
    file =
      input.file === "CLAUDE.md"
        ? path.join(home, ".claude", "CLAUDE.md")
        : path.join(home, ".codex", "AGENTS.md");
  } else {
    if (input.cwd === null || !path.isAbsolute(input.cwd)) {
      return yield* Effect.die("a repository rule needs the repository's folder");
    }
    const info = yield* fs.stat(input.cwd).pipe(Effect.orDie);
    if (info.type !== "Directory") return yield* Effect.die("not a folder");
    file = path.join(input.cwd, input.file);
  }
  const current = yield* fs.readFileString(file).pipe(Effect.orElseSucceed(() => ""));
  yield* fs.makeDirectory(path.dirname(file), { recursive: true }).pipe(Effect.ignore);
  yield* fs.writeFileString(file, appendLearnedRule(current, input.text)).pipe(Effect.orDie);
  return { path: file };
});
