// Forge: a per-thread working mode (Lazy, Teach me). Its instructions ride along with each prompt
// as inline context, so they reach every provider without showing in the chat. Modes are kept in
// `<Forge home>/thread-modes.json` as { threadId: mode }; a thread without an entry is Normal.
import type { ForgeThreadMode } from "@t3tools/contracts";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";

import * as ServerConfig from "../config.ts";

type StoredMode = Exclude<ForgeThreadMode, "normal">;

const FORGE_MODE_INSTRUCTIONS: Record<StoredMode, string> = {
  lazy: [
    "Working mode: Lazy senior developer.",
    "Make the smallest change that fully solves the task: reuse what the codebase already has, then the standard library, then installed dependencies; add no abstraction, option or code nobody asked for.",
    "Still finish every part the task needs (callers, tests, config), never cut validation, error handling or security, and end with one line on what you skipped or did not check.",
  ].join("\n"),
  teach: [
    "Working mode: Teach me.",
    "The user is learning to build software while you write the code. Before each meaningful change, say in one or two plain sentences what you are about to do and why; after it, name the one idea worth remembering.",
    "Prefer clear, conventional code over clever code, and when there is a real decision (a library, a data shape, a trade-off), explain the options briefly and say which you picked.",
  ].join("\n"),
};

export interface ThreadModeStore {
  readonly fs: FileSystem.FileSystem;
  readonly path: Path.Path;
  readonly baseDir: string;
}

export const threadModeStore = Effect.gen(function* () {
  return {
    fs: yield* FileSystem.FileSystem,
    path: yield* Path.Path,
    baseDir: (yield* ServerConfig.ServerConfig).baseDir,
  } satisfies ThreadModeStore;
});

const modesFile = (store: ThreadModeStore) => store.path.join(store.baseDir, "thread-modes.json");

export function parseThreadModes(text: string): Record<string, StoredMode> {
  try {
    const parsed: unknown = JSON.parse(text);
    if (typeof parsed !== "object" || parsed === null) return {};
    return Object.fromEntries(
      Object.entries(parsed).filter(
        (entry): entry is [string, StoredMode] => entry[1] === "lazy" || entry[1] === "teach",
      ),
    );
  } catch {
    return {};
  }
}

export const readThreadModes = (store: ThreadModeStore) =>
  store.fs.readFileString(modesFile(store)).pipe(
    Effect.map(parseThreadModes),
    Effect.orElseSucceed((): Record<string, StoredMode> => ({})),
  );

function formatThreadModes(modes: Record<string, StoredMode>): string {
  return JSON.stringify(modes, null, 2);
}

export const writeThreadMode = Effect.fn("forgeThreadModes.write")(function* (
  store: ThreadModeStore,
  threadId: string,
  mode: ForgeThreadMode,
) {
  const { [threadId]: _previous, ...rest } = yield* readThreadModes(store);
  const next = mode === "normal" ? rest : { ...rest, [threadId]: mode };
  yield* store.fs.makeDirectory(store.baseDir, { recursive: true }).pipe(Effect.ignore);
  yield* store.fs.writeFileString(modesFile(store), formatThreadModes(next)).pipe(Effect.orDie);
});

/** The inline-context note for a thread's mode; empty for Normal. */
export const threadModeNote = (store: ThreadModeStore, threadId: string) =>
  readThreadModes(store).pipe(
    Effect.map((modes) => {
      const mode = modes[threadId];
      return mode === undefined ? "" : FORGE_MODE_INSTRUCTIONS[mode];
    }),
  );
