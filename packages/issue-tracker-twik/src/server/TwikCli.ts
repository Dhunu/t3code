/**
 * The Twik Tracker's own CLI (`pnpm tracker`), run in the tracker's folder through a login shell
 * so pnpm is found from a GUI-launched server. Its HTTP API only takes browser sessions.
 */
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Stream from "effect/Stream";
import * as ChildProcess from "effect/process/ChildProcess";
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner";
import { IssueTrackerKind } from "@t3tools/contracts";
import {
  IssueTrackerError,
  type IssueTrackerCredential,
} from "@t3tools/source-control-core/server/IssueTracker";
import * as IssueTrackerHost from "@t3tools/source-control-core/server/IssueTrackerHost";

export const KIND = IssueTrackerKind.make("twik-tracker");
export const DEFAULT_FOLDER = "~/Personal/twik-tracker";
const TIMEOUT = "30 seconds";

// Arguments travel as positional parameters, never spliced into the script.
const SCRIPT = 'd=$1; shift; cd -- "${d/#\\~/$HOME}" && exec pnpm -s tracker "$@"';

export const fail = (
  operation: string,
  reason: IssueTrackerError["reason"],
  detail: string,
  cause?: unknown,
) =>
  new IssueTrackerError({
    tracker: KIND,
    operation,
    reason,
    detail,
    ...(cause === undefined ? {} : { cause }),
  });

/** The command `run` spawns for a folder and CLI arguments. */
export function shellCommand(folder: string, args: ReadonlyArray<string>) {
  return { command: "/bin/zsh", args: ["-lc", SCRIPT, "zsh", folder, ...args] };
}

export const folderOf = (credential: IssueTrackerCredential) =>
  credential.fields["folder"]?.trim() || DEFAULT_FOLDER;

/** What a failed run printed, as the tracker's own reason where it gave one. */
export function toFailure(operation: string, exitCode: number, stderr: string) {
  const said = /^Error: (.+)$/mu.exec(stderr)?.[1]?.trim();
  if (
    exitCode === 127 ||
    /command not found|ENOENT|no such file or directory: |cd:/u.test(stderr)
  ) {
    return fail(
      operation,
      "missing-tool",
      `The tracker CLI could not start: ${said ?? stderr.trim().split("\n").at(-1) ?? exitCode}`,
    );
  }
  if (said === undefined) return fail(operation, "failed", `The tracker CLI exited ${exitCode}.`);
  if (/ not found$/u.test(said)) return fail(operation, "not-found", said);
  if (/TRACKER_USER|No account for/u.test(said)) return fail(operation, "unauthenticated", said);
  return fail(operation, "failed", said);
}

export class TwikCli extends Context.Service<
  TwikCli,
  {
    /** stdout of `pnpm tracker <args>`; the credential vets one before it is stored. */
    readonly run: (
      operation: string,
      args: ReadonlyArray<string>,
      credential?: IssueTrackerCredential,
    ) => Effect.Effect<string, IssueTrackerError>;
    /** The stored credential, which carries the folder, app URL and workstream. */
    readonly credential: (
      operation: string,
    ) => Effect.Effect<IssueTrackerCredential, IssueTrackerError>;
  }
>()("@t3tools/issue-tracker-twik/server/TwikCli") {}

const text = <E>(stream: Stream.Stream<Uint8Array, E>) =>
  stream.pipe(Stream.decodeText, Stream.mkString);

export const make = Effect.gen(function* () {
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  const host = yield* IssueTrackerHost.IssueTrackerHost;

  const credential = (operation: string) =>
    host.credentials
      .get(KIND)
      .pipe(
        Effect.flatMap(
          Effect.fromOption(() =>
            fail(operation, "unauthenticated", "Twik Tracker is not connected on this server."),
          ),
        ),
      );

  const run = Effect.fn("TwikCli.run")(function* (
    operation: string,
    args: ReadonlyArray<string>,
    given?: IssueTrackerCredential,
  ) {
    const folder = folderOf(given ?? (yield* credential(operation)));
    const { command, args: argv } = shellCommand(folder, args);
    const [stdout, stderr, exitCode] = yield* Effect.gen(function* () {
      const child = yield* spawner.spawn(
        ChildProcess.make(command, argv, { stdin: "ignore", forceKillAfter: "2 seconds" }),
      );
      return yield* Effect.all([text(child.stdout), text(child.stderr), child.exitCode], {
        concurrency: "unbounded",
      });
    }).pipe(
      Effect.scoped,
      Effect.timeout(TIMEOUT),
      Effect.mapError((cause) =>
        cause._tag === "TimeoutError"
          ? fail(operation, "failed", "The tracker CLI did not answer in 30 seconds.", cause)
          : fail(operation, "missing-tool", "The tracker CLI could not be started.", cause),
      ),
    );
    if (exitCode !== 0) return yield* toFailure(operation, Number(exitCode), stderr);
    return stdout;
  });

  return TwikCli.of({ run, credential });
});

export const layer = Layer.effect(TwikCli, make);
