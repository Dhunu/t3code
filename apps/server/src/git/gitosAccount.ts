// Forge: asks GitOS which GitHub account a folder pushes as (`GitOS account <folder>`), for the
// account chip. GitOS not installed, or any failure, is `null`: the chip just doesn't show.
import type { GitOsAccount } from "@t3tools/contracts";
import * as Effect from "effect/Effect";

import * as ProcessRunner from "../processRunner.ts";

// The app binary, not the optional `gitos` shell command: the server's PATH may not have it.
const GITOS_BINARY = "/Applications/GitOS.app/Contents/MacOS/GitOS";

/** First line `@login <email>`, second line why (folder rule, repository override, default). */
export function parseGitOsAccount(stdout: string): GitOsAccount | null {
  const [first = "", reason = ""] = stdout.trim().split("\n");
  const match = /^@(\S+)(?:\s+<([^>]+)>)?/.exec(first.trim());
  if (match?.[1] === undefined) return null;
  return { login: match[1], email: match[2] ?? null, reason: reason.trim() || null };
}

export const readGitOsAccount = Effect.fn("readGitOsAccount")(
  function* (cwd: string) {
    const runner = yield* ProcessRunner.ProcessRunner;
    const output = yield* runner.run({
      command: GITOS_BINARY,
      args: ["account", cwd],
      timeout: "5 seconds",
    });
    return output.code === 0 ? parseGitOsAccount(output.stdout) : null;
  },
  Effect.provide(ProcessRunner.layer),
  Effect.orElseSucceed(() => null),
);
