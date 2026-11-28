// Forge: when a thread in a Twik repository settles, record it in the Twik Tracker
// (~/Personal/twik-tracker, `pnpm tracker`). Each thread maps to one task, slug
// `forge-<thread id>`: the first settle adds it as done (title, branch, pull requests); later
// settles add a note. Does nothing when the tracker folder is missing.
import * as NodeOS from "node:os";

import type { OrchestrationV2DomainEvent, ThreadId } from "@t3tools/contracts";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as Stream from "effect/Stream";

import * as ProcessRunner from "../processRunner.ts";
import { forkParked } from "../serverActivation.ts";
import * as Orchestrator from "../orchestration-v2/Orchestrator.ts";
import * as ProjectionStore from "../orchestration-v2/ProjectionStore.ts";
import * as ProjectStore from "../orchestration-v2/ProjectStore.ts";

const TWIK_REPOS = [
  "twik-backend",
  "Twik-iOS",
  "Twik-Android",
  "twik_macOS",
  "Twik-window",
  "twik-admin",
  "twik-website",
];

/** The Twik repository a project folder is, by folder name; null for anything else. */
export function twikRepoOf(workspaceRoot: string): string | null {
  const name = workspaceRoot.replace(/\/+$/, "").split("/").at(-1)?.toLowerCase() ?? "";
  return TWIK_REPOS.find((repo) => repo.toLowerCase() === name) ?? null;
}

export function twikTaskSlug(threadId: string): string {
  return `forge-${threadId
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")}`.slice(0, 80);
}

export function twikLogNote(thread: {
  readonly title: string;
  readonly branch: string | null;
  readonly pullRequests: ReadonlyArray<{ readonly url: string }>;
}): string {
  return [
    `Forge thread settled: ${thread.title}`,
    thread.branch === null ? null : `branch ${thread.branch}`,
    ...thread.pullRequests.map((pr) => `PR ${pr.url}`),
  ]
    .filter((part) => part !== null)
    .join(" · ");
}

export const startTwikAutoLog = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const orchestrator = yield* Orchestrator.OrchestratorV2;
  const projections = yield* ProjectionStore.ProjectionStoreV2;
  const projectStore = yield* ProjectStore.ProjectStoreV2;
  const runner = yield* ProcessRunner.ProcessRunner;
  const trackerDir = path.join(NodeOS.homedir(), "Personal", "twik-tracker");
  if (!(yield* fs.exists(trackerDir).pipe(Effect.orElseSucceed(() => false)))) return;
  const logged = new Set<string>();

  // A login shell finds pnpm as Terminal does; arguments pass as "$@", never through the shell.
  const tracker = (args: ReadonlyArray<string>) =>
    runner.run({
      command: "/bin/zsh",
      args: ["-lc", 'pnpm -s tracker "$@"', "forge-twik-log", ...args],
      cwd: trackerDir,
      timeout: "60 seconds",
    });

  const logThread = Effect.fn("forgeTwikAutoLog.logThread")(function* (threadId: ThreadId) {
    const thread = yield* projections.getThread(threadId);
    if (thread.deletedAt !== null || thread.settledOverride !== "settled") return;
    const key = `${threadId}:${String(thread.settledAt)}`;
    if (logged.has(key)) return;
    logged.add(key);
    const project = yield* projectStore.getShell(thread.projectId);
    if (project._tag === "None") return;
    const repo = twikRepoOf(project.value.workspaceRoot);
    if (repo === null) return;
    const slug = twikTaskSlug(threadId);
    const note = twikLogNote({
      title: thread.title,
      branch: thread.branch,
      pullRequests: thread.pullRequests ?? [],
    });
    const existing = yield* tracker(["show", slug]);
    const result =
      existing.code === 0
        ? yield* tracker(["note", slug, note])
        : yield* tracker([
            "add",
            "--slug",
            slug,
            "--title",
            thread.title,
            "--workstream",
            "engineering",
            "--repo",
            repo,
            "--status",
            "done",
            "--tags",
            "forge",
            "--description",
            note,
          ]);
    if (result.code !== 0) {
      yield* Effect.logWarning("Twik auto-log failed", {
        threadId,
        stderr: result.stderr.slice(0, 400),
      });
    }
  });

  yield* forkParked(
    Stream.runForEach(orchestrator.streamDomainEvents, (event: OrchestrationV2DomainEvent) =>
      event.type === "thread.settled"
        ? logThread(event.threadId).pipe(
            Effect.catchCause((cause) => Effect.logWarning("Twik auto-log failed", { cause })),
          )
        : Effect.void,
    ).pipe(
      Effect.catchCause((cause) => Effect.logWarning("Twik auto-log stream failed", { cause })),
    ),
  );
});
