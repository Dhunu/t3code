// Forge: the instruction and memory files agents read (global CLAUDE.md/AGENTS.md, Claude memory
// folders, repo CLAUDE.md/AGENTS.md), for the Rules & memory settings page. Read-only.
import * as NodeOS from "node:os";

import type { ForgeRulesFile } from "@t3tools/contracts";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";

const MAX_CONTENT_BYTES = 64 * 1024;
const RULE_FILE_NAMES = ["CLAUDE.md", "AGENTS.md", "GEMINI.md"];
// shortcut: repo rules come from these two folders, not from Forge's project list; read projects if more folders matter.
const REPO_FOLDERS = ["Personal", "Developer"];

/** `-Users-me-Personal-twik-backend` → `Personal/twik-backend`; scratch folders keep their slug. */
export function memoryFolderTitle(folder: string, home: string): string {
  const prefix = `${home.replaceAll("/", "-")}-`;
  const rest = folder.startsWith(prefix) ? folder.slice(prefix.length) : folder;
  const match = /^(Personal|Developer)-(.+)$/.exec(rest);
  return match ? `${match[1]}/${match[2]}` : rest.replace(/^-?t3-scratch-/, "scratch: ");
}

export const listForgeRules = Effect.fn("listForgeRules")(function* () {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const home = NodeOS.homedir();

  const read = Effect.fn("listForgeRules.read")(
    function* (group: ForgeRulesFile["group"], title: string, file: string) {
      const info = yield* fs.stat(file);
      if (info.type !== "File") return [];
      const content = yield* fs.readFileString(file);
      return [
        {
          group,
          title,
          path: file,
          content:
            content.length > MAX_CONTENT_BYTES ? content.slice(0, MAX_CONTENT_BYTES) : content,
          modifiedAt: info.mtime._tag === "Some" ? info.mtime.value.toISOString() : null,
        } satisfies ForgeRulesFile,
      ];
    },
    Effect.orElseSucceed((): Array<ForgeRulesFile> => []),
  );
  const list = (dir: string) => fs.readDirectory(dir).pipe(Effect.orElseSucceed(() => []));

  const global = [
    read("global", "Claude · CLAUDE.md", path.join(home, ".claude", "CLAUDE.md")),
    read("global", "Codex · AGENTS.md", path.join(home, ".codex", "AGENTS.md")),
    read("global", "Gemini · GEMINI.md", path.join(home, ".gemini", "GEMINI.md")),
  ];
  const projectsDir = path.join(home, ".claude", "projects");
  const memory = (yield* list(projectsDir)).flatMap((folder) => [
    Effect.flatMap(list(path.join(projectsDir, folder, "memory")), (names) =>
      Effect.map(
        Effect.forEach(
          names.filter((name) => name.endsWith(".md")).toSorted(),
          (name) =>
            read(
              "memory",
              `${memoryFolderTitle(folder, home)} · ${name}`,
              path.join(projectsDir, folder, "memory", name),
            ),
          { concurrency: 8 },
        ),
        (files) => files.flat(),
      ),
    ),
  ]);
  const repos = yield* Effect.forEach(REPO_FOLDERS, (root) =>
    Effect.map(list(path.join(home, root)), (names) =>
      names.flatMap((repo) =>
        RULE_FILE_NAMES.map((name) =>
          read("project", `${root}/${repo} · ${name}`, path.join(home, root, repo, name)),
        ),
      ),
    ),
  );
  const files = yield* Effect.all([...global, ...memory, ...repos.flat()], { concurrency: 16 });
  return files.flat();
});
