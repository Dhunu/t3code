import { createEnvironmentRpcQueryAtomFamily } from "@t3tools/client-runtime/state/runtime";
import { type EnvironmentId, type ForgeRulesFile, WS_METHODS } from "@t3tools/contracts";

import { connectionAtomRuntime } from "../connection/runtime";
import { useEnvironmentQuery } from "./query";

// Forge: rules and memory files; reopening the page reads them again.
const forgeRules = createEnvironmentRpcQueryAtomFamily(connectionAtomRuntime, {
  label: "environment-data:forge:rules",
  tag: WS_METHODS.forgeRulesList,
  staleTimeMs: 0,
  idleTtlMs: 60_000,
});

export function useForgeRules(environmentId: EnvironmentId | null): {
  readonly files: ReadonlyArray<ForgeRulesFile> | null;
  readonly error: string | null;
  readonly refresh: () => void;
} {
  const query = useEnvironmentQuery(
    environmentId === null ? null : forgeRules({ environmentId, input: {} }),
  );
  return { files: query.data, error: query.error, refresh: query.refresh };
}
