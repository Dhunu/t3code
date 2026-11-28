import { createEnvironmentRpcQueryAtomFamily } from "@t3tools/client-runtime/state/runtime";
import { type EnvironmentId, type GitOsAccount, WS_METHODS } from "@t3tools/contracts";

import { connectionAtomRuntime } from "../connection/runtime";
import { useEnvironmentQuery } from "./query";

// Forge: GitOS's account for a folder. Folder rules rarely change, so a minute of staleness is fine.
const gitosAccount = createEnvironmentRpcQueryAtomFamily(connectionAtomRuntime, {
  label: "environment-data:gitos:account",
  tag: WS_METHODS.gitosAccount,
  staleTimeMs: 60_000,
  idleTtlMs: 10 * 60_000,
});

export function useGitOsAccount(
  environmentId: EnvironmentId,
  cwd: string | null,
): GitOsAccount | null {
  return useEnvironmentQuery(cwd === null ? null : gitosAccount({ environmentId, input: { cwd } }))
    .data;
}
